import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS } from '../site/js/config.js';
import { formatDuration, formatTime, fromInputValues, spansDays, toDateValue, toTimeValue } from '../site/js/datetime.js';
import { createPlan } from '../site/js/engine/planner.js';
import { countdown, notices, recommendation } from '../site/js/messages.js';

const at = (h, m = 0, s = 0, day = 10) => new Date(2026, 5, day, h, m, s);
const planFor = (overrides = {}) => createPlan({ ...DEFAULTS, start: at(14), ...overrides });

test('clock times round to the nearest minute, including over midnight', () => {
  assert.equal(formatTime(at(22, 46, 29)), '22:46');
  assert.equal(formatTime(at(22, 46, 30)), '22:47');
  assert.equal(formatTime(at(23, 59, 45)), '00:00');
  assert.equal(spansDays(at(23, 0), at(23, 59, 10)), false);
  assert.equal(spansDays(at(23, 0), at(23, 59, 45)), true);
});

test('durations round to the nearest minute', () => {
  assert.equal(formatDuration(0), '0 min');
  assert.equal(formatDuration(0.4), 'under 1 min');
  assert.equal(formatDuration(59.6), '1 h');
  assert.equal(formatDuration(175.926), '2 h 56 min');
});

test('displayed departure plus walk equals displayed arrival', () => {
  const shown = (d) => Math.round(d.getTime() / 60_000);
  for (let soc = 1; soc < 70; soc += 1) {
    const { min, max } = planFor({ currentSoc: soc });
    assert.equal(shown(min.reachedAt) - shown(min.leaveAt), 15);
    assert.equal(shown(max.reachedAt) - shown(max.leaveAt), 15);
  }
});

test('input values round-trip as local time and reject bad dates', () => {
  const d = at(7, 5);
  assert.deepEqual(fromInputValues(toDateValue(d), toTimeValue(d)), d);
  for (const [date, time] of [['', '10:00'], ['2026-06-10', ''], ['0202-06-10', '10:00'], ['2026-02-31', '10:00'], [undefined, undefined]]) {
    assert.equal(fromInputValues(date, time), null);
  }
});

test('recommendation matches the calculation', () => {
  assert.equal(recommendation(planFor(), at(14)),
    'Leave home between 16:41 and 17:16. Your vehicle is expected to reach 80% around 16:56 and 90% around 17:31. Walking time is included.');
  assert.match(recommendation(planFor({ start: at(22) }), at(22)), /Leave home between 00:41 \(Thu 11 Jun\) and 01:16\. /);
  assert.match(recommendation(planFor({ start: at(21) }), at(21)), /between 23:41 \(Wed 10 Jun\) and 00:16 \(Thu 11 Jun\)\. .* 80% around 23:56 \(Wed 10 Jun\) and 90% around 00:31 \(Thu 11 Jun\)/);
  assert.match(recommendation(planFor({ currentSoc: 82 }), at(14)), /already past your 80% minimum\. Leave home by 14:13/);
  assert.match(recommendation(planFor({ currentSoc: 95 }), at(14)), /nothing to wait for/);
  assert.match(recommendation(planFor({ currentSoc: 89 }), at(14)), /arrive too late/);
});

test('notices reflect window width and walking feasibility', () => {
  const levels = (o) => notices(planFor(o)).map((n) => n.level);
  assert.deepEqual(levels({}), []);
  assert.deepEqual(levels({ maxSoc: 82 }), ['notice']);
  assert.deepEqual(levels({ maxSoc: 81 }), ['warning']);
  assert.deepEqual(levels({ maxSoc: 80.5 }), ['critical']);
  assert.match(notices(planFor({ maxSoc: 81 }))[0].text, /only 3 min wide/); // 16:56 to 16:59
  assert.match(notices(planFor({ currentSoc: 85 }))[0].text, /Walking home and back takes 30 min/);
  assert.match(notices(planFor({ currentSoc: 75 }))[0].text, /after the window has opened/);
  assert.ok(notices(planFor({ powerKw: 50 })).some((n) => /DC fast charger/.test(n.text)));
});

test('countdown moves from waiting to open to missed', () => {
  const plan = planFor(); // 16:41 to 17:16
  assert.deepEqual(countdown(plan, at(14)), { state: 'waiting', text: 'Window opens in 2 h 41 min' });
  assert.equal(countdown(plan, at(16, 40, 59)).text, 'Window opens in 1 min');
  assert.equal(countdown(plan, at(16, 41)).state, 'open');
  assert.equal(countdown(plan, at(17, 16, 30)).state, 'open');
  assert.equal(countdown(plan, at(17, 17)).state, 'missed');
  assert.equal(countdown(planFor({ currentSoc: 95 }), at(14)), null);
});
