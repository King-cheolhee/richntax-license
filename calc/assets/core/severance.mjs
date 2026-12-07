// [층 core] 퇴직금(구현계획서 v1 §4.1 «퇴직금(D11 노동부형)») — SEV-SCOPE · SEV-DAYS · SEV-ELIG · SEV-WIN · SEV-BONUS · SEV-AVG · SEV-ORD · SEV-PAY · SEV-MID.
// 진입 함수: severancePeriod(근속일수·1년 판정·3개월 창) · calcSeverance(퇴직금) — 규칙 정본 data/rules.mjs. 결과는 예외 대신 { ok:false, field, reason }.
// 금액은 정수 원 · 1일 평균임금·통상임금은 정수 «1/100원»(소수 둘째 자리 올림)을 분수 { n, d:100 } 로 돌려준다. 퇴직금은 원 단위 반올림.
// 날짜 입력 «마지막 근무일»(lastWorkDate) = 마지막으로 일한 날이다. 고용노동부 계산기의 «퇴직일자»는 그다음 날(D23⑤).
import { SEVERANCE_RULE as RULE } from '../data/severance-rates.mjs';
import { MONTHLY_HOURS_RULE as HOURS, NOTIFIED_MONTHLY_HOURS as FULLTIME } from '../data/minwage-rates.mjs';
import { mul, add, gcd, ceilDiv, roundHalfUpDiv, frac, fracAdd, fracMul } from './money.mjs';
import { daysInMonth, dayNumber, parseIsoDate, daysInclusive, isoDate, monthPeriodEnd } from './dates.mjs';
import { checkAmount, checkDate, checkWeeklyMinutes } from './limits.mjs';

export const SEVERANCE_DISCLAIMER = '참고용 계산입니다. 실제 퇴직금은 근로계약·취업규칙·임금 지급 내역에 따라 달라질 수 있습니다.';
export const SCOPE_MESSAGE = '이 경우는 평균임금 계산 방식이 달라 이 계산기로 정확히 계산할 수 없습니다. 최근 3개월 안에 평균임금 산정에서 빼는 기간(근로기준법 시행령 제2조 제1항)이 있으면 그 기간과 그 기간의 임금을 빼고 계산해야 합니다 — 담당 노무사·세무사에게 문의해 주세요.';
export const LEGACY_NOTE = '종전 법리 기간 — 재직 조건이 붙은 정기상여금 등은 통상임금에 넣지 않던 때입니다(새 법리는 대법원 2024.12.19. 선고 2020다247190 판결 이후 산정부터). 계산은 넣으신 월 통상임금 그대로 했습니다.';

const bad = (field, reason) => ({ ok: false, field, reason });
const centi = (n) => frac(n, 100);
const last = (input) => parseIsoDate(input.lastWorkDate).day;
const ymd = (day) => parseIsoDate(isoDate(day));

/** 3개월 창 시작일(SEV-WIN · 노동부 계산기 규칙): 퇴직일 D(= 마지막 근무일 + 1)의 3개월 전 같은 날.
 *  그날이 없으면 그 달 말일(예: 7/31 → 4/30) · 2월에 없으면 3월 1일(노동부 특례: 평년 5/29·5/30·5/31 → 3/1). */
function windowStartDay(lastDay) {
  const { y, m, d } = ymd(lastDay + 1);
  const t = m - 1 - RULE.windowMonths;
  const ty = t < 0 ? y - 1 : y;
  const tm = t < 0 ? t + 13 : t + 1;
  if (d <= daysInMonth(ty, tm)) return dayNumber(ty, tm, d);
  return tm === 2 ? dayNumber(ty, 3, 1) : dayNumber(ty, tm, daysInMonth(ty, tm));
}

/** 창을 달별 토막으로(화면의 3~4칸 · 날짜·일수 표시). */
function windowSegments(startDay, endDay) {
  const out = [];
  for (let s = startDay; s <= endDay;) {
    const { y, m } = ymd(s);
    const e = Math.min(dayNumber(y, m, daysInMonth(y, m)), endDay);
    out.push(Object.freeze({ start: isoDate(s), end: isoDate(e), days: daysInclusive(s, e) }));
    s = e + 1;
  }
  return out;
}

/** 중간정산 두 날짜(SEV-MID): 비면 «넣어 주세요» · 정산시점은 입사일 이후·마지막 근무일 전 · 지급받은 날은 정산시점 이후·마지막 근무일 전. */
function midDates(hireDay, lastDay, { settlementDate, paidDate } = {}) {
  const blank = (v) => v === undefined || v === null || v === '';
  if (blank(settlementDate)) return bad('settlementDate', '중간정산 정산시점을 넣어 주세요');
  const st = checkDate(settlementDate, '중간정산 정산시점');
  if (!st.ok) return bad('settlementDate', st.reason);
  if (st.day < hireDay || st.day >= lastDay) return bad('settlementDate', '중간정산 정산시점은 입사일 이후, 마지막 근무일 전이어야 합니다');
  if (blank(paidDate)) return bad('midPaidDate', '중간정산금을 지급받은 날을 넣어 주세요');
  const paid = checkDate(paidDate, '중간정산 지급받은 날');
  if (!paid.ok) return bad('midPaidDate', paid.reason);
  if (paid.day < st.day) return bad('midPaidDate', '중간정산금을 지급받은 날이 정산시점보다 앞입니다');
  if (paid.day >= lastDay) return bad('midPaidDate', '중간정산금을 지급받은 날은 마지막 근무일 전이어야 합니다');
  return { ok: true, settlementDay: st.day };
}

