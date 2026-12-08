// [층 ui] 퇴직금 결과 카드의 글 조각(순수 함수 — DOM 없음 · 짝 시험 tests/site/severance-view.test.mjs). 카드 그리기는 severance-ui.mjs.
// 금액·일급 표기만 만든다(계산은 core). 1일 평균·통상임금은 소수 둘째 자리까지 늘 두 자리로(98,901.10원 — 노동부 계산기·사례표 표기).
import { commas, wonText, decText, minutesText } from './common-ui.mjs';
import { SMALL_TAX_EXEMPTION } from '../data/severance-tax-rates.mjs';

/** 1/100원 단위 분수 { n, d } → '106,868.14원'(소수 둘째 자리 고정). 1/100원 단위가 아니면 예외(core 계약 위반). */
export function centiWonText(f) {
  const scaled = f.n * 100;
  if (scaled % f.d !== 0) throw new RangeError(`1/100원 단위가 아니다: ${f.n}/${f.d}`);
  const c = scaled / f.d;
  return `${commas(Math.trunc(c / 100))}.${String(c % 100).padStart(2, '0')}원`;
}

const parts = (iso) => String(iso).split('-').map(Number);

/** 창 토막 { start, end, days } → '2026.9.1 ~ 9.30 (30일)' · 해가 바뀌면 끝에도 연도. */
export function segmentLabel({ start, end, days }) {
  const [y1, m1, d1] = parts(start);
  const [y2, m2, d2] = parts(end);
  return `${y1}.${m1}.${d1} ~ ${y2 !== y1 ? `${y2}.` : ''}${m2}.${d2} (${days}일)`;
}

/** 'YYYY-MM-DD' → 'YYYY.M.D'. */
export const dotDate = (iso) => parts(iso).join('.');

/** 근속월수 → '3년 4개월' · '11개월' · '2년'. */
export function monthsText(n) {
  const y = Math.trunc(n / 12);
  const m = n % 12;
  return [y ? `${y}년` : '', m ? `${m}개월` : ''].filter(Boolean).join(' ') || '0개월';
}

/** 예상 실수령액 = 이번에 받는 퇴직금 − 징수 소득세 − 징수 지방소득세(소액 부징수면 0 · 세액을 계산하지 못했으면 null). */
export const takeHome = (pay, tax) => (tax?.ok && tax.supported ? pay - tax.withheldIncomeTax - tax.withheldLocalTax : null);

export const NEGATIVE_TAKE_HOME = '정산 세액이 이번 퇴직금보다 많습니다 — 기납부 소득세(종전 영수증의 결정세액)를 확인해 주세요';

/** 결과 카드의 «예상 실수령액» 글(D32④): 0 이상이면 금액 · 0 미만(합산 정산 세액 > 이번 퇴직금 — 기납부 소득세를 빠뜨린 입력)이면 금액 대신 안내. 세액 숫자는 따로 그대로 보인다. */
export function takeHomeText(pay, tax) {
  const n = takeHome(pay, tax);
  return n !== null && n < 0 ? NEGATIVE_TAKE_HOME : wonText(n);
}

/** «예상 실수령액» 줄의 글과 모양(D33③): note = 금액 대신 안내 글이라 안내 줄 모양(common-ui kvRow note)으로 그린다 · 아니면 굵은 금액. */
export function takeHomeRow(pay, tax) {
  const text = takeHomeText(pay, tax);
  return { text, note: text === NEGATIVE_TAKE_HOME };
}

/** 합산 정산 근속 글: '2년 3개월(2021.1.30부터 전체 27개월 − 제외 1 + 가산 1) → 3년 · 종전 13 · 이번 13 · 중복 0개월'(정산 = 전체 − 제외 + 가산). */
export function settledServiceText(t) {
  const adj = `${t.excludedMonths ? ` − 제외 ${t.excludedMonths}` : ''}${t.addedMonths ? ` + 가산 ${t.addedMonths}` : ''}`;
  return `${monthsText(t.settledMonths)}(${dotDate(t.startDate)}부터 전체 ${t.totalMonths}개월${adj}) → ${t.settledYears}년 · 종전 ${t.midMonths} · 이번 ${t.finalMonths} · 중복 ${t.overlapMonths}개월`;
}

/** 계산 과정 줄(퇴직금 r = core calcSeverance 결과 · 세액 t = core retirementTax 결과 또는 null). */
export function severanceSteps(r, t) {
  const lines = [
    `퇴직 전 3개월 = ${dotDate(r.windowStart)} ~ ${dotDate(r.windowEnd)} · ${r.windowDays}일(마지막 근무일 다음 날의 3개월 전부터)`,
    `가산액 = (상여금 ${wonText(r.bonus12m)} + 연차수당 ${wonText(r.annualLeavePay)}) × 3/12`,
    `1일 평균임금 = (3개월 임금 ${wonText(r.wages3m)} + 가산액) ÷ ${r.windowDays}일 → 소수 둘째 자리 올림 ${centiWonText(r.avgDaily)}`,
  ];
  if (r.ordDaily) {
    lines.push(`1일 통상임금 = 월 통상임금 ${wonText(r.monthlyOrdinaryWage)} ÷ 월 기준시간 ${decText(r.monthlyBaseHours)}시간 × 1일 소정근로 ${minutesText(r.dailyMinutes)} → 소수 둘째 자리 올림 ${centiWonText(r.ordDaily)}`);
  }
  const daily = r.appliedDaily === '통상' ? r.ordDaily : r.avgDaily;
  lines.push(`퇴직금 = ${centiWonText(daily)}(${r.appliedDaily}임금) × 30일 × ${commas(r.serviceDays)}일 ÷ 365 → 원 단위 반올림 ${wonText(r.severancePay)}`);
  if (t?.ok && t.supported) {
    lines.push(`근속연수 ${t.serviceYears}년(${monthsText(t.serviceMonths)}, 1년 미만은 1년) · 근속연수공제 ${wonText(t.serviceYearsDeduction)}`);
    lines.push(`환산급여 = (${t.merged ? '정산 퇴직소득' : '퇴직급여'} ${wonText(t.retirementPay)} − 근속연수공제) × 12 ÷ ${t.serviceYears} = ${wonText(t.convertedPay)} · 환산급여공제 ${wonText(t.convertedDeduction)}`);
    lines.push(`과세표준 ${wonText(t.taxBase)} × 기본세율 = ${wonText(t.annualTax)} → × ${t.serviceYears}/12 = 산출세액 ${wonText(t.calculatedTax)}`);
    if (t.merged) lines.push(`합산 정산: 산출세액 − 기납부 소득세 ${wonText(t.prepaidTax)} → 10원 미만 버림 ${wonText(t.incomeTax)}`);
    lines.push(`퇴직소득세 ${wonText(t.incomeTax)} · 지방소득세 = 소득세 × 10% → 10원 미만 버림 ${wonText(t.localTax)}`);
    if (t.smallTaxExempt) {
      lines.push(`소액 부징수: 퇴직소득세 ${wonText(t.incomeTax)} < ${wonText(SMALL_TAX_EXEMPTION.below)} → 떼지 않음(소득세 0원 · 지방소득세 0원, 소득세법 제86조)`);
    }
  }
  return lines;
}
