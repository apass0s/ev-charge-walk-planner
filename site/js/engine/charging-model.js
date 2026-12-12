/**
 * Charging models.
 *
 * A model is any object with this shape:
 *   effectivePowerKw                  power reaching the battery (for display)
 *   energyKwh(fromSoc, toSoc)         energy stored between two SOC values
 *   minutes(fromSoc, toSoc)           time taken between two SOC values
 *
 * The planner only uses this interface. A model with a charging curve or
 * SOC-dependent efficiency can be added here by integrating over SOC inside
 * minutes(), without touching the planner or the UI.
 */
export function createConstantPowerModel({ batteryCapacityKwh, powerKw, efficiencyPct }) {
  const effectivePowerKw = (powerKw * efficiencyPct) / 100;

  const energyKwh = (fromSoc, toSoc) =>
    (batteryCapacityKwh * Math.max(0, toSoc - fromSoc)) / 100;

  const minutes = (fromSoc, toSoc) => (energyKwh(fromSoc, toSoc) / effectivePowerKw) * 60;

  return { effectivePowerKw, energyKwh, minutes };
}
