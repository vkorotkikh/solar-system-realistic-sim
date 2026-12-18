import type { Vector3 } from 'three';

export interface Wind {
  speedKmS: number;
  densityCm3: number; // Proton number density
  bzNt: number; // IMF Bz, positive northward
}

export interface Boundary {
  pressureNPa: number;
  noseRe: number; // Subsolar distance from Earth's center
  alpha: number; // Tail flaring exponent
}

const PROTON_MASS_KG = 1.67262192595e-27; // CODATA 2022

/**
 * Axisymmetric magnetopause from Shue et al. (1998), https://doi.org/10.1029/98JA01103
 * using NOAA GOES-R MAG Magnetopause Crossing ATBD §3.4.2.3, Eq. 3.
 */
export function magnetopause({ speedKmS, densityCm3, bzNt }: Wind): Boundary {
  // Reject conditions outside the simulator's supported range.
  if (!Number.isFinite(speedKmS) || speedKmS < 280 || speedKmS > 900 ||
      !Number.isFinite(densityCm3) || densityCm3 < 1 || densityCm3 > 30 ||
      !Number.isFinite(bzNt) || bzNt < -20 || bzNt > 15) {
    throw new RangeError('Expected 280–900 km/s, 1–30 protons/cm³ and IMF Bz of −20 to 15 nT');
  }

  // Proton momentum flux m_p n v². Convert cm⁻³ to m⁻³, km/s to m/s and Pa to nPa.
  const pressureNPa = PROTON_MASS_KG * (densityCm3 * 1e6) * (speedKmS * 1e3) ** 2 * 1e9;
  const noseRe = (10.22 + 1.29 * Math.tanh(0.184 * (bzNt + 8.14))) * pressureNPa ** (-1 / 6.6);
  const alpha = (0.58 - 0.007 * bzNt) * (1 + 0.024 * Math.log(pressureNPa));
  return { pressureNPa, noseRe, alpha };
}

/** Geocentric radius in Earth radii at an angle measured from +X (toward the Sun). */
export function radiusAtCos(boundary: Boundary, cosTheta: number): number {
  if (!Number.isFinite(cosTheta)) throw new RangeError('Expected a finite solar zenith cosine');
  // The idealized tail is open at −X. Keep that limit finite for geometry consumers.
  const denominator = Math.max(Number.EPSILON, 1 + Math.min(1, cosTheta));
  return boundary.noseRe * (2 / denominator) ** boundary.alpha;
}

/** Includes the surface. The sphere out to the nose lies wholly inside. */
export function insideMagnetopause(boundary: Boundary, positionRe: Vector3): boolean {
  const r = positionRe.length();
  if (!Number.isFinite(r)) return false;
  // Allow for roundoff when recovering the angle of a point on the surface.
  return r <= boundary.noseRe || r <= radiusAtCos(boundary, positionRe.x / r) + 1e-12;
}
