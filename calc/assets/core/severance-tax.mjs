// [층 core] 퇴직소득세·지방소득세(구현계획서 v1 §4.1 «퇴직소득세(D08·D12)») — RTX-RANGE · RTX-YEARS · RTX-STEPS · RTX-ROUND · RTX-MERGE.
// 진입 함수: retirementTax(전체) · serviceYearsDeductionOf · convertedDeductionOf · annualTaxOf(단계 단위 — 경계 사례 S-BRK) — 규칙 정본 data/rules.mjs.
// 각 단계 원 미만 버림 · 소득세·지방소득세 10원 미만 버림. 퇴직일(«퇴직한 날» = 마지막 근무일, D28②)이 표 적용 기간 밖이면 세액을 내지 않는다.
// 중간정산 합산 정산은 종전 원천징수영수증(기납부세액)이 있을 때만(D21② · 소득세법 §148①) — 없으면 이번 퇴직분만, 세법 근속은 중간지급일 다음 날부터(시행령 §105①).
// 징수 단계(소득세법 §86 1호 소액 부징수): 결정 소득세(incomeTax)가 1,000원 미만이면 징수 소득세·지방소득세 0(withheld*) — 산출·결정 숫자는 그대로 둔다.
import { RETIREMENT_TAX_TABLES as TABLES, SMALL_TAX_EXEMPTION as SMALL } from '../data/severance-tax-rates.mjs';
import { add, sub, mul, floorDiv, ceilDiv, floorToUnit } from './money.mjs';
import { parseIsoDate, isoDate, monthPeriodEnd } from './dates.mjs';
import { checkAmount, checkDate, checkInt } from './limits.mjs';

export const RANGE_MESSAGE = '이 퇴직일은 세액 계산을 지원하지 않습니다';
export const TAX_ASSUMPTION = '퇴직금 전액을 과세 퇴직급여로 보고 계산한 예상 세액입니다(비과세 퇴직급여·IRP 이체 과세이연·임원 퇴직소득 한도는 반영하지 않음).';
export const SMALL_TAX_MESSAGE = '원천징수할 퇴직소득세가 1,000원 미만이라 떼지 않습니다(소득세법 제86조) — 지방소득세도 떼지 않습니다.';
const PAY_MAX = 1000000000000;   // 1조 원 — 이 아래에서는 단계 곱셈이 안전 정수 안이다
/** 세율 표 전체 적용 퇴직일(첫 줄 시작 ~ 끝 줄 끝 — 줄 사이 빈 날 없음은 짝 시험이 본다). 페이지 «적용 자료»·계산 기준·결과 카드가 같이 쓴다. */
export const TAX_RANGE = Object.freeze({ from: TABLES[0].effectiveFrom, to: TABLES[TABLES.length - 1].effectiveTo });

const bad = (field, reason) => ({ ok: false, field, reason });
const tableFor = (iso) => TABLES.find((t) => t.effectiveFrom <= iso && iso <= t.effectiveTo) ?? null;
const CURRENT = TABLES[TABLES.length - 1];
const bandOf = (bands, x) => bands.find((b) => b.upTo === null || x <= b.upTo);
const isWon = (n) => Number.isSafeInteger(n) && n >= 0 && n <= PAY_MAX;

function yearsDeduction(table, n) {
  const b = bandOf(table.serviceYearsDeduction, n);
  return add(b.base, mul(b.per, n - b.over));
}
function convDeduction(table, x) {
  const b = bandOf(table.convertedDeduction, x);
  return add(b.base, floorDiv(mul(x - b.over, b.rate.num), b.rate.den));
}
function annualTaxOn(table, base) {
  const b = bandOf(table.taxRates, base);
  return add(b.base, floorDiv(mul(base - b.over, b.rate.num), b.rate.den));
}

/** 근속월수(RTX-YEARS): 시작일부터 끝날까지 — 1개월 미만이 남으면 1개월(민법 기간 계산으로 n개월이 끝나는 날 ≥ 끝날인 가장 작은 n). */
function monthsBetween(s, endDay) {
  const e = parseIsoDate(isoDate(endDay));
  let n = Math.max(0, (e.y - s.y) * 12 + (e.m - s.m) - 1);
  while (monthPeriodEnd(s.y, s.m, s.d, n) < endDay) n += 1;
  return n;
}

/** RTX-STEPS: 근속연수공제 → 환산급여 → 환산급여공제 → 과세표준 → 연분 산출세액 → × n/12(각 단계 원 미만 버림). */
function steps(table, pay, n) {
  const fullDeduction = yearsDeduction(table, n);
  const serviceYearsDeduction = Math.min(pay, fullDeduction);   // 퇴직소득 < 공제면 퇴직소득만큼(§48②)
  const convertedPay = floorDiv(mul(sub(pay, serviceYearsDeduction), 12), n);
  const convertedDeduction = convDeduction(table, convertedPay);
  const taxBase = sub(convertedPay, convertedDeduction);
  const annualTax = annualTaxOn(table, taxBase);
  return { serviceYearsDeduction, convertedPay, convertedDeduction, taxBase, annualTax, calculatedTax: floorDiv(mul(annualTax, n), 12) };
}

