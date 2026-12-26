/** A Cartesian triple. The unit is in the name of whatever holds it. */
export type Vec3 = [number, number, number];
export type ReadonlyVec3 = readonly [number, number, number];

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return [x, y, z];
}

export function set(out: Vec3, x: number, y: number, z: number): Vec3 {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

export function copy(out: Vec3, a: ReadonlyVec3): Vec3 {
  return set(out, a[0], a[1], a[2]);
}

export function dot(a: ReadonlyVec3, b: ReadonlyVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function norm(a: ReadonlyVec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function distance(a: ReadonlyVec3, b: ReadonlyVec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function sub(out: Vec3, a: ReadonlyVec3, b: ReadonlyVec3): Vec3 {
  return set(out, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function scale(out: Vec3, a: ReadonlyVec3, factor: number): Vec3 {
  return set(out, a[0] * factor, a[1] * factor, a[2] * factor);
}

/** out = a + factor * b. */
export function addScaled(out: Vec3, a: ReadonlyVec3, b: ReadonlyVec3, factor: number): Vec3 {
  return set(out, a[0] + factor * b[0], a[1] + factor * b[1], a[2] + factor * b[2]);
}

/** out = a × b. Safe when out is a or b. */
export function cross(out: Vec3, a: ReadonlyVec3, b: ReadonlyVec3): Vec3 {
  return set(
    out,
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  );
}
