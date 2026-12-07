// [층 core] 날짜 산술(구현계획서 v1 §4.1 «공통 산술») — 'YYYY-MM-DD' 문자열과 정수 «일 번호»(1970-01-01 = 0)만 다룬다.
// 시계를 읽지 않는다(오늘 날짜는 화면이 입력으로 넘긴다). Date 객체 없이 정수로 계산한다(시간대·서머타임 영향 없음).
import { floorDiv, mul, add } from './money.mjs';

export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function daysInMonth(y, m) {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** 그레고리력 (y, m, d) → 일 번호(1970-01-01 = 0). 연·월·일이 맞는지는 parseIsoDate 가 본다. */
export function dayNumber(y, m, d) {
  const yy = m <= 2 ? y - 1 : y;
  const era = floorDiv(yy, 400);
  const yoe = yy - era * 400;                                        // 0 ~ 399
  const doy = floorDiv(153 * (m > 2 ? m - 3 : m + 9) + 2, 5) + d - 1; // 3월 1일 = 0
  const doe = yoe * 365 + floorDiv(yoe, 4) - floorDiv(yoe, 100) + doy;
  return add(mul(era, 146097), doe - 719468);
}

/** 'YYYY-MM-DD' → { ok:true, y, m, d, day } | { ok:false, reason }. 범위(1990~2100)는 limits.checkDate 가 본다. */
export function parseIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === 'string' ? s : '');
  if (!m) return { ok: false, reason: '날짜는 YYYY-MM-DD 꼴로 넣어 주세요' };
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return { ok: false, reason: '없는 날짜입니다' };
  return { ok: true, y, m: mo, d, day: dayNumber(y, mo, d) };
}

/** 양 끝을 모두 넣은 일수(a ≤ b, 일 번호) — 예: 근속일수 = 마지막 근무일 − 기산일 + 1(SEV-DAYS, S2). */
export function daysInclusive(a, b) {
  if (b < a) throw new RangeError(`끝 날(${b})이 시작 날(${a})보다 앞이다`);
  return b - a + 1;
}
