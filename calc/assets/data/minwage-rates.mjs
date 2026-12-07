// [층 data] 최저임금 숫자 정본 — 연도별 시간급·고시 번호·산입범위 미산입 비율(2019~2027) + 월 기준시간 규칙 상수.
// 데이터만 둔다(import·계산식·소수 리터럴 금지 — 비율은 정수 분자/분모). 계산은 core/minwage.mjs.
// 해마다 8월 초 다음 해 고시가 나오면 이 표에 한 줄 더한다(구현계획서 v1 §6.2). 옛 줄은 지우지 않는다(과거 연도 판정에 필요).

// 미산입 비율 근거: 최저임금법 §6④2·3호(본문 25%·7%) + 부칙 <법률 제15666호, 2018.6.12.> 제2조(연도별 비율, 2024년부터 0).
const RATIO_SOURCE = '최저임금법 §6④2·3호 · 부칙 <제15666호, 2018.6.12.> 제2조';

export const MINWAGE_RATES = Object.freeze([
  Object.freeze({ year: 2019, hourlyWage: 8350, notice: '최저임금 고시 제2018-63호', effectiveFrom: '2019-01-01', effectiveTo: '2019-12-31',
    bonusExcl: Object.freeze({ num: 25, den: 100 }), welfareExcl: Object.freeze({ num: 7, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2020, hourlyWage: 8590, notice: '최저임금 고시 제2019-43호', effectiveFrom: '2020-01-01', effectiveTo: '2020-12-31',
    bonusExcl: Object.freeze({ num: 20, den: 100 }), welfareExcl: Object.freeze({ num: 5, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2021, hourlyWage: 8720, notice: '최저임금 고시 제2020-110호', effectiveFrom: '2021-01-01', effectiveTo: '2021-12-31',
    bonusExcl: Object.freeze({ num: 15, den: 100 }), welfareExcl: Object.freeze({ num: 3, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2022, hourlyWage: 9160, notice: '최저임금 고시 제2021-68호', effectiveFrom: '2022-01-01', effectiveTo: '2022-12-31',
    bonusExcl: Object.freeze({ num: 10, den: 100 }), welfareExcl: Object.freeze({ num: 2, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2023, hourlyWage: 9620, notice: '최저임금 고시 제2022-67호', effectiveFrom: '2023-01-01', effectiveTo: '2023-12-31',
    bonusExcl: Object.freeze({ num: 5, den: 100 }), welfareExcl: Object.freeze({ num: 1, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2024, hourlyWage: 9860, notice: '최저임금 고시 제2023-43호', effectiveFrom: '2024-01-01', effectiveTo: '2024-12-31',
    bonusExcl: Object.freeze({ num: 0, den: 100 }), welfareExcl: Object.freeze({ num: 0, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2025, hourlyWage: 10030, notice: '최저임금 고시 제2024-50호', effectiveFrom: '2025-01-01', effectiveTo: '2025-12-31',
    bonusExcl: Object.freeze({ num: 0, den: 100 }), welfareExcl: Object.freeze({ num: 0, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2026, hourlyWage: 10320, notice: '최저임금 고시 제2025-47호', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31',
    bonusExcl: Object.freeze({ num: 0, den: 100 }), welfareExcl: Object.freeze({ num: 0, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
  Object.freeze({ year: 2027, hourlyWage: 10700, notice: '최저임금 고시 제2026-60호', effectiveFrom: '2027-01-01', effectiveTo: '2027-12-31',
    bonusExcl: Object.freeze({ num: 0, den: 100 }), welfareExcl: Object.freeze({ num: 0, den: 100 }), source: RATIO_SOURCE, checkedAt: '2026-12-07' }),
]);

// 월 기준시간(D22): (주 소정 + 주휴) × 365 ÷ 84 를 노동부 모의계산기 JS 식 그대로 소수 둘째 자리(toFixed(2))로.
// 365/84 = 1년 평균 주의 수(365/7) ÷ 12(시행령 §5①3호). 주휴 = 주 소정 15시간 이상이면 min(주 소정, 40시간) ÷ 5.
export const MONTHLY_HOURS_RULE = Object.freeze({
  weeksPerMonth: Object.freeze({ num: 365, den: 84 }),
  holidayMinWeeklyMinutes: 900,
  holidayCapWeeklyMinutes: 2400,
  holidayDivisor: 5,
  maxWeeklyMinutes: 2400,
  source: '최저임금법 시행령 §5①3호 · 근로기준법 §18③·§55① · 고용노동부 최저임금 모의계산기 wageResultNew(K9 §2) · 결정 D22',
  checkedAt: '2026-12-07',
});

// 고시 월 환산액(참고 금액 · MW-NOTICE) = 시간급 × 209시간(주 40시간 + 주휴 8시간 기준, 고시 문구).
export const NOTIFIED_MONTHLY_HOURS = Object.freeze({
  hours: 209,
  weeklyMinutes: 2400,
  source: '최저임금 고시(월 환산액 = 시간급 × 209시간, 주 소정근로 40시간 · 유급 주휴 8시간 포함)',
  checkedAt: '2026-12-07',
});
