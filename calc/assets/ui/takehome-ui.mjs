// [층 ui] 세후 월급 계산기 화면(시안 v2 세후 화면 + 구현계획서 v1 §9) — 방향(세전 → 실수령액 · 목표 실수령액 → 필요한 세전) · 가족 1~11명 · 8~20세 자녀
// · 원천징수 80/100/120% · 비과세 항목별 칸(식대·보육·자가운전·기타) · «고급» 생산직 연장·야간·휴일근로수당.
// 계산은 core 만 부른다(takeHome · grossForNet · 닿지 않으면 maxNetInRange). 결과는 textContent 로만 · 결과 카드는 버튼을 눌러야 그린다. 입력값은 저장·전송하지 않는다.
import { takeHome, PAY_ASSUMPTION, PAY_DISCLAIMER } from '../core/payroll.mjs';
import { grossForNet, maxNetInRange, ABOVE_TARGET_NOTICE } from '../core/net-to-gross.mjs';
import { CURRENT_PAY_MONTH } from '../data/wht-params.mjs';
import * as ui from './common-ui.mjs';
import { monthText, nonTaxInput, deductionRows, nonTaxRows, takeHomeSteps, searchStepText, unreachableText, staleRateNotice } from './takehome-view.mjs';

const $ = (id) => document.getElementById(id);
const AS_OF = $('calc-main')?.dataset.asOf ?? '';
const PAY_MONTH = CURRENT_PAY_MONTH;
const GUIDE = { gross: '세전 월급을 넣고 «실수령액 계산하기»를 누르면 공제 내역과 실수령액을 보여 드립니다.', net: '목표 실수령액을 넣고 «필요한 세전 월급 계산하기»를 누르면 필요한 세전 월급을 보여 드립니다.' };
const FIELD_IDS = {
  gross: 'th-amount', targetNet: 'th-amount', family: 'th-family', children: 'th-children',
  'nonTax.meal': 'th-nt-meal', 'nonTax.childcare': 'th-nt-care', 'nonTax.childrenUnder6': 'th-nt-kids', 'nonTax.carAllowance': 'th-nt-car',
  'nonTax.other': 'th-nt-other', 'nonTax.production.amount': 'th-prod-amount', 'nonTax.production.ytdTaxFree': 'th-prod-ytd',
};
const state = { direction: 'gross', rate: 100 };

/** 넘침·음수로 받지 않은 금액 칸이 지금 보이는 영역에 남아 있나(숨은 «고급» 칸은 보지 않는다). */
const visibleInputErrors = (form) => [...form.querySelectorAll('[data-input-error]')].some((el) => !el.closest('[hidden]'));

function readInput() {
  const checked = (id) => $(id).checked;
  return {
    payMonth: PAY_MONTH, family: $('th-family').value, children: $('th-children').value, ratePercent: state.rate,
    nonTax: nonTaxInput({
      meal: $('th-nt-meal').value, mealInKind: checked('th-nt-meal-inkind'),
      childcare: $('th-nt-care').value, childrenUnder6: $('th-nt-kids').value,
      carAllowance: $('th-nt-car').value, carOwn: checked('th-nt-car-own'), carSelf: checked('th-nt-car-self'), carBiz: checked('th-nt-car-biz'), carStd: checked('th-nt-car-std'),
      other: $('th-nt-other').value, otherQualified: checked('th-nt-other-ok'),
      advanced: checked('th-adv-on'), prodQualified: checked('th-prod-ok'), prodAmount: $('th-prod-amount').value, prodYtd: $('th-prod-ytd').value,
    }),
  };
}

// ---------------------------------------------------------------- 결과 카드
function breakdownBlock(title, b) {
  const box = ui.node('div', 'card-subblock');
  box.append(ui.node('p', 'card-subblock-title', title));
  const rows = deductionRows(b).map(([k, n]) => ui.kvRow(k, ui.wonText(n)));
  rows.push(ui.kvRow('공제 합계', ui.wonText(b.deductionTotal), { strong: true }));
  box.append(ui.kvList(rows));
  return box;
}

