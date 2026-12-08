// [층 core] 세후 월급(구현계획서 v1 §4.1 «세후 월급» PAY-* · D04) — 세전 → 4대보험 근로자 몫 + 원천징수 소득세·지방소득세 → 실수령액.
// 진입 함수: insuranceOf(보험료 단위) · rawTakeHome(범위 판정 전 원시 세후 F — 역산 B·P-15) · takeHome(화면 입구 — 범위 밖이면 계산 안 함, PAY-INPUT).
// 과세급여 = 세전 − 비과세(core/nontax.mjs splitNonTax) · 가정: 과세급여 = 국민연금 기준소득월액 = 건강보험 보수월액 = 고용보험 보수(PAY-ASSUME).
// 보험료는 모두 10원 미만 버림. 정지·범위 밖도 예외가 아니라 { ok:false, reason } 반환값이다.
import { INSURANCE_RATES as INS } from '../data/insurance-rates.mjs';
import { PAYROLL_LIMITS } from '../data/wht-params.mjs';
import { add, sub, mul, floorDiv, floorToUnit } from './money.mjs';
import { checkAmount } from './limits.mjs';
import { splitNonTax } from './nontax.mjs';
import { withholdingTax } from './wht.mjs';
import { checkPayMonth, pickByMonth } from './pay-month.mjs';

export const PAY_ASSUMPTION = '이 계산은 이번 달 과세급여(세전 − 비과세)가 국민연금 기준소득월액·건강보험 보수월액·고용보험 보수와 같다고 가정한 추정입니다. 4대보험 모두 가입한 정상 월(입사 첫 달 아님) 기준입니다.';
export const PAY_DISCLAIMER = '참고용 계산입니다. 실제 공제액은 회사의 보험료 신고 금액·연말정산·개인 사정에 따라 달라질 수 있습니다.';
// splitNonTax 가 taxFree === null(그해 비과세 한도를 확인한 자료 없음)을 돌려주면 계산하지 않는다(S3 리뷰 C2 — 비과세 0원으로 계산하거나 예외로 멈추지 않게).
export const NO_NONTAX_DATA = '비과세 자료 없음 — 이 연도의 비과세 한도를 확인한 자료가 없어 계산하지 않습니다';

const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
const times = (n, r) => floorDiv(mul(n, r.num), r.den);

/** 지급월의 보험 줄 묶음 — 하나라도 없으면 null(그 지급월은 계산하지 않는다). */
function insuranceRows(month) {
  const rows = {
    np: pickByMonth(INS.nationalPension.rates, month), npBounds: pickByMonth(INS.nationalPension.bounds, month),
    hi: pickByMonth(INS.healthInsurance.rates, month), hiBounds: pickByMonth(INS.healthInsurance.premiumBounds, month),
    ltc: pickByMonth(INS.longTermCare.ratios, month), ei: pickByMonth(INS.employmentInsurance.rates, month),
  };
  return Object.values(rows).every(Boolean) ? rows : null;
}

/**
 * 4대보험 근로자 몫. 입력 { payMonth, taxablePay } — 과세급여 하한(T_min)보다 작은 값도 받는다(단위 시험용 · 범위 판정은 takeHome).
 * → { ok, pensionBase, nationalPension, healthIns, longTermCare, employmentIns, insuranceTotal, minTaxable }
 */
export function insuranceOf({ payMonth, taxablePay } = {}) {
  const m = checkPayMonth(payMonth);
  if (!m.ok) return m;
  const rows = insuranceRows(m.value);
  if (!rows) return { ok: false, reason: `지급월 ${m.value}의 보험 요율 자료가 없습니다`, field: 'payMonth' };
  const t = checkAmount(taxablePay, '과세급여');
  if (!t.ok) return { ...t, field: 'taxablePay' };
  const T = t.value;
  const u = INS.unit;
  // PAY-NP: 천 원 미만 버림 → 기준소득월액 상·하한 → × 요율 → 10원 미만 버림
  const pensionBase = clamp(floorToUnit(T, INS.nationalPension.baseUnit), rows.npBounds.min, rows.npBounds.max);
  const nationalPension = floorToUnit(times(pensionBase, rows.np.rate), u);
  // PAY-HI: × 요율 → 10원 미만 버림 → 보험료액 상·하한
  const healthIns = clamp(floorToUnit(times(T, rows.hi.rate), u), rows.hiBounds.min, rows.hiBounds.max);
  // PAY-LTC: 근로자 건강보험료 × 비율 → 10원 미만 버림(D23②)
  const longTermCare = floorToUnit(times(healthIns, rows.ltc.ratio), u);
  // PAY-EI: × 요율 → 10원 미만 버림
  const employmentIns = floorToUnit(times(T, rows.ei.rate), u);
  const insuranceTotal = add(add(nationalPension, healthIns), add(longTermCare, employmentIns));
  return { ok: true, payMonth: m.value, taxablePay: T, pensionBase, nationalPension, healthIns, longTermCare, employmentIns, insuranceTotal, minTaxable: rows.npBounds.min };
}

