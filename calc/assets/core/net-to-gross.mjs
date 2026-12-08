// [층 core] 역산 B — 목표 실수령액 → 필요한 세전 월급(구현계획서 v1 §4.1 «N2G 역산 B» · §4.3).
// 진입 함수: grossForNet(첫 도달 세전) · maxNetInRange(지원 범위 안 최대 세후 — 달성 불가 판정 기준 · N-5).
// 근거: 조건(가족·자녀·비율·비과세·지급월)을 고정하면 총공제 D(G)는 세전 G에 대해 줄지 않는다 → F(G + k) ≤ F(G) + k.
//   탐색 G = max(G_min, 목표) → n = F(G) → n ≥ 목표면 반환, 아니면 G += (목표 − n). 건너뛴 G′ 는 F(G′) ≤ F(G) + (G′ − G) < 목표라 최소성이 보장된다.
//   세후는 세전에 대해 줄 수 있다(보험료 10원 계단 · 1천만 원 단일 행 · 산식 구간 경계) — 그래서 «세전 1억의 세후»가 최대가 아니다.
import { INSURANCE_RATES as INS } from '../data/insurance-rates.mjs';
import { PAYROLL_LIMITS } from '../data/wht-params.mjs';
import { add, sub, floorDiv } from './money.mjs';
import { checkAmount } from './limits.mjs';
import { splitNonTax } from './nontax.mjs';
import { rawTakeHome, PAY_ASSUMPTION, NO_NONTAX_DATA } from './payroll.mjs';
import { checkPayMonth, pickByMonth } from './pay-month.mjs';

const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');   // 안내 글의 금액(core 보조 함수는 export 하지 않는다 — payroll.mjs 와 같은 한 줄)
export const N2G_MAX_EVALUATIONS = 1000;
export const ABOVE_TARGET_NOTICE = '지원 범위의 가장 작은 세전 월급에서 이미 목표 실수령액을 넘습니다 — 그 세전 월급과 넘는 금액을 보여 드립니다.';
const UNREACHABLE = `지원 범위(세전 ${commas(PAYROLL_LIMITS.grossMax)}원 이하)로는 이 실수령액에 닿지 않습니다`;
const SCAN_WIDTH = 64;   // maxNetInRange: 이 폭 이하 구간은 1원씩 다 본다

/** 공통 준비: 비과세 나누기 · 지원 세전 범위 [G_min, G_max] · 원시 세후 F. */
function prepare(input) {
  const { payMonth, family, children, ratePercent, nonTax } = input ?? {};
  const m = checkPayMonth(payMonth);
  if (!m.ok) return m;
  const bounds = pickByMonth(INS.nationalPension.bounds, m.value);
  if (!bounds) return { ok: false, reason: `지급월 ${m.value}의 보험 요율 자료가 없습니다`, field: 'payMonth' };
  const nt = splitNonTax(nonTax ?? {});
  if (!nt.ok) return { ...nt, field: `nonTax.${nt.field}` };
  if (nt.taxFree === null) return { ok: false, reason: NO_NONTAX_DATA, field: 'nonTax' };   // 한도 자료 없음 — null 로 계산하지 않는다(C2)
  const base = { payMonth: m.value, family, children, ratePercent, taxFree: nt.taxFree };
  // 가족·자녀·비율 검사를 한 번 — 범위 밖 세전이 계산 함수에 들어가지 않게 안전한 고정값(세전·비과세 0)으로 한다(agy P1)
  const probe = rawTakeHome({ ...base, gross: 0, taxFree: 0 });
  if (!probe.ok) return probe;
  // G_min: 과세급여 ≥ 기준소득월액 하한 · 비과세 항목 합 ≤ 세전(takeHome 범위와 같게)
  const gMin = Math.max(add(nt.taxFree, bounds.min), nt.total);
  const gMax = PAYROLL_LIMITS.grossMax;
  if (gMin > gMax) {
    return { ok: false, reason: `비과세 수당 합계가 지원 범위(세전 ${commas(gMax)}원 이하)에 비해 커서 계산하지 않습니다 — 세전 월급에는 비과세 수당과 과세급여(최소 ${commas(bounds.min)}원)가 함께 들어갑니다`, field: 'nonTax' };
  }
  const F = (gross) => rawTakeHome({ ...base, gross });
  return { ok: true, gMin, gMax, F, nonTax: nt };
}

