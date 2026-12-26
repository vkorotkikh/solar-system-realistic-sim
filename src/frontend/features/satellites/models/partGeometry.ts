import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import { solidMesh } from './solids';
import { TRUSS_MEMBER_M, trussMembers, type Axis, type Part, type Strips } from './spacecraftModel';

/**
 * The triangles of each part shape, as plain numbers: no three.js here, so the
 * same triangles can be counted, tested and drawn by anything. A shape is
 * built about its own centre; whoever uses it adds the part's `centreM`.
 * Triangles are listed one after another (three corners each, nine numbers),
 * wound anticlockwise seen from outside, each corner with its normal.
 */
export interface Triangles {
  positions: number[];
  normals: number[];
}

/** Sides of a round cylinder, and of a thin one. */
const ROUND_SIDES = 28;
const THIN_SIDES = 8;
/** A cylinder with this many sides or fewer is drawn with flat faces. */
const FLAT_SIDES_LIMIT = 12;
const SPHERE_AROUND = 24;
const SPHERE_DOWN = 14;
const DISH_RINGS = 8;
const DISH_AROUND = 28;

const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

/** The two axes that with `axis` make a right-handed set (u, v, axis). */
function sideAxes(axis: Axis): [0 | 1 | 2, 0 | 1 | 2] {
  return axis === 'x' ? [1, 2] : axis === 'y' ? [2, 0] : [0, 1];
}

function push(out: Triangles, a: ReadonlyVec3, b: ReadonlyVec3, c: ReadonlyVec3, na: ReadonlyVec3, nb: ReadonlyVec3, nc: ReadonlyVec3): void {
  out.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  out.normals.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
}

/** A flat four-sided face, corners in anticlockwise order seen from the side `normal` points to. */
function quad(out: Triangles, a: ReadonlyVec3, b: ReadonlyVec3, c: ReadonlyVec3, d: ReadonlyVec3, normal: ReadonlyVec3): void {
  push(out, a, b, c, normal, normal, normal);
  push(out, a, c, d, normal, normal, normal);
}

