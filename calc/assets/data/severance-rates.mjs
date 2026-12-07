// [층 data] 퇴직금 숫자 정본(구현계획서 v1 §4.1 «퇴직금(D11 노동부형)») — 법정 상수와 노동부 계산기 규칙. 계산은 core/severance.mjs.
// 데이터만 둔다(import·계산식·소수 리터럴 금지 — 비율은 정수 분자/분모). 해마다 바뀌는 값은 없다(법·판례가 바뀔 때만).

export const SEVERANCE_RULE = Object.freeze({
  // SEV-PAY: 퇴직금 = 적용 일급 × 30 × 근속일수 ÷ 365(분모 365 고정 · 원 단위 반올림) — 퇴직급여법 §8① · 노동부 계산기(D11)
  daysPerYearPay: 30,
  daysPerYear: 365,
  // SEV-BONUS: (최근 12개월 상여 + 전년도분 미사용 연차수당) × 3/12 — 고용노동부 예규·대법원 77다1321(D11)
  bonusShare: Object.freeze({ num: 3, den: 12 }),
  // SEV-ELIG: 계속근로 1년(12개월, 민법 기간 계산 D21①) · 4주 평균 주 15시간 이상(퇴직급여법 §4①)
  eligibleMonths: 12,
  eligibleWeeklyMinutes: 900,
  // SEV-WIN: 3개월 창(근로기준법 §2①6호 · 노동부 계산기 규칙 — 퇴직일 = 마지막 근무일 다음 날, 그 3개월 전 같은 날부터)
  windowMonths: 3,
  // SEV-ORD: 1일 소정근로시간 기본 8시간 · 상한 8시간(근로기준법 §50②) — 분 단위
  dailyMinutesDefault: 480,
  dailyMinutesMax: 480,
  // SEV-ORD(D24): 새 통상임금 법리(대법원 2024.12.19. 선고 2020다247190 전원합의체)는 선고일 이후 산정부터 — 이 날까지 퇴직이면 «종전 법리 기간» 비고
  legacyOrdinaryLastDate: '2024-12-18',
  source: '근로자퇴직급여 보장법 §4①·§8 · 근로기준법 §2①6호·②·시행령 §2·§6 · 고용노동부 퇴직금 계산기(retire_cal.js, G ②-보충 A) · 결정 D11·D21·D24·D28·D29',
  checkedAt: '2026-12-08',
});
