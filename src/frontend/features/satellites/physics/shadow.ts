import { EARTH_EQUATORIAL_RADIUS_KM, SUN_RADIUS_KM } from './constants';
import { type ReadonlyVec3 } from './vec';

/**
 * Fraction of the solar disc a satellite sees past the Earth: 1 in sunlight,
 * 0 in the umbra, in between in the penumbra. Conical model with a spherical
 * Earth and no atmosphere, Montenbruck & Gill, "Satellite Orbits" (2000),
 * section 3.4.2. Both positions are geocentric, in the same frame, km.
 */
export function sunlitFraction(rKm: ReadonlyVec3, sunKm: ReadonlyVec3): number {
  const sx = sunKm[0] - rKm[0];
  const sy = sunKm[1] - rKm[1];
  const sz = sunKm[2] - rKm[2];
  const toSun = Math.hypot(sx, sy, sz);
  const range = Math.hypot(rKm[0], rKm[1], rKm[2]);
  if (range <= EARTH_EQUATORIAL_RADIUS_KM) return 0;
  const sunRadius = Math.asin(Math.min(1, SUN_RADIUS_KM / toSun)); // apparent radius of the Sun
  const earthRadius = Math.asin(EARTH_EQUATORIAL_RADIUS_KM / range); // apparent radius of the Earth
  const cosSeparation = -(rKm[0] * sx + rKm[1] * sy + rKm[2] * sz) / (range * toSun);
  const separation = Math.acos(Math.max(-1, Math.min(1, cosSeparation)));
  if (separation >= sunRadius + earthRadius) return 1;
  if (separation <= earthRadius - sunRadius) return 0;
  if (separation <= sunRadius - earthRadius) {
    return 1 - (earthRadius * earthRadius) / (sunRadius * sunRadius);
  }
  const x = (separation * separation + sunRadius * sunRadius - earthRadius * earthRadius) / (2 * separation);
  const y = Math.sqrt(Math.max(0, sunRadius * sunRadius - x * x));
  const covered = sunRadius * sunRadius * Math.acos(Math.max(-1, Math.min(1, x / sunRadius)))
    + earthRadius * earthRadius * Math.acos(Math.max(-1, Math.min(1, (separation - x) / earthRadius)))
    - separation * y;
  return Math.max(0, Math.min(1, 1 - covered / (Math.PI * sunRadius * sunRadius)));
}
