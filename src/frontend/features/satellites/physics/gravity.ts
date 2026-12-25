import { EGM96_GM_KM3_S2, EGM96_RADIUS_KM } from './constants';
import { ecefToEciAtAngle, eciToEcefAtAngle, earthRotationAngleRad } from './frames';
import { set, type ReadonlyVec3, type Vec3 } from './vec';

/**
 * EGM96 fully normalized coefficients, degree and order 2 to 4: [n, m, C, S].
 * Source: Lemoine et al. (1998), "The Development of the Joint NASA GSFC and
 * NIMA Geopotential Model EGM96", NASA/TP-1998-206861. Digits checked on
 * 2026-12-25 against the coefficient file mirrored at
 * https://github.com/emericg/EGM96/blob/master/precomputation/EGM96
 * (SHA-256 5b2773f3bb532576811baaba650f7da8592ee0e8e3dc84d8604fcae14ab67a47).
 * Tide system and reference values are EGM96's own (tide-free, GM and radius in constants.ts).
 */
export const EGM96_NORMALIZED_COEFFICIENTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [2, 0, -0.484165371736e-3, 0],
  [2, 1, -0.186987635955e-9, 0.119528012031e-8],
  [2, 2, 0.243914352398e-5, -0.140016683654e-5],
  [3, 0, 0.957254173792e-6, 0],
  [3, 1, 0.202998882184e-5, 0.248513158716e-6],
  [3, 2, 0.904627768605e-6, -0.619025944205e-6],
  [3, 3, 0.721072657057e-6, 0.141435626958e-5],
  [4, 0, 0.539873863789e-6, 0],
  [4, 1, -0.536321616971e-6, -0.473440265853e-6],
  [4, 2, 0.350694105785e-6, 0.662671572540e-6],
  [4, 3, 0.990771803829e-6, -0.200928369177e-6],
  [4, 4, -0.188560802735e-6, 0.308853169333e-6]
];

export const EGM96_MAX_DEGREE = 4;

export interface GravityField {
  readonly degree: number;
  readonly order: number;
  /** Acceleration of the harmonic terms (degree 2 and up, no central term), km/s², Earth-fixed axes. */
  accelerationEcef(out: Vec3, rEcefKm: ReadonlyVec3): Vec3;
  /** The same terms in the equatorial J2000 frame at a Greenwich angle. */
  accelerationEciAtAngle(out: Vec3, rEciKm: ReadonlyVec3, greenwichAngleRad: number): Vec3;
  accelerationEci(out: Vec3, rEciKm: ReadonlyVec3, jd: number): Vec3;
  /** Potential of the same terms, km²/s², positive where gravity is stronger. */
  potentialEcef(rEcefKm: ReadonlyVec3): number;
}

function factorial(n: number): number {
  let value = 1;
  for (let i = 2; i <= n; i += 1) value *= i;
  return value;
}

/** Unnormalized = normalized * sqrt((2 - delta_0m)(2n + 1)(n - m)! / (n + m)!). */
function unnormalize(n: number, m: number): number {
  return Math.sqrt(((m === 0 ? 1 : 2) * (2 * n + 1) * factorial(n - m)) / factorial(n + m));
}

/** Unnormalized J_n = -C_n0 of EGM96, e.g. zonalCoefficient(2) = 1.0826e-3. */
export function zonalCoefficient(n: number): number {
  const row = EGM96_NORMALIZED_COEFFICIENTS.find(([degree, order]) => degree === n && order === 0);
  if (!row) throw new RangeError(`No EGM96 zonal coefficient of degree ${n}`);
  return -row[2] * unnormalize(n, 0);
}

/**
 * EGM96 truncated at a degree (2 to 4) and order (0 keeps the zonal terms only).
 * Cunningham's recursion as in Montenbruck & Gill, "Satellite Orbits" (2000),
 * section 3.2.4 (V and W, eq. 3.29 to 3.31) and 3.2.5 (accelerations, eq. 3.33).
 */
