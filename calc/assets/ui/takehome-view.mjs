// [층 ui] 세후 월급 결과 카드의 글 조각·입력 묶기(순수 함수 — DOM 없음 · 짝 시험 tests/site/takehome-view.test.mjs). 카드 그리기는 takehome-ui.mjs.
// 계산은 하지 않는다(core payroll·net-to-gross 결과를 글로 바꿀 뿐). 비과세 칸 값 → core splitNonTax 입력 묶음도 여기서 만든다.
import { commas, wonText } from './common-ui.mjs';
import { PATH } from '../core/wht.mjs';
import { WHT_PARAMS } from '../data/wht-params.mjs';

/** 'YYYY-MM' → 'YYYY년 M월'. */
export function monthText(ym) {
  const [y, m] = String(ym).split('-').map(Number);
  return y && m ? `${y}년 ${m}월` : '';
}

/**
 * 기준 지급월이 지났을 때의 갱신 경고(구현계획서 v1 §6.1 · S3 리뷰 C5). today = 방문자 기기의 오늘 { year, month } — 시계는 화면(ui)이 읽어 넘긴다(core 는 시계를 읽지 않는다).
 * 기기 월이 기준 지급월보다 늦으면 경고 글 · 같거나 이르면(또는 값이 이상하면) null.
 */
export function staleRateNotice(payMonth, today) {
  const [y, m] = String(payMonth).split('-').map(Number);
  if (!y || !m || !Number.isInteger(today?.year) || !Number.isInteger(today?.month)) return null;
  if (today.year * 12 + today.month <= y * 12 + m) return null;
  return `이 계산기는 ${monthText(payMonth)} 지급분 요율 기준입니다 — 최신 요율 반영 전이라 지금 받는 월급의 공제액과 다를 수 있습니다.`;
}

/**
 * 화면 칸 값(문자열·체크 여부) → core splitNonTax 입력. 빈 금액 칸은 '0'(선택 칸) · 6세 이하 자녀 수 빈칸은 0명.
 * 6세 이하 자녀 수는 고치지 않고 그대로 넘긴다 — 범위·정수 검사는 core splitNonTax(limits.checkInt 0~10)가 하고, 밖이면 그 칸 오류(S3 리뷰 C1: '-1' → '1' 로 바뀌어 계산되던 것).
 * 생산직은 «고급»을 켰을 때만 넣는다(끈 상태의 남은 값이 계산에 들어가지 않게).
 */
export function nonTaxInput(v) {
  const amt = (s) => String(s ?? '').replace(/,/g, '').trim() || '0';
  const kids = String(v.childrenUnder6 ?? '').trim() || '0';
  const out = {
    meal: amt(v.meal), mealInKind: v.mealInKind === true,
    childcare: amt(v.childcare), childrenUnder6: kids,
    carAllowance: amt(v.carAllowance),
    carChecks: {
      ownOrLeasedInOwnName: v.carOwn === true, drivesSelf: v.carSelf === true,
      businessUse: v.carBiz === true, companyStandardInsteadOfActualCost: v.carStd === true,
    },
    other: amt(v.other), otherQualified: v.otherQualified === true,
  };
  if (v.advanced === true) out.production = { qualified: v.prodQualified === true, amount: amt(v.prodAmount), ytdTaxFree: amt(v.prodYtd) };
  return out;
}

/** 공제 내역 줄 [이름, 금액] — b = core rawTakeHome 결과(takeHome · grossForNet.breakdown 같은 모양). */
export function deductionRows(b) {
  return [
    ['국민연금', b.nationalPension], ['건강보험', b.healthIns], ['장기요양보험', b.longTermCare], ['고용보험', b.employmentIns],
    ['소득세', b.incomeTax], ['지방소득세', b.localTax],
  ];
}

const NONTAX_NAMES = Object.freeze({ meal: '식대', carAllowance: '자가운전보조금', childcare: '보육수당', other: '기타 비과세', production: '생산직 연장·야간·휴일근로수당' });

