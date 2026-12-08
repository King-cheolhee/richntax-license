// [층 ui] 날짜 칸(D36④ · D2c 접근 변경 · D39) — 글자 칸(YYYY-MM-DD · inputmode numeric). 칸은 «모양만» 맞추고 오류 안내는 띄우지도 지우지도 않는다.
// 자동 하이픈은 «글자 하나를 직접 친 경우»(inputType 'insertText' · 한 글자)이고 커서가 끝일 때만: 연 4자리 · 월 2자리 다음 숫자 앞(20241231 → 2024-12-31).
// 붙여넣기·끌어 놓기·조합 입력·지우기·중간 고치기는 브라우저가 한 그대로 둔다(커서를 건드리지 않음).
// 글자 수(D39): 칸 글은 10글자 · 숫자 8개(전각 포함 유니코드 십진 숫자 — C2)를 넘지 않는다. 넘는 고치기는 받지 않고 고치기 바로 전의 글·커서로 되돌린다(12312312312 를 이어 치면 1231-23-12 에서 멈춤).
//   넘는 글이 받는 꼴(앞 공백 붙여넣기 « 2024.12.31» 등)이면 YYYY-MM-DD 로 바꿔 받는다. 잘라 받지 않는다(잘리면 다른 날짜가 됨 — D2c 에서 maxlength 를 없앤 까닭).
// 칸을 떠날 때(change·blur): 받는 꼴(normalizeDateText)이면 YYYY-MM-DD 로 바꾸고 input·change 를 다시 보낸다(값이 같으면 보내지 않음 — 재진입 방지). 그 밖은 그대로 둔다.
// 받는 꼴: 앞뒤 공백 제거 뒤 YYYY-MM-DD · YYYY.MM.DD · YYYY/MM/DD(월·일 한 자리 가능, 구분자 하나로) · 정확히 8자리 숫자. 그 밖(2024-012-31 · 2024-123 등)은 고치지 않는다.
// 없는 날짜(윤년 2월 29일 포함)·형식 오류·범위(1900-01-01 ~ 2099-12-31) 밖은 계산할 때 core checkDate → 화면(severance-ui.mjs)이 그 칸 아래에 안내한다 — 날짜 칸이 화면과 오류 상태를 나눠 갖지 않게(D2c · 2회 교정 규칙).
// 달력 단추와 숨은 type="date" 칸은 D39 에서 없앴다(달력으로 넣는 칸이 아님 — 사용자 결정).
// 불러오면(import) 페이지의 [data-date-field] 칸을 모두 묶는다(같은 칸은 한 번만) — 화면 스크립트(severance-ui.mjs)가 import 하므로 그 화면의 이벤트보다 먼저 묶인다.
// 순수 함수(typedDateText · normalizeDateText · limitDateText)와 칸 이벤트(wireDateInput — EventTarget 만 씀)는 DOM 없이 시험한다(tests/site/date-field*.test.mjs · date-length.test.mjs).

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

/** D39 글자 수: 10글자 이하이고 숫자 8개 이하면 그대로 · 넘는데 받는 꼴이면 'YYYY-MM-DD' · 그 밖은 null(그 고치기를 받지 않음 — 잘라 받지 않는다). */
export function limitDateText(value) {
  const s = String(value ?? '');
  if (s.length <= 10 && (s.match(/\p{Nd}/gu) ?? []).length <= 8) return s;   // 전각 ２０２５ 등 유니코드 십진 숫자도 센다(C2 · 형식 검사는 계산할 때 core checkDate 그대로)
  const n = normalizeDateText(s);
  return n !== s ? n : null;
}

const announce = (input) => ['input', 'change'].forEach((type) => input.dispatchEvent(new Event(type, { bubbles: true })));

/** 글자 칸 이벤트: 직접 친 숫자에만 끝에서 자동 하이픈 · 글자 수(D39) · change·blur(Enter 제출은 blur 없이 change 로 옴 · 스크립트가 값을 바꾸면 change 가 안 나서 blur 도 건다)에서 꼴 맞추기.
 * input = EventTarget(value · selectionStart · selectionEnd). 오류 상태(aria-invalid · 칸 아래 안내)는 건드리지 않는다. */
export function wireDateInput(input) {
  let back = { value: input.value };   // 넘는 고치기를 되돌릴 곳: 고치기 바로 전의 글·커서(beforeinput · 조합 시작) — 찍지 못했으면(자동 완성 등 beforeinput 없이 온 input · C1b) 마지막으로 받아들인 글(묶을 때의 글로 시작)
  const snap = () => { back = { value: input.value, start: input.selectionStart, end: input.selectionEnd }; };
  const limit = () => {
    const next = limitDateText(input.value);
    if (next === null) {
      input.value = back.value;
      input.setSelectionRange?.(back.start ?? back.value.length, back.end ?? back.value.length);
    } else if (next !== input.value) input.value = next;
    back = { value: input.value };   // 받아들인 글이 다음 되돌릴 곳(다음 beforeinput 이 오면 그 글·커서로 바뀐다)
  };
  input.addEventListener('beforeinput', (e) => { if (!e.isComposing) snap(); });
  input.addEventListener('compositionstart', snap);
  input.addEventListener('compositionend', () => { limit(); input.dispatchEvent(new Event('input', { bubbles: true })); });   // 조합 중엔 손대지 않고(조합이 깨지지 않게) 끝날 때 글자 수를 본 뒤 input 을 한 번 다시 보낸다 — Chrome 은 조합 끝 뒤 input 이 없고 화면은 조합 중 input 을 건너뛴다(date-watch.mjs · C1b)
  input.addEventListener('input', (e) => {
    if (e.isComposing) return;
    const next = typedDateText(input.value, input.selectionStart ?? input.value.length, e.inputType ?? '', e.data);
    if (next !== input.value) input.value = next;   // 커서가 끝이었으니 바꾼 뒤에도 끝
    limit();
  });
  const leave = () => {
    const v = normalizeDateText(input.value);
    if (v !== input.value) { input.value = v; announce(input); }   // 다시 보낸 change 로 한 번 더 와도 값이 같아 멈춘다
  };
  for (const type of ['change', 'blur']) input.addEventListener(type, leave);
}

/** 날짜 칸 하나에 자동 하이픈·글자 수·꼴 맞추기를 건다. 이미 묶인 칸은 건너뛴다. */
export function bindDateField(input) {
  if (input.dataset.dateBound) return;
  input.dataset.dateBound = '1';
  wireDateInput(input);
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-date-field]').forEach(bindDateField);
