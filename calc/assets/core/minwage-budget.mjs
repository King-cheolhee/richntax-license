// [층 core] 역산 A(MW-BUDGET) — 월 예산으로 최저임금을 지키며 쓸 수 있는 가장 긴 주 소정근로시간.
// 진입 함수: budgetWeeklyHours(규칙 정본 data/rules.mjs). 충족 판정과 같은 월 기준시간 규칙(D22)을 쓴다 — minwage.minWageBasis 를 그대로 부른다.
// 반환 셋(구현계획서 v1 §4.1 MW-BUDGET · 2차 P2-3):
//   후보 없음  { ok:false, reason, firstUnitMinutes, firstUnitPay }
//   40시간 상한 { ok:true, capped:true, … , messages:[범위 밖 안내] } — 다음 후보 없음
//   일반       { ok:true, capped:false, …, next:{ weeklyMinutes, monthlyHoursCenti, minPay } }
import { minWageBasis } from './minwage.mjs';
import { checkAmount, WEEKLY_MINUTES_MAX } from './limits.mjs';
import { MONTHLY_HOURS_RULE } from '../data/minwage-rates.mjs';

export const UNITS = Object.freeze([30, 1]);   // 기본 30분 · 정밀 1분
const HOLIDAY_THRESHOLD_MINUTES = MONTHLY_HOURS_RULE.holidayMinWeeklyMinutes;   // 주 15시간 — 이 밑은 주휴가 없다(안내용)
export const NO_CANDIDATE = '예산이 가장 짧은 근로시간의 최저임금보다 적습니다';
export const CAP_MESSAGE = '주 40시간을 넘는 근로는 연장근로(가산임금)라 이 계산 범위 밖입니다.';
export const THRESHOLD_MESSAGE = '주 15시간 미만이라 주휴수당이 없습니다. 주 15시간 이상이면 주휴시간이 더해져 최소 지급액이 크게 늘어납니다.';

const pick = (b) => ({ weeklyMinutes: b.weeklyMinutes, weeklyHolidayHours: b.weeklyHolidayHours, monthlyHoursCenti: b.monthlyHoursCenti, minPay: b.minPay });

/**
 * 입력 { year, budget(월 예산, 원), unitMinutes(30 | 1) }.
 * «최소 지급액 ≤ 예산»인 단위 배수 중 가장 긴 주 소정시간 S* 를 찾는다(같은 지급액이 이어지면 긴 쪽).
 * 예산이 주 40시간 지급액 이상이면 40시간 + 상한 표시.
 */
export function budgetWeeklyHours(input) {
  const unit = input?.unitMinutes;
  if (!UNITS.includes(unit)) return { ok: false, field: 'unitMinutes', reason: '계산 단위는 30분 또는 1분 중에서 골라 주세요' };
  const c = checkAmount(input.budget, '월 예산');
  if (!c.ok) return { ...c, field: 'budget' };
  const budget = c.value;
  const top = minWageBasis(input.year, WEEKLY_MINUTES_MAX);
  if (!top.ok) return top;
  const base = { year: top.year, hourlyWage: top.hourlyWage, unitMinutes: unit, budget };

  if (budget >= top.minPay) return { ok: true, ...base, ...pick(top), capped: true, next: null, messages: [CAP_MESSAGE] };

  let best = null;
  for (let m = unit; m <= WEEKLY_MINUTES_MAX; m += unit) {
    const b = minWageBasis(input.year, m);
    if (b.minPay <= budget) best = b;       // 끝까지 훑어 가장 긴 것을 남긴다(지급액 단조성에 기대지 않음)
  }
  if (!best) {
    const first = minWageBasis(input.year, unit);
    return { ok: false, field: 'budget', reason: NO_CANDIDATE, ...base, firstUnitMinutes: unit, firstUnitPay: first.minPay };
  }
  const next = minWageBasis(input.year, best.weeklyMinutes + unit);
  const below = best.weeklyMinutes < HOLIDAY_THRESHOLD_MINUTES;
  return {
    ok: true, ...base, ...pick(best), capped: false, next: pick(next),
    belowHolidayThreshold: below,
    thresholdPay: below ? minWageBasis(input.year, HOLIDAY_THRESHOLD_MINUTES).minPay : null,
    messages: below ? [THRESHOLD_MESSAGE] : [],
  };
}