/**
 * 근속일수 · 지급 대상 판정 · 3개월 창(SEV-DAYS · SEV-ELIG · SEV-WIN · SEV-MID 기산일).
 * 입력: { hireDate, lastWorkDate, weeklyMinutes, midSettlement?: { settlementDate(정산시점), paidDate(지급받은 날) } }
 * - 1년 판정은 민법 기간 계산(입사일부터 12개월이 끝나는 날까지 근무, D21①)으로 입사일 기준 전체 근로관계를 본다(중간정산이 있어도 — K5a, D28①).
 * - 근속일수는 기산일(입사일, 중간정산이 있으면 정산시점 다음 날)부터 마지막 근무일까지 양 끝 포함.
 * - 중간정산이 있으면 두 날짜 모두 필수 · 입사일 ≤ 정산시점 ≤ 지급받은 날 < 마지막 근무일(어긋나면 틀린 칸으로 — 퇴직금만 잘못 나오지 않게).
 */
export function severancePeriod({ hireDate, lastWorkDate, weeklyMinutes, midSettlement }) {
  const hire = checkDate(hireDate, '입사일');
  if (!hire.ok) return bad('hireDate', hire.reason);
  const last = checkDate(lastWorkDate, '마지막 근무일');
  if (!last.ok) return bad('lastWorkDate', last.reason);
  if (last.day < hire.day) return bad('lastWorkDate', '마지막 근무일이 입사일보다 앞입니다');
  const wm = checkWeeklyMinutes(weeklyMinutes);
  if (!wm.ok) return bad('weeklyMinutes', wm.reason);
  let startDay = hire.day;
  if (midSettlement !== undefined && midSettlement !== null) {
    const md = midDates(hire.day, last.day, midSettlement);
    if (!md.ok) return md;
    startDay = md.settlementDay + 1;
  }
  const oneYearEnd = monthPeriodEnd(hire.y, hire.m, hire.d, RULE.eligibleMonths);
  const reasons = [];
  if (last.day < oneYearEnd) reasons.push(`계속근로기간이 1년 미만입니다 — 입사일부터 1년이 끝나는 날(${isoDate(oneYearEnd)})까지 근무해야 퇴직금 지급 대상입니다(민법 기간 계산).`);
  if (weeklyMinutes < RULE.eligibleWeeklyMinutes) reasons.push('4주 평균 주 소정근로시간이 15시간 미만이면 퇴직금 지급 대상이 아닙니다(근로자퇴직급여 보장법 제4조 제1항).');
  const ws = windowStartDay(last.day);
  return {
    ok: true,
    eligible: reasons.length === 0, ineligibleReasons: reasons, oneYearEnd: isoDate(oneYearEnd),
    serviceStart: isoDate(startDay), serviceDays: daysInclusive(startDay, last.day), totalServiceDays: daysInclusive(hire.day, last.day),
    afterSettlement: startDay !== hire.day,
    windowStart: isoDate(ws), windowEnd: lastWorkDate, windowDays: daysInclusive(ws, last.day), windowSegments: windowSegments(ws, last.day),
  };
}

/** 월 통상임금 산정 기준시간(시간, 분수 · SEV-ORD · D18): 주 40시간이면 209 · 그 밖에는 (주 소정 + 주휴) × 365 ÷ 84. */
function ordinaryBaseHours(weeklyMinutes) {
  if (weeklyMinutes === FULLTIME.weeklyMinutes) return frac(FULLTIME.hours);
  const holiday = weeklyMinutes >= HOURS.holidayMinWeeklyMinutes
    ? frac(Math.min(weeklyMinutes, HOURS.holidayCapWeeklyMinutes), mul(60, HOURS.holidayDivisor)) : frac(0);
  return fracMul(fracAdd(frac(weeklyMinutes, 60), holiday), frac(HOURS.weeksPerMonth.num, HOURS.weeksPerMonth.den));
}

const AMOUNTS = [['wages3m', '최근 3개월 임금'], ['bonus12m', '최근 12개월 상여금'], ['annualLeavePay', '전년도분 미사용 연차수당'], ['monthlyOrdinaryWage', '월 통상임금']];

