import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_J2, EARTH_MU_KM3_S2 } from './constants';
import { type ReadonlyVec3, type Vec3 } from './vec';

const TWO_PI = Math.PI * 2;

/** Classical elements in an equatorial frame, as PropagatedSatellite holds them. */
export interface ClassicalElements {
  aKm: number;
  e: number;
  iRad: number;
  raanRad: number;
  argPeriapsisRad: number;
  meanAnomalyRad: number;
}

/**
 * Equinoctial elements (Broucke & Cefola 1972), regular for circular and
 * equatorial orbits: h = e sin(w + W), k = e cos(w + W), p = tan(i/2) sin W,
 * q = tan(i/2) cos W, mean longitude = M + w + W. Singular only at i = 180 deg.
 */
export interface EquinoctialElements {
  aKm: number;
  h: number;
  k: number;
  p: number;
  q: number;
  meanLongitudeRad: number;
}

/** Index of each equinoctial element in a packed Float64Array(6). */
export const EQ_A = 0;
export const EQ_H = 1;
export const EQ_K = 2;
export const EQ_P = 3;
export const EQ_Q = 4;
export const EQ_L = 5;

export function wrapToPi(angle: number): number {
  const wrapped = angle - TWO_PI * Math.round(angle / TWO_PI);
  return wrapped <= -Math.PI ? wrapped + TWO_PI : wrapped;
}

export function wrapTwoPi(angle: number): number {
  const wrapped = angle % TWO_PI;
  return wrapped >= 0 ? wrapped : wrapped + TWO_PI;
}

/** Eccentric anomaly from mean anomaly, 0 <= e < 1, by Newton's method. */
export function solveKepler(meanAnomalyRad: number, e: number): number {
  const m = wrapToPi(meanAnomalyRad);
  let eccentric = e < 0.8 ? m + e * Math.sin(m) : Math.sign(m || 1) * Math.PI;
  for (let i = 0; i < 60; i += 1) {
    const delta = (eccentric - e * Math.sin(eccentric) - m) / (1 - e * Math.cos(eccentric));
    eccentric -= delta;
    if (Math.abs(delta) < 1e-14) break;
  }
  return eccentric + (meanAnomalyRad - m);
}

/** Eccentric longitude F from mean longitude: lambda = F + h cos F - k sin F. */
export function solveEccentricLongitude(meanLongitudeRad: number, h: number, k: number): number {
  let f = meanLongitudeRad;
  for (let i = 0; i < 60; i += 1) {
    const sinF = Math.sin(f);
    const cosF = Math.cos(f);
    const delta = (f + h * cosF - k * sinF - meanLongitudeRad) / (1 - h * sinF - k * cosF);
    f -= delta;
    if (Math.abs(delta) < 1e-14) break;
  }
  return f;
}

/**
 * Position (km) and velocity (km/s) at an eccentric longitude F on the orbit
 * described by packed equinoctial elements. The mean longitude slot is ignored.
 */
export function equinoctialStateAtEccentricLongitude(
  elements: ArrayLike<number>,
  eccentricLongitudeRad: number,
  rOut: Vec3,
  vOut: Vec3,
  muKm3S2 = EARTH_MU_KM3_S2
): void {
  const a = elements[EQ_A];
  const h = elements[EQ_H];
  const k = elements[EQ_K];
  const p = elements[EQ_P];
  const q = elements[EQ_Q];
  const sinF = Math.sin(eccentricLongitudeRad);
  const cosF = Math.cos(eccentricLongitudeRad);
  const beta = 1 / (1 + Math.sqrt(1 - h * h - k * k));
  const n = Math.sqrt(muKm3S2 / (a * a * a));
  const rOverA = 1 - h * sinF - k * cosF;
  const x1 = a * ((1 - h * h * beta) * cosF + h * k * beta * sinF - k);
  const y1 = a * ((1 - k * k * beta) * sinF + h * k * beta * cosF - h);
  const speed = (n * a) / rOverA;
  const vx1 = speed * (h * k * beta * cosF - (1 - h * h * beta) * sinF);
  const vy1 = speed * ((1 - k * k * beta) * cosF - h * k * beta * sinF);
  const scale = 1 / (1 + p * p + q * q);
  const fx = (1 - p * p + q * q) * scale;
  const fy = 2 * p * q * scale;
  const fz = -2 * p * scale;
  const gx = fy;
  const gy = (1 + p * p - q * q) * scale;
  const gz = 2 * q * scale;
  rOut[0] = x1 * fx + y1 * gx;
  rOut[1] = x1 * fy + y1 * gy;
  rOut[2] = x1 * fz + y1 * gz;
  vOut[0] = vx1 * fx + vy1 * gx;
  vOut[1] = vx1 * fy + vy1 * gy;
  vOut[2] = vx1 * fz + vy1 * gz;
}

