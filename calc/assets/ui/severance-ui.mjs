// [층 ui] 퇴직금 계산기 화면(시안 v2 이식 + 구현계획서 v1 §9 퇴직금·중간정산) — 첫 질문 제외기간(SEV-SCOPE) · 마지막 근무일로 3개월 구간(3~4칸, 날짜·일수)
// · 통상임금(선택, D24·D29) · 중간정산(정산시점·지급받은 날 · 영수증이 있으면 합산 칸).
// 계산은 core 만 부른다(severancePeriod · calcSeverance · retirementTax). 결과는 textContent 로만 · 결과 카드는 버튼을 눌러야 그린다.
// 금액 칸은 비워 두고(placeholder 0) 사용자가 실제 받은 금액을 넣는다(부분 달 추정값으로 채우지 않음, SEV-WIN). 입력값은 저장·전송하지 않는다.
import { severancePeriod, calcSeverance, SEVERANCE_DISCLAIMER } from '../core/severance.mjs';
import { retirementTax, TAX_ASSUMPTION, TAX_RANGE as RANGE } from '../core/severance-tax.mjs';
import { parseWeeklyTime } from '../core/limits.mjs';
import * as ui from './common-ui.mjs';
import { centiWonText, segmentLabel, dotDate, monthsText, takeHomeRow, severanceSteps, settledServiceText } from './severance-view.mjs';
import { REQUIRED_AMOUNT_MESSAGE, requiredAmountIds, blankIds, needsDailyHours } from './severance-form.mjs';
import { wireScopeLock, scopeCard } from './severance-scope.mjs';   // 첫 질문 «있었습니다»면 아래 입력 잠금 + 범위 밖 카드 · 처음 안내 GUIDE(D42①)
import { watchDateValue } from './date-watch.mjs';   // 날짜 칸 5개([data-date-field]) — 자동 하이픈·글자 수(D36④ · D39, date-field.mjs 를 함께 불러 이 화면의 이벤트보다 먼저 묶인다) · 확정 글 지켜보기(C1b)

const $ = (id) => document.getElementById(id);
const AS_OF = $('calc-main')?.dataset.asOf ?? '';
const TAX_RANGE = `${dotDate(RANGE.from)}~${dotDate(RANGE.to)}`;   // 페이지 «적용 자료»와 같은 전체 기간(D32③)
const FIELD_IDS = {
  hireDate: 'sev-hire', startDate: 'sev-hire', lastWorkDate: 'sev-last', weeklyMinutes: 'sev-hours', dailyMinutes: 'sev-daily',
  settlementDate: 'sev-mid-date', bonus12m: 'sev-bonus', annualLeavePay: 'sev-leave', monthlyOrdinaryWage: 'sev-ord',
  midPaidDate: 'sev-mid-paid', midStartDate: 'sev-mid-start', midPay: 'sev-mid-pay', prepaidTax: 'sev-mid-prepaid', excludedMonths: 'sev-mid-excl',
  addedMonths: 'sev-mid-added',
};
const kept = new Map();   // 창 토막(시작|끝) → 넣어 둔 금액 글(날짜를 바꿔 같은 토막이 다시 나오면 그대로)

// ---------------------------------------------------------------- 입력 읽기
/** 시간 칸: '40' · '15:30' → 분(형식이 틀리면 칸 아래 안내 + null). */
function readTime(input) {
  const s = input.value.trim().replace(/\s*시간$/, '');
  const r = /^\d{1,2}$/.test(s) ? parseWeeklyTime(`${s}:00`) : parseWeeklyTime(s);
  if (!r.ok) ui.setFieldError(input, r.reason.replace('주 소정근로시간', input.id === 'sev-daily' ? '1일 소정근로시간' : '주 소정근로시간'));
  return r.ok ? r.value : null;
}