function nonTaxBlock(items) {
  const rows = nonTaxRows(items);
  if (!rows.length) return null;
  const box = ui.node('div', 'card-subblock');
  box.append(ui.node('p', 'card-subblock-title', '비과세 수당'), ui.kvList(rows.map(([k, v]) => ui.kvRow(k, v))));
  return box;
}

const foot = () => ui.cardFoot([`기준일 ${ui.koDate(AS_OF)} · ${monthText(PAY_MONTH)} 지급분 요율 · 근로소득 간이세액표(2026.3.1. 이후)`, PAY_ASSUMPTION, PAY_DISCLAIMER]);

function showError(card, r) {
  const id = FIELD_IDS[r.field] ?? (String(r.field ?? '').startsWith('nonTax') ? null : 'th-amount');
  if (id) ui.setFieldError($(id), r.reason);
  ui.errorCard(card, r.reason);
}

function renderGross(card, input, amount) {
  const r = takeHome({ ...input, gross: amount });
  if (!r.ok) return showError(card, r);
  const parts = [ui.node('p', 'card-eyebrow', '예상 실수령액(월)'), ui.node('p', 'result-main num', ui.wonText(r.net))];
  parts.push(ui.kvList([
    ui.kvRow('세전 월급', ui.wonText(r.gross)),
    ui.kvRow('비과세', ui.wonText(r.taxFree)),
    ui.kvRow('과세급여(세전 − 비과세)', ui.wonText(r.taxablePay)),
  ]));
  parts.push(breakdownBlock('공제 내역', r));
  const nt = nonTaxBlock(r.nonTax);
  if (nt) parts.push(nt);
  if (r.warnings.length) parts.push(ui.alertList(r.warnings.map((w) => w.message)));
  parts.push(ui.stepsExpander('th-steps', takeHomeSteps(r, Number(input.family))), foot());
  card.replaceChildren(...parts);
}

function renderNet(card, input, amount) {
  const r = grossForNet({ ...input, targetNet: amount });
  if (!r.ok) {
    if (!r.unreachable) return showError(card, r);
    ui.setFieldError($('th-amount'), r.reason);
    return card.replaceChildren(ui.node('p', 'card-eyebrow', '확인해 주세요'), ui.node('p', 'card-error', r.reason), ui.alertList([unreachableText(maxNetInRange(input))]), foot());
  }
  const b = r.breakdown;
  const parts = [ui.node('p', 'card-eyebrow', '필요한 세전 월급'), ui.node('p', 'result-main num', ui.wonText(r.gross))];
  const rows = [ui.kvRow('목표 실수령액', ui.wonText(Number(amount)))];
  rows.push(ui.kvRow('이 세전 월급의 실수령액', ui.wonText(r.net), { strong: true }));
  if (r.excess > 0) rows.push(ui.kvRow('목표보다 많은 금액', ui.wonText(r.excess)));
  if (b.taxFree > 0) rows.push(ui.kvRow('비과세', ui.wonText(b.taxFree)));
  parts.push(ui.kvList(rows), breakdownBlock('공제 내역(이 세전 월급 기준)', b));
  const nt = nonTaxBlock(r.nonTax);   // 비과세 항목별 내역(정방향 카드와 같게 — agy P2-2)
  if (nt) parts.push(nt);
  const alerts = [...(r.aboveTargetNotice ? [ABOVE_TARGET_NOTICE] : []), ...r.warnings.map((w) => w.message)];
  if (alerts.length) parts.push(ui.alertList(alerts));
  parts.push(ui.stepsExpander('th-steps', [searchStepText(r), ...takeHomeSteps(b, Number(input.family))]), foot());
  card.replaceChildren(...parts);
}