/** 비과세 항목 줄 [이름, '200,000원 중 비과세 200,000원'] — 넣은 금액이 있는 항목만. items = core takeHome 결과의 nonTax. */
export function nonTaxRows(items) {
  return Object.entries(NONTAX_NAMES)
    .filter(([k]) => items?.[k]?.amount > 0)
    .map(([k, name]) => [name, `${wonText(items[k].amount)} 중 비과세 ${wonText(items[k].taxFree)}`]);
}

/** 간이세액표에서 표 세액을 찾은 자리(경로 표지 PATH 별). */
export function taxRowText(t, family) {
  const col = `공제대상가족 ${family}명`;
  if (t.path === PATH.below) return `과세급여가 간이세액표 첫 행보다 작음 → 표 세액 0원`;
  if (t.path === PATH.row) return `간이세액표 ${commas(t.rowLowerThousand)}천 원 이상 ~ ${commas(t.rowUpperThousand)}천 원 미만 행 · ${col} → 표 세액 ${wonText(t.tableTax)}`;
  if (t.path === PATH.ten) return `간이세액표 ${commas(t.rowLowerThousand)}천 원 행 · ${col} → 표 세액 ${wonText(t.tableTax)}`;
  return `월급여 1천만 원 초과 산식(별표 2) · ${col} → 표 세액 ${wonText(t.tableTax)}`;
}

/** 계산 과정 줄. b = core rawTakeHome 결과 · family = 공제대상 가족 수. */
export function takeHomeSteps(b, family) {
  const lines = [
    `과세급여 = 세전 ${wonText(b.gross)} − 비과세 ${wonText(b.taxFree)} = ${wonText(b.taxablePay)}`,
    `국민연금: 기준소득월액 ${wonText(b.pensionBase)}(천 원 미만 버림 · 상·하한 적용) × 요율 → 10원 미만 버림 ${wonText(b.nationalPension)}`,
    `건강보험: 과세급여 × 요율 → 10원 미만 버림(보험료 상·하한 적용) ${wonText(b.healthIns)}`,
    `장기요양보험: 건강보험료 × 비율 → 10원 미만 버림 ${wonText(b.longTermCare)}`,
    `고용보험: 과세급여 × 요율 → 10원 미만 버림 ${wonText(b.employmentIns)}`,
    taxRowText(b, family),
  ];
  if (b.childDeduction > 0) lines.push(`8~20세 자녀공제 ${wonText(b.childDeduction)} 빼기(음수면 0) → ${wonText(b.afterChild)}`);
  lines.push(`원천징수 비율 ${b.ratePercent}% 적용 → 10원 미만 버림 ${wonText(b.computedTax)}`);
  if (b.smallTaxExempt) lines.push(`소액 부징수: ${wonText(b.computedTax)} < ${wonText(WHT_PARAMS.smallTaxBelow)} → 소득세 0원(소득세법 제86조)`);
  lines.push(`소득세 ${wonText(b.incomeTax)} · 지방소득세 = 소득세 × 10% → 10원 미만 버림 ${wonText(b.localTax)}`);
  lines.push(`실수령액 = 세전 ${wonText(b.gross)} − 공제 합계 ${wonText(b.deductionTotal)} = ${wonText(b.net)}`);
  return lines;
}

/** 역산 결과 첫 줄(계산 과정 맨 위). r = core grossForNet 성공 결과. */
export function searchStepText(r) {
  return `실수령액이 목표 이상이 되는 가장 작은 세전 월급(1원 단위)을 찾았습니다 — 세전 ${wonText(r.gross)}의 실수령액 ${wonText(r.net)}(계산 ${commas(r.evaluations)}회)`;
}

/** 달성 불가 안내 — m = core maxNetInRange 결과(ok 아니면 최대값 없이). */
export function unreachableText(m) {
  return m?.ok
    ? `이 조건(지원 범위 세전 ${wonText(m.gMax)} 이하)으로 받을 수 있는 실수령액은 최대 ${wonText(m.maxNet)}입니다.`
    : '이 조건으로는 지원 범위 안에서 목표 실수령액에 닿지 않습니다.';
}