const windowInputs = () => [...document.querySelectorAll('#sev-window input')];
const wagesTotal = () => windowInputs().reduce((s, i) => s + Number(ui.amountOf(i)), 0);
const fieldOf = (key) => (key === 'wages3m' ? windowInputs()[0] : $(FIELD_IDS[key]));
/** 넘침·음수로 받지 않은 금액 칸이 지금 보이는 영역에 남아 있나(숨은 펼침 영역의 칸은 보지 않는다). */
const visibleInputErrors = (form) => [...form.querySelectorAll('[data-input-error]')].some((el) => !el.closest('[hidden]'));

// ---------------------------------------------------------------- 3개월 구간 칸(마지막 근무일로)
function renderWindow(last) {   // last = 마지막 근무일 칸 글을 normalizeDateText 로 맞춘 값 — date-watch 가 비교에 쓴 같은 값(C2: 2025/11/30 을 친 채로도 그린다)
  const box = $('sev-window');
  windowInputs().forEach((i) => kept.set(i.dataset.key, i.value));
  const p = last ? severancePeriod({ hireDate: last, lastWorkDate: last, weeklyMinutes: 2400 }) : null;   // 창은 마지막 근무일만으로 정해진다
  if (!p?.ok) { box.replaceChildren(); updateTotal(); return; }
  box.replaceChildren(...p.windowSegments.map((seg, i) => {
    const row = ui.node('div', 'field window-row');
    const label = ui.node('label', 'window-label', segmentLabel(seg));
    const wrap = ui.node('div', 'input-wrap has-unit');
    const input = document.createElement('input');
    Object.assign(input, { id: `sev-w-${i}`, type: 'text', autocomplete: 'off', placeholder: '0' });
    input.setAttribute('inputmode', 'numeric');
    input.dataset.key = `${seg.start}|${seg.end}`;
    input.value = kept.get(input.dataset.key) ?? '';
    label.htmlFor = input.id;
    wrap.append(input, ui.node('span', 'unit-suffix', '원'));
    row.append(label, wrap);
    ui.bindAmountInput(input);
    input.addEventListener('input', updateTotal);
    return row;
  }));
  updateTotal();
}

function updateTotal() {
  const note = $('sev-window-total');
  const inputs = windowInputs();
  note.hidden = inputs.length === 0;
  note.textContent = inputs.length ? `3개월 임금 합계 ${ui.wonText(wagesTotal())} · ${inputs.length}칸` : '';
}

// ---------------------------------------------------------------- 결과 카드
function taxBlock(r, t) {
  const box = ui.node('div', 'card-subblock');
  box.append(ui.node('p', 'card-subblock-title', t?.merged ? '세금과 실수령액(중간정산 합산 정산)' : '세금과 실수령액'));
  if (!t.ok) { box.append(ui.alertList([`퇴직소득세를 계산하지 못했습니다: ${t.reason}`])); return box; }
  if (!t.supported) { box.append(ui.alertList([`${t.reason}(퇴직소득세 표 적용 퇴직일 ${TAX_RANGE}).`])); return box; }
  const rows = [];
  if (t.merged) rows.push(ui.kvRow('정산 근속', settledServiceText(t)));
  else rows.push(ui.kvRow('근속연수(세법)', `${t.serviceYears}년 · ${monthsText(t.serviceMonths)}(${dotDate(t.startDate)}부터)`));
  rows.push(ui.kvRow('퇴직소득세', ui.wonText(t.withheldIncomeTax)), ui.kvRow('지방소득세', ui.wonText(t.withheldLocalTax)));
  const th = takeHomeRow(r.severancePay, t);   // 음수면 숫자 대신 기납부 확인 안내(D32④) — 안내 글 모양(D33③)
  rows.push(ui.kvRow('예상 실수령액', th.text, { strong: true, note: th.note }));
  box.append(ui.kvList(rows));
  if (t.notice) box.append(ui.node('p', 'card-note', t.notice));   // 그 퇴직일 세율 줄의 안내(예: 2027 줄 «공포 전 기준», D32③)
  return box;
}

