// [층 data] 4대보험 근로자 몫 숫자 정본(구현계획서 v1 §4.1 «세후 월급» PAY-NP·PAY-HI·PAY-LTC·PAY-EI) — 요율·상하한 · 적용 시작월~종료월.
// 데이터만 둔다(import·계산식·소수 리터럴 금지 — 요율은 정수 분자/분모). 계산은 core/payroll.mjs.
// 줄 = 지급월(= 부과월로 가정, PAY-ASSUME) 'YYYY-MM' 범위 하나(fromMonth~toMonth 양 끝 포함). 항목마다 줄 사이 빈 달·겹침이 없어야 한다(짝 시험).
// 확인한 판본이 보증하는 끝까지만 적는다 — 해마다 갱신(R12) 때 새 줄을 더하고 옛 줄은 지우지 않는다. 지급월이 줄 밖이면 계산하지 않는다.

export const INSURANCE_RATES = Object.freeze({
  // 국민연금 = (과세급여 천 원 미만 버림 → 기준소득월액 상·하한) × 요율 → 10원 미만 버림
  nationalPension: Object.freeze({
    baseUnit: 1000,
    rates: Object.freeze([
      Object.freeze({
        fromMonth: '2026-01', toMonth: '2026-12', rate: Object.freeze({ num: 475, den: 10000 }),
        source: '국민연금법 §88③ · 부칙 <제20903호, 2025.4.2.> 제4조①1호(2026년 근로자 몫 1만분의 475) · 기준소득월액 천 원 미만 버림 시행령 §5①', checkedAt: '2026-12-07',
      }),
    ]),
    bounds: Object.freeze([
      Object.freeze({
        fromMonth: '2025-07', toMonth: '2026-06', min: 400000, max: 6370000,
        source: '보건복지부 고시 제2025-24호(기준소득월액 상·하한 2025.7.~2026.6.)', checkedAt: '2026-12-07',
      }),
      Object.freeze({
        fromMonth: '2026-07', toMonth: '2027-06', min: 410000, max: 6590000,
        source: '보건복지부 고시 제2026-31호(기준소득월액 상·하한 2026.7.~2027.6.)', checkedAt: '2026-12-07',
      }),
    ]),
  }),
  // 건강보험 근로자 몫 = 과세급여 × 요율 → 10원 미만 버림 → 보험료액 상·하한(보수월액으로 자르지 않음, R0 K3)
  healthInsurance: Object.freeze({
    rates: Object.freeze([
      Object.freeze({
        fromMonth: '2026-01', toMonth: '2026-12', rate: Object.freeze({ num: 3595, den: 100000 }),
        source: '국민건강보험법 시행령 §44①(보험료율 1만분의 719) · 법 §76①(근로자·사용자 100분의 50씩)', checkedAt: '2026-12-07',
      }),
    ]),
    premiumBounds: Object.freeze([
      Object.freeze({
        fromMonth: '2026-01', toMonth: '2026-12', min: 10080, max: 4591740,
        source: '보건복지부 고시 제2025-222호(직장 보수월액보험료 상·하한 20,160~9,183,480원의 근로자 몫, 2026년 1월분부터)', checkedAt: '2026-12-07',
      }),
    ]),
  }),
  // 장기요양 = 근로자 건강보험료 × 비율 → 10원 미만 버림(D23②) · 비율 = 장기요양보험료율 ÷ 건강보험료율
  longTermCare: Object.freeze({
    ratios: Object.freeze([
      Object.freeze({
        fromMonth: '2026-01', toMonth: '2026-10', ratio: Object.freeze({ num: 9448, den: 71900 }),
        source: '노인장기요양보험법 시행령 §4(100만분의 9,448) ÷ 건강보험료율 1만분의 719 — 종전 §9①(반올림 규정 없음, 비율 그대로)', checkedAt: '2026-12-07',
      }),
      Object.freeze({
        fromMonth: '2026-11', toMonth: '2026-12', ratio: Object.freeze({ num: 1314, den: 10000 }),
        source: '노인장기요양보험법 §9①(2026.5.26. 개정 «소수점 이하 다섯째 자리 반올림» · 부칙 <제21690호> 제3조 — 2026년 11월분부터) · 결정 D23②', checkedAt: '2026-12-07',
      }),
    ]),
  }),
  // 고용보험(실업급여) 근로자 몫 = 과세급여 × 요율 → 10원 미만 버림
  employmentInsurance: Object.freeze({
    rates: Object.freeze([
      Object.freeze({
        fromMonth: '2026-01', toMonth: '2026-12', rate: Object.freeze({ num: 9, den: 1000 }),
        source: '고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률 시행령 §12①2호(실업급여 보험료율 1천분의 18) · 법 §13②(근로자 = 실업급여 보험료율의 2분의 1)', checkedAt: '2026-12-07',
      }),
    ]),
  }),
  unit: 10,
  unitSource: '국민연금법 §117 · 국민건강보험법 §107 → 국고금 관리법 §47①(10원 미만 버림) · 장기요양·고용보험도 10원 미만 버림(결정 D04 — 실무 확인)',
});
