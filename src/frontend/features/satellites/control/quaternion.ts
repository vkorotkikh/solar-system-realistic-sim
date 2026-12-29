import type { ReadonlyVec3, Vec3 } from '../physics/vec';

/**
 * A rotation as a unit quaternion [w, x, y, z]. Throughout the control code a
 * quaternion turns body-frame components into inertial ones:
 * v_inertial = q v_body q*.
 */
export type Quaternion = [number, number, number, number];
export type ReadonlyQuaternion = readonly [number, number, number, number];

export function identityQuaternion(): Quaternion {
  return [1, 0, 0, 0];
}

/** out = a b: the rotation b followed by a. Safe when out is a or b. */
export function multiplyQuaternions(out: Quaternion, a: ReadonlyQuaternion, b: ReadonlyQuaternion): Quaternion {
  const [aw, ax, ay, az] = a;
  const [bw, bx, by, bz] = b;
  out[0] = aw * bw - ax * bx - ay * by - az * bz;
  out[1] = aw * bx + ax * bw + ay * bz - az * by;
  out[2] = aw * by - ax * bz + ay * bw + az * bx;
  out[3] = aw * bz + ax * by - ay * bx + az * bw;
  return out;
}

export function conjugate(out: Quaternion, q: ReadonlyQuaternion): Quaternion {
  out[0] = q[0];
  out[1] = -q[1];
  out[2] = -q[2];
  out[3] = -q[3];
  return out;
}

export function normalizeQuaternion(q: Quaternion): Quaternion {
  const length = Math.hypot(q[0], q[1], q[2], q[3]);
  if (!(length > 0)) {
    q[0] = 1;
    q[1] = q[2] = q[3] = 0;
    return q;
  }
  q[0] /= length;
  q[1] /= length;
  q[2] /= length;
  q[3] /= length;
  return q;
}

/** Body components to inertial: out = q v q*. Safe when out is v. */
export function rotateByQuaternion(out: Vec3, q: ReadonlyQuaternion, v: ReadonlyVec3): Vec3 {
  const [w, x, y, z] = q;
  const [vx, vy, vz] = v;
  // t = 2 q_vec × v;  out = v + w t + q_vec × t
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  out[0] = vx + w * tx + (y * tz - z * ty);
  out[1] = vy + w * ty + (z * tx - x * tz);
  out[2] = vz + w * tz + (x * ty - y * tx);
  return out;
}

/** Inertial components to body: out = q* v q. Safe when out is v. */
export function rotateByInverse(out: Vec3, q: ReadonlyQuaternion, v: ReadonlyVec3): Vec3 {
  const [w, x, y, z] = q;
  const [vx, vy, vz] = v;
  const tx = -2 * (y * vz - z * vy);
  const ty = -2 * (z * vx - x * vz);
  const tz = -2 * (x * vy - y * vx);
  out[0] = vx + w * tx - (y * tz - z * ty);
  out[1] = vy + w * ty - (z * tx - x * tz);
  out[2] = vz + w * tz - (x * ty - y * tx);
  return out;
}

/** The quaternion of the frame whose axes, as inertial unit vectors, are x, y and z. */
export function quaternionFromAxes(out: Quaternion, x: ReadonlyVec3, y: ReadonlyVec3, z: ReadonlyVec3): Quaternion {
  // Shepperd's method on the rotation matrix with columns x, y, z.
  const m00 = x[0];
  const m11 = y[1];
  const m22 = z[2];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    out[0] = s / 4;
    out[1] = (y[2] - z[1]) / s;
    out[2] = (z[0] - x[2]) / s;
    out[3] = (x[1] - y[0]) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    out[0] = (y[2] - z[1]) / s;
    out[1] = s / 4;
    out[2] = (y[0] + x[1]) / s;
    out[3] = (z[0] + x[2]) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    out[0] = (z[0] - x[2]) / s;
    out[1] = (y[0] + x[1]) / s;
    out[2] = s / 4;
    out[3] = (z[1] + y[2]) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    out[0] = (x[1] - y[0]) / s;
    out[1] = (z[0] + x[2]) / s;
    out[2] = (z[1] + y[2]) / s;
    out[3] = s / 4;
  }
  return normalizeQuaternion(out);
}

/** A turn of `angleRad` about a unit axis. */
export function quaternionFromAxisAngle(out: Quaternion, axis: ReadonlyVec3, angleRad: number): Quaternion {
  const s = Math.sin(angleRad / 2);
  out[0] = Math.cos(angleRad / 2);
  out[1] = axis[0] * s;
  out[2] = axis[1] * s;
  out[3] = axis[2] * s;
  return out;
}

/**
 * The turn that carries frame `from` onto frame `to`, in `from`'s own axes, as
 * a rotation vector: its direction is the axis and its length the angle in
 * radians, between 0 and pi.
 */
export function rotationVectorBetween(out: Vec3, from: ReadonlyQuaternion, to: ReadonlyQuaternion): Vec3 {
  // d = from* to
  const w = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3];
  let x = from[0] * to[1] - from[1] * to[0] - from[2] * to[3] + from[3] * to[2];
  let y = from[0] * to[2] + from[1] * to[3] - from[2] * to[0] - from[3] * to[1];
  let z = from[0] * to[3] - from[1] * to[2] + from[2] * to[1] - from[3] * to[0];
  const sign = w < 0 ? -1 : 1;
  x *= sign;
  y *= sign;
  z *= sign;
  const sine = Math.hypot(x, y, z);
  const angle = 2 * Math.atan2(sine, Math.abs(w));
  const factor = sine > 1e-12 ? angle / sine : 2;
  out[0] = x * factor;
  out[1] = y * factor;
  out[2] = z * factor;
  return out;
}

/** Angle between two attitudes, radians, 0 to pi. */
export function angleBetween(a: ReadonlyQuaternion, b: ReadonlyQuaternion): number {
  const w = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
  return 2 * Math.acos(Math.min(1, w));
}

/** Shortest-path interpolation between two attitudes; `share` 0 gives a, 1 gives b. */
export function slerp(out: Quaternion, a: ReadonlyQuaternion, b: ReadonlyQuaternion, share: number): Quaternion {
  let cosine = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = cosine < 0 ? -1 : 1;
  cosine *= sign;
  let wa = 1 - share;
  let wb = share;
  if (cosine < 0.9995) {
    const angle = Math.acos(cosine);
    const sine = Math.sin(angle);
    wa = Math.sin((1 - share) * angle) / sine;
    wb = Math.sin(share * angle) / sine;
  }
  wb *= sign;
  out[0] = wa * a[0] + wb * b[0];
  out[1] = wa * a[1] + wb * b[1];
  out[2] = wa * a[2] + wb * b[2];
  out[3] = wa * a[3] + wb * b[3];
  return normalizeQuaternion(out);
}
