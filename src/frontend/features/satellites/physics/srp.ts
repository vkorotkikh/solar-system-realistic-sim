import { AU_KM, SOLAR_RADIATION_PRESSURE_N_M2 } from './constants';
import { sunlitFraction } from './shadow';
import { set, type ReadonlyVec3, type Vec3 } from './vec';

/**
 * Solar radiation pressure on a "cannonball", km/s², pointing away from the Sun:
 * nu * P * (1 AU / d)^2 * C_R * A / m, where nu is the sunlit fraction and
 * C_R = 1 for a black body, 2 for a perfect mirror facing the Sun.
 * `crAreaToMassM2Kg` is C_R * A / m in m²/kg. Returns the sunlit fraction used.
 */
export function radiationPressureAcceleration(
  out: Vec3,
  rKm: ReadonlyVec3,
  sunKm: ReadonlyVec3,
  crAreaToMassM2Kg: number,
  withShadow = true
): number {
  const dx = rKm[0] - sunKm[0];
  const dy = rKm[1] - sunKm[1];
  const dz = rKm[2] - sunKm[2];
  const fromSun = Math.hypot(dx, dy, dz);
  const illumination = withShadow ? sunlitFraction(rKm, sunKm) : 1;
  const auRatio = AU_KM / fromSun;
  // N/m² times m²/kg is m/s²; 1e-3 makes it km/s².
  const magnitude = (illumination * SOLAR_RADIATION_PRESSURE_N_M2 * auRatio * auRatio * crAreaToMassM2Kg * 1e-3) / fromSun;
  set(out, magnitude * dx, magnitude * dy, magnitude * dz);
  return illumination;
}
