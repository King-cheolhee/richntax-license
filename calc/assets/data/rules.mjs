// [층 data] 규칙 정본(구현계획서 v1 §5) — 규칙 ID → 근거 조문 · 확인일 · 사례 ID(tests/cases/*.json) · 진입 함수('<core 파일>:<함수>').
// 그 단계까지 구현한 규칙만 등록한다(S1 = 최저임금 MW-* · 비과세 NT-* · S2 = 퇴직금 SEV-* · 퇴직소득세 RTX-*). 세후(PAY·N2G)는 S3.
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
  // ---------------------------------------------------------------- 퇴직금(S2 · D11 노동부형)
  'SEV-SCOPE': Object.freeze({
    basis: '근로기준법 시행령 §2① 1~8호(평균임금 산정 제외기간) — 최근 3개월 안에 있으면 계산하지 않고 안내만',
    checkedAt: '2026-12-08', entry: 'severance.mjs:calcSeverance',
    cases: Object.freeze(['S-SCOPE']),
  }),
  'SEV-DAYS': Object.freeze({
    basis: '근속일수 = 마지막 근무일 − 기산일 + 1(양 끝 포함 · 위하고·노동부 계산기와 같음) · 기산일 = 입사일(중간정산이 있으면 정산시점 다음 날)',
    checkedAt: '2026-12-08', entry: 'severance.mjs:severancePeriod',
    cases: Object.freeze(['S-T1', 'S-MOEL', 'S-MOEL2', 'S-HONG', 'S-ELIG-1', 'S-ELIG-2', 'S-ELIG-3', 'S-ELIG-4', 'S-ORD', 'S-MID-2']),
  }),
  'SEV-ELIG': Object.freeze({
    basis: '근로자퇴직급여 보장법 §4①(계속근로 1년 · 4주 평균 주 15시간) · 1년 판정은 민법 §157·§160②③(결정 D21①) · 중간정산 뒤 1년 미만이어도 입사일부터 1년 이상이면 지급(D28①)',
    checkedAt: '2026-12-08', entry: 'severance.mjs:severancePeriod',
    cases: Object.freeze(['S-ELIG-1', 'S-ELIG-2', 'S-ELIG-3', 'S-ELIG-4', 'S-ELIG2', 'S-MID-2']),
  }),
  'SEV-WIN': Object.freeze({
    basis: '근로기준법 §2①6호(퇴직 전 3개월) · 고용노동부 퇴직금 계산기 규칙(퇴직일 = 마지막 근무일 다음 날 · 3개월 전 같은 날, 없으면 그 달 말일 · 2월이면 3월 1일)',
    checkedAt: '2026-12-08', entry: 'severance.mjs:severancePeriod',
    cases: Object.freeze(['S-T1', 'S-MOEL', 'S-MOEL2', 'S-HONG', 'S-ORD', 'S-ORD2-3', 'S-MID-2',
      'S-WIN-1', 'S-WIN-2', 'S-WIN-3', 'S-WIN-4', 'S-WIN-5', 'S-WIN-6', 'S-WIN-7', 'S-WIN-8', 'S-WIN-9']),
  }),
  'SEV-BONUS': Object.freeze({
    basis: '(최근 12개월 상여 + 전년도분 미사용 연차수당) × 3/12 — 고용노동부 예규·대법원 77다1321 · 결정 D11(퇴직으로 생긴 연차수당은 넣지 않음)',
    checkedAt: '2026-12-08', entry: 'severance.mjs:calcSeverance',
    cases: Object.freeze(['S-T2a', 'S-T2', 'S-MOEL']),
  }),
  'SEV-AVG': Object.freeze({
    basis: '근로기준법 §2①6호 — 1일 평균임금 = (3개월 임금 + 가산) ÷ 창 일수 → 소수 둘째 자리 올림(노동부 계산기 · 결정 D11)',
    checkedAt: '2026-12-08', entry: 'severance.mjs:calcSeverance',
    cases: Object.freeze(['S-T1', 'S-T2a', 'S-T2', 'S-MOEL', 'S-MOEL2', 'S-HONG', 'S-ORD', 'S-ORD2-1', 'S-ORD2-2', 'S-ORD2-3', 'S-MID-2']),
  }),
  'SEV-ORD': Object.freeze({
    basis: '근로기준법 §2② + 시행령 §6 — 1일 통상임금 = 월 통상임금 ÷ 월 기준시간(주 40시간 209 · 그 밖에는 (주 소정 + 주휴) × 365 ÷ 84, D18) × 1일 소정근로시간 → 소수 둘째 자리 올림 · 평균 < 통상이면 통상 · 판례 2020다247190(D24) · 결정 D29',
    checkedAt: '2026-12-08', entry: 'severance.mjs:calcSeverance',
    cases: Object.freeze(['S-ORD', 'S-ORD2-1', 'S-ORD2-2', 'S-ORD2-3']),
  }),
  'SEV-PAY': Object.freeze({
    basis: '근로자퇴직급여 보장법 §8① — 퇴직금 = 적용 일급 × 30 × 근속일수 ÷ 365 → 원 단위 반올림(분모 365 고정 · 노동부 계산기 · 결정 D11)',
    checkedAt: '2026-12-08', entry: 'severance.mjs:calcSeverance',
    cases: Object.freeze(['S-T1', 'S-T2a', 'S-T2', 'S-MOEL', 'S-MOEL2', 'S-HONG', 'S-ORD', 'S-ORD2-1', 'S-ORD2-2', 'S-ORD2-3', 'S-MID-2']),
  }),
  'SEV-MID': Object.freeze({
    basis: '근로자퇴직급여 보장법 §8② 후단 — 중간정산 뒤 퇴직금은 정산시점(다음 날)부터 새로 계산 · 결정 D28①',
    checkedAt: '2026-12-08', entry: 'severance.mjs:calcSeverance',
    cases: Object.freeze(['S-MID-2']),
  }),
  // ---------------------------------------------------------------- 퇴직소득세(S2 · D08·D12)
  'RTX-RANGE': Object.freeze({
    basis: '퇴직한 날(마지막 근무일, D28②) 기준 표 적용 기간 2023-01-01~2027-12-31(data/severance-tax-rates.mjs · 2027 줄 D32③) — 밖이면 세액 지원 안 함',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:retirementTax',
    cases: Object.freeze(['S-RANGE-1', 'S-RANGE-2', 'S-RANGE-3', 'S-RANGE-4', 'S-HONG']),
  }),
  'RTX-YEARS': Object.freeze({
    basis: '소득세법 §48①(1년 미만은 1년) · 시행령 §105①(근로 시작일 또는 중간지급일 다음 날 ~ 퇴직한 날) — 근속월수(1개월 미만 올림) → 근속연수 올림',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:retirementTax',
    cases: Object.freeze(['S-T1', 'S-YRS-1', 'S-YRS-2', 'S-YRS-3', 'S-YRS-4', 'S-LONG', 'S-MID-4', 'S-MID-1a', 'S-MID-3']),
  }),
  'RTX-STEPS': Object.freeze({
    basis: '소득세법 §48①②·§55② — 근속연수공제 → 환산급여(× 12 ÷ n) → 환산급여공제 → 과세표준 → 연분 산출세액 → × n/12, 각 단계 원 미만 버림(위하고 C2 ③-5)',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:retirementTax',
    cases: Object.freeze(['S-T1', 'S-T2a', 'S-T2', 'S-YRS-1', 'S-YRS-2', 'S-YRS-3', 'S-YRS-4', 'S-LOW-1', 'S-LOW-2', 'S-LONG', 'S-MID-4']),
  }),
  'RTX-STEPS-YEARS': Object.freeze({
    basis: '소득세법 §48①1호 근속연수공제(5·10·20년 경계)',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:serviceYearsDeductionOf',
    cases: Object.freeze(['S-BRK-Y05', 'S-BRK-Y06', 'S-BRK-Y10', 'S-BRK-Y11', 'S-BRK-Y20', 'S-BRK-Y21']),
  }),
  'RTX-STEPS-CONV': Object.freeze({
    basis: '소득세법 §48①2호 환산급여공제(800만·7천만·1억·3억 경계)',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:convertedDeductionOf',
    cases: Object.freeze(['S-BRK-C08M', 'S-BRK-C08M+1000', 'S-BRK-C70M', 'S-BRK-C70M+1000', 'S-BRK-C100M', 'S-BRK-C100M+1000', 'S-BRK-C300M', 'S-BRK-C300M+1000']),
  }),
  'RTX-STEPS-RATE': Object.freeze({
    basis: '소득세법 §55① 기본세율 8구간(1,400만·5천만·8,800만·1.5억·3억·5억·10억 경계)',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:annualTaxOf',
    cases: Object.freeze(['S-BRK-T14M', 'S-BRK-T14M+1000', 'S-BRK-T50M', 'S-BRK-T50M+1000', 'S-BRK-T88M', 'S-BRK-T88M+1000',
      'S-BRK-T150M', 'S-BRK-T150M+1000', 'S-BRK-T300M', 'S-BRK-T300M+1000', 'S-BRK-T500M', 'S-BRK-T500M+1000', 'S-BRK-T1000M', 'S-BRK-T1000M+1000']),
  }),
  'RTX-ROUND': Object.freeze({
    basis: '국고금 관리법 §47 — 소득세 10원 미만 버림 · 지방세법 §103의13① 지방소득세 = 소득세 × 10% → 10원 미만 버림 · 소득세법 §86 1호 — 징수할 소득세 1,000원 미만이면 소득세·지방소득세 징수 0(withheld*, S2b)',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:retirementTax',
    cases: Object.freeze(['S-T1', 'S-T2a', 'S-T2', 'S-YRS-1', 'S-YRS-2', 'S-YRS-3', 'S-YRS-4', 'S-LOW-1', 'S-LOW-2', 'S-LONG', 'S-MID-1b']),
  }),
  'RTX-MERGE': Object.freeze({
    basis: '소득세법 §148①(영수증 있을 때만 합산 정산 · 없으면 이번 퇴직분만, D21②) · 시행령 §203①③(합산 − 기납부) · §43②·§105①(중간분 귀속 = 지급일, 세법 근속은 지급일 다음 날) · 홈택스 퇴직소득 모의계산(K7·D23④)',
    checkedAt: '2026-12-08', entry: 'severance-tax.mjs:retirementTax',
    cases: Object.freeze(['S-MID-1a', 'S-MID-1b', 'S-MID-3', 'S-MID-4']),
  }),
});
