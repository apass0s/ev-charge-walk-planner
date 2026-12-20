import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REFERENCE } from './reference.js';
import { createConstantPowerModel } from '../site/js/engine/charging-model.js';
import { createPlan, windowTightness } from '../site/js/engine/planner.js';

const START = new Date(2026, 5, 10, 14, 0);
const input = (overrides = {}) => ({ ...REFERENCE, start: START, ...overrides });
const minutesAfter = (date, from = START) => (date - from) / 60_000;
const near = (actual, expected, tolerance = 1e-3) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} is not close to ${expected}`);

// Reference figures worked out by hand:
//   80%: 38 * 0.5 = 19.0 kWh;  19.0 / 6.48 * 60 = 175.926 min
//   90%: 38 * 0.6 = 22.8 kWh;  22.8 / 6.48 * 60 = 211.111 min

test('normal session: energy, effective power and durations', () => {
  const plan = createPlan(input());
  assert.equal(plan.status, 'charging');
  near(plan.effectivePowerKw, 6.48);
  near(plan.min.energyKwh, 19);
  near(plan.max.energyKwh, 22.8);
  near(plan.min.chargingMinutes, 175.926);
  near(plan.max.chargingMinutes, 211.111);
});

test('departure window is each completion time minus the walk', () => {
  const plan = createPlan(input());
  near(minutesAfter(plan.min.reachedAt), 175.926);
  near(minutesAfter(plan.max.reachedAt), 211.111);
  near(minutesAfter(plan.window.leaveFrom), 160.926);
  near(minutesAfter(plan.window.leaveBy), 196.111);
  near(minutesAfter(plan.window.arriveFrom), 175.926);
  assert.equal(plan.window.opensAtStart, false);
});

test('walking time shifts both departures equally and leaves the width alone', () => {
  const short = createPlan(input({ walkingMinutes: 0 }));
  const long = createPlan(input({ walkingMinutes: 40 }));
  near(minutesAfter(short.window.leaveFrom, long.window.leaveFrom), 40);
  near(minutesAfter(short.window.leaveBy, long.window.leaveBy), 40);
  assert.equal(short.rangeMinutes, long.rangeMinutes);
  assert.deepEqual(short.max.reachedAt, long.max.reachedAt);
  assert.deepEqual(short.window.leaveBy, short.max.reachedAt);
});

test('session crossing midnight, month end and year end', () => {
  const start = new Date(2026, 11, 31, 21, 0);
  const plan = createPlan(input({ start }));
  // 21:00 + 2 h 55.9 min stays in the old year; + 3 h 31.1 min does not.
  assert.equal(plan.min.reachedAt.getFullYear(), 2026);
  assert.equal(plan.min.reachedAt.getHours(), 23);
  assert.equal(plan.max.reachedAt.getFullYear(), 2027);
  assert.equal(plan.max.reachedAt.getMonth(), 0);
  assert.equal(plan.max.reachedAt.getDate(), 1);
  assert.equal(plan.max.reachedAt.getHours(), 0);
});

test('slow session running over several calendar days', () => {
  const plan = createPlan(input({ powerKw: 1, efficiencyPct: 50 }));
  near(plan.max.chargingMinutes, 45.6 * 60);
  assert.equal(plan.max.reachedAt.getDate(), 12);
});

test('current charge inside the target range', () => {
  const plan = createPlan(input({ currentSoc: 85 }));
  assert.equal(plan.status, 'in-range');
  assert.equal(plan.min.alreadyReached, true);
  assert.equal(plan.min.reachedAt, null);
  assert.equal(plan.min.energyKwh, 0);
  assert.equal(plan.window.opensAtStart, true);
  assert.deepEqual(plan.window.leaveFrom, START);
  near(minutesAfter(plan.window.leaveBy), 17.593 - 15);
});

test('current charge exactly at the minimum counts as reached', () => {
  assert.equal(createPlan(input({ currentSoc: 80 })).status, 'in-range');
});

test('current charge at or above the maximum needs no charging', () => {
  for (const currentSoc of [90, 95, 100]) {
    const plan = createPlan(input({ currentSoc }));
    assert.equal(plan.status, 'above-range');
    assert.equal(plan.window, null);
    assert.equal(plan.max.energyKwh, 0);
    assert.equal(plan.max.chargingMinutes, 0);
  }
});

test('walk longer than the whole charge gives no window', () => {
  const plan = createPlan(input({ currentSoc: 78, walkingMinutes: 60 }));
  assert.equal(plan.status, 'too-close');
  assert.equal(plan.window, null);
});

test('window never opens before charging starts', () => {
  const plan = createPlan(input({ currentSoc: 78 })); // 80% after 7 min, walk is 15
  assert.equal(plan.status, 'charging');
  assert.equal(plan.window.opensAtStart, true);
  assert.deepEqual(plan.window.leaveFrom, START);
  near(minutesAfter(plan.window.arriveFrom), 15);
});

test('invalid charging power is rejected', () => {
  for (const powerKw of [0, -7, NaN, Infinity, undefined, '7.2']) {
    const plan = createPlan(input({ powerKw }));
    assert.equal(plan.status, 'invalid');
    assert.deepEqual(Object.keys(plan.errors), ['powerKw']);
  }
});

test('invalid target ranges are rejected', () => {
  assert.ok(createPlan(input({ minSoc: 90, maxSoc: 80 })).errors.maxSoc);
  assert.ok(createPlan(input({ minSoc: 80, maxSoc: 80 })).errors.maxSoc);
  assert.ok(createPlan(input({ maxSoc: 101 })).errors.maxSoc);
  assert.ok(createPlan(input({ minSoc: -1 })).errors.minSoc);
});

test('battery capacity and efficiency edge cases', () => {
  for (const batteryCapacityKwh of [0, -38, NaN]) {
    assert.ok(createPlan(input({ batteryCapacityKwh })).errors.batteryCapacityKwh);
  }
  for (const efficiencyPct of [0, -1, 101, NaN]) {
    assert.ok(createPlan(input({ efficiencyPct })).errors.efficiencyPct);
  }
  near(createPlan(input({ efficiencyPct: 100 })).effectivePowerKw, 7.2);
  const single = createPlan(input()).max.chargingMinutes;
  near(createPlan(input({ batteryCapacityKwh: 76 })).max.chargingMinutes, single * 2);
  near(createPlan(input({ efficiencyPct: 45 })).max.chargingMinutes, single * 2);
});

test('several invalid inputs are reported together', () => {
  const { errors } = createPlan(input({ currentSoc: 120, walkingMinutes: -5, start: new Date(NaN) }));
  assert.deepEqual(Object.keys(errors).sort(), ['currentSoc', 'start', 'walkingMinutes']);
  assert.ok(createPlan(input({ walkingMinutes: 7.5 })).errors.walkingMinutes);
  assert.ok(createPlan(input({ start: null })).errors.start);
});

test('extreme but valid input still gives real dates', () => {
  const plan = createPlan(input({ batteryCapacityKwh: 500, powerKw: 0.1, efficiencyPct: 1, currentSoc: 0, maxSoc: 100 }));
  assert.ok(Number.isFinite(plan.max.reachedAt.getTime()));
});

test('narrow windows get progressively stronger levels', () => {
  assert.deepEqual([10, 9.99, 5, 4.99, 2, 1.99, 0.1].map(windowTightness),
    [null, 'notice', 'notice', 'warning', 'warning', 'critical', 'critical']);
  assert.equal(createPlan(input()).tightness, null);
  assert.equal(createPlan(input({ maxSoc: 81 })).tightness, 'warning'); // 3.5 min
  assert.equal(createPlan(input({ maxSoc: 81, walkingMinutes: 90 })).tightness, 'warning');
});

test('a different charging model can be swapped in', () => {
  // Half speed above 80%.
  const tapered = (options) => {
    const base = createConstantPowerModel(options);
    return { ...base, minutes: (a, b) => base.minutes(a, Math.min(b, 80)) + 2 * base.minutes(Math.max(a, 80), b) };
  };
  const plan = createPlan(input(), tapered);
  near(plan.min.chargingMinutes, 175.926);
  near(plan.rangeMinutes, 35.185 * 2);
});

test('the app defaults form a valid plan', async () => {
  const { DEFAULTS } = await import('../site/js/config.js');
  assert.equal(createPlan({ ...DEFAULTS, start: START }).status, 'charging');
});