/**
 * 원시 세후 F(범위 판정 전). 입력 { payMonth, family, children, ratePercent, gross, taxFree } — 과세급여 = gross − taxFree(0 이상).
 * → { ok, gross, taxFree, taxablePay, …보험료, …세액(withholdingTax 결과), deductionTotal, net }
 */
export function rawTakeHome({ payMonth, family, children, ratePercent, gross, taxFree } = {}) {
  const g = checkAmount(gross, '세전 월급');
  if (!g.ok) return { ...g, field: 'gross' };
  const f = checkAmount(taxFree ?? 0, '비과세 금액');
  if (!f.ok) return { ...f, field: 'taxFree' };
  if (f.value > g.value) return { ok: false, reason: '비과세 금액이 세전 월급보다 큽니다', field: 'gross' };
  const taxablePay = sub(g.value, f.value);
  const ins = insuranceOf({ payMonth, taxablePay });
  if (!ins.ok) return ins;
  const tax = withholdingTax({ payMonth, family, children, ratePercent, taxablePay });
  if (!tax.ok) return tax;
  const deductionTotal = add(ins.insuranceTotal, add(tax.incomeTax, tax.localTax));
  return { ...ins, ...tax, ok: true, gross: g.value, taxFree: f.value, taxablePay, deductionTotal, net: sub(g.value, deductionTotal) };
}

/**
 * 세전 → 세후(화면 입구). 입력 { payMonth, family, children, ratePercent, gross, nonTax?: splitNonTax 입력 }.
 * 범위(PAY-INPUT): 세전 > 0 · 비과세 항목 합 ≤ 세전 · 비과세 < 세전 · 과세급여 ≥ 국민연금 기준소득월액 하한 · 세전 ≤ 1억 원 — 밖이면 { ok:false, outOfRange:true, reason }.
 * → rawTakeHome 결과 + { nonTax(항목별), warnings[], assumption }
 */
export function takeHome(input) {
  const { payMonth, family, children, ratePercent, gross, nonTax } = input ?? {};
  const g = checkAmount(gross, '세전 월급');
  if (!g.ok) return { ...g, field: 'gross' };
  const nt = splitNonTax(nonTax ?? {});
  if (!nt.ok) return { ...nt, field: `nonTax.${nt.field}` };
  if (nt.taxFree === null) return { ok: false, reason: NO_NONTAX_DATA, field: 'nonTax' };
  const out = (reason, field = 'gross') => ({ ok: false, outOfRange: true, reason, field });
  if (g.value <= 0) return out('세전 월급을 넣어 주세요(0원보다 커야 합니다)');
  if (g.value > PAYROLL_LIMITS.grossMax) return out(`세전 월급 ${commas(PAYROLL_LIMITS.grossMax)}원 이하만 계산합니다`);
  if (nt.total > g.value) return out('비과세 수당 합계가 세전 월급보다 큽니다 — 세전 월급에는 비과세 수당도 들어갑니다');
  if (nt.taxFree >= g.value) return out('비과세 금액이 세전 월급 이상이라 계산하지 않습니다');
  const r = rawTakeHome({ payMonth, family, children, ratePercent, gross: g.value, taxFree: nt.taxFree });
  if (!r.ok) return r;
  if (r.taxablePay < r.minTaxable) {
    return out(`과세급여(세전 − 비과세) ${commas(r.minTaxable)}원 미만은 계산하지 않습니다(국민연금 기준소득월액 하한 — 보험료 하한 때문에 공제가 급여에 비해 너무 커집니다)`);
  }
  return { ...r, nonTax: nt.items, warnings: nt.warnings, assumption: PAY_ASSUMPTION };
}
