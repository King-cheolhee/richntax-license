// [층 core] 최저임금 — 주휴시간(MW-WEEKLY) · 월 기준시간(MW-HOURS, D22) · 최소 지급액(MW-PAY) · 고시 월 환산액(MW-NOTICE) · 충족 판정(MW-CHECK).
// 진입 함수: minWageBasis · notifiedMonthly · checkMinWage(규칙 정본 data/rules.mjs). 결과는 예외 대신 { ok:false, reason, field } 로 돌려준다.
// 금액은 정수 원, 원 미만이 남는 값(월 환산액·미산입액·산입액)은 분수 { n, d } 그대로 둔다(끝수 규정 없음 — 반올림하지 않는다).
import { MINWAGE_RATES, MONTHLY_HOURS_RULE as RULE, NOTIFIED_MONTHLY_HOURS as NOTIFIED } from '../data/minwage-rates.mjs';
import { safe, mul, ceilDiv, frac, fracAdd, fracSub, fracMul, fracCmp, fracMax0, moelFixed2Centi } from './money.mjs';
import { checkAmount, checkWeeklyMinutes } from './limits.mjs';
import { splitNonTax } from './nontax.mjs';

export const DISCLAIMER = '참고용 계산입니다. 실제 최저임금 위반 여부는 근로계약·임금 지급 실태에 따라 달라질 수 있습니다.';
export const NOTICE_MESSAGE = '고용노동부 계산 방식(본인 월 기준시간)으로는 충족이지만, 고시의 월 환산액(209시간 기준)보다는 적습니다.';

const rateOf = (year) => MINWAGE_RATES.find((r) => r.year === year) ?? null;
const badYear = () => ({ ok: false, field: 'year', reason: `최저임금 연도는 ${MINWAGE_RATES[0].year}~${MINWAGE_RATES[MINWAGE_RATES.length - 1].year}년 중에서 골라 주세요` });

/** 주휴시간(시간, 분수) — 주 소정 15시간 이상이면 min(주 소정, 40시간) ÷ 5, 아니면 0(MW-WEEKLY). */
function holidayHours(weeklyMinutes) {
  if (weeklyMinutes < RULE.holidayMinWeeklyMinutes) return frac(0);
  return frac(Math.min(weeklyMinutes, RULE.holidayCapWeeklyMinutes), mul(60, RULE.holidayDivisor));
}

/**
 * 월 기준시간(정수 1/100시간, MW-HOURS · D22) = 노동부 JS `Number(((주 + 주휴) * 365 / 84).toFixed(2))` 와 같은 값.
 * 노동부 식과 같은 부동소수 연산 순서(주 = 분 ÷ 60 → 주휴 = min(주, 40) ÷ 5 → 합 × 365 ÷ 84)로 만든 뒤 곧바로 정수로 바꾼다.
 * 정확한 분수를 반올림하면 동점(x.xx5)인 20개 입력에서 노동부와 갈려(예: 15시간 45분 82.12 vs 82.13) 이 순서를 그대로 쓴다.
 */
function monthlyHoursCenti(weeklyMinutes) {
  const w = weeklyMinutes / 60;
  const hol = weeklyMinutes >= RULE.holidayMinWeeklyMinutes ? Math.min(w, RULE.holidayCapWeeklyMinutes / 60) / RULE.holidayDivisor : 0;
  return moelFixed2Centi((w + hol) * RULE.weeksPerMonth.num / RULE.weeksPerMonth.den);
}

/**
 * 연도·주 소정시간(분) → 시간급 · 주휴시간 · 월 기준시간 · 최소 지급액(MW-WEEKLY · MW-HOURS · MW-PAY).
 * 최소 지급액 = 시간급 × 월 기준시간 → 원 단위 올림. 역산 A(minwage-budget.mjs)도 이 함수를 쓴다(같은 H 규칙).
 */
export function minWageBasis(year, weeklyMinutes) {
  const rate = rateOf(year);
  if (!rate) return badYear();
  const wm = checkWeeklyMinutes(weeklyMinutes);
  if (!wm.ok) return { ...wm, field: 'weeklyMinutes' };
  const hoursCenti = monthlyHoursCenti(weeklyMinutes);
  return {
    ok: true, year, hourlyWage: rate.hourlyWage, weeklyMinutes,
    weeklyHolidayHours: holidayHours(weeklyMinutes),
    monthlyHoursCenti: hoursCenti,
    minPay: ceilDiv(mul(rate.hourlyWage, hoursCenti), 100),
  };
}

