import { Vector3 } from 'three';
import { solarFrameToEclipticMatrix } from './solarFrame';
import type { ThermalEvent } from './solarThermalClient';

// Midlife of ar-036@2460560.618778007 in the existing pulse replay experiment.
// Only the opt-in demo opens at heating shutoff. All positions and powers come from the API.
export const THERMAL_DEMO_JD_TDB = 2460584.884262587 + 200 / 86_400;

/** Look obliquely across the two feet so the arcade rises clear of its chord. */
export function thermalViewAtOnset(event: ThermalEvent, center: Vector3, radiusAu: number) {
  const frame = solarFrameToEclipticMatrix('SOLAR_EQUATORIAL_J2000', event.start_jd_tdb);
  const negative = new Vector3(...event.negative).transformDirection(frame);
  const positive = new Vector3(...event.positive).transformDirection(frame);
  const normal = negative.clone().add(positive).normalize();
  const side = negative.cross(positive).normalize();
  const target = center.clone().addScaledVector(normal, radiusAu);
  const eye = target.clone().addScaledVector(normal, 0.54 * radiusAu).addScaledVector(side, radiusAu);
  return { eye, target };
}
