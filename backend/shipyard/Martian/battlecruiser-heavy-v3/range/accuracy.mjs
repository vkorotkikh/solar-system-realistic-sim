import { Vector3 } from 'three';
import { exitSeconds } from './cycle.mjs';

// Fictional 2126 range settings in SI units. A free round disappears after
// ten seconds of animation. In vacuum there is no such distance cutoff.
const speed = 25_000, lifetime = 10;
export const railLimits = Object.freeze({
  speed, massKg: 2400, scatterUrad: 20, lifetime, maxM: speed * lifetime, trackingM: 500_000, minChance: .8,
});

export const practiceTracks = ['Echo', 'Talon', 'Vega'].map((name, index) => ({
  name, index, radius: 11, uncertainty: [.16, .32, .64][index],
}));

// Each scripted path has its own uncertainty in the lead indicator.
// Combine independent one-axis errors in the plane across the sightline.
export function accuracy(flightSeconds, drone, speedMps = speed, scatterUrad = railLimits.scatterUrad) {
  const sigma = Math.hypot(
    .35,                             // track noise in metres
    scatterUrad * 1e-6 * speedMps * flightSeconds, // angle × relative travel
    .5 * drone.uncertainty * (exitSeconds + flightSeconds) ** 2,
  );
  // Two equal Gaussian axes give a Rayleigh radius. This is the chance
  // of entering the practice sphere when centred on its predicted track.
  return {
    sigma,
    spreadM: sigma * Math.sqrt(2 * Math.LN2),
    chance: -Math.expm1(-.5 * (drone.radius / sigma) ** 2),
  };
}

// Evaluate once per drone. Report whole metres conservatively and gate
// actual shots on the continuous probability at the predicted crossing.
export function effectiveRange(drone, speedMps = speed, scatterUrad = railLimits.scatterUrad) {
  if (!Number.isFinite(speedMps) || speedMps <= 0) return 0;
  let low = 0, high = Math.floor(Math.min(speedMps * lifetime, railLimits.trackingM)) + 1;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (accuracy(mid / speedMps, drone, speedMps, scatterUrad).chance >= railLimits.minChance) low = mid;
    else high = mid;
  }
  return low;
}

// Sample the same radial distribution on each replay. Reverse the bits of
// the shot number for a well spread set of quantiles (.5, .25, .75, …),
// then rotate successive offsets by the golden angle. No per-frame jitter.
export function scatter(sigma, shot, side) {
  let quantile = 0;
  for (let i = shot + 1, bit = .5; i; i >>>= 1, bit /= 2) quantile += (i & 1) * bit;
  const radius = sigma * Math.sqrt(-2 * Math.log1p(-quantile));
  const angle = shot * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(-side * radius * Math.cos(angle), radius * Math.sin(angle), 0);
}
