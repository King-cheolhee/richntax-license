// [층 ui] 최저임금 계산기 화면(시안 v2 이식 + 구현계획서 v1 §9) — 세 방식: 월급 환산 · 우리 월급 최저임금 확인(기본) · 예산 → 근로시간.
// 계산은 core 만 부른다(minWageBasis · notifiedMonthly · checkMinWage · budgetWeeklyHours · annualToMonthly). 결과는 textContent 로만 넣는다.
// 시계는 화면만 읽는다(v1 §6.1): 연도 기본값 = 기기 연도(자료 범위 안으로) · 기기 연도가 자료 마지막 연도를 넘으면 «새 기준 전» 안내.
// 입력값은 저장·전송하지 않는다(localStorage·fetch 없음).
import { MINWAGE_RATES, MONTHLY_HOURS_RULE as HOURS_RULE } from '../data/minwage-rates.mjs';
import { minWageBasis, notifiedMonthly, checkMinWage, DISCLAIMER } from '../core/minwage.mjs';
import { budgetWeeklyHours } from '../core/minwage-budget.mjs';
import { annualToMonthly } from '../core/nontax.mjs';
import { parseWeeklyTime } from '../core/limits.mjs';
import { frac, fracCmp, fracMul, fracToDecimal } from '../core/money.mjs';
import * as ui from './common-ui.mjs';
import { planPeriodSwitch, PERIOD_OVER_NOTE } from './input-rules.mjs';
import { excludedRows, taxFreeUncheckedText, perMonthLabel, wonDisplay, floorWon } from './minwage-view.mjs';

const $ = (id) => document.getElementById(id);
const FIRST_YEAR = MINWAGE_RATES[0].year;
const LAST_YEAR = MINWAGE_RATES[MINWAGE_RATES.length - 1].year;
const AS_OF = $('calc-main')?.dataset.asOf ?? '';
const state = { period: 'month', unit: 30, checked: false };   // checked = «최저임금 확인하기»를 한 번이라도 눌렀나(그 전엔 판정 카드를 그리지 않는다)
const CHECK_GUIDE = '금액을 넣고 «최저임금 확인하기»를 누르면 충족·미달을 보여 드립니다.';
const rateOf = (y) => MINWAGE_RATES.find((r) => r.year === y);
const pct = (r) => `${fracToDecimal(fracMul(frac(r.num, r.den), frac(100)))}%`;

// ---------------------------------------------------------------- 입력 읽기
/** 주 소정근로시간: '40' · '15:30' → 분. */
function readHours(input) {
  const s = input.value.trim().replace(/\s*시간$/, '');
  const r = /^\d{1,2}$/.test(s) ? parseWeeklyTime(`${s}:00`) : parseWeeklyTime(s);
  if (!r.ok) ui.setFieldError(input, r.reason);
  return r.ok ? r.value : null;
}

/** 금액 칸 → 월 금액(연 기준이면 ÷ 12 원 미만 버림, NT-ANNUAL). 형식 오류는 core 가 돌려준 사유로 칸 아래에. */
function readMonthly(input) {
  const text = ui.amountOf(input);
  if (state.period === 'month') return text;
  const r = annualToMonthly(text);
  if (!r.ok) { ui.setFieldError(input, r.reason); return null; }
  return r.monthly;
}

const yearOf = (select) => Number(select.value);

// ---------------------------------------------------------------- 공통 카드 조각
function basisFoot(year) {
  return ui.cardFoot([
    `기준: ${year}년 ${rateOf(year).notice} · 기준일 ${ui.koDate(AS_OF)}`,
    '월 기준시간은 고용노동부 최저임금 모의계산기와 같은 식((주 소정 + 주휴) × 365 ÷ 84, 소수 둘째 자리)입니다.',
    DISCLAIMER,
  ]);
}

const hoursOf = (centi) => `${Math.trunc(centi / 100)}.${String(centi % 100).padStart(2, '0')}시간`;   // 1/100시간 → 소수 둘째 자리(47.80)
const holidayText = (f) => `${ui.decText(f)}시간`;

