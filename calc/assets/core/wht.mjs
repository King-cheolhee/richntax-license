// [층 core] 근로소득 간이세액(구현계획서 v1 §4.1 PAY-IT · PAY-IT-LOW · PAY-LIT · v2 §2 D27) — «월급여 구간 행 × 가족 수 열» 조회 + 1천만 원 초과 산식
// · 자녀공제(음수면 0) · 80/100/120% · 10원 미만 버림 · 소액 부징수(1,000원 미만 → 0, D23①) · 지방소득세 10%.
// 진입 함수: withholdingTax · childDeduction(규칙 정본 data/rules.mjs). 표 세액이 0인 두 경로(770천 원 미만 · 표의 «-» 행)는 경로 표지로 구별한다(P-16).
import { WHT_2026_03 as TABLE } from '../data/wht-2026-03.mjs';
import { WHT_PARAMS as P } from '../data/wht-params.mjs';
import { add, sub, mul, floorDiv, floorToUnit } from './money.mjs';
import { checkAmount, checkFamily, checkInt } from './limits.mjs';
import { checkPayMonth } from './pay-month.mjs';

export const CHILDREN_MAX = 10;
export const PATH = Object.freeze({ below: '표밖_770미만', row: '표행', ten: '단일행', over: '초과산식' });
const THOUSAND = 1000;

/** 과세급여(원) → 표 세액(가족 수 열) · 경로 표지 · 행 경계(천 원). 행은 «이상 ~ 미만» · 10,000천 원은 단일 행 · 넘으면 산식. */
function tableTax(taxable, family) {
  const rows = TABLE.rows;
  if (taxable < mul(rows[0][0], THOUSAND)) return { tableTax: 0, path: PATH.below };
  if (taxable < P.tenMillion) {
    let lo = 0;
    let hi = rows.length - 1;
    while (lo < hi) {                                   // taxable 이 들어가는 마지막 행(행 하한 ≤ taxable)
      const mid = floorDiv(lo + hi + 1, 2);
      if (mul(rows[mid][0], THOUSAND) <= taxable) lo = mid; else hi = mid - 1;
    }
    const r = rows[lo];
    if (taxable >= mul(r[1], THOUSAND)) throw new RangeError(`간이세액표 행 사이 빈틈: ${taxable}`);   // 데이터 결함(짝 시험이 막는다)
    return { tableTax: r[1 + family], path: PATH.row, rowLowerThousand: r[0], rowUpperThousand: r[1] };
  }
  const base = TABLE.tenMillion[family - 1];
  if (taxable === P.tenMillion) return { tableTax: base, path: PATH.ten, rowLowerThousand: floorDiv(P.tenMillion, THOUSAND) };
  const b = P.overTenMillion.find((x) => x.upTo === null || taxable <= x.upTo);
  const extra = floorDiv(mul(mul(sub(taxable, b.over), b.share.num), b.rate.num), mul(b.share.den, b.rate.den));
  return { tableTax: floorToUnit(add(add(base, b.add), extra), P.taxUnit), path: PATH.over };
}

/** 8세 이상 20세 이하 자녀 수 → 자녀공제액(별표 2 제3호). → { ok, children, childDeduction } */
export function childDeduction(children) {
  const c = checkInt(children ?? 0, 0, CHILDREN_MAX, '8~20세 자녀 수');
  if (!c.ok) return { ...c, field: 'children' };
  const n = c.value;
  const d = P.childDeduction;
  const amount = n === 0 ? 0 : n === 1 ? d.one : add(d.two, mul(n - 2, d.perExtra));
  return { ok: true, children: n, childDeduction: amount };
}

/**
 * 원천징수 소득세·지방소득세. 입력: { payMonth, family(1~11), children(0~, 가족 수 − 1 이하), ratePercent(80|100|120), taxablePay(과세급여 원) }
 * → { ok, path, rowLowerThousand?, rowUpperThousand?, tableTax, childDeduction, afterChild, ratePercent, computedTax, smallTaxExempt, incomeTax, localTax }
 *   incomeTax·localTax = 실제로 떼는 금액(소액 부징수면 0) · computedTax = 부징수 판정 전 금액.
 */
export function withholdingTax(input) {
  const { payMonth, family, children, ratePercent, taxablePay } = input ?? {};
  const m = checkPayMonth(payMonth);
  if (!m.ok) return m;
  if (m.value < P.fromMonth || m.value > P.toMonth) {
    return { ok: false, reason: `간이세액표는 지급월 ${P.fromMonth}~${P.toMonth}만 계산합니다`, field: 'payMonth' };
  }
  const f = checkFamily(family);
  if (!f.ok) return { ...f, field: 'family' };
  const ch = childDeduction(children);
  if (!ch.ok) return ch;
  if (ch.children > f.value - 1) return { ok: false, reason: '8~20세 자녀는 공제대상 가족 수(본인 포함)에 들어 있어야 합니다 — 가족 수를 늘려 주세요', field: 'children' };
  if (!P.ratePercents.includes(ratePercent)) return { ok: false, reason: '원천징수 비율은 80%·100%·120% 가운데 고릅니다', field: 'ratePercent' };
  const t = checkAmount(taxablePay, '과세급여');
  if (!t.ok) return { ...t, field: 'taxablePay' };

  const row = tableTax(t.value, f.value);
  const afterChild = Math.max(0, sub(row.tableTax, ch.childDeduction));
  const computedTax = floorToUnit(floorDiv(mul(afterChild, ratePercent), 100), P.taxUnit);
  const smallTaxExempt = computedTax > 0 && computedTax < P.smallTaxBelow;
  const incomeTax = smallTaxExempt ? 0 : computedTax;
  const localTax = floorToUnit(floorDiv(mul(incomeTax, P.localTaxRate.num), P.localTaxRate.den), P.taxUnit);
  return { ok: true, ...row, childDeduction: ch.childDeduction, afterChild, ratePercent, computedTax, smallTaxExempt, incomeTax, localTax };
}