function computeTax(r) {
  const hireDate = $('sev-hire').value;
  const lastWorkDate = $('sev-last').value;
  // 이번 기산일 = 정산시점 다음 날(r.serviceStart) — 정산시점 ≤ 지급받은 날을 core 가 확인했으니 종전 지급일과 사이에 빈 기간이 생기지 않는다.
  const final = { startDate: $('sev-mid-on').checked ? r.serviceStart : hireDate, lastWorkDate, pay: r.severancePay };
  if (!$('sev-mid-on').checked) return retirementTax({ final });
  const mid = { startDate: hireDate, endDate: $('sev-mid-date').value, paidDate: $('sev-mid-paid').value };
  if (!$('sev-receipt').checked) return retirementTax({ final, mid });
  return retirementTax({
    final, receipt: true,
    mid: { ...mid, startDate: $('sev-mid-start').value || hireDate, pay: ui.amountOf($('sev-mid-pay')) },
    prepaidTax: ui.amountOf($('sev-mid-prepaid')),
    excludedMonths: $('sev-mid-excl').value.trim() || '0', addedMonths: $('sev-mid-added').value.trim() || '0',   // 빈칸 = 0개월
  });
}

function render() {
  const form = $('sev-form');
  const card = $('sev-result');
  ui.clearFieldErrors(form);
  if (visibleInputErrors(form)) return ui.errorCard(card, '표시된 칸을 확인해 주세요.');
  const scope = form.querySelector('input[name="sev-scope"]:checked')?.value;
  const midOn = $('sev-mid-on').checked;
  const weeklyMinutes = readTime($('sev-hours'));
  const dailyMinutes = needsDailyHours($('sev-ord').value) ? readTime($('sev-daily')) : undefined;   // 통상임금을 넣었을 때만
  if (weeklyMinutes === null || dailyMinutes === null) return ui.errorCard(card, '표시된 칸을 확인해 주세요.');
  const r = calcSeverance({
    scopeExcluded: scope === undefined ? undefined : scope === 'yes',
    hireDate: $('sev-hire').value, lastWorkDate: $('sev-last').value, weeklyMinutes, dailyMinutes,
    midSettlement: midOn ? { settlementDate: $('sev-mid-date').value, paidDate: $('sev-mid-paid').value } : undefined,
    wages3m: String(wagesTotal()), bonus12m: ui.amountOf($('sev-bonus')), annualLeavePay: ui.amountOf($('sev-leave')),
    monthlyOrdinaryWage: ui.amountOf($('sev-ord')) === '0' ? '' : ui.amountOf($('sev-ord')),
  });
  if (!r.ok) {
    if (r.field === 'scopeExcluded') $('sev-scope').scrollIntoView?.({ block: 'center' });
    else ui.setFieldError(fieldOf(r.field), r.reason);
    return ui.errorCard(card, r.reason);
  }
  if (r.scopeExcluded) return scopeCard(card, true);   // 잠금 때와 같은 카드(severance-scope.mjs)
  if (!r.computed) {
    const status = ui.node('div', 'status-row');
    status.append(ui.node('span', 'status-pill is-short', '지급 대상 아님'), ui.node('span', 'status-text', '퇴직금 지급 요건을 채우지 못했습니다'));
    return card.replaceChildren(status, ui.kvList([
      ui.kvRow('계속근로일수', `${ui.commas(r.totalServiceDays)}일`),
      ui.kvRow('입사일부터 1년이 끝나는 날', dotDate(r.oneYearEnd)),
    ]), ui.alertList(r.messages), ui.cardFoot([SEVERANCE_DISCLAIMER]));
  }
  const receipt = midOn && $('sev-receipt').checked;
  const blanks = blankIds(requiredAmountIds(windowInputs().map((i) => i.id), { midOn, receipt }), (id) => $(id).value);
  if (blanks.length) {
    blanks.forEach((id) => ui.setFieldError($(id), REQUIRED_AMOUNT_MESSAGE));
    return ui.errorCard(card, '빈 금액 칸을 채워 주세요(받은 금액이 없으면 0).');
  }
  const t = computeTax(r);
  if (!t.ok && FIELD_IDS[t.field]) {   // 입력 칸 문제(중간정산 날짜·영수증 값)면 퇴직금만 따로 보여 주지 않는다
    ui.setFieldError($(FIELD_IDS[t.field]), t.reason);
    return ui.errorCard(card, t.reason);
  }
  const rows = [
    ui.kvRow('계속근로일수', `${ui.commas(r.serviceDays)}일${r.afterSettlement ? `(정산 다음 날 ${dotDate(r.serviceStart)}부터)` : ''}`),
    ui.kvRow('퇴직 전 3개월', `${dotDate(r.windowStart)} ~ ${dotDate(r.windowEnd)} · ${r.windowDays}일`),
    ui.kvRow('1일 평균임금', centiWonText(r.avgDaily), r.appliedDaily === '평균' ? { badge: '적용' } : {}),
  ];
  if (r.ordDaily) rows.push(ui.kvRow('1일 통상임금', centiWonText(r.ordDaily), r.appliedDaily === '통상' ? { badge: '적용' } : {}));
  const parts = [ui.node('p', 'card-eyebrow', '예상 퇴직금 (세전)'), ui.node('p', 'result-main num', ui.wonText(r.severancePay)), ui.kvList(rows)];
  if (r.ordDaily) parts.push(ui.node('p', 'card-note', '1일 평균임금과 1일 통상임금 중 큰 금액을 적용합니다'));
  parts.push(taxBlock(r, t));
  const messages = [...r.messages, ...(t.ok ? t.messages.filter((m) => m !== TAX_ASSUMPTION && m !== t.reason) : [])];
  if (messages.length) parts.push(ui.alertList(messages));
  parts.push(ui.stepsExpander('sev-steps', severanceSteps(r, t)));
  parts.push(ui.cardFoot([`기준일 ${ui.koDate(AS_OF)} · 퇴직소득세 표 적용 퇴직일 ${TAX_RANGE}`, TAX_ASSUMPTION, SEVERANCE_DISCLAIMER]));
  card.replaceChildren(...parts);
}

