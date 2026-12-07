// [층 data] 규칙 정본(구현계획서 v1 §5) — 규칙 ID → 근거 조문 · 확인일 · 사례 ID(tests/cases/*.json) · 진입 함수('<core 파일>:<함수>').
// 그 단계까지 구현한 규칙만 등록한다(S1 = 최저임금 MW-* · 비과세 NT-*). 퇴직금(SEV·RTX)은 S2, 세후(PAY·N2G)는 S3.
// 연결 검사(tests/calc/cases.test.mjs): 등록한 규칙마다 진입 함수가 실재하고 사례가 1개 이상 · 진입 함수 파일의 export 는 모두 어느 규칙에 등록.

export const RULES = Object.freeze({
  'MW-WEEKLY': Object.freeze({
    basis: '근로기준법 §18③·§55① · 주휴시간 = 주 소정 15시간 이상이면 min(주 소정, 40) ÷ 5(고용노동부 최저임금 모의계산기, K9 §2)',
    checkedAt: '2026-12-07', entry: 'minwage.mjs:minWageBasis',
    cases: Object.freeze(['MW-1', 'MW-3a', 'MW-3b', 'MW-5a', 'MW-5b', 'MW-12', 'MW-15a', 'MW-15c', 'MW-15e', 'MW-16']),
  }),
  'MW-HOURS': Object.freeze({
    basis: '최저임금법 시행령 §5①3호 · 고용노동부 최저임금 모의계산기 산식 ((주 소정 + 주휴) × 365 / 84).toFixed(2) · 결정 D22',
    checkedAt: '2026-12-07', entry: 'minwage.mjs:minWageBasis',
    cases: Object.freeze(['MW-1', 'MW-2', 'MW-3a', 'MW-3b', 'MW-5a', 'MW-5b', 'MW-12', 'MW-14b', 'MW-15a', 'MW-15c', 'MW-15e', 'MW-16']),
  }),
  'MW-PAY': Object.freeze({
    basis: '최소 지급액 = 시간급 × 월 기준시간 → 원 단위 올림(결정 D22 · 노동부 모의계산기 문턱과 같음, K9 §2)',
    checkedAt: '2026-12-07', entry: 'minwage.mjs:minWageBasis',
    cases: Object.freeze(['MW-1', 'MW-2', 'MW-3a', 'MW-3b', 'MW-5a', 'MW-5b', 'MW-14b', 'MW-15a', 'MW-15c', 'MW-15e', 'MW-16']),
  }),
  'MW-NOTICE': Object.freeze({
    basis: '최저임금 고시(월 환산액 = 시간급 × 209시간) — 참고 금액으로만 표시 · 충족인데 그보다 적으면 안내(결정 D22)',
    checkedAt: '2026-12-07', entry: 'minwage.mjs:notifiedMonthly',
    cases: Object.freeze(['MW-4-2019', 'MW-4-2020', 'MW-4-2021', 'MW-4-2022', 'MW-4-2023', 'MW-4-2024', 'MW-4-2025', 'MW-4-2026', 'MW-4-2027',
      'MW-5a', 'MW-5b', 'MW-5c']),
  }),
  'MW-CHECK': Object.freeze({
    basis: '최저임금법 §6④·§5의2 · 시행령 §5의2(본인 월 기준시간) · 부칙 <제15666호> 제2조(연도별 미산입 비율) · 결정 D16·D22',
    checkedAt: '2026-12-07', entry: 'minwage.mjs:checkMinWage',
    cases: Object.freeze(['MW-3a', 'MW-3b', 'MW-5a', 'MW-5b', 'MW-5c', 'MW-6', 'MW-7', 'MW-8', 'MW-9-2020', 'MW-9-2021', 'MW-9-2022',
      'MW-10', 'MW-11', 'MW-12', 'MW-15a', 'MW-15b', 'MW-15c', 'MW-15d', 'MW-15e', 'MW-15f']),
  }),
  'MW-BUDGET': Object.freeze({
    basis: '역산 A — MW-PAY(같은 월 기준시간 규칙, D22)로 «최소 지급액 ≤ 예산»인 가장 긴 주 소정시간(30분·1분 단위, 주 40시간 상한)',
    checkedAt: '2026-12-07', entry: 'minwage-budget.mjs:budgetWeeklyHours',
    cases: Object.freeze(['MW-1', 'MW-2', 'MW-13a', 'MW-13b', 'MW-14a', 'MW-14b']),
  }),
  'NT-LIMIT': Object.freeze({
    basis: '소득세법 §12 3호 러목(식대)·자목(자가운전보조금, 시행령 §12 3호)·머목2)(보육, 자녀 1명당) · 기타는 요건 확인 체크가 있을 때만',
    checkedAt: '2026-12-07', entry: 'nontax.mjs:splitNonTax',
    cases: Object.freeze(['NT-1', 'NT-2', 'NT-2b', 'NT-3a', 'NT-3b', 'NT-8a', 'NT-8b']),
  }),
  'NT-MW': Object.freeze({
    basis: '최저임금 산입 기본값(결정 D14 보수적): 식대·보육 = 지급액 전체 산입 · 자가운전보조금·출근일수 연동 식대·기타 = 미산입',
    checkedAt: '2026-12-07', entry: 'nontax.mjs:splitNonTax',
    cases: Object.freeze(['NT-1', 'NT-2', 'NT-2b', 'NT-3a', 'NT-3b', 'NT-6', 'NT-8a', 'NT-8b', 'MW-10', 'MW-11']),
  }),
  'NT-ANNUAL': Object.freeze({
    basis: '연 총액 → 월 = 연 총액 ÷ 12, 원 미만 버림(결정 D14)',
    checkedAt: '2026-12-07', entry: 'nontax.mjs:annualToMonthly',
    cases: Object.freeze(['NT-4']),
  }),
  'NT-MEAL': Object.freeze({
    basis: '소득세법 §12 3호 러목 — 식사를 현물로 제공받으면 현금 식대는 비과세 아님(전액 과세 + 경고)',
    checkedAt: '2026-12-07', entry: 'nontax.mjs:splitNonTax',
    cases: Object.freeze(['NT-5']),
  }),
  'NT-PROD': Object.freeze({
    basis: '소득세법 §12 3호 더목 · 시행령 §17①② — 생산직 등 연장·야간·휴일근로수당 연 240만 원(요건 체크 1개 · 결정 D15), 최저임금 미산입',
    checkedAt: '2026-12-07', entry: 'nontax.mjs:splitNonTax',
    cases: Object.freeze(['NT-7a', 'NT-7b', 'NT-7c']),
  }),
});