/** 고시 월 환산액(참고 금액, MW-NOTICE) = 시간급 × 209. */
export function notifiedMonthly(year) {
  const rate = rateOf(year);
  if (!rate) return badYear();
  return { ok: true, year, hourlyWage: rate.hourlyWage, notice: rate.notice, hours: NOTIFIED.hours, notifiedMonthly: mul(rate.hourlyWage, NOTIFIED.hours) };
}

const AMOUNT_FIELDS = [['basePay', '기본급'], ['monthlyAllowances', '매월 정기 수당'], ['monthlyBonus', '매월 정기상여'], ['otherWelfare', '그 밖의 현금 복리후생비']];

/**
 * 최저임금 충족 판정(MW-CHECK). 입력: { year, weeklyMinutes, basePay, monthlyAllowances, monthlyBonus, otherWelfare, nonTax }
 * (금액 칸은 빠지면 0 · nonTax = nontax.splitNonTax 입력 — 최저임금 «산입» 판정분만 복리후생 묶음에 더한다, NT-MW).
 * 월 환산액 = 시간급 × 본인 월 기준시간 · 산입액 = 기본급 + 정기 수당 + max(0, 정기상여 − 월 환산액 × 상여 미산입률)
 *            + max(0, 현금 복리후생 묶음 − 월 환산액 × 복리 미산입률) — 묶음에서 미산입액을 한 번만 뺀다. 비교는 분수끼리.
 */
export function checkMinWage(input) {
  const basis = minWageBasis(input?.year, input?.weeklyMinutes);
  if (!basis.ok) return basis;
  const rate = rateOf(input.year);
  const amt = {};
  for (const [key, label] of AMOUNT_FIELDS) {
    const c = checkAmount(input[key] ?? 0, label);
    if (!c.ok) return { ...c, field: key };
    amt[key] = c.value;
  }
  const nt = splitNonTax({ ...(input.nonTax ?? {}), year: input.year });   // 세금 한도는 그 연도에 확인된 것만(아니면 taxFree null) — 산입은 그대로
  if (!nt.ok) return nt;

  const monthlyMinWage = frac(mul(rate.hourlyWage, basis.monthlyHoursCenti), 100);
  const bonusExcluded = fracMul(monthlyMinWage, frac(rate.bonusExcl.num, rate.bonusExcl.den));
  const bonusIncluded = fracMax0(fracSub(frac(amt.monthlyBonus), bonusExcluded));
  const welfareBundle = safe(amt.otherWelfare + nt.mwIncluded);
  const welfareExcluded = fracMul(monthlyMinWage, frac(rate.welfareExcl.num, rate.welfareExcl.den));
  const welfareIncluded = fracMax0(fracSub(frac(welfareBundle), welfareExcluded));
  const includedAmount = [frac(amt.basePay), frac(amt.monthlyAllowances), bonusIncluded, welfareIncluded].reduce(fracAdd);
  const met = fracCmp(includedAmount, monthlyMinWage) >= 0;
  const notified = mul(rate.hourlyWage, NOTIFIED.hours);
  // 고시 월 환산액(209시간)은 주 40시간 근로자의 금액이다 — 그 근로형태에서만 «충족이지만 고시 금액보다 적음» 안내를 붙인다.
  const notice = met && input.weeklyMinutes === NOTIFIED.weeklyMinutes && fracCmp(includedAmount, frac(notified)) < 0;
  return {
    ...basis,
    monthlyMinWage, bonusExcluded, bonusIncluded, welfareBundle, welfareExcluded, welfareIncluded, includedAmount,
    met, shortfall: met ? frac(0) : fracSub(monthlyMinWage, includedAmount),
    notifiedMonthly: notified, notice, messages: notice ? [NOTICE_MESSAGE] : [],
    nonTax: nt, rateNotice: rate.notice, disclaimer: DISCLAIMER,
  };
}
