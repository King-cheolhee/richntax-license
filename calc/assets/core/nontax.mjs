// [층 core] 비과세 — 세금상 비과세 한도(NT-LIMIT · NT-MEAL · NT-PROD)와 최저임금 산입 분리(NT-MW) · 연 총액 → 월(NT-ANNUAL).
// 진입 함수: splitNonTax · annualToMonthly(규칙 정본 data/rules.mjs). 항목은 이름 있는 칸이라 넣는 순서가 결과를 바꾸지 않는다.
// 최저임금 산입액은 비과세 한도로 자르지 않은 지급액 전체다(D14) — 연도별 미산입은 minwage.checkMinWage 가 묶음에서 한 번만 뺀다.
import { NONTAX_LIMITS as LIM, NONTAX_MW_INCLUSION as MW } from '../data/nontax-rates.mjs';
import { safe, mul, floorDiv } from './money.mjs';
import { checkAmount, checkInt } from './limits.mjs';

export const CHILDREN_MAX = 10;
const YEAR_MIN = 1990;   // 연도 칸 범위 1990~2100(limits.mjs 날짜 범위 1900~2099 와 다름 — D39 는 날짜 범위만 바꿈) — 문자열 'YYYY-01-01' 비교가 맞게 네 자리만
const YEAR_MAX = 2100;
const CAR_CHECKS = ['ownOrLeasedInOwnName', 'drivesSelf', 'businessUse', 'companyStandardInsteadOfActualCost'];
const MEAL_IN_KIND_WARNING = Object.freeze({
  code: 'MEAL_IN_KIND',
  message: '식사를 현물(구내식당·식권 등)로 제공받으면 현금 식대는 비과세가 아닙니다. 현금 식대 전액을 과세로 계산했습니다.',
});

function amounts(input, fields) {
  const out = {};
  for (const [key, label] of fields) {
    const c = checkAmount(input[key] ?? 0, label);
    if (!c.ok) return { ...c, field: key };
    out[key] = c.value;
  }
  return { ok: true, ...out };
}

// taxFree === null = 그해 세금 한도를 확인하지 않아 비과세·과세 금액을 내지 않음(최저임금 산입 mwIncluded 는 그대로).
const item = (amount, taxFree, mwIncluded) => ({ amount, taxFree, taxable: taxFree === null ? null : amount - taxFree, mwIncluded });

/**
 * 비과세 항목 나누기. 입력(모두 선택):
 *   year · meal · mealInKind · mealAttendanceLinked · carAllowance · carChecks{4개} · childcare · childrenUnder6
 *   · other · otherQualified · production{ qualified, amount, ytdTaxFree }
 * → { ok, taxFree, taxable, mwIncluded, total, items{…}, warnings[] }
 * year 를 주면 그해 1월 1일이 data 의 effectiveFrom 보다 앞선 항목(금액 > 0)은 한도를 확인하지 않은 것으로 보고
 * 그 항목과 합계의 taxFree·taxable 을 null 로 둔다(과거 한도를 지금 값으로 계산하지 않는다). year 가 없으면 지금 한도.
 */
export function splitNonTax(raw) {
  const input = raw ?? {};
  let year = null;
  if (input.year !== undefined && input.year !== null) {
    const y = checkInt(input.year, YEAR_MIN, YEAR_MAX, '연도');
    if (!y.ok) return { ...y, field: 'year' };
    year = y.value;
  }
  const unchecked = (lim, amount) => year !== null && amount > 0 && `${year}-01-01` < lim.effectiveFrom;
  const a = amounts(input,[['meal', '식대'], ['carAllowance', '자가운전보조금'], ['childcare', '보육수당'], ['other', '기타 비과세']]);
  if (!a.ok) return a;
  const kids = checkInt(input.childrenUnder6 ?? 0, 0, CHILDREN_MAX, '6세 이하 자녀 수');
  if (!kids.ok) return { ...kids, field: 'childrenUnder6' };
  const prodIn = input.production ?? {};
  const p = amounts(prodIn, [['amount', '생산직 연장·야간·휴일근로수당'], ['ytdTaxFree', '올해 이미 비과세 처리한 누계']]);
  if (!p.ok) return { ...p, field: `production.${p.field}` };

  const warnings = [];
  // 식대: 현물 식사를 받으면 현금 식대 전액 과세(NT-MEAL). 최저임금은 출근일수 연동이 아니면 현금 지급액 전체 산입(NT-MW).
  if (input.mealInKind === true && a.meal > 0) warnings.push(MEAL_IN_KIND_WARNING);
  const mealFree = input.mealInKind === true ? 0 : Math.min(a.meal, LIM.meal.monthlyLimit);
  const mealMw = (input.mealAttendanceLinked === true ? MW.mealAttendanceLinked : MW.meal) ? a.meal : 0;
  // 자가운전보조금: 자격 4개를 모두 켤 때만 비과세(시행령 §12 3호).
  const carOk = CAR_CHECKS.every((k) => input.carChecks?.[k] === true);
  const carFree = carOk ? Math.min(a.carAllowance, LIM.carAllowance.monthlyLimit) : 0;
  // 보육: 6세 이하 자녀 1명당 한도.
  const careFree = Math.min(a.childcare, mul(LIM.childcare.monthlyLimitPerChild, kids.value));
  // 기타: 요건 체크가 있을 때만 비과세(한도는 사용자 책임 — 안내).
  const otherFree = input.otherQualified === true ? a.other : 0;
  // 생산직(D15): 체크했을 때 max(0, min(이번 달, 연 한도 − 누계)). 최저임금 미산입.
  const prodFree = prodIn.qualified === true ? Math.max(0, Math.min(p.amount, LIM.production.annualLimit - p.ytdTaxFree)) : 0;

  const items = {
    meal: item(a.meal, unchecked(LIM.meal, a.meal) ? null : mealFree, mealMw),
    carAllowance: item(a.carAllowance, unchecked(LIM.carAllowance, a.carAllowance) ? null : carFree, MW.carAllowance ? a.carAllowance : 0),
    childcare: item(a.childcare, unchecked(LIM.childcare, a.childcare) ? null : careFree, MW.childcare ? a.childcare : 0),
    other: item(a.other, otherFree, MW.other ? a.other : 0),
    production: item(p.amount, unchecked(LIM.production, prodIn.qualified === true ? p.amount : 0) ? null : prodFree, MW.production ? p.amount : 0),
  };
  const sum = (k) => Object.values(items).reduce((s, x) => (s === null || x[k] === null ? null : safe(s + x[k])), 0);
  return { ok: true, taxFree: sum('taxFree'), taxable: sum('taxable'), mwIncluded: sum('mwIncluded'), total: sum('amount'), items, warnings };
}

/** 연 총액(1년치를 12번 나눠 매월 받는 합계) → 월 금액, 원 미만 버림(NT-ANNUAL · D14). */
export function annualToMonthly(annual) {
  const c = checkAmount(annual, '연 총액');
  if (!c.ok) return { ...c, field: 'annual' };
  return { ok: true, annual: c.value, monthly: floorDiv(c.value, 12) };
}
