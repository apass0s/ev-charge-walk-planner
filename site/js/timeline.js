import { formatDay, formatDuration, formatSoc, formatTime, spansDays } from './datetime.js';

/**
 * Draws time left to right with two places stacked vertically: the station on
 * top and home below. Walking is a diagonal between them, so the departure
 * window is visibly the target range shifted back by the walk.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const ROW = 19;
const BAR = 14;
const LANE_GAP = 84;
const CHAR_WIDTH = 7; // generous estimate at 13px, used only to avoid label overlap

function el(name, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Gives each label a horizontal box and the first row where it does not collide. */
function layoutLabels(labels, width) {
  const rows = [];
  return labels.map((label) => {
    const w = label.text.length * CHAR_WIDTH;
    const wanted = label.side === 'left' ? label.x - w : label.x;
    const left = Math.max(0, Math.min(wanted, width - w));
    let row = 0;
    while (rows[row]?.some((box) => left < box.right + 8 && left + w > box.left - 8)) row += 1;
    (rows[row] ??= []).push({ left, right: left + w });
    const alignRight = (label.side === 'left' && left > 0) || left < wanted;
    return { ...label, row, textX: alignRight ? left + w : left, anchor: alignRight ? 'end' : 'start' };
  });
}

export function renderTimeline(container, plan, now) {
  const { min, max, window: win, input } = plan;
  const width = Math.max(280, container.clientWidth);
  const t0 = input.start.getTime();
  const t1 = max.reachedAt.getTime();
  const left = 2;
  const right = width - 66;
  const x = (date) => left + ((date.getTime() - t0) / (t1 - t0)) * (right - left);
  const targetStart = min.reachedAt ?? input.start;

  const upper = [];
  if (min.reachedAt) upper.push({ x: x(min.reachedAt), side: 'left', text: `${formatSoc(min.targetSoc)} ${formatTime(min.reachedAt)}` });
  upper.push({ x: right, side: 'right', text: `${formatSoc(max.targetSoc)} ${formatTime(max.reachedAt)}` });
  upper.push({ x: left, side: 'right', text: `Plugged in ${formatTime(input.start)}`, soft: true });
  const upperLabels = layoutLabels(upper, width);

  const lower = [];
  if (win) {
    if (!win.opensAtStart) lower.push({ x: x(win.leaveFrom), side: 'left', text: `Leave from ${formatTime(win.leaveFrom)}` });
    lower.push({ x: x(win.leaveBy), side: 'right', text: `Leave by ${formatTime(win.leaveBy)}` });
  }
  const lowerLabels = layoutLabels(lower, width);

  const rowCount = (labels) => Math.max(0, ...labels.map((l) => l.row + 1));
  const stationY = rowCount(upperLabels) * ROW + 8 + BAR / 2;
  const homeY = stationY + LANE_GAP;
  const height = win ? homeY + BAR / 2 + rowCount(lowerLabels) * ROW + 10 : stationY + BAR;

  const svg = el('svg', { role: 'img', 'aria-label': describe(plan), viewBox: `0 0 ${width} ${height}`, height });
  const add = (...args) => svg.append(el(...args));
  const walks = win && input.walkingMinutes > 0;
  const walksHome = walks && plan.homeAt <= win.leaveBy;

  if (win) {
    add('line', { class: 'lane', x1: left, x2: right, y1: homeY, y2: homeY });
    // The walk home after plugging in, when it fits before the window closes.
    if (walksHome) add('line', { class: 'walk-home', x1: left, y1: stationY, x2: x(plan.homeAt), y2: homeY });
    const [a, b, c, d] = [win.leaveFrom, win.leaveBy, win.arriveBy, win.arriveFrom].map(x);
    add('polygon', { class: 'walk', points: `${a},${homeY} ${b},${homeY} ${c},${stationY} ${d},${stationY}` });
    add('line', { class: 'walk-edge', x1: a, y1: homeY, x2: d, y2: stationY });
    add('line', { class: 'walk-edge', x1: b, y1: homeY, x2: c, y2: stationY });
  }

  add('rect', { class: 'charge', x: left, y: stationY - BAR / 2, width: right - left, height: BAR, rx: 2 });
  add('rect', { class: 'target', x: x(targetStart), y: stationY - BAR / 2, width: Math.max(2, right - x(targetStart)), height: BAR, rx: 2 });

  if (win) {
    add('rect', { class: 'leave', x: x(win.leaveFrom), y: homeY - BAR / 2, width: Math.max(3, x(win.leaveBy) - x(win.leaveFrom)), height: BAR, rx: 2 });

    if (walks) {
      const text = `${formatDuration(input.walkingMinutes)} walk`;
      const edge = (x(win.leaveFrom) + x(win.arriveFrom)) / 2 - 10;
      const homeLeg = walksHome ? (left + x(plan.homeAt)) / 2 + 10 : left;
      if (edge - text.length * CHAR_WIDTH > homeLeg) {
        add('text', { x: edge, y: (stationY + homeY) / 2 + 4, 'text-anchor': 'end' }, text);
      }
    }
    for (const label of lowerLabels) {
      const top = homeY + BAR / 2;
      const y = top + (label.row + 1) * ROW - 2;
      if (label.row > 0) add('line', { class: 'tick', x1: label.x, x2: label.x, y1: top, y2: y - 12 });
      add('text', { x: label.textX, y, 'text-anchor': label.anchor }, label.text);
    }
  }

  for (const label of upperLabels) {
    const bottom = stationY - BAR / 2;
    const y = bottom - 7 - label.row * ROW;
    if (label.row > 0) add('line', { class: 'tick', x1: label.x, x2: label.x, y1: y + 4, y2: bottom });
    add('text', { x: label.textX, y, 'text-anchor': label.anchor, class: label.soft ? 'soft' : '' }, label.text);
  }

  add('text', { class: 'soft', x: right + 6, y: stationY + 4 }, 'Station');
  if (win) add('text', { class: 'soft', x: right + 6, y: homeY + 4 }, 'Home');

  const progress = (now - t0) / (t1 - t0);
  if (win && progress > 0.02 && progress < 1) {
    const nowX = x(now);
    add('line', { class: 'now', x1: nowX, x2: nowX, y1: stationY - BAR / 2, y2: homeY + BAR / 2 });
    add('text', { class: 'now-label', x: nowX + 5, y: stationY + BAR / 2 + 14 }, 'Now');
  }

  container.replaceChildren(svg);
}

/** Text equivalent of the drawing for screen readers. */
function describe({ min, max, window: win, input }) {
  const at = (date) => (spansDays(input.start, date) ? `${formatTime(date)} on ${formatDay(date)}` : formatTime(date));
  const parts = [`Charging starts at ${at(input.start)}.`];
  if (win) parts.push(`Leave home between ${at(win.leaveFrom)} and ${at(win.leaveBy)}.`);
  if (min.reachedAt) parts.push(`The vehicle reaches ${formatSoc(min.targetSoc)} at ${at(min.reachedAt)}.`);
  if (win) parts.push(`You arrive between ${at(win.arriveFrom)} and ${at(win.arriveBy)}.`);
  parts.push(`The vehicle reaches ${formatSoc(max.targetSoc)} at ${at(max.reachedAt)}.`);
  return parts.join(' ');
}
