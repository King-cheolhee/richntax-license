// [층 ui] 퇴직금 범위 잠금(D42①) — 첫 질문 «최근 3개월 안에 아래 기간이 있었나요?»에서 «있었습니다»를 고르면
// 그 아래 입력(근무 기간 ~ «퇴직금 계산하기» 단추)을 누를 수도 칠 수도 없게(disabled) 하고 흐리게, 라디오 줄 아래 안내 한 줄(role="status")을 보이고,
// 결과 카드를 곧바로 «이 계산기로는 계산하지 않습니다»(core SCOPE_MESSAGE)로 바꾼다. «없었습니다»로 돌아오면 풀고(넣은 값은 그대로 — disabled 는 값을 지우지 않음)
// 결과 카드는 처음 안내(GUIDE)로. 페이지를 열 때 이미 골라져 있으면(브라우저 양식 복원) 처음부터 잠근다. 범위 질문의 «설명 보기»는 잠그지 않는다(첫 묶음 안).
// 본문 틀(site/severance.body.html)은 래칫 천장이라 감싸는 묶음 대신 칸마다 disabled 를 걸고, 안내 줄도 화면이 한 번 만든다(그 뒤로는 글만 바꿈).
// 잠금 규칙 bindScopeLock 은 EventTarget·속성만 써서 DOM 없이 시험한다(짝 tests/site/severance-scope.test.mjs) · wireScopeLock·scopeCard 는 DOM.
import { SCOPE_MESSAGE, SEVERANCE_DISCLAIMER } from '../core/severance.mjs';
import * as ui from './common-ui.mjs';

export const GUIDE = '입력하고 «퇴직금 계산하기»를 누르면 퇴직금과 퇴직소득세를 보여 드립니다.';
export const SCOPE_LOCK_NOTE = '이런 기간이 있으면 이 계산기로는 계산하지 않아 아래 입력이 잠깁니다.';
/** 잠글 칸: 첫 묶음(범위 질문) 다음 묶음들 안의 모든 입력·단추 + «퇴직금 계산하기». */
export const LOCK_SELECTOR = ':scope > .field-group ~ .field-group :is(input, select, textarea, button), :scope > .btn-primary';
export const LOCKED_CLASS = 'is-scope-locked';

/** 고른 값('yes' | 'no' | undefined) → 잠그나. */
export const scopeLocked = (value) => value === 'yes';

/**
 * 잠금 규칙. radios = 범위 라디오(EventTarget · value · checked) · controls() = 잠글 칸 목록(부를 때마다 — 3개월 구간 칸은 다시 그려진다)
 * · view(locked) = 흐림·안내 줄 · onChange(locked) = 결과 카드(잠금이 바뀔 때만 — 처음 한 번 포함).
 * 돌려주는 sync() = 지금 고른 값으로 다시 맞춤.
 */
export function bindScopeLock({ radios, controls, view, onChange }) {
  let last;
  const sync = () => {
    const locked = scopeLocked(radios.find((r) => r.checked)?.value);
    for (const el of controls()) el.disabled = locked;
    view(locked);
    if (locked !== last) { last = locked; onChange(locked); }
  };
  for (const r of radios) r.addEventListener('change', sync);
  sync();
  return sync;
}

/** 결과 카드: 잠금 → 범위 밖 안내 카드(계산할 때 core 가 «예»를 돌려준 경우와 같은 카드) · 풀림 → 처음 안내. */
export function scopeCard(card, locked) {
  if (!locked) return card.replaceChildren(ui.node('p', 'card-note', GUIDE));
  return card.replaceChildren(ui.node('p', 'card-eyebrow', '이 계산기로는 계산하지 않습니다'), ui.alertList([SCOPE_MESSAGE]), ui.cardFoot([SEVERANCE_DISCLAIMER]));
}

/** 화면 연결: 안내 줄을 범위 라디오 묶음(#sev-scope) 바로 아래에 한 번 만들고 bindScopeLock 을 건다.
 *  안내 줄은 숨기지 않고 비워 둔다(빈 줄 = 높이·여백 0, CSS :empty) — hidden 이면 접근성 트리에 없어 글이 생길 때 읽기 프로그램이 알리지 않을 수 있다. */
export function wireScopeLock(form, card) {
  const note = ui.node('p', 'scope-lock-note');
  note.id = 'sev-scope-note';
  note.setAttribute('role', 'status');
  form.querySelector('#sev-scope').after(note);
  return bindScopeLock({
    radios: [...form.querySelectorAll('input[name="sev-scope"]')],
    controls: () => form.querySelectorAll(LOCK_SELECTOR),
    view: (locked) => {
      form.classList.toggle(LOCKED_CLASS, locked);
      note.textContent = locked ? SCOPE_LOCK_NOTE : '';
    },
    onChange: (locked) => scopeCard(card, locked),
  });
}