/** RTX-ROUND: 소득세 = (산출세액 − 기납부세액, 0 이상) 10원 미만 버림 · 지방소득세 = 소득세 × 10% → 10원 미만 버림. */
function finalTaxes(table, calculatedTax, prepaidTax) {
  const incomeTax = floorToUnit(Math.max(0, sub(calculatedTax, prepaidTax)), table.taxUnit);
  const localTax = floorToUnit(floorDiv(mul(incomeTax, table.localTaxRate.num), table.localTaxRate.den), table.taxUnit);
  const smallTaxExempt = incomeTax > 0 && incomeTax < SMALL.below;
  return { incomeTax, localTax, smallTaxExempt, withheldIncomeTax: smallTaxExempt ? 0 : incomeTax, withheldLocalTax: smallTaxExempt ? 0 : localTax };
}

function dateOf(v, field, label) {
  if (v === undefined || v === null || v === '') return bad(field, `${label}을(를) 넣어 주세요`);
  const r = checkDate(v, label);
  return r.ok ? r : bad(field, r.reason);
}

/** 중간정산 날짜(영수증 유무와 관계없이): 종전 기산일 ≤ 정산시점 ≤ 지급받은 날 < 마지막 근무일 — 어긋나면 틀린 칸으로. */
function midDates(mid, last) {
  const ms = dateOf(mid.startDate, 'midStartDate', '종전 근속 기산일');
  if (!ms.ok) return ms;
  const me = dateOf(mid.endDate, 'settlementDate', '중간정산 정산시점');
  if (!me.ok) return me;
  const mp = dateOf(mid.paidDate, 'midPaidDate', '중간정산 지급받은 날');
  if (!mp.ok) return mp;
  if (ms.day > me.day) return bad('midStartDate', '종전 근속 기산일이 중간정산 정산시점보다 뒤입니다');
  if (me.day > mp.day) return bad('midPaidDate', '중간정산금을 지급받은 날이 정산시점보다 앞입니다');
  if (mp.day >= last.day) return bad('midPaidDate', '중간정산금을 지급받은 날은 마지막 근무일 전이어야 합니다');
  return { ok: true, ms, me, mp };
}

const taxMessages = (taxes) => (taxes.smallTaxExempt ? [TAX_ASSUMPTION, SMALL_TAX_MESSAGE] : [TAX_ASSUMPTION]);

/**
 * 퇴직소득세(RTX-*). 입력: { final: { startDate, lastWorkDate, pay }, mid?: { startDate, endDate, paidDate, pay }, receipt?, prepaidTax?, excludedMonths?, addedMonths? }
 * - mid 없음: 근속 = final.startDate(입사일) ~ 마지막 근무일.
 * - mid 있음: 영수증 유무와 관계없이 종전 기산일 ≤ 정산시점(endDate) ≤ 지급받은 날(paidDate) < 마지막 근무일을 확인한다.
 * - mid 있음 · receipt 아님: 이번 퇴직분만 — 근속 = 중간지급일(mid.paidDate) 다음 날 ~ 마지막 근무일(S-MID-4).
 * - mid 있음 · receipt: 합산 정산 — 정산 근속월수 = 최초 기산일 ~ 최종 퇴사일 월수(totalMonths) − 제외월수 + 가산월수(구현계획서 RTX-MERGE · D23④)
 *   · 이번 기산일은 종전 지급일 다음 날 이전이어야 한다(공백이 있으면 거부) · 중복월수 = 종전 + 이번 − totalMonths(따라 나오는 값, 0 아래면 0 — 민법 월수 올림으로 생기는 음수는 겹침이 아니다)
 *   · 정산 퇴직소득 = 종전 + 이번 · 소득세 = 산출세액 − 종전 기납부세액(시행령 §203①). 종전분 근속은 기산일 ~ 지급일(= 귀속시기, 시행령 §43②).
 */
