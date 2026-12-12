import { createConstantPowerModel } from './charging-model.js';
import { validateInput } from './validation.js';

const MS_PER_MINUTE = 60_000;

/** Adds elapsed minutes, so midnight, month ends and DST changes need no special care. */
export const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * MS_PER_MINUTE);

/**
 * How tight the window is, from the time spent between the two targets.
 * Walking time is deliberately not an input: it moves both ends equally.
 */
export function windowTightness(rangeMinutes) {
  if (rangeMinutes < 2) return 'critical';
  if (rangeMinutes < 5) return 'warning';
  if (rangeMinutes < 10) return 'notice';
  return null;
}

/**
 * Builds a plan. All times are exact; rounding is left to the display layer.
 *
 * status:
 *   'invalid'      see errors
 *   'charging'     below the target range; leave between two times
 *   'in-range'     already at the minimum target; only the latest time matters
 *   'too-close'    the maximum is reached in less time than the walk takes
 *   'above-range'  already at or above the maximum target
 */
export function createPlan(input, createModel = createConstantPowerModel) {
  const errors = validateInput(input);
  if (Object.keys(errors).length > 0) return { status: 'invalid', errors };

  const { currentSoc, minSoc, maxSoc, walkingMinutes, start } = input;
  const model = createModel(input);

  const milestone = (targetSoc) => {
    const alreadyReached = currentSoc >= targetSoc;
    const chargingMinutes = alreadyReached ? 0 : model.minutes(currentSoc, targetSoc);
    const reachedAt = alreadyReached ? null : addMinutes(start, chargingMinutes);
    return {
      targetSoc,
      alreadyReached,
      energyKwh: model.energyKwh(currentSoc, targetSoc),
      chargingMinutes,
      reachedAt,
      leaveAt: reachedAt && addMinutes(reachedAt, -walkingMinutes),
    };
  };

  const min = milestone(minSoc);
  const max = milestone(maxSoc);

  let status = 'charging';
  if (max.alreadyReached) status = 'above-range';
  else if (max.leaveAt < start) status = 'too-close';
  else if (min.alreadyReached) status = 'in-range';

  let window = null;
  if (status === 'charging' || status === 'in-range') {
    // Leaving before charging has started makes no sense, so the window opens no earlier.
    const opensAtStart = min.alreadyReached || min.leaveAt < start;
    const leaveFrom = opensAtStart ? start : min.leaveAt;
    window = {
      leaveFrom,
      leaveBy: max.leaveAt,
      arriveFrom: addMinutes(leaveFrom, walkingMinutes),
      arriveBy: max.reachedAt,
      opensAtStart,
    };
  }

  const rangeMinutes = max.chargingMinutes - min.chargingMinutes;

  return {
    status,
    input,
    effectivePowerKw: model.effectivePowerKw,
    min,
    max,
    window,
    rangeMinutes,
    tightness: window ? windowTightness(rangeMinutes) : null,
    // Assumes the driver plugs in and walks straight home.
    homeAt: addMinutes(start, walkingMinutes),
  };
}
