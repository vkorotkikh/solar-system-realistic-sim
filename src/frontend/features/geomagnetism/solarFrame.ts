import { J2000_JD, julianDateFromUnixMs } from '../../../constants';
import type { IgrfTable } from './igrf';
import { mainField } from './igrf';

export type Vec3 = readonly [number, number, number];

const RAD = Math.PI / 180;

/** Direction of the Sun in Earth-fixed axes, to about 0.02°. https://aa.usno.navy.mil/faq/sun_approx */
export function sunDirection(unixMs: number): Vec3 {
  const d = julianDateFromUnixMs(unixMs) - J2000_JD;
  const anomaly = (357.529 + 0.98560028 * d) * RAD;
  const longitude = (280.459 + 0.98564736 * d + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const obliquity = (23.439 - 0.00000036 * d) * RAD;
  const x = Math.cos(longitude), y = Math.cos(obliquity) * Math.sin(longitude), z = Math.sin(obliquity) * Math.sin(longitude);
  const turn = (280.46061837 + 360.98564736629 * d) * RAD, c = Math.cos(turn), s = Math.sin(turn); // Sidereal time
  return [x * c + y * s, y * c - x * s, z];
}

/** The north end of the best-fitting centered dipole, in Earth-fixed axes. */
export function dipoleNorth(table: IgrfTable, jdTdb: number): Vec3 {
  // The degree 1 field on the axes of a unit sphere holds the three coefficients.
  const field = mainField(table, jdTdb), b = [0, 0, 0];
  const g = [0, 1, 2].map(axis => {
    const p = [0, 0, 0];
    p[axis] = 1e5; // Any radius: only the direction is kept.
    return field.field(p, b, 1)[axis];
  });
  const length = -Math.hypot(...g);
  return [g[0] / length, g[1] / length, g[2] / length];
}

export interface SolarFrame {
  /** Rows are the axes of geocentric solar magnetospheric coordinates: X to the Sun, dipole in the XZ plane, Y to dusk. */
  readonly axes: readonly [Vec3, Vec3, Vec3];
  /** Angle by which the dipole's north end leans toward the Sun, in radians. */
  readonly tilt: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function solarFrame(sun: Vec3, north: Vec3): SolarFrame {
  const across = cross(north, sun), length = Math.hypot(...across);
  const y: Vec3 = [across[0] / length, across[1] / length, across[2] / length];
  return { axes: [sun, y, cross(sun, y)], tilt: Math.asin(dot(sun, north)) };
}

export const toSolar = ({ axes }: SolarFrame, v: ArrayLike<number>): [number, number, number] =>
  [dot(axes[0], v), dot(axes[1], v), dot(axes[2], v)];
export const fromSolar = ({ axes: [x, y, z] }: SolarFrame, v: ArrayLike<number>): [number, number, number] =>
  [0, 1, 2].map(i => x[i] * v[0] + y[i] * v[1] + z[i] * v[2]) as [number, number, number];
