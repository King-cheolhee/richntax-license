// [층 ui] 날짜 칸(D36④ · D2c 접근 변경) — 글자 칸(YYYY-MM-DD · inputmode numeric) + 달력 단추. 칸은 «모양만» 맞추고 오류 안내는 띄우지도 지우지도 않는다.
// 자동 하이픈은 «글자 하나를 직접 친 경우»(inputType 'insertText' · 한 글자)이고 커서가 끝일 때만: 연 4자리 · 월 2자리 다음 숫자 앞(20241231 → 2024-12-31).
// 붙여넣기·끌어 놓기·조합 입력·지우기·중간 고치기는 브라우저가 한 그대로 둔다(커서를 건드리지 않음 · 칸 글 길이 제한 maxlength 도 두지 않음 — 붙여넣은 글이 잘려 다른 날짜가 되지 않게).
// 칸을 떠날 때(change·blur): 받는 꼴(normalizeDateText)이면 YYYY-MM-DD 로 바꾸고 input·change 를 다시 보낸다(값이 같으면 보내지 않음 — 재진입 방지). 그 밖은 그대로 둔다.
// 받는 꼴: 앞뒤 공백 제거 뒤 YYYY-MM-DD · YYYY.MM.DD · YYYY/MM/DD(월·일 한 자리 가능, 구분자 하나로) · 정확히 8자리 숫자. 그 밖(2024-012-31 · 2024-123 등)은 고치지 않는다.
// 없는 날짜·형식 오류는 계산할 때 core checkDate → 화면(severance-ui.mjs)이 그 칸 아래에 안내한다 — 날짜 칸이 화면과 오류 상태를 나눠 갖지 않게(D2c · 2회 교정 규칙).
// 오른쪽 44px 달력 단추가 숨은 type="date" 칸의 showPicker() 로 달력을 연다(지원하지 않거나 막히면 그 글자 칸에 초점). 고른 날은 글자 칸에 쓰고 input·change 만 보낸다.
// 불러오면(import) 페이지의 [data-date-field] 칸을 모두 묶는다(같은 칸은 한 번만) — 화면 스크립트(severance-ui.mjs)가 import 하므로 그 화면의 이벤트보다 먼저 묶인다.
// 순수 함수(typedDateText · normalizeDateText)와 칸 이벤트(wireDateInput — EventTarget 만 씀)는 DOM 없이 시험한다(tests/site/date-field*.test.mjs).
import { checkDate, DATE_MIN, DATE_MAX } from '../core/limits.mjs';

/**
 * 글자 하나를 친 뒤의 칸 글. 직접 친 한 글자(insertText)이고 커서가 끝일 때만, 연 4자리 뒤 · 월 2자리 뒤에 친 숫자 앞에 하이픈을 넣는다.
 * 그 밖(붙여넣기 · 끌어 놓기 · 조합 입력 · 지우기 · 중간 고치기 · 사용자가 친 하이픈 · 다른 글자)은 친 그대로 돌려준다.
 */
export function typedDateText(raw, caret, inputType = '', data = null) {
  const s = String(raw ?? '');
  if (inputType !== 'insertText' || String(data ?? '').length !== 1 || caret !== s.length) return s;
  const m = /^(\d{4})(\d)$/.exec(s) ?? /^(\d{4}-\d{2})(\d)$/.exec(s);
  return m ? `${m[1]}-${m[2]}` : s;
}

/** 칸을 떠날 때: 받는 꼴이면 'YYYY-MM-DD'(월·일 0 채움), 아니면 고치지 않고 그대로(계산할 때 core 검사가 형식 오류를 낸다). */
export function normalizeDateText(value) {
  const s = String(value ?? '').trim();
  const m = /^(\d{4})([-./])(\d{1,2})\2(\d{1,2})$/.exec(s) ?? /^(\d{4})()(\d{2})(\d{2})$/.exec(s);
  return m ? `${m[1]}-${m[3].padStart(2, '0')}-${m[4].padStart(2, '0')}` : String(value ?? '');
}

const announce = (input) => ['input', 'change'].forEach((type) => input.dispatchEvent(new Event(type, { bubbles: true })));

/** 글자 칸 이벤트: 직접 친 숫자에만 끝에서 자동 하이픈 · change·blur(Enter 제출은 blur 없이 change 로 옴 · 스크립트가 값을 바꾸면 change 가 안 나서 blur 도 건다)에서 꼴 맞추기.
 * input = EventTarget(value · selectionStart). 오류 상태(aria-invalid · 칸 아래 안내)는 건드리지 않는다. */
export function wireDateInput(input) {
  input.addEventListener('input', (e) => {
    const next = typedDateText(input.value, input.selectionStart ?? input.value.length, e.inputType ?? '', e.data);
    if (next !== input.value) input.value = next;   // 커서가 끝이었으니 바꾼 뒤에도 끝
  });
  const leave = () => {
    const v = normalizeDateText(input.value);
    if (v !== input.value) { input.value = v; announce(input); }   // 다시 보낸 change 로 한 번 더 와도 값이 같아 멈춘다
  };
  for (const type of ['change', 'blur']) input.addEventListener(type, leave);
}

// ---------------------------------------------------------------- 칸 묶기(DOM)
const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON = [['rect', { x: 3, y: 4, width: 18, height: 18, rx: 2 }], ['line', { x1: 16, y1: 2, x2: 16, y2: 6 }], ['line', { x1: 8, y1: 2, x2: 8, y2: 6 }], ['line', { x1: 3, y1: 10, x2: 21, y2: 10 }]];

function svg(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function calendarIcon() {
  const icon = svg('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' });
  icon.append(...ICON.map(([tag, attrs]) => svg(tag, attrs)));
  return icon;
}

/** 날짜 칸 하나에 자동 하이픈·꼴 맞추기·달력 단추를 건다(칸을 .input-wrap.date-wrap 으로 감싸고 단추·숨은 date 칸을 더한다). 이미 묶인 칸은 건너뛴다. */
export function bindDateField(input) {
  if (input.dataset.dateBound) return;
  input.dataset.dateBound = '1';
  const label = document.querySelector(`label[for="${input.id}"]`)?.textContent.trim() || '날짜';
  const wrap = Object.assign(document.createElement('div'), { className: 'input-wrap date-wrap' });
  const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'date-btn' });
  btn.setAttribute('aria-label', `${label} 달력에서 고르기`);
  btn.append(calendarIcon());
  const native = Object.assign(document.createElement('input'), { type: 'date', className: 'date-native', id: `${input.id}-native`, tabIndex: -1, min: DATE_MIN, max: DATE_MAX });
  native.setAttribute('aria-hidden', 'true');
  input.before(wrap);
  wrap.append(input, btn, native);
  wireDateInput(input);
  btn.addEventListener('click', () => {
    const v = normalizeDateText(input.value);
    native.value = checkDate(v).ok ? v : '';   // 맞는 날짜면 그 달을 펼친다
    if (typeof native.showPicker === 'function') {
      try { native.showPicker(); return; } catch { /* 지원하지 않거나 막힌 환경(교차 출처 iframe 등) — 아래에서 글자 칸에 초점 */ }
    }
    input.focus();
  });
  native.addEventListener('change', () => {
    if (!native.value) return;
    input.value = native.value;
    announce(input);   // 오류 상태는 건드리지 않는다(계산할 때 화면이 다시 본다)
  });
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-date-field]').forEach(bindDateField);
