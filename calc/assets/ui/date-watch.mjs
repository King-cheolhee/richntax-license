// [층 ui] 날짜 칸 확정 글 지켜보기(C1b · 리뷰 P1) — 화면이 날짜 칸 글에 따라 다른 칸을 다시 그릴 때(퇴직금 마지막 근무일 → 3개월 임금 칸, severance-ui.mjs).
// 조합 입력(한글 IME 등) 중 input(isComposing)은 건너뛴다 — 조합 중 글(2025-12-31ㄱ)로 칸을 지우면 조합 끝에 날짜가 되돌아와도 칸이 빈 채 남아 임금 합계 0원으로 계산되던 문제.
// 조합이 끝나면 date-field.mjs 가 input 을 한 번 다시 보내 확정 글을 듣는다. 칸 글을 normalizeDateText 로 맞춘 값이 마지막으로 부른 때와 같으면 부르지 않는다(2025-12-31 → 2025/12/31 도 같은 날짜 — 넣은 금액·금액 칸 오류 표시 유지, C2).
// 이 파일을 import 하면 date-field.mjs 도 불러와 페이지 날짜 칸이 먼저 묶인다(화면의 지켜보기가 칸의 글자 수·하이픈 처리 뒤에 듣게). DOM 없이 시험(tests/site/date-watch.test.mjs · date-watch-shape.test.mjs).
import { normalizeDateText } from './date-field.mjs';

/** 칸의 확정 글(normalizeDateText 로 맞춘 값)이 바뀔 때만 onChange(그 값) 을 부른다 — 화면은 비교에 쓴 같은 값으로 그린다(2025/11/30 을 친 채로도 2025-11-30 으로 그려 칸이 빈 채 남지 않게 · C2). 돌려주는 sync() = 지금 값이 마지막으로 부른 때와 다르면 부른다
 * (처음 한 번은 늘 부름 — 화면 처음 그리기 · 제출 전 안전망: 이벤트 없이 글이 바뀌었어도 계산 전에 칸을 맞춘다). input = EventTarget(value). */
export function watchDateValue(input, onChange) {
  let seen;   // 마지막으로 onChange 를 부른 때의 값(칸 글을 normalizeDateText 로 맞춘 것 · 처음엔 없음)
  const sync = () => {
    if (normalizeDateText(input.value) === seen) return;
    seen = normalizeDateText(input.value);
    onChange(seen);
  };
  input.addEventListener('input', (e) => { if (!e.isComposing) sync(); });
  return sync;
}
