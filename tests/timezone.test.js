import assert from 'node:assert/strict';
import { test } from 'node:test';

// Each test file runs in its own process, so this does not affect the others.
process.env.TZ = 'America/New_York';

const { DEFAULTS } = await import('../site/js/config.js');
const { createPlan } = await import('../site/js/engine/planner.js');
const { formatTime } = await import('../site/js/datetime.js');

test('daylight saving changes shift the clock, not the charging duration', () => {
  // Clocks jump from 02:00 to 03:00 on 8 March 2026.
  const plan = createPlan({ ...DEFAULTS, start: new Date(2026, 2, 7, 23, 0) });
  assert.equal(formatTime(plan.min.reachedAt), '01:56');
  assert.equal(formatTime(plan.max.reachedAt), '03:31'); // 02:31 does not exist
});