/** Packed equinoctial elements [a, h, k, p, q, lambda] of a bound orbit; lambda in (-pi, pi]. */
export function cartesianToEquinoctialArray(
  out: Float64Array | number[],
  rKm: ReadonlyVec3,
  vKmS: ReadonlyVec3,
  muKm3S2 = EARTH_MU_KM3_S2
): void {
  const [x, y, z] = rKm;
  const [vx, vy, vz] = vKmS;
  const range = Math.hypot(x, y, z);
  const speedSquared = vx * vx + vy * vy + vz * vz;
  const a = 1 / (2 / range - speedSquared / muKm3S2);
  const wx = y * vz - z * vy;
  const wy = z * vx - x * vz;
  const wz = x * vy - y * vx;
  const angularMomentum = Math.hypot(wx, wy, wz);
  const p = wx / (angularMomentum + wz);
  const q = -wy / (angularMomentum + wz);
  const scale = 1 / (1 + p * p + q * q);
  const fx = (1 - p * p + q * q) * scale;
  const fy = 2 * p * q * scale;
  const fz = -2 * p * scale;
  const gx = fy;
  const gy = (1 + p * p - q * q) * scale;
  const gz = 2 * q * scale;
  // Eccentricity vector: (v x (r x v)) / mu - r / |r|.
  const ex = (vy * wz - vz * wy) / muKm3S2 - x / range;
  const ey = (vz * wx - vx * wz) / muKm3S2 - y / range;
  const ez = (vx * wy - vy * wx) / muKm3S2 - z / range;
  const h = ex * gx + ey * gy + ez * gz;
  const k = ex * fx + ey * fy + ez * fz;
  const x1 = x * fx + y * fy + z * fz;
  const y1 = x * gx + y * gy + z * gz;
  const root = Math.sqrt(1 - h * h - k * k);
  const beta = 1 / (1 + root);
  const sinF = h + ((1 - h * h * beta) * y1 - h * k * beta * x1) / (a * root);
  const cosF = k + ((1 - k * k * beta) * x1 - h * k * beta * y1) / (a * root);
  const f = Math.atan2(sinF, cosF);
  out[EQ_A] = a;
  out[EQ_H] = h;
  out[EQ_K] = k;
  out[EQ_P] = p;
  out[EQ_Q] = q;
  out[EQ_L] = wrapToPi(f + h * cosF - k * sinF);
}

export function cartesianToEquinoctial(rKm: ReadonlyVec3, vKmS: ReadonlyVec3, muKm3S2 = EARTH_MU_KM3_S2): EquinoctialElements {
  const packed = [0, 0, 0, 0, 0, 0];
  cartesianToEquinoctialArray(packed, rKm, vKmS, muKm3S2);
  return { aKm: packed[EQ_A], h: packed[EQ_H], k: packed[EQ_K], p: packed[EQ_P], q: packed[EQ_Q], meanLongitudeRad: packed[EQ_L] };
}

export function equinoctialToCartesian(
  elements: EquinoctialElements,
  rOut: Vec3,
  vOut: Vec3,
  muKm3S2 = EARTH_MU_KM3_S2
): void {
  const packed = [elements.aKm, elements.h, elements.k, elements.p, elements.q, elements.meanLongitudeRad];
  const f = solveEccentricLongitude(elements.meanLongitudeRad, elements.h, elements.k);
  equinoctialStateAtEccentricLongitude(packed, f, rOut, vOut, muKm3S2);
}

export function classicalToEquinoctial(elements: ClassicalElements): EquinoctialElements {
  const longitudeOfPeriapsis = elements.argPeriapsisRad + elements.raanRad;
  const tanHalf = Math.tan(elements.iRad / 2);
  return {
    aKm: elements.aKm,
    h: elements.e * Math.sin(longitudeOfPeriapsis),
    k: elements.e * Math.cos(longitudeOfPeriapsis),
    p: tanHalf * Math.sin(elements.raanRad),
    q: tanHalf * Math.cos(elements.raanRad),
    meanLongitudeRad: elements.meanAnomalyRad + longitudeOfPeriapsis
  };
}

