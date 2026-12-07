// [층 ui] 퇴직금 입력 칸 규칙(순수 함수 — DOM 없음 · 짝 시험 tests/site/severance-view.test.mjs). 칸 읽기·오류 표시·펼침은 severance-ui.mjs.
// 필수 금액 칸: 빈칸이면 계산하지 않는다(빈칸을 0원으로 보지 않음 — 받은 금액이 없으면 `0`을 넣는다). 숨은(선택으로 꺼진) 칸은 검사하지 않는다.

export const REQUIRED_AMOUNT_MESSAGE = '금액을 넣어 주세요';
export const RECEIPT_AMOUNT_IDS = Object.freeze(['sev-mid-pay', 'sev-mid-prepaid']);

/** 비어 있으면 안 되는 금액 칸 id — 3개월 구간 칸 전부 + (중간정산을 켜고 «영수증 있음»이면) 중간정산 과세 퇴직급여·기납부 소득세. */
export const requiredAmountIds = (windowIds, { midOn, receipt }) => [...windowIds, ...(midOn && receipt ? RECEIPT_AMOUNT_IDS : [])];

/** 빈칸인 id(공백만 있어도 빈칸 · '0' 은 빈칸이 아니다). valueOf(id) → 칸 글. */
export const blankIds = (ids, valueOf) => ids.filter((id) => String(valueOf(id) ?? '').trim() === '');

/** 1일 소정근로시간을 읽어야 하나 — 월 통상임금을 0원보다 크게 넣었을 때만(빈칸·0 = 통상임금 비교 안 함 · SEV-ORD). */
export const needsDailyHours = (ordText) => /[1-9]/.test(String(ordText ?? '').replace(/,/g, ''));
