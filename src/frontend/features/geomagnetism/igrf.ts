import { tdbJulianDateToUtc, unixMsFromJulianDate } from '../../../constants';

/** The sphere the coefficients refer to. It is not Earth's surface, so add no height to it. */
export const IGRF_RADIUS_KM = 6_371.2;
export const IGRF_DEGREE = 13;

type Vec3Out = { [index: number]: number };
type Coefficients = Float64Array; // g at 2i and h at 2i + 1, with i = n(n + 1)/2 + m

const TERMS = (IGRF_DEGREE + 1) * (IGRF_DEGREE + 2) / 2;
const term = (n: number, m: number) => n * (n + 1) / 2 + m;

export interface IgrfTable {
  /** Decimal years of the columns. IGRF-14 is linear in time between them. */
  readonly years: readonly number[];
  readonly coefficients: readonly Coefficients[];
}

/** Reads IAGA's spherical harmonic coefficient file. Each row is n, m (negative for h) and one value a year, in nT. */
export function parseShc(text: string): IgrfTable {
  const [header, years, ...rows] = text.split('\n')
    .filter(line => line.trim() && !line.startsWith('#'))
    .map(line => line.trim().split(/\s+/).map(Number));
  const [first, last, columns] = header ?? [];
  if (first !== 1 || last !== IGRF_DEGREE || years?.length !== columns ||
      rows.length !== IGRF_DEGREE * (IGRF_DEGREE + 2) ||
      rows.some(row => row.length !== columns + 2 || !row.every(Number.isFinite))) {
    throw new Error('Expected the complete degree 13 IGRF coefficient table');
  }
  const coefficients = years.map(() => new Float64Array(2 * TERMS));
  for (const [n, m, ...values] of rows) {
    const at = 2 * term(n, Math.abs(m)) + (m < 0 ? 1 : 0);
    values.forEach((value, column) => { coefficients[column][at] = value; });
  }
  return { years, coefficients };
}

export interface MainField {
  /** Decimal year of the coefficients in use. */
  readonly year: number;
  /** False when the date is outside the table. `year` is then its nearest end. */
  readonly covered: boolean;
  /**
   * Field in nT at an Earth-fixed position in km. Both vectors use the ECEF axes:
   * +X through Greenwich on the equator, +Y through 90° E and +Z north.
   * Earth's mesh has other axes: ECEF (x, y, z) is mesh (z, x, y).
   * Correct only outside the core, and it leaves out currents in space and magnetized rock.
   */
  field<T extends Vec3Out>(ecefKm: ArrayLike<number>, out: T, degree?: number): T;
}

function decimalYear(jdTdb: number): number {
  const ms = unixMsFromJulianDate(tdbJulianDateToUtc(jdTdb));
  const year = new Date(ms).getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  return year + (ms - start) / (Date.UTC(year + 1, 0, 1) - start);
}

export function mainField(table: IgrfTable, jdTdb: number): MainField {
  const { years, coefficients } = table;
  const asked = decimalYear(jdTdb);
  if (!Number.isFinite(asked)) throw new RangeError('Expected a finite Julian date');
  const year = Math.min(years[years.length - 1], Math.max(years[0], asked));
  let column = 0;
  while (column < years.length - 2 && year >= years[column + 1]) column++;
  const share = (year - years[column]) / (years[column + 1] - years[column]);
  const from = coefficients[column], to = coefficients[column + 1];
  const now = from.map((value, i) => value + share * (to[i] - value));
  return { year, covered: year === asked, field: (position, out, degree) => synthesize(now, position, out, degree) };
}

// Schmidt semi-normalized recursion for Q = P(n, m) / cos(latitude)^m, which stays
// finite at the poles: Q(n, m) = up u Q(n-1, m) - back Q(n-2, m), with u = z / r.
const up = new Float64Array(TERMS), back = new Float64Array(TERMS), diagonal = new Float64Array(IGRF_DEGREE + 1);
for (let n = 1; n <= IGRF_DEGREE; n++) {
  diagonal[n] = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n));
  for (let m = 0; m < n; m++) {
    const scale = Math.sqrt(n * n - m * m);
    up[term(n, m)] = (2 * n - 1) / scale;
    back[term(n, m)] = Math.sqrt((n - 1) ** 2 - m * m) / scale;
  }
}

const q = new Float64Array(TERMS), slope = new Float64Array(TERMS); // Q and dQ/du
q[0] = 1;
const c = new Float64Array(IGRF_DEGREE + 1), s = new Float64Array(IGRF_DEGREE + 1);
c[0] = 1;

/**
 * B = -grad V for V = a sum (a / r)^(n + 1) (g C + h S) Q, where C + iS = ((x + iy) / r)^m.
 * Working in Cartesian components avoids dividing by the distance from the axis.
 */
function synthesize<T extends Vec3Out>(gh: Coefficients, p: ArrayLike<number>, out: T, degree = IGRF_DEGREE): T {
  const r = Math.hypot(p[0], p[1], p[2]);
  if (!(r > 0 && r < Infinity)) throw new RangeError('Expected a finite position away from the center of Earth');
  const x = p[0] / r, y = p[1] / r, u = p[2] / r, shrink = IGRF_RADIUS_KM / r;
  let scale = shrink * shrink;
  let bx = 0, by = 0, bz = 0, radial = 0;
  for (let n = 1; n <= degree; n++) {
    c[n] = x * c[n - 1] - y * s[n - 1];
    s[n] = x * s[n - 1] + y * c[n - 1];
    scale *= shrink;
    let nx = 0, ny = 0, nz = 0, along = 0;
    for (let m = 0; m <= n; m++) {
      const i = term(n, m);
      if (m === n) {
        q[i] = diagonal[n] * q[i - n - 1]; // Q(n-1, n-1)
        slope[i] = 0;
      } else {
        // (n-1, m) and (n-2, m). When m = n - 1 the second does not exist and `back` is 0.
        const one = i - n, two = one - n + 1;
        q[i] = up[i] * u * q[one] - back[i] * q[two];
        slope[i] = up[i] * (q[one] + u * slope[one]) - back[i] * slope[two];
      }
      const g = gh[2 * i], h = gh[2 * i + 1];
      const wave = g * c[m] + h * s[m];
      if (m) {
        nx += m * (g * c[m - 1] + h * s[m - 1]) * q[i];
        ny += m * (h * c[m - 1] - g * s[m - 1]) * q[i];
      }
      nz += wave * slope[i];
      along += wave * ((n + m + 1) * q[i] + u * slope[i]);
    }
    bx -= scale * nx;
    by -= scale * ny;
    bz -= scale * nz;
    radial += scale * along;
  }
  out[0] = bx + radial * x;
  out[1] = by + radial * y;
  out[2] = bz + radial * u;
  return out;
}