/**
 * The node is set to zero for an exactly equatorial orbit and the periapsis
 * to the node for an exactly circular one; all angles come back in [0, 2 pi).
 */
export function equinoctialToClassical(elements: EquinoctialElements): ClassicalElements {
  const { h, k, p, q } = elements;
  const e = Math.hypot(h, k);
  const raan = p === 0 && q === 0 ? 0 : Math.atan2(p, q);
  const longitudeOfPeriapsis = e === 0 ? raan : Math.atan2(h, k);
  return {
    aKm: elements.aKm,
    e,
    iRad: 2 * Math.atan(Math.hypot(p, q)),
    raanRad: wrapTwoPi(raan),
    argPeriapsisRad: wrapTwoPi(longitudeOfPeriapsis - raan),
    meanAnomalyRad: wrapTwoPi(elements.meanLongitudeRad - longitudeOfPeriapsis)
  };
}

export function classicalToCartesian(elements: ClassicalElements, rOut: Vec3, vOut: Vec3, muKm3S2 = EARTH_MU_KM3_S2): void {
  equinoctialToCartesian(classicalToEquinoctial(elements), rOut, vOut, muKm3S2);
}

export function cartesianToClassical(rKm: ReadonlyVec3, vKmS: ReadonlyVec3, muKm3S2 = EARTH_MU_KM3_S2): ClassicalElements {
  return equinoctialToClassical(cartesianToEquinoctial(rKm, vKmS, muKm3S2));
}

export function meanMotionRadS(aKm: number, muKm3S2 = EARTH_MU_KM3_S2): number {
  return Math.sqrt(muKm3S2 / (aKm * aKm * aKm));
}

export interface KozaiConstants {
  muKm3S2: number;
  equatorialRadiusKm: number;
  j2: number;
}

/**
 * A TLE gives Kozai's mean motion: the mean anomaly rate with J2's secular
 * part folded in. Brouwer's mean motion n'' has it taken out,
 *   n_Kozai = n'' * (1 + delta),
 *   delta = (3/4) J2 (R/a)^2 (3 cos^2 i - 1) / (1 - e^2)^(3/2),
 * and a'' = (mu / n''^2)^(1/3) is the semi-major axis a first-order J2 theory
 * should start from. This is SGP4's own initialization step, series and all
 * (Hoots & Roehrich 1980, Spacetrack Report No. 3; Vallado et al. 2006, AIAA
 * 2006-6753), because that is the convention a TLE is fitted with. SGP4 takes
 * delta at its intermediate axis, not at a'', so against the relation above
 * with delta at a'' the result is long by (4/3) delta^2 a'': 0.1 m for the
 * ISS, 4 m for a sun-synchronous orbit. Both are second order in J2.
 */
export function brouwerFromKozaiMeanMotion(
  kozaiMeanMotionRadS: number,
  e: number,
  iRad: number,
  constants: KozaiConstants = { muKm3S2: EARTH_MU_KM3_S2, equatorialRadiusKm: EARTH_EQUATORIAL_RADIUS_KM, j2: EARTH_J2 }
): { meanMotionRadS: number; aKm: number } {
  const { muKm3S2, equatorialRadiusKm, j2 } = constants;
  const cosI = Math.cos(iRad);
  const shape = (0.75 * j2 * equatorialRadiusKm * equatorialRadiusKm * (3 * cosI * cosI - 1)) / (1 - e * e) ** 1.5;
  const a1 = Math.cbrt(muKm3S2 / (kozaiMeanMotionRadS * kozaiMeanMotionRadS));
  const delta1 = shape / (a1 * a1);
  const a0 = a1 * (1 - delta1 / 3 - delta1 * delta1 - (134 / 81) * delta1 * delta1 * delta1);
  const delta0 = shape / (a0 * a0);
  const meanMotion = kozaiMeanMotionRadS / (1 + delta0);
  return { meanMotionRadS: meanMotion, aKm: Math.cbrt(muKm3S2 / (meanMotion * meanMotion)) };
}
