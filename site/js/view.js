import { formatDay, formatDuration, formatNumber, formatSoc, formatTime } from './datetime.js';
import { LIMITS } from './engine/validation.js';
import { countdown, notices, plansSpanDays, recommendation } from './messages.js';
import { renderTimeline } from './timeline.js';

const $ = (id) => document.getElementById(id);

function el(tag, { text, ...attrs } = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  node.append(...children);
  return node;
}

/** Skips unchanged text so live regions are not announced again on every refresh. */
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function render(plan, now) {
  const valid = plan.status !== 'invalid';
  renderErrors(plan.errors ?? {});
  renderAnswer(plan, now);
  $('details').hidden = !valid;
  if (!valid) return;

  const showTimeline = plan.status !== 'above-range';
  $('timeline-section').hidden = !showTimeline;
  if (showTimeline) {
    renderTimeline($('timeline'), plan, now);
    renderLegend(plan);
  }
  renderMilestones(plan, now);
}

function renderErrors(errors) {
  for (const field of Object.keys(LIMITS)) {
    setText($(`${field}-error`), errors[field] ?? '');
    $(field).setAttribute('aria-invalid', String(field in errors));
  }
  setText($('start-error'), errors.start ?? '');
  for (const id of ['startDate', 'startTime']) $(id).setAttribute('aria-invalid', String('start' in errors));
}

function renderAnswer(plan, now) {
  const times = $('answer-times');
  const showText = (text) => {
    $('answer-label').textContent = 'Departure window';
    times.classList.add('is-text');
    times.replaceChildren(text);
  };

  if (plan.status === 'invalid') {
    showText('Check your details');
    setText($('recommendation'), Object.values(plan.errors).join(' '));
    renderNotices([]);
    $('countdown').hidden = true;
    return;
  }

  if (plan.status === 'above-range') showText('No need to wait');
  else if (plan.status === 'too-close') showText('Stay near the car');
  else {
    const { leaveFrom, leaveBy, opensAtStart } = plan.window;
    const day = dayLabeller(plan, now);
    const stamp = (date) => el('span', { class: 'stamp' }, formatTime(date), ...day(date));
    $('answer-label').textContent = opensAtStart ? 'Leave home by' : 'Leave home between';
    times.classList.remove('is-text');
    times.replaceChildren(...(opensAtStart ? [] : [stamp(leaveFrom), el('span', { class: 'dash', text: '–' })]), stamp(leaveBy));
  }

  setText($('recommendation'), recommendation(plan, now));
  renderNotices(notices(plan));

  const status = countdown(plan, now);
  $('countdown').hidden = !status;
  if (status) {
    $('countdown').dataset.state = status.state;
    $('countdown').textContent = status.text;
  }
}

/** Returns the day as a small line under a time, but only when the plan spans days. */
function dayLabeller(plan, now) {
  const needed = plansSpanDays(plan, now);
  return (date) => (needed ? [el('small', { text: formatDay(date) })] : []);
}

function renderNotices(items) {
  const list = $('notices');
  const key = JSON.stringify(items);
  if (list.dataset.key === key) return;
  list.dataset.key = key;
  list.replaceChildren(...items.map(({ level, text }) => el('li', { 'data-level': level, text })));
}

function renderLegend({ window: win, input }) {
  const item = (swatch, text) => el('li', {}, el('i', { class: swatch }), text);
  const items = [item('charge', 'Charging at the station')];
  if (win) {
    items.push(item('leave', 'Leave home'));
    if (input.walkingMinutes > 0) items.push(item('walk', 'Walk to the station'));
    items.push(item('target', `Target range, you arrive ${formatTime(win.arriveFrom)}–${formatTime(win.arriveBy)}`));
  } else {
    items.push(item('target', 'Target range'));
  }
  $('legend').replaceChildren(...items);
}

function renderMilestones(plan, now) {
  const { min, max, input } = plan;
  const day = dayLabeller(plan, now);
  const stamp = (date) => el('td', { class: 'strong' }, formatTime(date), ...day(date));
  const na = (text) => el('td', { class: 'na', text });
  const row = (title, cell) => el('tr', {}, el('th', { scope: 'row', text: title }), cell(min), cell(max));

  $('milestones').replaceChildren(
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col', text: 'Charge level' }),
      ...[min, max].map((m) => el('th', { scope: 'col', text: formatSoc(m.targetSoc) })))),
    el('tbody', {},
      row('Reached at', (m) => (m.alreadyReached ? na('Already there') : stamp(m.reachedAt))),
      row('Leave home at', (m) => {
        if (m.alreadyReached) return na('–');
        return m.leaveAt < input.start ? na('Before plug-in') : stamp(m.leaveAt);
      }),
      row('Charging time', (m) => el('td', { text: formatDuration(m.chargingMinutes) })),
      row('Energy needed', (m) => el('td', { text: `${formatNumber(m.energyKwh)} kWh` }))),
  );

  const fact = (term, text) => el('div', {}, el('dt', { text: term }), el('dd', { text }));
  $('facts').replaceChildren(
    fact('Walking time, separate from charging', formatDuration(input.walkingMinutes)),
    fact('Power reaching the battery', `${formatNumber(plan.effectivePowerKw, 2)} kW (${formatNumber(input.powerKw, 2)} kW at ${formatNumber(input.efficiencyPct)}%)`),
  );
}
