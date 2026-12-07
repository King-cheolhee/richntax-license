// [층 data] 비과세 숫자 정본 — 세금상 비과세 한도(NT-LIMIT·NT-PROD)와 최저임금 산입 기본값(NT-MW, D14 보수적).
// 데이터만 둔다(import·계산식·소수 리터럴 금지). 계산은 core/nontax.mjs.
// effectiveFrom = 이 줄이 확인된 적용 시작(이전 판은 확인하지 않았다 — 과거 귀속 계산에 쓰려면 그 판을 먼저 확인해 줄을 더한다).

export const NONTAX_LIMITS = Object.freeze({
  meal: Object.freeze({
    monthlyLimit: 200000, effectiveFrom: '2023-01-01', effectiveTo: null,
    source: '소득세법 §12 3호 러목(식사·음식물을 제공받지 않는 근로자의 식사대 월 20만 원 이하)', checkedAt: '2026-12-07',
  }),
  carAllowance: Object.freeze({
    monthlyLimit: 200000, effectiveFrom: '2026-01-01', effectiveTo: null,
    source: '소득세법 §12 3호 자목 · 시행령 §12 3호(본인 소유·본인 명의 임차 차량 · 직접 운전 · 업무 수행 · 실제 여비 대신 지급기준)', checkedAt: '2026-12-07',
  }),
  childcare: Object.freeze({
    monthlyLimitPerChild: 200000, effectiveFrom: '2026-01-01', effectiveTo: null,
    source: '소득세법 §12 3호 머목2)(6세 이하 자녀 1명당 월 20만 원 — 2026.1.1.부터 «자녀 1명당»)', checkedAt: '2026-12-07',
  }),
  production: Object.freeze({
    annualLimit: 2400000, monthlyFixedPayMax: 2600000, prevYearTotalPayMax: 37000000, effectiveFrom: '2026-01-01', effectiveTo: null,
    source: '소득세법 §12 3호 더목 · 시행령 §17①② · 부칙 <제36129호> 제3조(2026 지급분부터 월정액 260만 · 직전 총급여 3,700만)', checkedAt: '2026-12-07',
  }),
});

// 최저임금 산입 기본값(NT-MW · D14 · D15). true = 지급액 전체를 «현금 복리후생 묶음»으로 산입(연도별 미산입은 minwage 가 한 번만 뺀다).
export const NONTAX_MW_INCLUSION = Object.freeze({
  meal: true,
  mealAttendanceLinked: false,
  carAllowance: false,
  childcare: true,
  other: false,
  production: false,
  source: '결정 D14(보수적 기본값)·D15 · 최저임금법 §6④3호 · 시행규칙 §2①1호(연장·휴일·야간 가산 미산입)',
  checkedAt: '2026-12-07',
});