// ---------------------------------------------------------------- (가) 월급 환산
function renderConvert() {
  const form = $('mw-a-form');
  const card = $('mw-a-result');
  ui.clearFieldErrors(form);
  const year = yearOf($('mw-a-year'));
  const minutes = readHours($('mw-a-hours'));
  if (minutes === null) return ui.errorCard(card, '주 소정근로시간을 확인해 주세요.');
  const b = minWageBasis(year, minutes);
  if (!b.ok) return ui.errorCard(card, b.reason);
  const n = notifiedMonthly(year);
  card.replaceChildren(
    ui.node('p', 'card-eyebrow', `${year}년 주 ${ui.minutesText(minutes)} 최소 월급`),
    ui.node('p', 'result-main num', ui.wonText(b.minPay)),
    ui.kvList([
      ui.kvRow('시급(최저임금)', ui.wonText(b.hourlyWage)),
      ui.kvRow('주휴시간', holidayText(b.weeklyHolidayHours)),
      ui.kvRow('월 기준시간', hoursOf(b.monthlyHoursCenti)),
      ui.kvRow('고시 월 환산액(209시간, 참고)', ui.wonText(n.notifiedMonthly)),
    ]),
    ui.stepsExpander('mw-a-steps', [
      `주휴시간 = ${minutes >= HOURS_RULE.holidayMinWeeklyMinutes ? `주 ${ui.minutesText(Math.min(minutes, HOURS_RULE.holidayCapWeeklyMinutes))} ÷ ${HOURS_RULE.holidayDivisor}` : '주 15시간 미만이라 0'} = ${holidayText(b.weeklyHolidayHours)}`,
      `월 기준시간 = (주 ${ui.minutesText(minutes)} + 주휴 ${holidayText(b.weeklyHolidayHours)}) × 365 ÷ 84 → ${hoursOf(b.monthlyHoursCenti)}`,
      `최소 월급 = 시급 ${ui.wonText(b.hourlyWage)} × ${hoursOf(b.monthlyHoursCenti)} → 원 단위 올림 ${ui.wonText(b.minPay)}`,
      '고시 월 환산액은 주 40시간(유급 주휴 포함 월 209시간) 기준 금액이라 참고로만 보여 드립니다.',
    ]),
    basisFoot(year),
  );
}

// ---------------------------------------------------------------- (나) 최저임금 확인
const CHECK_FIELDS = {
  year: 'mw-b-year', weeklyMinutes: 'mw-b-hours', basePay: 'mw-b-base', monthlyAllowances: 'mw-b-allow', monthlyBonus: 'mw-b-bonus',
  otherWelfare: 'mw-b-welfare', meal: 'mw-nt-meal', carAllowance: 'mw-nt-car', childcare: 'mw-nt-care', other: 'mw-nt-other', childrenUnder6: 'mw-nt-kids',
};
const checked = (id) => $(id).checked === true;

function checkInput() {
  const minutes = readHours($('mw-b-hours'));
  const amounts = {};
  for (const [key, id] of Object.entries(CHECK_FIELDS)) {
    if (key === 'year' || key === 'weeklyMinutes' || key === 'childrenUnder6') continue;
    amounts[key] = readMonthly($(id));
  }
  if (minutes === null || Object.values(amounts).includes(null)) return null;
  return {
    year: yearOf($('mw-b-year')), weeklyMinutes: minutes,
    basePay: amounts.basePay, monthlyAllowances: amounts.monthlyAllowances, monthlyBonus: amounts.monthlyBonus, otherWelfare: amounts.otherWelfare,
    nonTax: {
      meal: amounts.meal, mealInKind: checked('mw-nt-meal-inkind'), mealAttendanceLinked: checked('mw-nt-meal-attend'),
      carAllowance: amounts.carAllowance,
      carChecks: { ownOrLeasedInOwnName: checked('mw-nt-car-own'), drivesSelf: checked('mw-nt-car-self'), businessUse: checked('mw-nt-car-biz'), companyStandardInsteadOfActualCost: checked('mw-nt-car-std') },
      childcare: amounts.childcare, childrenUnder6: $('mw-nt-kids').value.trim() || '0',
      other: amounts.other, otherQualified: checked('mw-nt-other-ok'),
    },
  };
}

