// [층 ui] 최저임금 결과 카드의 줄 만들기(순수 함수 — DOM 없음 · D42 선택안 A · 짝 시험 tests/site/minwage-card.test.mjs). 카드 그리기는 minwage-ui.mjs.
// 주 40시간(core 와 같은 조건 = NOTIFIED.weeklyMinutes)이면 많이 쓰는 209시간 월 환산액(고시 금액)을 주 금액으로 굵게 보인다.
// 판정(충족·미달)은 core 그대로 — 법령 식 월 기준시간(D22, 주 40시간 = 208.57시간)으로 한 판정 값은 «판정 기준(법령 식)» 줄로만 작게 남긴다.
// 줄 = [이름, 값, { strong?, muted? }] — 화면이 kvRow 로 바꾼다. 금액·시간 글은 common-ui 의 글 도구(DOM 안 씀)로 만든다.
import { MONTHLY_HOURS_RULE as HOURS_RULE, NOTIFIED_MONTHLY_HOURS as NOTIFIED } from '../data/minwage-rates.mjs';
import { frac } from '../core/money.mjs';
import { wonText, fracWonText, minutesText, decText } from './common-ui.mjs';

/** 주 40시간인가(core checkMinWage 의 안내 조건과 같음). */
export const isFullTime = (weeklyMinutes) => weeklyMinutes === NOTIFIED.weeklyMinutes;
/** 1/100시간 → 소수 둘째 자리(208.57시간 · 47.80시간). */
export const hoursOf = (centi) => `${Math.trunc(centi / 100)}.${String(centi % 100).padStart(2, '0')}시간`;
/** 주휴시간(분수 시간) → '8시간'. */
export const holidayText = (f) => `${decText(f)}시간`;
/** 그 밖의 시간에 참고로 붙이는 줄 이름. */
export const FULLTIME_ROW = `주 40시간 월 환산액(${NOTIFIED.hours}시간)`;

/**
 * (가) 월급 환산 카드. year = 연도 · b = core minWageBasis 결과 · notified = core notifiedMonthly(year).notifiedMonthly(시급 × 209).
 * → { eyebrow, main, rows, steps } — 주 40시간이면 큰 금액 = notified(209시간) · 그 밖에는 minPay(법령 식 그대로).
 */
export function convertCard(year, b, notified) {
  const m = b.weeklyMinutes;
  const holiday = holidayText(b.weeklyHolidayHours);
  const holidayStep = `주휴시간 = ${m >= HOURS_RULE.holidayMinWeeklyMinutes ? `주 ${minutesText(Math.min(m, HOURS_RULE.holidayCapWeeklyMinutes))} ÷ ${HOURS_RULE.holidayDivisor}` : '주 15시간 미만이라 0'} = ${holiday}`;
  const rows = [['시급(최저임금)', wonText(b.hourlyWage)], ['주휴시간', holiday]];
  if (isFullTime(m)) {
    return {
      eyebrow: `${year}년 주 40시간 월 환산액(${NOTIFIED.hours}시간)`,
      main: wonText(notified),
      rows: [...rows, ['월 환산 시간', `${NOTIFIED.hours}시간`]],
      steps: [
        holidayStep,
        `월 환산 시간 = ${NOTIFIED.hours}시간(주 40시간 + 주휴 ${holiday}, 최저임금 고시 기준)`,
        `월 환산액 = 시급 ${wonText(b.hourlyWage)} × ${NOTIFIED.hours}시간 = ${wonText(notified)}`,
      ],
    };
  }
  return {
    eyebrow: `${year}년 주 ${minutesText(m)} 월 환산액`,
    main: wonText(b.minPay),
    rows: [...rows, ['월 환산 시간', hoursOf(b.monthlyHoursCenti)], [FULLTIME_ROW, wonText(notified)]],
    steps: [
      holidayStep,
      `월 환산 시간 = (주 ${minutesText(m)} + 주휴 ${holiday}) × 365 ÷ 84 → ${hoursOf(b.monthlyHoursCenti)}`,
      `월 환산액 = 시급 ${wonText(b.hourlyWage)} × ${hoursOf(b.monthlyHoursCenti)} → 원 단위 올림 ${wonText(b.minPay)}`,
      `${FULLTIME_ROW}은 최저임금 고시 금액입니다.`,
    ],
  };
}

/**
 * (나) 최저임금 확인 카드의 줄 순서. r = core checkMinWage 결과 · won = minwage-view wonDisplay 결과(D31 원 단위 표시)
 * · middle = 미산입·비과세 줄(화면이 만든 [이름, 값] — 순서 그대로 가운데에).
 * 주 40시간: 월 환산액(209시간, 굵게) · 산입액 · 판정 기준(법령 식, 작게·흐리게) · 차액(판정 기준 대비) · middle.
 * 그 밖: 월 환산액(월 {시간}, 굵게) · 산입액 · 차액 · middle · 주 40시간 월 환산액(209시간, 참고).
 */
export function checkRows(r, won, middle) {
  const hours = hoursOf(r.monthlyHoursCenti);
  const included = ['최저임금 산입액', wonText(won.included)];
  const diff = fracWonText(frac(won.diff), true);
  if (isFullTime(r.weeklyMinutes)) {
    return [
      [`월 환산액(${NOTIFIED.hours}시간)`, wonText(r.notifiedMonthly), { strong: true }],
      included,
      [`판정 기준(법령 식, 월 ${hours})`, wonText(won.minWage), { muted: true }],
      ['차액(판정 기준 대비)', diff],
      ...middle,
    ];
  }
  return [
    [`월 환산액(월 ${hours})`, wonText(won.minWage), { strong: true }],
    included,
    ['차액', diff],
    ...middle,
    [FULLTIME_ROW, wonText(r.notifiedMonthly)],
  ];
}
