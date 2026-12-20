/**
 * Fixed input for tests, kept apart from the app's defaults so those can
 * change without invalidating the hand-worked figures in the tests.
 */
export const REFERENCE = Object.freeze({
  batteryCapacityKwh: 38,
  currentSoc: 30,
  minSoc: 80,
  maxSoc: 90,
  powerKw: 7.2,
  efficiencyPct: 90,
  walkingMinutes: 15,
});
