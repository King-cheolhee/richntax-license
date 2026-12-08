// [층 data] 근로소득 간이세액 계산 상수(구현계획서 v1 §4.1 PAY-IT·PAY-LIT · v2 §2) — 표 적용 기간 · 1천만 원 초과 산식 · 자녀공제 · 비율 · 끝수.
// 데이터만 둔다(import·계산식·소수 리터럴 금지 — 비율은 정수 분자/분모). 본표 숫자는 변환기가 만든 data/wht-2026-03.mjs, 계산은 core/wht.mjs.
// 화면 기준 지급월(CURRENT_PAY_MONTH)은 이 한 곳에서 읽는다(결과 카드·페이지 문구 · 4.1 «기준월»). core 는 지급월을 입력으로 받는다(R12 자리).

export const CURRENT_PAY_MONTH = '2026-12';

export const WHT_PARAMS = Object.freeze({
  // 표 적용 지급월(양 끝 포함) — 2026.3.1. 이후 원천징수분(대통령령 제36129호 부칙 제1조제3호·제15조). 끝은 확인한 판본이 보증하는 2026-12(R12에서 늘림).
  fromMonth: '2026-03',
  toMonth: '2026-12',
  table: 'wht-2026-03',
  tenMillion: 10000000,
  // 10,000천 원 초과: 표 세액 = 10,000천 원 행 세액 + add + (월급여 − over) × share × rate · upTo 이하(마지막 null = 끝 없음) → 10원 미만 버림
  // (10원 버림 위치는 홈택스 간이세액 조회 120% 화면 값과 같게 — 비율을 곱하기 전, K9 §5)
  overTenMillion: Object.freeze([
    Object.freeze({ upTo: 14000000, over: 10000000, add: 25000, share: Object.freeze({ num: 98, den: 100 }), rate: Object.freeze({ num: 35, den: 100 }) }),
    Object.freeze({ upTo: 28000000, over: 14000000, add: 1397000, share: Object.freeze({ num: 98, den: 100 }), rate: Object.freeze({ num: 38, den: 100 }) }),
    Object.freeze({ upTo: 30000000, over: 28000000, add: 6610600, share: Object.freeze({ num: 98, den: 100 }), rate: Object.freeze({ num: 40, den: 100 }) }),
    Object.freeze({ upTo: 45000000, over: 30000000, add: 7394600, share: Object.freeze({ num: 100, den: 100 }), rate: Object.freeze({ num: 40, den: 100 }) }),
    Object.freeze({ upTo: 87000000, over: 45000000, add: 13394600, share: Object.freeze({ num: 100, den: 100 }), rate: Object.freeze({ num: 42, den: 100 }) }),
    Object.freeze({ upTo: null, over: 87000000, add: 31034600, share: Object.freeze({ num: 100, den: 100 }), rate: Object.freeze({ num: 45, den: 100 }) }),
  ]),
  // 8세 이상 20세 이하 자녀 공제: 1명 20,830 · 2명 45,830 · 3명 이상 45,830 + 2명 초과 1명당 33,330(별표 2 제3호) — 빼서 음수면 0
  childDeduction: Object.freeze({ one: 20830, two: 45830, perExtra: 33330 }),
  // 원천징수 비율(근로자가 고름): 간이세액의 80%·100%·120%(소득세법 시행령 §194①)
  ratePercents: Object.freeze([80, 100, 120]),
  taxUnit: 10,
  // 소액 부징수: 원천징수할 소득세가 1,000원 미만이면 떼지 않는다(소득세법 §86 1호 · 결정 D23① — 지방소득세도 0)
  smallTaxBelow: 1000,
  // 지방소득세(특별징수) = 원천징수 소득세 × 10% → 10원 미만 버림
  localTaxRate: Object.freeze({ num: 10, den: 100 }),
  source: '소득세법 시행령 §189①·[별표 2] 근로소득 간이세액표(<개정 2026. 2. 27.> · 표 말미 10,000천 원 초과 산식 · 제3호 자녀공제) · 시행령 §194① · 소득세법 §86 1호 · 지방세법 §103의13 · 국고금 관리법 §47 · 홈택스 간이세액 조회 대조(K9 §5)',
  checkedAt: '2026-12-08',
});

// 세후 계산 입력 범위(PAY-INPUT · 2차 P1-5): 세전 1억 원 이하 · 과세급여 하한은 그 지급월 국민연금 기준소득월액 하한(insurance-rates.mjs)
export const PAYROLL_LIMITS = Object.freeze({
  grossMax: 100000000,
  source: '구현계획서 v1 §4.1 PAY-INPUT(지원 범위 — 세전 1억 원 이하, 과세급여 ≥ 국민연금 기준소득월액 하한)',
  checkedAt: '2026-12-08',
});