export function createGravityField(degree = EGM96_MAX_DEGREE, order = degree): GravityField {
  if (!Number.isInteger(degree) || degree < 2 || degree > EGM96_MAX_DEGREE) {
    throw new RangeError(`Gravity degree must be 2 to ${EGM96_MAX_DEGREE}`);
  }
  if (!Number.isInteger(order) || order < 0 || order > degree) {
    throw new RangeError('Gravity order must be 0 to the degree');
  }
  const size = degree + 2; // V and W are needed one degree and order higher.
  const c = new Float64Array(size * size);
  const s = new Float64Array(size * size);
  for (const [n, m, cBar, sBar] of EGM96_NORMALIZED_COEFFICIENTS) {
    if (n > degree || m > order) continue;
    const factor = unnormalize(n, m);
    c[n * size + m] = cBar * factor;
    s[n * size + m] = sBar * factor;
  }
  const v = new Float64Array(size * size);
  const w = new Float64Array(size * size);
  const radius = EGM96_RADIUS_KM;
  const scratchFixed: Vec3 = [0, 0, 0];
  const scratchAcceleration: Vec3 = [0, 0, 0];

  function fill(rEcefKm: ReadonlyVec3): void {
    const [x, y, z] = rEcefKm;
    const rSquared = x * x + y * y + z * z;
    const rho = (radius * radius) / rSquared;
    const x0 = (radius * x) / rSquared;
    const y0 = (radius * y) / rSquared;
    const z0 = (radius * z) / rSquared;
    const top = degree + 1;
    const maxOrder = Math.min(order + 1, top);
    v[0] = radius / Math.sqrt(rSquared);
    w[0] = 0;
    for (let m = 0; m <= maxOrder; m += 1) {
      if (m > 0) {
        const previous = (m - 1) * size + (m - 1);
        v[m * size + m] = (2 * m - 1) * (x0 * v[previous] - y0 * w[previous]);
        w[m * size + m] = (2 * m - 1) * (x0 * w[previous] + y0 * v[previous]);
      }
      for (let n = m + 1; n <= top; n += 1) {
        const below = (n - 1) * size + m;
        let vn = ((2 * n - 1) / (n - m)) * z0 * v[below];
        let wn = ((2 * n - 1) / (n - m)) * z0 * w[below];
        if (n - 2 >= m) {
          const twoBelow = (n - 2) * size + m;
          vn -= ((n + m - 1) / (n - m)) * rho * v[twoBelow];
          wn -= ((n + m - 1) / (n - m)) * rho * w[twoBelow];
        }
        v[n * size + m] = vn;
        w[n * size + m] = wn;
      }
    }
  }

  function accelerationEcef(out: Vec3, rEcefKm: ReadonlyVec3): Vec3 {
    fill(rEcefKm);
    let ax = 0;
    let ay = 0;
    let az = 0;
    for (let n = 2; n <= degree; n += 1) {
      const maxOrder = Math.min(n, order);
      for (let m = 0; m <= maxOrder; m += 1) {
        const cnm = c[n * size + m];
        const snm = s[n * size + m];
        if (cnm === 0 && snm === 0) continue;
        const up = (n + 1) * size;
        if (m === 0) {
          ax -= cnm * v[up + 1];
          ay -= cnm * w[up + 1];
        } else {
          const pairs = (n - m + 1) * (n - m + 2);
          ax += 0.5 * (-cnm * v[up + m + 1] - snm * w[up + m + 1]
            + pairs * (cnm * v[up + m - 1] + snm * w[up + m - 1]));
          ay += 0.5 * (-cnm * w[up + m + 1] + snm * v[up + m + 1]
            + pairs * (-cnm * w[up + m - 1] + snm * v[up + m - 1]));
        }
        az += (n - m + 1) * (-cnm * v[up + m] - snm * w[up + m]);
      }
    }
    const factor = EGM96_GM_KM3_S2 / (radius * radius);
    return set(out, ax * factor, ay * factor, az * factor);
  }

  function potentialEcef(rEcefKm: ReadonlyVec3): number {
    fill(rEcefKm);
    let sum = 0;
    for (let n = 2; n <= degree; n += 1) {
      const maxOrder = Math.min(n, order);
      for (let m = 0; m <= maxOrder; m += 1) {
        sum += c[n * size + m] * v[n * size + m] + s[n * size + m] * w[n * size + m];
      }
    }
    return (EGM96_GM_KM3_S2 / radius) * sum;
  }

  function accelerationEciAtAngle(out: Vec3, rEciKm: ReadonlyVec3, greenwichAngleRad: number): Vec3 {
    eciToEcefAtAngle(scratchFixed, rEciKm, greenwichAngleRad);
    accelerationEcef(scratchAcceleration, scratchFixed);
    return ecefToEciAtAngle(out, scratchAcceleration, greenwichAngleRad);
  }

  return {
    degree,
    order,
    accelerationEcef,
    accelerationEciAtAngle,
    accelerationEci: (out, rEciKm, jd) => accelerationEciAtAngle(out, rEciKm, earthRotationAngleRad(jd)),
    potentialEcef
  };
}