// ---------------------------------------------------------------- 연결
function setupReveal(checkId, panelId, offNoteId) {
  const box = $(checkId);
  const sync = () => {
    const panel = $(panelId);
    panel.hidden = !box.checked;
    if (panel.hidden) {   // 숨기는 칸의 오류 표시는 지운다(값은 마지막으로 받아들인 값이라 그대로 둬도 된다) — 보이지 않는 칸이 계산을 막지 않게
      panel.querySelectorAll('[aria-invalid]').forEach((el) => { delete el.dataset.inputError; ui.setFieldError(el, null); });
    }
    if (offNoteId) $(offNoteId).hidden = box.checked;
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

function init() {
  if (!$('severance')) return;
  document.querySelectorAll('[data-amount]').forEach(ui.bindAmountInput);
  const syncWindow = watchDateValue($('sev-last'), renderWindow);   // 조합 중엔 건너뛰고 날짜 글이 바뀔 때만 다시 그린다(같은 글이면 넣은 금액·금액 칸 오류 표시 유지 · C1b) · 칸을 떠나며 0을 채워도 date-field 가 input 을 다시 보낸다
  setupReveal('sev-mid-on', 'sev-mid-fields');
  setupReveal('sev-receipt', 'sev-receipt-fields', 'sev-receipt-off');
  setupHelp();
  $('sev-form').addEventListener('submit', (e) => { e.preventDefault(); syncWindow(); render(); });   // 그린 뒤 날짜 글이 바뀌었으면 칸부터 다시 그린다(안전망 · C1b)
  syncWindow();
  addEventListener('pageshow', wireScopeLock($('sev-form'), $('sev-result')));   // 처음 카드(GUIDE) · 양식 복원으로 «있었습니다»면 처음부터 잠금(D42①) · 복원이 스크립트 뒤에 change 없이 와도 pageshow 에서 다시 맞춤(C3 교차 리뷰 P1)
}

init();
