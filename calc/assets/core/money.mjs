// [층 core] 공용 산술(구현계획서 v1 §4.1 «공통 산술») — 정수·분수 산술과 끝수 처리. 끝수(floor·ceil·round·toFixed)는 이 파일에서만 한다(층 계약).
// 금액은 정수 «원», 원 미만이 남는 값은 분수 { n, d }(d > 0, 기약)로 둔다. 곱한 뒤 마지막에 한 번 나눈다.
// 중간값은 Number.isSafeInteger 로 검사하고 넘으면 RangeError(입력 한도 limits.mjs 안에서는 일어나지 않는다 — 일어나면 코드 결함).

export function safe(n) {
  if (!Number.isSafeInteger(n)) throw new RangeError(`정수 범위를 벗어났다: ${n}`);
  return n;
}

export const add = (a, b) => safe(safe(a) + safe(b));
export const sub = (a, b) => safe(safe(a) - safe(b));
export const mul = (a, b) => safe(safe(a) * safe(b));

export function gcd(a, b) {
  let x = Math.abs(safe(a));
  let y = Math.abs(safe(b));
  while (y) [x, y] = [y, x % y];
  return x;
}

// ---------------------------------------------------------------- 끝수(정수 ÷ 양의 정수)
// n·d 는 안전 정수, d > 0. 나머지(%)로 계산해 부동소수 나눗셈 오차가 끼지 않는다.
function divParts(n, d) {
  safe(n);
  if (!Number.isSafeInteger(d) || d <= 0) throw new RangeError(`나누는 수는 양의 정수: ${d}`);
  const r = ((n % d) + d) % d;          // 0 ≤ r < d
  return [(n - r) / d, r];              // 정확히 나누어떨어지는 정수 몫
}

/** 버림(−∞ 쪽) — 예: 연 총액 ÷ 12 원 미만 버림(NT-ANNUAL). */
export const floorDiv = (n, d) => divParts(n, d)[0];

/** 올림(+∞ 쪽) — 예: 최저임금 최소 지급액 원 단위 올림(MW-PAY). */
export function ceilDiv(n, d) {
  const [q, r] = divParts(n, d);
  return r === 0 ? q : safe(q + 1);
}

/** 반올림(.5 는 올림, 양수 기준) — 예: 퇴직금 원 단위 반올림(SEV-PAY, S2). */
export function roundHalfUpDiv(n, d) {
  const [q, r] = divParts(n, d);
  return safe(2 * r) >= d ? safe(q + 1) : q;
}

/** unit 단위 미만 버림 — 예: 보험료·세액 10원 미만 버림(S3). */
export const floorToUnit = (n, unit) => mul(floorDiv(n, unit), unit);

// ---------------------------------------------------------------- 분수
export function frac(n, d = 1) {
  safe(n);
  if (!Number.isSafeInteger(d) || d === 0) throw new RangeError(`분모는 0 이 아닌 정수: ${d}`);
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return Object.freeze({ n: n === 0 ? 0 : (s * n) / g, d: (s * d) / g });   // 0 은 늘 +0(깊은 비교에서 −0 ≠ 0)
}

const lcm = (a, b) => mul(a / gcd(a, b), b);

export function fracAdd(a, b) {
  const d = lcm(a.d, b.d);
  return frac(add(mul(a.n, d / a.d), mul(b.n, d / b.d)), d);
}

export const fracNeg = (a) => frac(-a.n, a.d);
export const fracSub = (a, b) => fracAdd(a, fracNeg(b));

/** 분수 × 분수(정수 분자/분모 비율 곱 — 예: 월 환산액 × 미산입 비율). 약분한 뒤 곱해 범위를 아낀다. */
export function fracMul(a, b) {
  const g1 = gcd(a.n, b.d) || 1;
  const g2 = gcd(b.n, a.d) || 1;
  return frac(mul(a.n / g1, b.n / g2), mul(a.d / g2, b.d / g1));
}

/** 비교: a < b → −1 · 같으면 0 · a > b → 1 (분수끼리 정확히). */
export function fracCmp(a, b) {
  const x = fracSub(a, b).n;
  return x < 0 ? -1 : x > 0 ? 1 : 0;
}

export const fracMax0 = (a) => (a.n < 0 ? frac(0) : a);

/** 분수 → 십진 문자열(유한소수일 때만 · 끝의 0 은 뺀다). 무한소수면 null — 화면 표시는 호출 쪽에서 자릿수를 정해 끝수 처리한다. */
export function fracToDecimal(a) {
  let d = a.d;
  let twos = 0;
  let fives = 0;
  while (d % 2 === 0) { d /= 2; twos++; }
  while (d % 5 === 0) { d /= 5; fives++; }
  if (d !== 1) return null;
  const digits = Math.max(twos, fives);              // 분모 2^a·5^b → 소수 max(a, b) 자리
  const scale = safe(10 ** digits);
  const v = mul(a.n, scale / a.d);
  const sign = v < 0 ? '-' : '';
  const s = String(Math.abs(v)).padStart(digits + 1, '0');
  const int = s.slice(0, s.length - digits);
  const dec = s.slice(s.length - digits).replace(/0+$/, '');
  return `${sign}${int}${dec ? `.${dec}` : ''}`;
}

/** 십진 문자열(예: '82.12' · '1741559.5' · '3') → 분수. 형식이 틀리면 null. */
export function parseDecimal(s) {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(s));
  if (!m) return null;
  const dec = m[3] ?? '';
  const n = Number(`${m[2]}${dec}`);
  return frac(m[1] ? -n : n, 10 ** dec.length);
}

// ---------------------------------------------------------------- 노동부 JS 식 재현(D22)
/**
 * 노동부 최저임금 모의계산기의 `Number(x.toFixed(2))` 와 같은 값을 정수 «1/100» 로 돌려준다(MW-HOURS).
 * x 는 노동부 JS 와 같은 부동소수 연산 순서로 만든 값이어야 한다(core/minwage.mjs). toFixed 는 x 의 정확한 이진값을 반올림하므로
 * 정확한 분수 반올림과 갈리는 입력이 있다(예: 주 15시간 45분 → 82.12, 수학 반올림 82.13 · 사례 MW-16) — 노동부와 같은 쪽을 따른다.
 */
export function moelFixed2Centi(x) {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) throw new RangeError(`0 이상의 유한수: ${x}`);
  return safe(Number(x.toFixed(2).replace('.', '')));
}
