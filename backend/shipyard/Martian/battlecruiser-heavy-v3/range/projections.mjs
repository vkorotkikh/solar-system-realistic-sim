import { effectiveRange, railLimits } from './accuracy.mjs';

// Fictional 2126 scenarios, all in the launcher's frame. The 100 km time
// assumes uninterrupted free flight. Only effective range uses the game's cutoff.
export function projections(drone, scatterUrad) {
  return [5000, 12000, railLimits.speed].map(speed => ({
    speedKmS: speed / 1000,
    energyGJ: .5 * railLimits.massKg * speed ** 2 / 1e9,
    flight100s: 100_000 / speed,
    effectiveKm: effectiveRange(drone, speed, scatterUrad) / 1000,
  }));
}