function render() {
  const form = $('th-form');
  const card = $('th-result');
  ui.clearFieldErrors(form);
  if (visibleInputErrors(form)) return ui.errorCard(card, '표시된 칸을 확인해 주세요.');
  const amountEl = $('th-amount');
  if (amountEl.value.trim() === '') {
    ui.setFieldError(amountEl, '금액을 넣어 주세요');
    return ui.errorCard(card, state.direction === 'gross' ? '세전 월급을 넣어 주세요.' : '목표 실수령액을 넣어 주세요.');
  }
  const input = readInput();
  const amount = ui.amountOf(amountEl);
  return state.direction === 'gross' ? renderGross(card, input, amount) : renderNet(card, input, amount);
}

// ---------------------------------------------------------------- 연결
function setDirection(dir) {
  state.direction = dir;
  document.querySelectorAll('[data-direction]').forEach((b) => {
    const on = b.dataset.direction === dir;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  for (const id of ['th-amount-label', 'th-submit']) $(id).textContent = $(id).dataset[dir === 'gross' ? 'labelGross' : 'labelNet'];
  $('th-amount-help').textContent = $('th-amount-help').dataset[dir === 'gross' ? 'helpGross' : 'helpNet'];
  ui.clearFieldErrors($('th-form'));
  $('th-result').replaceChildren(ui.node('p', 'card-note', GUIDE[dir]));   // 방향을 바꾸면 이전 결과를 지운다(다른 뜻의 숫자가 남지 않게)
}

/** 원천징수 비율: 기본 라디오(같은 name — 방향키·초점은 브라우저 몫, S3 리뷰 C8). 칩 모양(is-active)만 고른 칸을 따라간다. */
function setupRate() {
  const radios = document.querySelectorAll('input[name="th-rate"]');
  const sync = () => radios.forEach((r) => {
    r.closest('.chip').classList.toggle('is-active', r.checked);
    if (r.checked) state.rate = Number(r.value);
  });
  radios.forEach((r) => r.addEventListener('change', sync));
  sync();
}

function setupReveal(checkId, panelId) {
  const box = $(checkId);
  const sync = () => {
    const panel = $(panelId);
    panel.hidden = !box.checked;
    if (panel.hidden) {   // 숨기는 칸의 오류 표시는 지운다 — 보이지 않는 칸이 계산을 막지 않게(값은 «고급»을 끄면 계산에 넣지 않는다)
      panel.querySelectorAll('[aria-invalid]').forEach((el) => { delete el.dataset.inputError; ui.setFieldError(el, null); });
    }
  };
  box.addEventListener('change', sync);
  sync();
}

function setupHelp() {
  document.querySelectorAll('.help-btn').forEach((btn) => btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    $(btn.getAttribute('aria-controls')).hidden = !open;
  }));
}

/** 기준 지급월이 지났으면(방문자 기기의 오늘 월 기준) 입력 화면 위에 갱신 경고를 띄운다(§6.1 · C5). */
function showStaleNotice() {
  const now = new Date();
  const msg = staleRateNotice(PAY_MONTH, { year: now.getFullYear(), month: now.getMonth() + 1 });
  if (!msg) return;
  $('th-stale-text').textContent = msg;
  $('th-stale').hidden = false;
}

// 6세 이하 자녀 수 칸은 입력을 고치지 않는다 — 넣은 글 그대로 core 가 0~10 정수인지 보고, 밖이면 그 칸에 안내(C1).
function init() {
  if (!$('take-home')) return;
  document.querySelectorAll('#take-home [data-amount]').forEach(ui.bindAmountInput);
  showStaleNotice();
  document.querySelectorAll('[data-direction]').forEach((b) => b.addEventListener('click', () => setDirection(b.dataset.direction)));
  setupRate();
  setupReveal('th-adv-on', 'th-adv-fields');
  setupHelp();
  $('th-form').addEventListener('submit', (e) => { e.preventDefault(); render(); });
  setDirection('gross');
}

init();
