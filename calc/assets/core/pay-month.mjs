// [층 core] 지급월('YYYY-MM') 검사 · 지급월로 data 줄 고르기 — 세후 계산(wht · payroll · net-to-gross)이 함께 쓴다.
// 규칙 진입 함수가 아니라 보조 함수다(사례 실행기 CORE 목록 밖). 시계를 읽지 않는다 — 지급월은 화면이 data 의 기준 지급월을 넘긴다.

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** 'YYYY-MM' 꼴인지 → { ok:true, value } | { ok:false, reason, field:'payMonth' }. */
export function checkPayMonth(s) {
  if (typeof s !== 'string' || !MONTH.test(s)) return { ok: false, reason: '지급월은 YYYY-MM 꼴로 넣어 주세요', field: 'payMonth' };
  return { ok: true, value: s };
}

/** 지급월을 덮는 줄(fromMonth ≤ 지급월 ≤ toMonth) 하나 — 없으면 null. 'YYYY-MM' 은 글자 비교가 곧 날짜 비교다. */
export const pickByMonth = (rows, month) => rows.find((r) => r.fromMonth <= month && month <= r.toMonth) ?? null;