export function retirementTax(input) {
  const f = input.final ?? {};
  const last = dateOf(f.lastWorkDate, 'lastWorkDate', '마지막 근무일');
  if (!last.ok) return last;
  if (!isWon(f.pay)) return bad('pay', '퇴직급여는 0 이상의 정수(원)여야 합니다');
  const table = tableFor(f.lastWorkDate);
  if (!table) return { ok: true, supported: false, reason: RANGE_MESSAGE, retireDate: f.lastWorkDate, messages: [RANGE_MESSAGE] };
  const mid = input.mid;
  const md = mid ? midDates(mid, last) : null;
  if (md && !md.ok) return md;
  if (!mid || input.receipt !== true) {
    let start;
    if (mid) start = parseIsoDate(isoDate(md.mp.day + 1));
    else {
      start = dateOf(f.startDate, 'startDate', '근속 기산일');
      if (!start.ok) return start;
    }
    if (start.day > last.day) return bad(mid ? 'midPaidDate' : 'startDate', '근속 기산일이 마지막 근무일보다 뒤입니다');
    const serviceMonths = monthsBetween(start, last.day);
    const serviceYears = ceilDiv(serviceMonths, 12);
    const s = steps(table, f.pay, serviceYears);
    const taxes = finalTaxes(table, s.calculatedTax, 0);
    return {
      ok: true, supported: true, merged: false, retireDate: f.lastWorkDate, startDate: isoDate(start.day), retirementPay: f.pay,
      serviceMonths, serviceYears, ...s, ...taxes, notice: table.notice ?? null, messages: taxMessages(taxes),
    };
  }
  const { ms, mp } = md;
  const fs = dateOf(f.startDate, 'startDate', '이번 근속 기산일');
  if (!fs.ok) return fs;
  if (fs.day > last.day) return bad('startDate', '이번 근속 기산일이 마지막 근무일보다 뒤입니다');
  if (fs.day > mp.day + 1) return bad('startDate', '이번 근속 기산일은 중간정산금을 지급받은 날 다음 날 이전이어야 합니다(근속 사이에 빈 기간이 없어야 합니다)');
  const midPay = checkAmount(mid.pay ?? 0, '중간정산 퇴직급여');
  if (!midPay.ok) return bad('midPay', midPay.reason);
  const prepaid = checkAmount(input.prepaidTax ?? 0, '종전 기납부 소득세');
  if (!prepaid.ok) return bad('prepaidTax', prepaid.reason);
  const midMonths = monthsBetween(ms, mp.day);
  const finalMonths = monthsBetween(fs, last.day);
  const totalMonths = monthsBetween(ms.day <= fs.day ? ms : fs, last.day);
  const excl = checkInt(input.excludedMonths ?? 0, 0, totalMonths - 1, '제외월수');
  if (!excl.ok) return bad('excludedMonths', excl.reason);
  const added = checkInt(input.addedMonths ?? 0, 0, totalMonths, '가산월수');
  if (!added.ok) return bad('addedMonths', added.reason);
  const settledMonths = totalMonths - excl.value + added.value;
  const settledYears = ceilDiv(settledMonths, 12);
  const settledPay = add(midPay.value, f.pay);
  const s = steps(table, settledPay, settledYears);
  const taxes = finalTaxes(table, s.calculatedTax, prepaid.value);
  const messages = taxMessages(taxes);
  if (prepaid.value > s.calculatedTax) messages.push('종전 기납부세액이 정산 산출세액보다 많아 이번에 낼 세액을 0원으로 보여 드립니다(환급 여부는 원천징수의무자에게 확인해 주세요).');
  return {
    ok: true, supported: true, merged: true, retireDate: f.lastWorkDate, startDate: isoDate(Math.min(ms.day, fs.day)),
    midMonths, finalMonths, totalMonths, excludedMonths: excl.value, addedMonths: added.value, overlapMonths: Math.max(0, midMonths + finalMonths - totalMonths),
    settledMonths, settledYears, serviceMonths: settledMonths, serviceYears: settledYears, settledPay, retirementPay: settledPay,
    ...s, prepaidTax: prepaid.value, ...taxes, notice: table.notice ?? null, messages,
  };
}

// ---------------------------------------------------------------- 단계 단위(현행 표 — 경계 사례 S-BRK)
/** 근속연수공제(§48①1호) — { serviceYears } → { ok, serviceYearsDeduction }. 퇴직소득 한도(§48②)는 retirementTax 에서. */
export function serviceYearsDeductionOf({ serviceYears }) {
  if (!Number.isSafeInteger(serviceYears) || serviceYears < 1) return bad('serviceYears', '근속연수는 1 이상의 정수');
  return { ok: true, serviceYearsDeduction: yearsDeduction(CURRENT, serviceYears) };
}

/** 환산급여공제(§48①2호) — { convertedPay } → { ok, convertedDeduction }(원 미만 버림). */
export function convertedDeductionOf({ convertedPay }) {
  if (!isWon(convertedPay)) return bad('convertedPay', '환산급여는 0 이상의 정수(원)');
  return { ok: true, convertedDeduction: convDeduction(CURRENT, convertedPay) };
}

/** 연분 산출세액(§55① 기본세율) — { taxBase } → { ok, annualTax }(원 미만 버림). */
export function annualTaxOf({ taxBase }) {
  if (!isWon(taxBase)) return bad('taxBase', '과세표준은 0 이상의 정수(원)');
  return { ok: true, annualTax: annualTaxOn(CURRENT, taxBase) };
}