function renderCheck() {
  const form = $('mw-b-form');
  const card = $('mw-b-result');
  ui.clearFieldErrors(form);
  if (ui.hasInputErrors(form)) return ui.errorCard(card, '표시된 칸을 확인해 주세요.');
  const input = checkInput();
  if (!input) return ui.errorCard(card, '표시된 칸을 확인해 주세요.');
  const r = checkMinWage(input);
  if (!r.ok) {
    ui.setFieldError($(CHECK_FIELDS[r.field]), r.reason);
    return ui.errorCard(card, r.reason);
  }
  const y = input.year;
  const won = wonDisplay(r.includedAmount, r.monthlyMinWage, r.met);   // 카드 금액은 원 단위만(D31) — 판정은 r.met 그대로
  const status = ui.node('div', 'status-row');
  status.append(
    ui.node('span', r.met ? 'status-pill' : 'status-pill is-short', r.met ? '충족' : '미달'),
    ui.node('span', 'status-text', r.met ? '최저임금 이상입니다' : '최저임금보다 적습니다'),
  );
  const rows = [
    ui.kvRow('최저임금 산입액', ui.wonText(won.included), { strong: true }),
    ui.kvRow(`${y}년 월 최저임금(본인 월 기준시간)`, ui.wonText(won.minWage)),
    ui.kvRow('차액', ui.fracWonText(frac(won.diff), true)),
    ui.kvRow('월 기준시간', hoursOf(r.monthlyHoursCenti)),
  ];
  const pcts = { bonus: pct(rateOf(y).bonusExcl), welfare: pct(rateOf(y).welfareExcl) };
  for (const [label, f] of excludedRows(r, Number(input.monthlyBonus), pcts)) rows.push(ui.kvRow(label, ui.wonText(floorWon(f))));
  if (r.nonTax.total > 0) {
    rows.push(ui.kvRow('비과세 수당 중 최저임금 산입', ui.wonText(r.nonTax.mwIncluded)));
    rows.push(r.nonTax.taxFree === null ? ui.kvRow(taxFreeUncheckedText(y), '') : ui.kvRow('비과세 수당 중 세금 비과세', ui.wonText(r.nonTax.taxFree)));
  }
  rows.push(ui.kvRow('고시 월 환산액(209시간, 참고)', ui.wonText(r.notifiedMonthly)));
  const messages = [...r.messages, ...r.nonTax.warnings.map((w) => w.message)];
  const parts = [status, ui.kvList(rows)];
  if (messages.length) parts.push(ui.alertList(messages));
  parts.push(ui.stepsExpander('mw-b-steps', [
    `월 기준시간 = (주 ${ui.minutesText(input.weeklyMinutes)} + 주휴 ${holidayText(r.weeklyHolidayHours)}) × 365 ÷ 84 → ${hoursOf(r.monthlyHoursCenti)}`,
    `월 최저임금 = 시급 ${ui.wonText(r.hourlyWage)} × ${hoursOf(r.monthlyHoursCenti)} = ${ui.fracWonText(r.monthlyMinWage)} → 원 단위 올림 ${ui.wonText(won.minWage)}`,
    `정기상여 산입 = 상여 − 미산입 기준액(월 최저임금 × ${pcts.bonus}) → ${ui.fracWonText(r.bonusIncluded)}`,
    `현금 복리후생 산입 = (그 밖의 복리후생비 + 비과세 중 산입분 ${ui.wonText(r.nonTax.mwIncluded)}) − 미산입 기준액(월 최저임금 × ${pcts.welfare}) → ${ui.fracWonText(r.welfareIncluded)}`,
    `산입액 = 기본급 + 정기 수당 + 상여 산입 + 복리후생 산입 = ${ui.fracWonText(r.includedAmount)} → 원 단위 버림 ${ui.wonText(won.included)}`,
    `판정은 원 미만까지 정확한 값으로 비교합니다: 산입액 ${ui.fracWonText(r.includedAmount)} ${fracCmp(r.includedAmount, r.monthlyMinWage) >= 0 ? '≥' : '<'} 월 최저임금 ${ui.fracWonText(r.monthlyMinWage)} → ${r.met ? '충족' : '미달'}`,
  ]));
  parts.push(basisFoot(y));
  card.replaceChildren(...parts);
}

function updateRatioNote() {
  const note = $('mw-b-ratio-note');
  const r = rateOf(yearOf($('mw-b-year')));
  const has = r.bonusExcl.num > 0 || r.welfareExcl.num > 0;
  note.hidden = !has;
  note.textContent = has
    ? `${r.year}년에는 매월 정기상여금 중 월 최저임금의 ${pct(r.bonusExcl)}, 현금 복리후생비 중 ${pct(r.welfareExcl)}를 넘는 부분만 최저임금에 들어갑니다(최저임금법 부칙 <제15666호> 제2조).`
    : '';
}

