import { cross, dot, norm, scale, set, sub, type ReadonlyVec3, type Vec3 } from './vec';

/**
 * Where a spacecraft's body axes point, as unit vectors in the equatorial
 * J2000 frame. These are steering laws, not rigid-body dynamics: an active
 * spacecraft is taken to hold the attitude its control system aims for, and a
 * dead one to turn steadily about a fixed axis.
 */
export interface BodyAxes {
  x: Vec3;
  y: Vec3;
  z: Vec3;
}

export type AttitudeLaw = 'nadir' | 'yaw-steering' | 'inertial' | 'spin' | 'tumbling';

export interface AttitudeInputs {
  /** Geocentric position, km, and velocity, km/s, equatorial J2000. */
  rKm: ReadonlyVec3;
  vKmS: ReadonlyVec3;
  /** Geocentric Sun, km. */
  sunKm: ReadonlyVec3;
  /** Seconds on the sim clock, for bodies that turn. */
  elapsedS: number;
  /** One turn of a spinning or tumbling body, s. */
  spinPeriodS?: number;
  /** Fixed inertial turning axis of a tumbling body (unit vector). */
  tumbleAxis?: ReadonlyVec3;
}

export function createBodyAxes(): BodyAxes {
  return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
}

function normalize(out: Vec3, v: ReadonlyVec3): number {
  const length = norm(v);
  if (length > 0) scale(out, v, 1 / length);
  return length;
}

/** Any unit vector square to `axis`, chosen away from it to stay well conditioned. */
function perpendicular(out: Vec3, axis: ReadonlyVec3): Vec3 {
  const helper: Vec3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  cross(out, helper, axis);
  normalize(out, out);
  return out;
}

const scratchA: Vec3 = [0, 0, 0];
const scratchB: Vec3 = [0, 0, 0];

/**
 * Body axes for a steering law.
 *
 * `nadir`: +Z to the Earth's centre, +Y against the orbit's angular momentum,
 * +X completing the set (along the velocity on a circular orbit).
 * `yaw-steering`: +Z to the Earth, turned about it so +Y is square to the Sun
 * and +X leans toward the Sun: the array axis (+Y) can then face its cells
 * fully to the Sun. Near the two points of the orbit where the Sun is on the
 * local vertical the law is singular; the nadir frame is used there.
 * `inertial`: +X along the orbit's angular momentum (a direction the Earth
 * never covers), +Y square to the Sun.
 * `spin`: +Z along the Earth's north pole, turning about it.
 * `tumbling`: +Z along a fixed axis, the body turning end over end about it.
 */
export function bodyAxes(out: BodyAxes, law: AttitudeLaw, inputs: AttitudeInputs): BodyAxes {
  const { rKm, vKmS, sunKm } = inputs;
  if (law === 'spin' || law === 'tumbling') {
    if (law === 'spin') set(out.z, 0, 0, 1);
    else if (!normalize(out.z, inputs.tumbleAxis ?? [0, 0, 1])) set(out.z, 0, 0, 1);
    const period = inputs.spinPeriodS ?? 60;
    const angle = (2 * Math.PI * (inputs.elapsedS % period)) / period;
    perpendicular(scratchA, out.z);
    cross(scratchB, out.z, scratchA);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    set(out.x, c * scratchA[0] + s * scratchB[0], c * scratchA[1] + s * scratchB[1], c * scratchA[2] + s * scratchB[2]);
    cross(out.y, out.z, out.x);
    return out;
  }

  // The orbit's angular momentum direction.
  cross(scratchA, rKm, vKmS);
  normalize(scratchA, scratchA);
  // Unit vector from the spacecraft to the Sun.
  sub(scratchB, sunKm, rKm);
  normalize(scratchB, scratchB);

  if (law === 'inertial') {
    set(out.x, scratchA[0], scratchA[1], scratchA[2]);
    cross(out.y, out.x, scratchB);
    if (normalize(out.y, out.y) < 1e-6) perpendicular(out.y, out.x);
    cross(out.z, out.x, out.y);
    return out;
  }

  normalize(out.z, rKm);
  scale(out.z, out.z, -1);
  if (law === 'yaw-steering') {
    cross(out.y, out.z, scratchB);
    if (normalize(out.y, out.y) < 1e-3) scale(out.y, scratchA, -1);
  } else {
    scale(out.y, scratchA, -1);
  }
  cross(out.x, out.y, out.z);
  normalize(out.x, out.x);
  return out;
}

/** Components of an inertial vector along the body axes. */
export function toBodyFrame(out: Vec3, axes: BodyAxes, v: ReadonlyVec3): Vec3 {
  return set(out, dot(axes.x, v), dot(axes.y, v), dot(axes.z, v));
}

/** A repeatable unit vector from a seed, for a dead spacecraft's turning axis. */
export function tumbleAxisFromSeed(seed: number): Vec3 {
  // Two well-mixed fractions from the seed (Weyl sequences on irrational steps).
  const u = (Math.abs(seed) * 0.6180339887498949) % 1;
  const w = (Math.abs(seed) * 0.7548776662466927 + 0.5) % 1;
  const z = 2 * u - 1;
  const ring = Math.sqrt(Math.max(0, 1 - z * z));
  return [ring * Math.cos(2 * Math.PI * w), ring * Math.sin(2 * Math.PI * w), z];
}
