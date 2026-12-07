// [층 ui] 최저임금 결과 카드의 글 조각(순수 함수 — DOM 없음 · 짝 시험 tests/site/ui-rules.test.mjs). 카드 그리기는 minwage-ui.mjs.
import { frac, fracSub, floorDiv, ceilDiv } from '../core/money.mjs';

/** 분수 원 → 정수 원(원 미만 버림) — 결과 카드의 지급·산입 성격 금액(D31). */
export const floorWon = (f) => floorDiv(f.n, f.d);

/**
 * 결과 카드 원 단위 표시(D31): 월 최저임금(기준액) 올림(= «최소 월급» minPay) · 산입액 버림 · 차액 = 두 표시값의 차.
 * 판정(met)은 core 의 정확한 분수 비교 그대로 받는다 — 충족인데 표시 차액이 음수(원 미만 차이)면 0원.
 * 미달이면 버림(산입) < 올림(기준)이라 차액은 늘 −1원 이하다.
 * → { minWage, included, diff } (정수 원)
 */
export function wonDisplay(includedAmount, monthlyMinWage, met) {
  const minWage = ceilDiv(monthlyMinWage.n, monthlyMinWage.d);
  const included = floorWon(includedAmount);
  const diff = included - minWage;
  return { minWage, included, diff: met && diff < 0 ? 0 : diff };
}

/**
 * 2019~2023 미산입 줄(미산입 비율이 0 보다 큰 해만): 실제 미산입액(지급액 − 산입액)과 미산입 기준액(월 최저임금 × 비율)을 이름을 나눠 보여 준다.
 * r = core checkMinWage 결과 · bonusPaid = 매월 정기상여(월, 정수 원) · pct = { bonus, welfare } 비율 글('25%').
 * → [[이름, 분수 원], …]
 */
export function excludedRows(r, bonusPaid, pct) {
  const rows = [];
  if (r.bonusExcluded.n > 0) {
    rows.push(['정기상여 실제 미산입액', fracSub(frac(bonusPaid), r.bonusIncluded)]);
    rows.push([`정기상여 미산입 기준액(월 최저임금 × ${pct.bonus})`, r.bonusExcluded]);
  }
  if (r.welfareExcluded.n > 0) {
    rows.push(['현금 복리후생 실제 미산입액', fracSub(frac(r.welfareBundle), r.welfareIncluded)]);
    rows.push([`현금 복리후생 미산입 기준액(월 최저임금 × ${pct.welfare})`, r.welfareExcluded]);
  }
  return rows;
}

/** 세금 비과세 한도를 확인하지 않은 연도(core nonTax.taxFree === null)에 «세금 비과세» 줄 대신 보이는 한 줄. */
export const taxFreeUncheckedText = (year) => `${year}년 세금 비과세 한도는 이 계산기에서 확인하지 않았습니다(최저임금 판정에는 영향 없음)`;

/** 예산 → 근로시간 결과 줄 이름: 연 기준이면 «(월 환산)»을 붙인다(결과 금액은 늘 월 금액). */
export const perMonthLabel = (label, period) => (period === 'year' ? `${label}(월 환산)` : label);
