import { EARTH_ROTATION_RAD_S } from './constants';
import { set, type ReadonlyVec3, type Vec3 } from './vec';

/** Velocity relative to an atmosphere that turns with the Earth, km/s: v - omega x r. */
export function airRelativeVelocity(out: Vec3, rKm: ReadonlyVec3, vKmS: ReadonlyVec3): Vec3 {
  return set(out, vKmS[0] + EARTH_ROTATION_RAD_S * rKm[1], vKmS[1] - EARTH_ROTATION_RAD_S * rKm[0], vKmS[2]);
}

/**
 * Drag, km/s²: -1/2 * rho * (C_D * A / m) * |v_rel| * v_rel, with no wind
 * beyond co-rotation. `cdAreaToMassM2Kg` is C_D * A / m in m²/kg.
 */
export function dragAcceleration(
  out: Vec3,
  rKm: ReadonlyVec3,
  vKmS: ReadonlyVec3,
  densityKgM3: number,
  cdAreaToMassM2Kg: number
): Vec3 {
  airRelativeVelocity(out, rKm, vKmS);
  const speedKmS = Math.hypot(out[0], out[1], out[2]);
  // (kg/m³)(m²/kg)(m/s)² is m/s²: 1e6 for the two km/s factors, 1e-3 back to km/s².
  const factor = -0.5 * densityKgM3 * cdAreaToMassM2Kg * speedKmS * 1e3;
  return set(out, factor * out[0], factor * out[1], factor * out[2]);
}
