import { cross, dot, length, subtract, unit, type ReadonlyVec3, type Vec3 } from './hull';

/**
 * Wall surfaces of the simple kinds a ship is made of, as triangles wound
 * anticlockwise seen from outside (nine numbers each), in the body frame.
 */

/** Two unit vectors square to `axis` and to each other, with (u, v, axis) right-handed. */
export function sidesOf(axis: ReadonlyVec3): [Vec3, Vec3] {
  const along = unit(axis);
  const seed: Vec3 = Math.abs(along[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit(cross(seed, along));
  // (u, v, along) right-handed: v = along × u.
  const v = cross(along, u);
  return [u, v];
}

function ringPoint(centre: ReadonlyVec3, u: ReadonlyVec3, v: ReadonlyVec3, radius: number, angle: number): Vec3 {
  const c = Math.cos(angle) * radius;
  const s = Math.sin(angle) * radius;
  return [centre[0] + u[0] * c + v[0] * s, centre[1] + u[1] * c + v[1] * s, centre[2] + u[2] * c + v[2] * s];
}

function push(out: number[], a: ReadonlyVec3, b: ReadonlyVec3, c: ReadonlyVec3): void {
  out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

/**
 * The side of a cylinder or a cone from `from` to `to`, facing outward. Its
 * area is that of the many-sided prism drawn, a little under the round
 * figure (0.4 % with 48 sides).
 */
export function tube(from: ReadonlyVec3, to: ReadonlyVec3, radiusFromM: number, radiusToM = radiusFromM, sides = 48): number[] {
  const [u, v] = sidesOf(subtract(to, from));
  const out: number[] = [];
  for (let k = 0; k < sides; k += 1) {
    const a0 = (2 * Math.PI * k) / sides;
    const a1 = (2 * Math.PI * (k + 1)) / sides;
    const p00 = ringPoint(from, u, v, radiusFromM, a0);
    const p01 = ringPoint(from, u, v, radiusFromM, a1);
    const p10 = ringPoint(to, u, v, radiusToM, a0);
    const p11 = ringPoint(to, u, v, radiusToM, a1);
    // Seen from outside, going round with the angle and then along the axis is anticlockwise.
    if (radiusFromM > 0) push(out, p00, p01, p11);
    if (radiusToM > 0) push(out, p00, p11, p10);
  }
  return out;
}

/** A flat ring, or a disc when `innerRadiusM` is zero, facing along `facing`. */
export function annulus(centre: ReadonlyVec3, facing: ReadonlyVec3, outerRadiusM: number, innerRadiusM = 0, sides = 48): number[] {
  const [u, v] = sidesOf(facing);
  const out: number[] = [];
  for (let k = 0; k < sides; k += 1) {
    const a0 = (2 * Math.PI * k) / sides;
    const a1 = (2 * Math.PI * (k + 1)) / sides;
    const o0 = ringPoint(centre, u, v, outerRadiusM, a0);
    const o1 = ringPoint(centre, u, v, outerRadiusM, a1);
    if (innerRadiusM > 0) {
      const i0 = ringPoint(centre, u, v, innerRadiusM, a0);
      const i1 = ringPoint(centre, u, v, innerRadiusM, a1);
      push(out, i0, o0, o1);
      push(out, i0, o1, i1);
    } else {
      push(out, centre, o0, o1);
    }
  }
  return out;
}

/** A dome: the cap of a sphere that closes a tube of `radiusM` at `centre` and bulges `heightM` along `facing`. */
export function dome(centre: ReadonlyVec3, facing: ReadonlyVec3, radiusM: number, heightM: number, sides = 48, rings = 6): number[] {
  const along = unit(facing);
  const out: number[] = [];
  // An ellipsoidal cap: radius r cos(t), height h sin(t), t from 0 at the rim to 90° at the crown.
  const at = (ring: number): { centre: Vec3; radius: number } => {
    const t = (Math.PI / 2) * (ring / rings);
    const rise = heightM * Math.sin(t);
    return {
      centre: [centre[0] + along[0] * rise, centre[1] + along[1] * rise, centre[2] + along[2] * rise],
      radius: radiusM * Math.cos(t)
    };
  };
  for (let ring = 0; ring < rings; ring += 1) {
    const low = at(ring);
    const high = at(ring + 1);
    const part = tube(low.centre, high.centre, low.radius, ring + 1 === rings ? 0 : high.radius, sides);
    for (const value of part) out.push(value);
  }
  return out;
}

/** Total area of a list of triangles, m². */
export function areaM2(triangles: ArrayLike<number>): number {
  let total = 0;
  for (let k = 0; k + 8 < triangles.length; k += 9) {
    const a: Vec3 = [triangles[k], triangles[k + 1], triangles[k + 2]];
    const ab = subtract([triangles[k + 3], triangles[k + 4], triangles[k + 5]], a);
    const ac = subtract([triangles[k + 6], triangles[k + 7], triangles[k + 8]], a);
    total += length(cross(ab, ac)) / 2;
  }
  return total;
}

/** Whether every triangle faces away from `inside`: a check on winding. */
export function facesAwayFrom(triangles: ArrayLike<number>, inside: ReadonlyVec3): boolean {
  for (let k = 0; k + 8 < triangles.length; k += 9) {
    const a: Vec3 = [triangles[k], triangles[k + 1], triangles[k + 2]];
    const b: Vec3 = [triangles[k + 3], triangles[k + 4], triangles[k + 5]];
    const c: Vec3 = [triangles[k + 6], triangles[k + 7], triangles[k + 8]];
    const normal = cross(subtract(b, a), subtract(c, a));
    const centroid: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (dot(normal, subtract(centroid, inside)) < 0) return false;
  }
  return true;
}
