// [층 core] 입력 검증·자릿수 상한(구현계획서 v1 §4.1 «입력 한도»). 한도를 넘거나 꼴이 틀리면 예외 대신 { ok:false, reason } 을 돌려준다.
// 금액 칸 0 ~ 1,000,000,000원(10자리 넘으면 거부) · 날짜 1900-01-01 ~ 2099-12-31(D39) · 주 소정시간 0 초과 40 이하 · 가족 수 1 ~ 11.
import { floorDiv } from './money.mjs';
import { parseIsoDate } from './dates.mjs';

export const AMOUNT_MAX = 1000000000;
export const DATE_MIN = '1900-01-01';
export const DATE_MAX = '2099-12-31';
export const WEEKLY_MINUTES_MAX = 2400;
export const FAMILY_MIN = 1;
export const FAMILY_MAX = 11;

const bad = (reason) => ({ ok: false, reason });

/** 금액(정수 원). 숫자 또는 숫자 문자열(쉼표 허용). → { ok:true, value } | { ok:false, reason } */
export function checkAmount(v, label = '금액') {
  let n = v;
  if (typeof v === 'string') {
    const s = v.replace(/,/g, '').trim();
    if (!/^\d{1,10}$/.test(s)) return bad(`${label}은(는) 0 이상의 정수(원)로 넣어 주세요`);
    n = Number(s);
  }
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) return bad(`${label}은(는) 0 이상의 정수(원)로 넣어 주세요`);
  if (n > AMOUNT_MAX) return bad(`${label}은(는) 10억 원 이하로 넣어 주세요`);
  return { ok: true, value: n };
}

/** 정수 범위(가족 수·자녀 수 등). */
export function checkInt(v, min, max, label) {
  const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min || n > max) return bad(`${label}은(는) ${min}~${max} 사이 정수로 넣어 주세요`);
  return { ok: true, value: n };
}

export const checkFamily = (v) => checkInt(v, FAMILY_MIN, FAMILY_MAX, '공제대상 가족 수');

/** 날짜 'YYYY-MM-DD' — 꼴·실재·범위. → { ok:true, y, m, d, day } */
export function checkDate(s, label = '날짜') {
  const p = parseIsoDate(s);
  if (!p.ok) return bad(`${label}: ${p.reason}`);
  if (s < DATE_MIN || s > DATE_MAX) return bad(`${label}은(는) ${DATE_MIN} ~ ${DATE_MAX} 사이로 넣어 주세요`);
  return p;
}

/** 주 소정근로시간(분) — 0 초과 40시간(2,400분) 이하의 정수 분. */
export function checkWeeklyMinutes(m) {
  if (typeof m !== 'number' || !Number.isSafeInteger(m) || m <= 0 || m > WEEKLY_MINUTES_MAX) {
    return bad('주 소정근로시간은 0시간 초과 40시간 이하로 넣어 주세요');
  }
  return { ok: true, value: m };
}

/** '시:분'(예 '15:45') → { ok:true, value: 분 }. 분은 00~59. */
export function parseWeeklyTime(s) {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(typeof s === 'string' ? s.trim() : '');
  if (!m) return bad('주 소정근로시간은 «시:분» 꼴(예 15:45)로 넣어 주세요');
  return checkWeeklyMinutes(Number(m[1]) * 60 + Number(m[2]));
}

/** 분 → '시:분'(예 945 → '15:45'). */
export const formatWeeklyTime = (min) => `${floorDiv(min, 60)}:${String(min % 60).padStart(2, '0')}`;
