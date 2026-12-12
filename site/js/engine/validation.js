/** Accepted range for each numeric input. Bounds are inclusive. */
export const LIMITS = Object.freeze({
  batteryCapacityKwh: { min: 1, max: 500, unit: ' kWh', name: 'Battery capacity' },
  currentSoc: { min: 0, max: 100, unit: '%', name: 'Current charge' },
  powerKw: { min: 0.1, max: 500, unit: ' kW', name: 'Charging power' },
  efficiencyPct: { min: 1, max: 100, unit: '%', name: 'Efficiency' },
  minSoc: { min: 0, max: 100, unit: '%', name: 'Minimum target' },
  maxSoc: { min: 0, max: 100, unit: '%', name: 'Maximum target' },
  walkingMinutes: { min: 0, max: 600, unit: ' min', name: 'Walking time', integer: true },
});

/** Returns an object of { fieldName: message }. Empty when the input is usable. */
export function validateInput(input) {
  const errors = {};

  for (const [field, { min, max, unit, name, integer }] of Object.entries(LIMITS)) {
    const value = input[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors[field] = `${name} needs a number.`;
    } else if (value < min || value > max) {
      errors[field] = `${name} must be between ${min} and ${max}${unit}.`;
    } else if (integer && !Number.isInteger(value)) {
      errors[field] = `${name} must be in whole minutes.`;
    }
  }

  if (!errors.minSoc && !errors.maxSoc && input.maxSoc <= input.minSoc) {
    errors.maxSoc = `Maximum target must be higher than the minimum (${input.minSoc}%).`;
  }

  if (!(input.start instanceof Date) || Number.isNaN(input.start.getTime())) {
    errors.start = 'Enter a valid start date and time.';
  }

  return errors;
}