function box(out: Triangles, size: ReadonlyVec3): void {
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  quad(out, [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz], [1, 0, 0]);
  quad(out, [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], [-1, 0, 0]);
  quad(out, [-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [0, 1, 0]);
  quad(out, [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], [0, -1, 0]);
  quad(out, [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], [0, 0, 1]);
  quad(out, [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], [hx, -hy, -hz], [0, 0, -1]);
}

/**
 * A box as strips side by side along one of its axes, each leaning one way
 * and the next the other about the fold lines: the box's thinnest side is
 * what the lean lifts.
 */
function strips(out: Triangles, size: ReadonlyVec3, { along, count, gapM, tiltDeg = 0 }: Strips): void {
  const a = AXIS_INDEX[along];
  const thin = ([0, 1, 2] as const).filter((k) => k !== a).sort((p, q) => size[p] - size[q])[0];
  const n = Math.max(1, Math.round(count));
  const each = (size[a] - gapM * (n - 1)) / n;
  if (!(each > 0)) {
    box(out, size);
    return;
  }
  const tilt = (tiltDeg * Math.PI) / 180;
  // A leaning strip is longer by what its lean takes up, so the pleats still fill the length.
  const drawn: Vec3 = [size[0], size[1], size[2]];
  drawn[a] = each / Math.cos(tilt);
  for (let i = 0; i < n; i += 1) {
    const start = out.positions.length;
    box(out, drawn);
    const lean = i % 2 === 0 ? tilt : -tilt;
    const c = Math.cos(lean);
    const s = Math.sin(lean);
    const offset = -size[a] / 2 + each / 2 + i * (each + gapM);
    for (const list of [out.positions, out.normals]) {
      for (let k = start; k < list.length; k += 3) {
        const p = list[k + a];
        const q = list[k + thin];
        list[k + a] = c * p - s * q;
        list[k + thin] = s * p + c * q;
      }
    }
    for (let k = start; k < out.positions.length; k += 3) out.positions[k + a] += offset;
  }
}

function cylinder(
  out: Triangles, axis: Axis, length: number, startRadius: number, endRadius: number, sides: number, openEnded: boolean,
  phaseRad = 0
): void {
  const a = AXIS_INDEX[axis];
  const [u, v] = sideAxes(axis);
  const half = length / 2;
  const flat = sides <= FLAT_SIDES_LIMIT;
  // The side leans toward the narrower end.
  const lean = (startRadius - endRadius) / length;
  const point = (angle: number, radius: number, along: number): Vec3 => {
    const p: Vec3 = [0, 0, 0];
    p[a] = along;
    p[u] = radius * Math.cos(angle);
    p[v] = radius * Math.sin(angle);
    return p;
  };
  const sideNormal = (angle: number): Vec3 => {
    const n: Vec3 = [0, 0, 0];
    const scale = 1 / Math.hypot(1, lean);
    n[a] = lean * scale;
    n[u] = Math.cos(angle) * scale;
    n[v] = Math.sin(angle) * scale;
    return n;
  };
  const up: Vec3 = [0, 0, 0];
  up[a] = 1;
  const down: Vec3 = [0, 0, 0];
  down[a] = -1;
  const top: Vec3 = [0, 0, 0];
  top[a] = half;
  const bottom: Vec3 = [0, 0, 0];
  bottom[a] = -half;

  for (let i = 0; i < sides; i += 1) {
    const from = phaseRad + (2 * Math.PI * i) / sides;
    const to = phaseRad + (2 * Math.PI * (i + 1)) / sides;
    const p0 = point(from, startRadius, -half);
    const p1 = point(to, startRadius, -half);
    const p2 = point(to, endRadius, half);
    const p3 = point(from, endRadius, half);
    const n0 = flat ? sideNormal((from + to) / 2) : sideNormal(from);
    const n1 = flat ? n0 : sideNormal(to);
    if (startRadius > 0) push(out, p0, p1, p2, n0, n1, n1);
    if (endRadius > 0) push(out, p0, p2, p3, n0, n1, n0);
    if (!openEnded) {
      if (endRadius > 0) push(out, top, p3, p2, up, up, up);
      if (startRadius > 0) push(out, bottom, p1, p0, down, down, down);
    }
  }
}

function sphere(out: Triangles, radius: number): void {
  const at = (ring: number, slice: number): Vec3 => {
    const polar = (Math.PI * ring) / SPHERE_DOWN;
    const around = (2 * Math.PI * slice) / SPHERE_AROUND;
    return [Math.sin(polar) * Math.cos(around), Math.sin(polar) * Math.sin(around), Math.cos(polar)];
  };
  const scaled = (n: Vec3): Vec3 => [n[0] * radius, n[1] * radius, n[2] * radius];
  for (let ring = 0; ring < SPHERE_DOWN; ring += 1) {
    for (let slice = 0; slice < SPHERE_AROUND; slice += 1) {
      const n00 = at(ring, slice);
      const n01 = at(ring, slice + 1);
      const n10 = at(ring + 1, slice);
      const n11 = at(ring + 1, slice + 1);
      if (ring > 0) push(out, scaled(n00), scaled(n10), scaled(n01), n00, n10, n01);
      if (ring < SPHERE_DOWN - 1) push(out, scaled(n01), scaled(n10), scaled(n11), n01, n10, n11);
    }
  }
}

/** A paraboloid bowl, its mid-depth at the origin, open toward `facing` along `axis`. */
function dish(out: Triangles, axis: Axis, facing: 1 | -1, radius: number, depth: number): void {
  const a = AXIS_INDEX[axis];
  const [u, v] = sideAxes(axis);
  const point = (ring: number, slice: number): Vec3 => {
    const fraction = ring / DISH_RINGS;
    const around = (2 * Math.PI * slice) / DISH_AROUND;
    const p: Vec3 = [0, 0, 0];
    p[a] = facing * depth * (fraction * fraction - 0.5);
    p[u] = radius * fraction * Math.cos(around);
    p[v] = radius * fraction * Math.sin(around);
    return p;
  };
  // The normal on the open side: up the axis, leaning in toward it as the bowl steepens.
  const normal = (ring: number, slice: number): Vec3 => {
    const fraction = ring / DISH_RINGS;
    const around = (2 * Math.PI * slice) / DISH_AROUND;
    const slope = (2 * depth * fraction) / radius;
    const scale = 1 / Math.hypot(1, slope);
    const n: Vec3 = [0, 0, 0];
    n[a] = facing * scale;
    n[u] = -slope * Math.cos(around) * scale;
    n[v] = -slope * Math.sin(around) * scale;
    return n;
  };
  for (let ring = 0; ring < DISH_RINGS; ring += 1) {
    for (let slice = 0; slice < DISH_AROUND; slice += 1) {
      const p00 = point(ring, slice);
      const p01 = point(ring, slice + 1);
      const p10 = point(ring + 1, slice);
      const p11 = point(ring + 1, slice + 1);
      const c00: [Vec3, Vec3] = [p00, normal(ring, slice)];
      const c10: [Vec3, Vec3] = [p10, normal(ring + 1, slice)];
      const c11: [Vec3, Vec3] = [p11, normal(ring + 1, slice + 1)];
      const c01: [Vec3, Vec3] = [p01, normal(ring, slice + 1)];
      // Anticlockwise seen from the open side. At the centre the inner two corners are one point.
      const outer = facing === 1 ? [c00, c10, c11] : [c00, c11, c10];
      const inner = facing === 1 ? [c00, c11, c01] : [c00, c01, c11];
      push(out, outer[0][0], outer[1][0], outer[2][0], outer[0][1], outer[1][1], outer[2][1]);
      if (ring > 0) push(out, inner[0][0], inner[1][0], inner[2][0], inner[0][1], inner[1][1], inner[2][1]);
    }
  }
}

/** One lattice member: a square bar between two points, drawn without its ends. */
function bar(out: Triangles, from: ReadonlyVec3, to: ReadonlyVec3, thickness: number): void {
  const along: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(along[0], along[1], along[2]);
  if (!(length > 0)) return;
  along[0] /= length;
  along[1] /= length;
  along[2] /= length;
  // Any direction not along the bar gives the first side; the second completes the set.
  const seed: Vec3 = Math.abs(along[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const side: Vec3 = [along[1] * seed[2] - along[2] * seed[1], along[2] * seed[0] - along[0] * seed[2], along[0] * seed[1] - along[1] * seed[0]];
  const sideLength = Math.hypot(side[0], side[1], side[2]);
  side[0] /= sideLength;
  side[1] /= sideLength;
  side[2] /= sideLength;
  const other: Vec3 = [along[1] * side[2] - along[2] * side[1], along[2] * side[0] - along[0] * side[2], along[0] * side[1] - along[1] * side[0]];
  const h = thickness / 2;
  const corner = (end: ReadonlyVec3, s: number, o: number): Vec3 => [
    end[0] + h * (s * side[0] + o * other[0]), end[1] + h * (s * side[1] + o * other[1]), end[2] + h * (s * side[2] + o * other[2])
  ];
  const faces: Array<[number, number, number, number, Vec3]> = [
    [1, -1, 1, 1, side],
    [-1, 1, -1, -1, [-side[0], -side[1], -side[2]]],
    [1, 1, -1, 1, other],
    [-1, -1, 1, -1, [-other[0], -other[1], -other[2]]]
  ];
  for (const [s0, o0, s1, o1, normal] of faces) {
    quad(out, corner(from, s0, o0), corner(from, s1, o1), corner(to, s1, o1), corner(to, s0, o0), normal);
  }
}

/** The triangles of one part about its own centre. */
export function partTriangles(part: Part, out: Triangles = { positions: [], normals: [] }): Triangles {
  switch (part.shape) {
    case 'box':
      if (part.strips) strips(out, part.sizeM, part.strips);
      else box(out, part.sizeM);
      break;
    case 'cylinder': {
      const sides = part.sides ?? (Math.max(part.radiusM, part.endRadiusM ?? part.radiusM) < 0.1 ? THIN_SIDES : ROUND_SIDES);
      cylinder(
        out, part.axis, part.lengthM, part.radiusM, part.endRadiusM ?? part.radiusM, sides, Boolean(part.openEnded),
        ((part.phaseDeg ?? 0) * Math.PI) / 180
      );
      break;
    }
    case 'sphere':
      sphere(out, part.radiusM);
      break;
    case 'dish':
      dish(out, part.axis, part.facing, part.radiusM, part.depthM);
      break;
    case 'truss':
      for (const [from, to] of trussMembers(part)) bar(out, from, to, part.memberM ?? TRUSS_MEMBER_M);
      break;
    case 'loft':
    case 'revolve':
    case 'rod': {
      const mesh = solidMesh(part);
      for (const value of mesh.positions) out.positions.push(value);
      for (const value of mesh.normals) out.normals.push(value);
      break;
    }
  }
  return out;
}

/** How many triangles a part is drawn with. */
export function partTriangleCount(part: Part): number {
  return partTriangles(part).positions.length / 9;
}
