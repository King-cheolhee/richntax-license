// [층 data] 퇴직소득세 숫자 정본(구현계획서 v1 §4.1 «퇴직소득세» · RTX-RANGE) — 근속연수공제 · 환산급여공제 · 기본세율 · 지방소득세율.
// 데이터만 둔다(import·계산식·소수 리터럴 금지 — 비율은 정수 분자/분모). 계산은 core/severance-tax.mjs.
// 표 한 줄 = 퇴직한 날(마지막 근무일, D28②) 적용 기간 하나. 해마다 갱신 때 확인한 판본으로 effectiveTo 를 늘리고(R12), 사례 S-RANGE 끝 행도 고쳐 쓴다.
// 구간 = { upTo(이하, 마지막 구간은 null = 끝 없음), base(구간 시작까지의 누적액), over(이 값을 넘는 부분에), per/rate(곱하는 값) }.
// notice(선택) = 그 줄로 계산한 결과 카드에 보여 줄 안내 한 줄(예: 개정 법률 공포 전 기준). 줄 사이에 빈 날이 없어야 한다(짝 시험).

const TABLE_2023 = Object.freeze({
    effectiveFrom: '2023-01-01',
    effectiveTo: '2026-12-31',
    // 소득세법 §48①1호(2022.12.31. 개정) — 근속연수 n년: 5년 이하 100만×n · 10년 이하 500만 + 200만×(n−5) · 20년 이하 1,500만 + 250만×(n−10) · 20년 초과 4,000만 + 300만×(n−20)
    serviceYearsDeduction: Object.freeze([
      Object.freeze({ upTo: 5, base: 0, over: 0, per: 1000000 }),
      Object.freeze({ upTo: 10, base: 5000000, over: 5, per: 2000000 }),
      Object.freeze({ upTo: 20, base: 15000000, over: 10, per: 2500000 }),
      Object.freeze({ upTo: null, base: 40000000, over: 20, per: 3000000 }),
    ]),
    // 소득세법 §48①2호 — 환산급여: 800만 이하 전액 · 7,000만 이하 800만 + 초과분 60% · 1억 이하 4,520만 + 55% · 3억 이하 6,170만 + 45% · 3억 초과 1억5,170만 + 35%
    convertedDeduction: Object.freeze([
      Object.freeze({ upTo: 8000000, base: 0, over: 0, rate: Object.freeze({ num: 100, den: 100 }) }),
      Object.freeze({ upTo: 70000000, base: 8000000, over: 8000000, rate: Object.freeze({ num: 60, den: 100 }) }),
      Object.freeze({ upTo: 100000000, base: 45200000, over: 70000000, rate: Object.freeze({ num: 55, den: 100 }) }),
      Object.freeze({ upTo: 300000000, base: 61700000, over: 100000000, rate: Object.freeze({ num: 45, den: 100 }) }),
      Object.freeze({ upTo: null, base: 151700000, over: 300000000, rate: Object.freeze({ num: 35, den: 100 }) }),
    ]),
    // 소득세법 §55① 기본세율 8구간(퇴직소득 산출세액은 §55② — 과세표준 × 기본세율 × n/12)
    taxRates: Object.freeze([
      Object.freeze({ upTo: 14000000, base: 0, over: 0, rate: Object.freeze({ num: 6, den: 100 }) }),
      Object.freeze({ upTo: 50000000, base: 840000, over: 14000000, rate: Object.freeze({ num: 15, den: 100 }) }),
      Object.freeze({ upTo: 88000000, base: 6240000, over: 50000000, rate: Object.freeze({ num: 24, den: 100 }) }),
      Object.freeze({ upTo: 150000000, base: 15360000, over: 88000000, rate: Object.freeze({ num: 35, den: 100 }) }),
      Object.freeze({ upTo: 300000000, base: 37060000, over: 150000000, rate: Object.freeze({ num: 38, den: 100 }) }),
      Object.freeze({ upTo: 500000000, base: 94060000, over: 300000000, rate: Object.freeze({ num: 40, den: 100 }) }),
      Object.freeze({ upTo: 1000000000, base: 174060000, over: 500000000, rate: Object.freeze({ num: 42, den: 100 }) }),
      Object.freeze({ upTo: null, base: 384060000, over: 1000000000, rate: Object.freeze({ num: 45, den: 100 }) }),
    ]),
    // 지방세법 §103의13① — 퇴직소득분 지방소득세 = 퇴직소득 산출세액 × 10%(10원 미만 버림 · 국고금 관리법 §47)
    localTaxRate: Object.freeze({ num: 10, den: 100 }),
    taxUnit: 10,
    source: '소득세법 §48①(2022.12.31. 개정)·§55①② · 시행령 §105① · 지방세법 §103의13① · 국고금 관리법 §47 · 위하고 소득세계산내역·홈택스 퇴직소득 모의계산 대조(C2·K9 §6)',
    checkedAt: '2026-12-07',
});

export const RETIREMENT_TAX_TABLES = Object.freeze([
  TABLE_2023,
  // 2027 퇴직분(D32③) — 공제·세율·지방세율은 현행 줄과 같은 값(같은 얼린 배열을 그대로 쓴다). 12월 말 개정 소득세법 공포본에서 §48·§55 재확인.
  Object.freeze({
    effectiveFrom: '2027-01-01',
    effectiveTo: '2027-12-31',
    serviceYearsDeduction: TABLE_2023.serviceYearsDeduction,
    convertedDeduction: TABLE_2023.convertedDeduction,
    taxRates: TABLE_2023.taxRates,
    localTaxRate: TABLE_2023.localTaxRate,
    taxUnit: 10,
    notice: '2026년 12월 국회 통과 소득세법 개정안 공포 전 기준입니다. 퇴직소득 공제·세율은 현행과 같다고 확인했습니다(2026-12-08)',
    source: '소득세법 §48①·§55①②(2027-01-01 기준 조회본 = 현행 · 2026-12-02 국회 통과 개정안 공포 전) · 시행령 §105①(2027-01-01 시행예정본 동일) · 지방세법 §103의13①·§92④ · 국고금 관리법 §47 · 조사 tmp/calc-research/S2_2027_퇴직소득세_확인.md · 결정 D32③',
    checkedAt: '2026-12-08',
  }),
]);

// 소득세법 §86 1호(소액 부징수) — 원천징수할 세액(합산 정산이면 기납부세액을 뺀 세액)이 1,000원 미만이면 징수하지 않는다(§127 원천징수 대상인 퇴직소득 포함).
// 지방소득세도 떼지 않는다(징수 소득세 0원의 10% — 결정 D23①과 같은 처리). 산출세액·결정세액 숫자는 그대로 두고 «징수» 단계만 0으로 만든다.
export const SMALL_TAX_EXEMPTION = Object.freeze({
  below: 1000,
  source: '소득세법 §86 1호·§127 · 결정 D23① · 리뷰 S2b(Codex 2)',
  checkedAt: '2026-12-08',
});
