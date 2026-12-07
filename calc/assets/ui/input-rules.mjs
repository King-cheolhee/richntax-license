// [층 ui] 금액 칸 규칙(순수 함수 — DOM 없음 · 짝 시험 tests/site/ui-rules.test.mjs). 화면 연결은 common-ui.mjs · minwage-ui.mjs.
// 넘침·음수는 잘라서 받지 않는다(칸은 이전 값 그대로 + 칸 아래 안내) · 월↔연 전환은 모든 칸이 한도 안일 때만 한꺼번에.
import { AMOUNT_MAX } from '../core/limits.mjs';
import { floorDiv } from '../core/money.mjs';

export const AMOUNT_DIGITS = String(AMOUNT_MAX).length;   // 10자리(10억 원)
export const DIGIT_NOTE = `${AMOUNT_DIGITS}자리(10억 원)까지 넣을 수 있습니다`;
export const NEGATIVE_NOTE = '0 이상의 금액만 넣을 수 있습니다';
export const PERIOD_OVER_NOTE = '연 기준으로 바꾸면 10억 원을 넘어 바꾸지 않았습니다(월 기준 그대로)';
const MINUS = /[-−]/;   // 하이픈 · 수학 빼기 기호

/** 칸에 들어온 글(타자·붙여넣기·자동 입력 결과) → { ok:true, digits } | { ok:false, reason }. 쉼표·공백·«원»은 걸러 내고, 부호·넘침은 거부. */
export function screenAmountText(text) {
  const s = String(text ?? '');
  if (MINUS.test(s)) return { ok: false, reason: NEGATIVE_NOTE };
  const digits = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (digits.length > AMOUNT_DIGITS) return { ok: false, reason: DIGIT_NOTE };
  return { ok: true, digits };
}

/** 붙여넣기 정리: '1,234,000원' · '1 234 000' · '1234.56' → 정수 부분 숫자만 · 부호는 '-'로 남긴다(screenAmountText 가 거부). */
export function cleanPasted(text) {
  const s = String(text ?? '').trim().split('.')[0];
  return `${MINUS.test(s) ? '-' : ''}${s.replace(/\D/g, '')}`;
}

/** aria-describedby 토큰 목록에 token 을 더하거나(on) 뺀다 — 원래 토큰은 순서대로 유지. 빈 결과 = ''. */
export function describedByWith(current, token, on) {
  const list = String(current ?? '').split(/\s+/).filter((t) => t && t !== token);
  if (on) list.push(token);
  return list.join(' ');
}

/**
 * 월 ↔ 연 전환 계획: 칸 값(숫자 문자열) 목록 → 새 값 목록(0·빈 칸 = null, 그대로 둠).
 * 연으로 = × 12 · 월로 = ÷ 12 원 미만 버림(NT-ANNUAL). × 12 가 10억을 넘는 칸이 하나라도 있으면 { ok:false, over:[칸 번호] } — 아무 칸도 바꾸지 않는다.
 */
export function planPeriodSwitch(texts, next) {
  const values = [];
  const over = [];
  texts.forEach((t, i) => {
    const n = Number(t);
    if (!Number.isSafeInteger(n) || n <= 0) { values.push(null); return; }
    if (next !== 'year') { values.push(floorDiv(n, 12)); return; }
    if (n * 12 > AMOUNT_MAX) over.push(i);
    values.push(n * 12);
  });
  return over.length ? { ok: false, over } : { ok: true, values };
}
