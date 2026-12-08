// [층 ui] 공용 화면 도구(구현계획서 v1 §8.1 끝·§9) — 숫자 입력(쉼표 자동 · 자릿수 상한 · 붙여넣기 정리) · 칸 아래 안내 · 결과 표시.
// 결과·안내는 textContent 로만 넣는다(innerHTML 금지 — 입력값이 HTML 로 해석되지 않게). 계산은 하지 않는다(core 를 부르는 쪽 몫).
// 금액 칸 규칙(넘침·음수 거부 · 붙여넣기 정리 · aria-describedby 토큰)은 순수 함수 input-rules.mjs 에 있다.
import { fracToDecimal, floorDiv } from '../core/money.mjs';
import { screenAmountText, cleanPasted, describedByWith } from './input-rules.mjs';

/** '1234567' → '1,234,567'(숫자 문자열 그대로 — 큰 수도 정밀도 손실 없음). */
export const commas = (digits) => String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** 정수 원 → '1,234,567원'. */
export const wonText = (n) => `${n < 0 ? '−' : ''}${commas(Math.abs(n))}원`;

/** 분수 원 { n, d } → '2,152,442.4원'(유한소수면 그대로 · 아니면 «약 …원», 원 미만 버림 표시). */
export function fracWonText(f, signed = false) {
  const sign = f.n < 0 ? '−' : signed && f.n > 0 ? '+' : '';
  const abs = { n: Math.abs(f.n), d: f.d };
  const dec = fracToDecimal(abs);
  if (dec === null) return `약 ${sign}${commas(floorDiv(abs.n, abs.d))}원`;
  const [int, frac] = dec.split('.');
  return `${sign}${commas(int)}${frac ? `.${frac}` : ''}원`;
}

/** 분수 → 십진 문자열(유한소수가 아니면 소수 둘째 자리까지 «약»). 시간 표시용. */
export function decText(f) {
  const dec = fracToDecimal(f);
  return dec ?? `약 ${(f.n / f.d).toFixed(2)}`;
}