/**
 * 목표 실수령액 → 첫 도달 세전(G_min 부터 세어 세후 ≥ 목표인 첫 값). 입력 { payMonth, family, children, ratePercent, nonTax?, targetNet }.
 * → { ok:true, gross, net, excess(= 세후 − 목표 ≥ 0), aboveTargetNotice, evaluations, breakdown(rawTakeHome 결과), nonTax(항목별), warnings, assumption }
 *   | { ok:false, reason, unreachable? } — 목표 ≤ 0 · 형식 오류 · 지원 범위로 닿지 않음.
 */
export function grossForNet(input) {
  const t = checkAmount(input?.targetNet, '목표 실수령액');
  if (!t.ok) return { ...t, field: 'targetNet' };
  if (t.value <= 0) return { ok: false, reason: '목표 실수령액을 넣어 주세요(0원보다 커야 합니다)', field: 'targetNet' };
  const p = prepare(input);
  if (!p.ok) return p;
  const target = t.value;
  const start = Math.max(p.gMin, target);
  let G = start;
  for (let evaluations = 1; evaluations <= N2G_MAX_EVALUATIONS; evaluations++) {
    if (G > p.gMax) return { ok: false, unreachable: true, reason: UNREACHABLE, field: 'targetNet', evaluations: evaluations - 1 };
    const r = p.F(G);
    if (!r.ok) return r;
    if (r.net >= target) {
      const excess = sub(r.net, target);
      return {
        ok: true, gross: G, net: r.net, excess, aboveTargetNotice: excess > 0, evaluations,
        breakdown: r, nonTax: p.nonTax.items, warnings: p.nonTax.warnings, assumption: PAY_ASSUMPTION,
      };
    }
    G = add(G, sub(target, r.net));
  }
  return { ok: false, reason: `계산 횟수(${N2G_MAX_EVALUATIONS}회)를 넘었습니다 — 계산기 결함이니 알려 주세요`, field: 'targetNet' };
}

/**
 * 지원 범위 [G_min, 1억] 안 최대 세후(정확한 값). 입력은 grossForNet 과 같다(targetNet 없음). → { ok, maxNet, gMin, gMax, evaluations }
 * 가지치기: 구간 [a, b] 의 세후는 b − D(a) 를 넘지 않는다(D 는 줄지 않음) — 지금까지의 최댓값 이하면 그 구간은 보지 않는다. 위쪽 구간부터 본다.
 */
export function maxNetInRange(input) {
  const p = prepare(input);
  if (!p.ok) return p;
  let evaluations = 0;
  const net = (g) => { evaluations++; return p.F(g).net; };
  let best = net(p.gMax);
  const stack = [[p.gMin, p.gMax]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const fa = net(a);
    if (fa > best) best = fa;
    if (sub(b, sub(a, fa)) <= best) continue;   // b − D(a) ≤ best
    if (sub(b, a) <= SCAN_WIDTH) {
      for (let g = a + 1; g <= b; g++) { const v = net(g); if (v > best) best = v; }
      continue;
    }
    const mid = floorDiv(add(a, b), 2);
    stack.push([a + 1, mid], [mid + 1, b]);   // 위쪽 구간을 먼저 꺼낸다(최댓값을 빨리 키워 가지치기를 늘림 · a 는 이미 봤다)
  }
  return { ok: true, maxNet: best, gMin: p.gMin, gMax: p.gMax, evaluations };
}
