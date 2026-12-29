import { set, type ReadonlyVec3, type Vec3 } from './vec';

/**
 * Tidal acceleration of a distant body on an Earth satellite, km/s²:
 * mu * [(s - r)/|s - r|^3 - s/|s|^3], with both positions geocentric.
 * The second term is Earth's own fall toward the body.
 */
export function thirdBodyAcceleration(out: Vec3, rKm: ReadonlyVec3, bodyKm: ReadonlyVec3, muKm3S2: number): Vec3 {
  const dx = bodyKm[0] - rKm[0];
  const dy = bodyKm[1] - rKm[1];
  const dz = bodyKm[2] - rKm[2];
  const toBody = Math.hypot(dx, dy, dz);
  const range = Math.hypot(bodyKm[0], bodyKm[1], bodyKm[2]);
  const near = muKm3S2 / (toBody * toBody * toBody);
  const far = muKm3S2 / (range * range * range);
  return set(out, near * dx - far * bodyKm[0], near * dy - far * bodyKm[1], near * dz - far * bodyKm[2]);
}