/** 주 소정근로시간(분) → '11시간' · '11시간 8분'. */
export function minutesText(min) {
  const h = Math.trunc(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}분`;
  return `${h}시간${m ? ` ${m}분` : ''}`;
}

/** 'YYYY-MM-DD' → 'YYYY년 M월 D일'. */
export function koDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return y ? `${y}년 ${m}월 ${d}일` : '';
}

// ---------------------------------------------------------------- 칸 아래 안내
function noteFor(input) {
  const field = input.closest('.field') ?? input.parentElement;
  let p = field.querySelector(`.field-error[data-for="${input.id}"]`);
  if (!p) {
    p = document.createElement('p');
    p.className = 'field-error';
    p.dataset.for = input.id;
    p.id = `${input.id}-error`;
    p.setAttribute('role', 'alert');
    const anchor = input.closest('.input-wrap, .select-wrap') ?? input;
    anchor.after(p);
  }
  return p;
}

/** 칸 아래 안내를 띄우거나(msg) 지운다(null). 안내 id 를 칸의 aria-describedby 에 더하고 지울 때 뺀다(원래 토큰 유지). */
export function setFieldError(input, msg) {
  if (!input) return;
  const described = describedByWith(input.getAttribute('aria-describedby'), `${input.id}-error`, Boolean(msg));
  if (described) input.setAttribute('aria-describedby', described);
  else input.removeAttribute('aria-describedby');
  if (!msg) {
    input.removeAttribute('aria-invalid');
    input.closest('.field')?.querySelector(`.field-error[data-for="${input.id}"]`)?.remove();
    return;
  }
  input.setAttribute('aria-invalid', 'true');
  noteFor(input).textContent = msg;
}

/** 칸 아래 안내를 지운다 — 금액 칸의 넘침·음수 안내(data-input-error)는 그 칸을 고칠 때까지 남긴다. */
export function clearFieldErrors(root) {
  root.querySelectorAll('[aria-invalid]').forEach((el) => { if (!el.dataset.inputError) setFieldError(el, null); });
}

/** 넘침·음수로 받지 않은 금액 칸이 남아 있나(있으면 계산하지 않고 «확인해 주세요»). */
export const hasInputErrors = (root) => root.querySelector('[data-input-error]') !== null;

// ---------------------------------------------------------------- 금액 입력
function digitsBefore(value, pos) {
  return value.slice(0, pos).replace(/\D/g, '').length;
}

function caretAfterDigits(formatted, count) {
  if (count === 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]) && ++seen === count) return i + 1;
  }
  return formatted.length;
}

const lastGood = new WeakMap();   // 칸 → 마지막으로 받아들인 값(넘침·음수면 이 값으로 되돌린다)

function markInputError(input, msg) {
  if (msg) input.dataset.inputError = '1';
  else delete input.dataset.inputError;
  setFieldError(input, msg);
}

/** 칸 글(raw)을 검사해 받으면 쉼표로 다시 쓰고(커서 위치 유지) · 넘침·음수면 잘라 받지 않고 이전 값으로 둔 채 칸 아래에 안내. */
function accept(input, raw, caretDigits) {
  const r = screenAmountText(raw);
  if (!r.ok) {
    input.value = lastGood.get(input) ?? '';
    markInputError(input, r.reason);
    return;
  }
  input.value = commas(r.digits);
  lastGood.set(input, input.value);
  if (caretDigits !== undefined && document.activeElement === input) {
    const pos = caretAfterDigits(input.value, Math.min(caretDigits, r.digits.length));
    input.setSelectionRange(pos, pos);
  }
  markInputError(input, null);
}

/** 금액 칸 하나에 쉼표 자동·넘침/음수 거부·붙여넣기 정리를 건다(maxlength 는 두지 않는다 — 자동 입력이 조용히 잘리지 않게). */
export function bindAmountInput(input) {
  input.addEventListener('input', () => accept(input, input.value, digitsBefore(input.value, input.selectionStart ?? input.value.length)));
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text');
    if (text === undefined) return;
    e.preventDefault();
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const pasted = cleanPasted(text);
    accept(input, input.value.slice(0, start) + pasted + input.value.slice(end), digitsBefore(input.value.slice(0, start), start) + pasted.length);
  });
  accept(input, input.value);
}

/** 금액 칸 값(숫자 문자열, 빈 칸 = '0'). */
export const amountOf = (input) => input.value.replace(/,/g, '').trim() || '0';

/** 금액 칸에 정수를 쉼표로 넣는다(받아들인 값으로 기억 · 넘침·음수 안내는 지운다). */
export const setAmount = (input, n) => {
  input.value = commas(n);
  lastGood.set(input, input.value);
  markInputError(input, null);
};

// ---------------------------------------------------------------- 결과 카드(DOM — textContent 만)
export function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** 키·값 한 줄. note = 값이 금액이 아니라 안내 글일 때 — 금액 칸 모양(굵게·오른쪽 정렬) 대신 안내 줄 모양(card-alert · 왼쪽 정렬 · 보통 굵기, D33③). muted = 작게·흐리게(kv-row-muted — 규칙은 그 페이지 CSS, D42 최저임금 «판정 기준» 줄). */
export function kvRow(key, val, { strong = false, badge, note = false, muted = false } = {}) {
  const row = node('div', muted ? 'kv-row kv-row-muted' : 'kv-row');
  row.append(node('span', strong ? 'kv-key kv-key-strong' : 'kv-key', key));
  const v = node('span', note ? 'card-alert' : strong ? 'kv-val kv-val-strong' : 'kv-val', val);
  if (badge) v.prepend(node('span', 'badge-applied', badge));
  row.append(v);
  return row;
}

export function kvList(rows) {
  const list = node('div', 'kv-list');
  list.append(...rows);
  return list;
}

/** 카드 안 안내 줄들(경고·범위 밖 안내). */
export function alertList(messages) {
  const box = node('div', 'card-alerts');
  for (const m of messages) box.append(node('p', 'card-alert', m));
  return box;
}

/** «계산 과정 펼쳐 보기» 단추 + 단계 목록. */
export function stepsExpander(id, steps) {
  const frag = document.createDocumentFragment();
  const btn = node('button', 'expander-btn');
  btn.type = 'button';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', id);
  btn.append(node('span', '', '계산 과정 펼쳐 보기'), node('span', 'expander-mark', '▾'));
  const panel = node('div', 'expander-panel');
  panel.id = id;
  const ol = node('ol', 'steps-list');
  for (const s of steps) ol.append(node('li', '', s));
  panel.append(ol);
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
  });
  frag.append(btn, panel);
  return frag;
}

/** 카드 바닥 문구: 기준(고시)·기준일·가정·참고용. */
export function cardFoot(lines) {
  const box = node('div', 'card-foot');
  for (const l of lines) box.append(node('p', 'card-note', l));
  return box;
}

/** 오류 카드(계산하지 않음). */
export function errorCard(card, message) {
  card.replaceChildren(node('p', 'card-eyebrow', '확인해 주세요'), node('p', 'card-error', message));
}
