import type { Vector3 } from 'three';
import physicalMoonRadii from '../../../data/moonPhysicalRadii.json';
import { BELT_BANDS, BELT_MAX_LATITUDE_RAD, BELT_MIN_RADIUS_RE } from './belts';
import { type Boundary, insideMagnetopause, radiusAtCos } from './boundary';
import { EARTH_RADIUS_KM } from './field';

const MOON_RADIUS_RE = physicalMoonRadii.bodies['301'].radiusKm / EARTH_RADIUS_KM;
const MAX_SIN_LATITUDE = Math.sin(BELT_MAX_LATITUDE_RAD);

/**
 * Instantaneous straight segment from Earth's reference sphere to the near
 * lunar surface. moonRe is the lunar center in the Sun-facing magnetic frame.
 * The belts are radiation hazards. These lengths cannot predict shielding or dose.
 */
export function lunarTransect(moonRe: Vector3, north: Vector3, boundary: Boundary) {
  const centerRe = moonRe.length();
  const endRe = centerRe - MOON_RADIUS_RE;
  const axisSq = north.lengthSq();
  if (!Number.isFinite(centerRe) || endRe <= 1 ||
      !Number.isFinite(axisSq) || Math.abs(axisSq - 1) > 1e-6 ||
      !Number.isFinite(boundary.noseRe) || boundary.noseRe < 1 ||
      !Number.isFinite(boundary.alpha) || boundary.alpha < 0) return null;

  // The solar zenith angle and magnetic latitude are constant along this ray.
  // At lunar distances the Shue tail is an extrapolation of the near-Earth fit.
  const boundaryRe = radiusAtCos(boundary, moonRe.x / centerRe);
  const sinLatitude = moonRe.dot(north) / centerRe;
  const cosSquared = 1 - sinLatitude ** 2;

  function beltKm(band: { min: number; max: number }) {
    if (Math.abs(sinLatitude) > MAX_SIN_LATITUDE) return 0;
    // Dipole r = L cos² λ. Match the belt layer's complete-shell cutoff.
    // https://doi.org/10.1186/s40623-020-01264-5
    const start = Math.max(BELT_MIN_RADIUS_RE, band.min * cosSquared);
    const end = Math.min(endRe, Math.min(band.max, boundary.noseRe) * cosSquared);
    return Math.max(0, end - start) * EARTH_RADIUS_KM;
  }

  return {
    distanceKm: (endRe - 1) * EARTH_RADIUS_KM,
    insideKm: (Math.min(endRe, boundaryRe) - 1) * EARTH_RADIUS_KM,
    innerKm: beltKm(BELT_BANDS.inner),
    outerKm: beltKm(BELT_BANDS.outer),
    moonInside: insideMagnetopause(boundary, moonRe),
  };
}