// ---------------------------------------------------------------- (다) 예산 → 근로시간
const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, text) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}

/** 주휴 문턱 그림: 지금 시간의 최소 지급액 → 주 15시간의 최소 지급액. */
function thresholdChart(nowMin, nowPay, thresholdPay) {
  const wrap = ui.node('div', 'step-chart-wrap');
  const svg = svgEl('svg', { width: 360, height: 150, viewBox: '0 0 360 150', role: 'img',
    'aria-label': `주 ${ui.minutesText(nowMin)} ${ui.wonText(nowPay)}에서 주 15시간 ${ui.wonText(thresholdPay)}으로 주휴시간 때문에 금액이 오릅니다` });
  svg.append(
    svgEl('line', { x1: 28, y1: 120, x2: 332, y2: 120, stroke: '#C3CEE6', 'stroke-width': 1.2 }),
    svgEl('line', { x1: 100, y1: 120, x2: 100, y2: 82, stroke: '#8CB6FF', 'stroke-width': 1.8 }),
    svgEl('circle', { cx: 100, cy: 82, r: 4.5, fill: '#8CB6FF' }),
    svgEl('text', { x: 100, y: 68, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-size': 13, 'font-weight': 700 }, ui.wonText(nowPay)),
    svgEl('text', { x: 100, y: 138, 'text-anchor': 'middle', fill: '#C3CEE6', 'font-size': 11.5 }, `주 ${ui.minutesText(nowMin)}`),
    svgEl('line', { x1: 100, y1: 82, x2: 256, y2: 42, stroke: '#C3CEE6', 'stroke-width': 1.4, 'stroke-dasharray': '4 4' }),
    svgEl('line', { x1: 256, y1: 120, x2: 256, y2: 42, stroke: '#8CB6FF', 'stroke-width': 1.8 }),
    svgEl('circle', { cx: 256, cy: 42, r: 4.5, fill: '#8CB6FF' }),
    svgEl('text', { x: 256, y: 28, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-size': 13, 'font-weight': 700 }, ui.wonText(thresholdPay)),
    svgEl('text', { x: 256, y: 138, 'text-anchor': 'middle', fill: '#C3CEE6', 'font-size': 11.5 }, '주 15시간'),
  );
  wrap.append(svg);
  return wrap;
}

function renderBudget() {
  const form = $('mw-c-form');
  const card = $('mw-c-result');
  ui.clearFieldErrors(form);
  if (ui.hasInputErrors(form)) return ui.errorCard(card, '예산 칸을 확인해 주세요.');
  const budgetInput = $('mw-c-budget');
  const budget = readMonthly(budgetInput);
  if (budget === null) return ui.errorCard(card, '예산 칸을 확인해 주세요.');
  const year = yearOf($('mw-c-year'));
  const r = budgetWeeklyHours({ year, budget, unitMinutes: state.unit });
  if (!r.ok) {
    if (r.firstUnitPay === undefined) { ui.setFieldError(budgetInput, r.reason); return ui.errorCard(card, r.reason); }
    return ui.errorCard(card, `${r.reason}. 가장 짧은 단위(주 ${ui.minutesText(r.firstUnitMinutes)})의 최소 지급액은 ${ui.wonText(r.firstUnitPay)}입니다.`);
  }
  const rows = [
    ui.kvRow('월 기준시간', hoursOf(r.monthlyHoursCenti)),
    ui.kvRow(perMonthLabel('최소 지급액', state.period), ui.wonText(r.minPay), { strong: true }),
    ui.kvRow(perMonthLabel('남는 예산', state.period), ui.wonText(r.budget - r.minPay)),
  ];
  if (r.next) rows.push(ui.kvRow(`다음 단위(주 ${ui.minutesText(r.next.weeklyMinutes)})`, ui.wonText(r.next.minPay)));
  const messages = [...r.messages];
  if (r.belowHolidayThreshold) messages.push(`주 15시간이면 주휴시간이 더해져 최소 지급액이 월 ${ui.wonText(r.thresholdPay)}입니다.`);
  const parts = [
    ui.node('p', 'card-eyebrow', `${year}년 · ${state.unit === 30 ? '30분' : '1분'} 단위 · 쓸 수 있는 주 소정근로시간`),
    ui.node('p', 'result-main num', `주 ${ui.minutesText(r.weeklyMinutes)} · 주휴 ${holidayText(r.weeklyHolidayHours)}`),
    ui.kvList(rows),
  ];
  if (messages.length) parts.push(ui.alertList(messages));
  if (r.belowHolidayThreshold) parts.push(thresholdChart(r.weeklyMinutes, r.minPay, r.thresholdPay));
  parts.push(basisFoot(year));
  card.replaceChildren(...parts);
}

// ---------------------------------------------------------------- 연결
const RENDER = { convert: renderConvert, check: renderCheck, budget: renderBudget };

function setupYears() {
  const deviceYear = new Date().getFullYear();
  const pick = Math.min(Math.max(deviceYear, FIRST_YEAR), LAST_YEAR);
  document.querySelectorAll('[data-year-select]').forEach((sel) => {
    sel.replaceChildren(...MINWAGE_RATES.map((r) => {
      const o = ui.node('option', '', `${r.year}년`);
      o.value = String(r.year);
      o.selected = r.year === pick;
      return o;
    }));
  });
  $('mw-stale').hidden = deviceYear <= LAST_YEAR;
}

function setupSubmodes() {
  const chips = document.querySelectorAll('[data-submode]');
  chips.forEach((chip) => chip.addEventListener('click', () => {
    const mode = chip.dataset.submode;
    chips.forEach((c) => {
      const on = c === chip;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.submode-panel').forEach((p) => p.classList.toggle('is-visible', p.id === `submode-${mode}`));
    $('mw-period-bar').hidden = mode === 'convert';
  }));
}

/** 월 ↔ 연 기준: 칸 이름을 바꾸고 이미 넣은 금액을 × 12 / ÷ 12(원 미만 버림)로 옮긴다.
 *  × 12 가 10억을 넘는 칸이 하나라도 있으면 아무 칸도·기준도 바꾸지 않고 넘는 칸에 안내(input-rules.planPeriodSwitch). */
function setupPeriod() {
  const btns = document.querySelectorAll('[data-period]');
  btns.forEach((btn) => btn.addEventListener('click', () => {
    const next = btn.dataset.period;
    if (next === state.period) return;
    const inputs = [...document.querySelectorAll('[data-period-input]')];
    const plan = planPeriodSwitch(inputs.map(ui.amountOf), next);
    if (!plan.ok) { plan.over.forEach((i) => ui.setFieldError(inputs[i], PERIOD_OVER_NOTE)); return; }
    inputs.forEach((input, i) => { if (plan.values[i] !== null) ui.setAmount(input, plan.values[i]); });
    state.period = next;
    btns.forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
    document.querySelectorAll('[data-label-month]').forEach((l) => { l.textContent = l.dataset[next === 'year' ? 'labelYear' : 'labelMonth']; });
    renderConvert();
    renderBudget();
    if (state.checked) renderCheck();
  }));
}

function setupUnits() {
  const chips = document.querySelectorAll('[data-timeunit]');
  chips.forEach((chip) => chip.addEventListener('click', () => {
    state.unit = Number(chip.dataset.timeunit);
    chips.forEach((c) => { c.classList.toggle('is-active', c === chip); c.setAttribute('aria-checked', String(c === chip)); });
    renderBudget();
  }));
}

function setupHelp() {
  document.querySelectorAll('.help-btn').forEach((btn) => btn.addEventListener('click', () => {
    const panel = $(btn.getAttribute('aria-controls'));
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
  }));
}

function init() {
  if (!$('minimum-wage')) return;
  setupYears();
  setupSubmodes();
  setupPeriod();
  setupUnits();
  setupHelp();
  document.querySelectorAll('[data-amount]').forEach(ui.bindAmountInput);
  $('mw-b-year').addEventListener('change', updateRatioNote);
  updateRatioNote();
  for (const [key, form] of [['convert', 'mw-a-form'], ['check', 'mw-b-form'], ['budget', 'mw-c-form']]) {
    $(form).addEventListener('submit', (e) => { e.preventDefault(); if (key === 'check') state.checked = true; RENDER[key](); });
  }
  renderConvert();
  renderBudget();
  $('mw-b-result').replaceChildren(ui.node('p', 'card-note', CHECK_GUIDE));   // 판정은 버튼을 눌러야(예시 금액이 판정처럼 보이지 않게)
}

init();