/**
 * 퇴직금(SEV-*). 입력: { scopeExcluded, hireDate, lastWorkDate, weeklyMinutes, midSettlement?, wages3m, bonus12m, annualLeavePay,
 *   monthlyOrdinaryWage?(빈 값·0 = 통상임금 비교 안 함), dailyMinutes?(1일 소정근로시간, 기본 8시간 — 통상임금을 넣었을 때만 검사·사용) }
 * - 제외기간 «예»(scopeExcluded)이면 계산하지 않는다(SEV-SCOPE) · 지급 대상이 아니면 금액을 내지 않는다(SEV-ELIG — 1일 소정근로시간 검사보다 먼저).
 * - 1일 평균임금 = (3개월 임금 + (상여 + 연차수당) × 3/12) ÷ 창 일수 → 소수 둘째 자리 올림(SEV-AVG · SEV-BONUS).
 * - 1일 통상임금 = 월 통상임금 ÷ 월 기준시간 × 1일 소정근로시간 → 소수 둘째 자리 올림(SEV-ORD). 평균 < 통상이면 통상(근로기준법 §2②).
 * - 퇴직금 = 적용 일급 × 30 × 근속일수 ÷ 365 → 원 단위 반올림(SEV-PAY).
 */
export function calcSeverance(input) {
  if (input.scopeExcluded === true) return { ok: true, computed: false, scopeExcluded: true, messages: [SCOPE_MESSAGE] };
  if (input.scopeExcluded !== false) return bad('scopeExcluded', '최근 3개월 안에 평균임금 산정에서 빼는 기간이 있는지 골라 주세요');
  const period = severancePeriod(input);
  if (!period.ok) return period;
  const v = {};
  for (const [key, label] of AMOUNTS) {
    const raw = input[key];
    if (key === 'monthlyOrdinaryWage' && (raw === undefined || raw === null || raw === '')) { v[key] = 0; continue; }
    const r = checkAmount(raw ?? 0, label);
    if (!r.ok) return bad(key, r.reason);
    v[key] = r.value;
  }
  if (!period.eligible) return { ...period, computed: false, messages: period.ineligibleReasons };
  const dailyMinutes = input.dailyMinutes ?? RULE.dailyMinutesDefault;
  if (v.monthlyOrdinaryWage > 0 && (!Number.isSafeInteger(dailyMinutes) || dailyMinutes <= 0 || dailyMinutes > RULE.dailyMinutesMax || dailyMinutes > input.weeklyMinutes)) {
    return bad('dailyMinutes', '1일 소정근로시간은 0시간 초과 8시간 이하이고 주 소정근로시간 이하로 넣어 주세요');
  }

  const share = RULE.bonusShare;
  const bonusAddition = frac(mul(add(v.bonus12m, v.annualLeavePay), share.num), share.den);
  const wageTotal = fracAdd(frac(v.wages3m), bonusAddition);
  const avgCenti = ceilDiv(mul(wageTotal.n, 100), mul(wageTotal.d, period.windowDays));
  let ordCenti = null;
  let baseHours = null;
  if (v.monthlyOrdinaryWage > 0) {
    baseHours = ordinaryBaseHours(input.weeklyMinutes);
    const daily = fracMul(fracMul(frac(v.monthlyOrdinaryWage, 60), frac(baseHours.d, baseHours.n)), frac(dailyMinutes));
    ordCenti = ceilDiv(mul(daily.n, 100), daily.d);
  }
  const useOrdinary = ordCenti !== null && ordCenti > avgCenti;
  const appliedCenti = useOrdinary ? ordCenti : avgCenti;
  // 일급(1/100원) × 30 × 근속일수 ÷ (365 × 100) — 분자·분모를 약분(30/36,500 = 3/3,650)해 범위를 아낀다(같은 값)
  const payDen = mul(RULE.daysPerYear, 100);
  const g = gcd(RULE.daysPerYearPay, payDen);
  const severancePay = roundHalfUpDiv(mul(mul(appliedCenti, RULE.daysPerYearPay / g), period.serviceDays), payDen / g);
  // 종전 법리 안내(D24)는 월 통상임금을 넣었을 때만(D32② — 빈칸이면 통상임금 비교를 하지 않으니 안내도 붙이지 않는다)
  const legacyNote = v.monthlyOrdinaryWage > 0 && input.lastWorkDate <= RULE.legacyOrdinaryLastDate;
  const messages = [];
  const st = parseIsoDate(period.serviceStart);
  if (period.afterSettlement && last(input) < monthPeriodEnd(st.y, st.m, st.d, RULE.eligibleMonths)) {
    messages.push('중간정산 뒤 1년이 안 됐지만 입사일부터 1년 이상 일해 정산 뒤 기간에 대한 퇴직금을 계산했습니다(근로자퇴직급여 보장법 제8조 제2항 — 중간정산은 근로관계의 끝이 아닙니다).');
  }
  if (useOrdinary) messages.push('1일 평균임금이 1일 통상임금보다 적어 1일 통상임금을 평균임금으로 썼습니다(근로기준법 제2조 제2항).');
  if (legacyNote) messages.push(LEGACY_NOTE);
  return {
    ...period, computed: true,
    wages3m: v.wages3m, bonus12m: v.bonus12m, annualLeavePay: v.annualLeavePay, monthlyOrdinaryWage: v.monthlyOrdinaryWage, dailyMinutes,
    bonusAddition, wageTotal, avgDaily: centi(avgCenti),
    monthlyBaseHours: baseHours, ordDaily: ordCenti === null ? null : centi(ordCenti),
    appliedDaily: useOrdinary ? '통상' : '평균', severancePay, legacyNote, messages,
  };
}
