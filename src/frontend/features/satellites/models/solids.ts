import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import type { Axis, LoftPart, Point2, RevolvePart, RodPart } from './spacecraftModel';

/**
 * Shaped solids: a hull section lofted between outlines, a profile turned
 * about an axis, a bar between two points. They are built as triangles, and
 * the numbers the physics needs (volume, centre, inertia, extent, shadow) are
 * measured from those same triangles, so a part weighs and shades as drawn.
 */

/** Triangles about the part's own centre: nine numbers each, corners counter-clockwise seen from outside. */
export interface SolidMesh {
  positions: number[];
  /** One normal for each corner. */
  normals: number[];
  /** Whether the triangles bound a volume. An open one is a thin shell. */
  closed: boolean;
}

const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };
export const REVOLVE_SIDES = 24;
const ROD_SIDES = 8;
/** Thickness a thin shell is weighed at when the part gives none, m. */
export const SHELL_M = 0.002;

function crossAxes(axis: Axis): [0 | 1 | 2, 0 | 1 | 2] {
  return axis === 'x' ? [1, 2] : axis === 'y' ? [0, 2] : [0, 1];
}

function triangle(mesh: SolidMesh, a: ReadonlyVec3, b: ReadonlyVec3, c: ReadonlyVec3, na?: ReadonlyVec3, nb?: ReadonlyVec3, nc?: ReadonlyVec3): void {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  // A sliver with no area (the tip of a cone) draws nothing and would only carry a bad normal.
  if (length < 1e-14) return;
  nx /= length;
  ny /= length;
  nz /= length;
  mesh.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  for (const n of [na, nb, nc]) {
    if (n) mesh.normals.push(n[0], n[1], n[2]);
    else mesh.normals.push(nx, ny, nz);
  }
}

/** Twice the signed area of an outline: positive when it runs counter-clockwise. */
function twiceArea(outline: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < outline.length; i += 1) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    sum += x0 * y1 - x1 * y0;
  }
  return sum;
}

/**
 * A convex outline moved inward by `distance` on every edge: each corner goes
 * to where its two edges meet once both are shifted. A corner that the shift
 * would turn inside out is left where the edges cross.
 */
export function insetOutline(outline: readonly Point2[], distance: number): Point2[] {
  const turn = twiceArea(outline) >= 0 ? 1 : -1;
  const count = outline.length;
  const lines = outline.map((from, i) => {
    const to = outline[(i + 1) % count];
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy) || 1;
    // Inward is to the left of a counter-clockwise edge.
    const nx = (-dy / length) * turn;
    const ny = (dx / length) * turn;
    return { px: from[0] + nx * distance, py: from[1] + ny * distance, dx, dy };
  });
  return outline.map((corner, i) => {
    const before = lines[(i + count - 1) % count];
    const after = lines[i];
    const cross = before.dx * after.dy - before.dy * after.dx;
    if (Math.abs(cross) < 1e-12) return [after.px, after.py];
    const t = ((after.px - before.px) * after.dy - (after.py - before.py) * after.dx) / cross;
    const point: Point2 = [before.px + before.dx * t, before.py + before.dy * t];
    return Number.isFinite(point[0]) && Number.isFinite(point[1]) ? point : corner;
  });
}

function flip(mesh: SolidMesh): void {
  const { positions, normals } = mesh;
  for (let i = 0; i < positions.length; i += 9) {
    for (let k = 0; k < 3; k += 1) {
      const p = positions[i + 3 + k];
      positions[i + 3 + k] = positions[i + 6 + k];
      positions[i + 6 + k] = p;
      const n = normals[i + 3 + k];
      normals[i + 3 + k] = normals[i + 6 + k];
      normals[i + 6 + k] = n;
    }
  }
  for (let i = 0; i < normals.length; i += 1) normals[i] = -normals[i];
}

/** Six times the volume inside the triangles, signed: positive when they face outward. */
function sixVolumes(positions: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i];
    const ay = positions[i + 1];
    const az = positions[i + 2];
    const bx = positions[i + 3];
    const by = positions[i + 4];
    const bz = positions[i + 5];
    const cx = positions[i + 6];
    const cy = positions[i + 7];
    const cz = positions[i + 8];
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return sum;
}

function outward(mesh: SolidMesh): SolidMesh {
  if (mesh.closed && sixVolumes(mesh.positions) < 0) flip(mesh);
  return mesh;
}

/** The outline of one section as points in the part's frame. */
function ring(axis: Axis, atM: number, outline: readonly Point2[]): Vec3[] {
  const a = AXIS_INDEX[axis];
  const [u, v] = crossAxes(axis);
  return outline.map(([p, q]) => {
    const point: Vec3 = [0, 0, 0];
    point[a] = atM;
    point[u] = p;
    point[v] = q;
    return point;
  });
}

function joinRings(mesh: SolidMesh, lower: readonly Vec3[], upper: readonly Vec3[], inside: boolean): void {
  const count = lower.length;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    if (inside) {
      triangle(mesh, lower[i], upper[j], lower[j]);
      triangle(mesh, lower[i], upper[i], upper[j]);
    } else {
      triangle(mesh, lower[i], lower[j], upper[j]);
      triangle(mesh, lower[i], upper[j], upper[i]);
    }
  }
}

function cap(mesh: SolidMesh, corners: readonly Vec3[], reversed: boolean): void {
  for (let i = 1; i < corners.length - 1; i += 1) {
    if (reversed) triangle(mesh, corners[0], corners[i + 1], corners[i]);
    else triangle(mesh, corners[0], corners[i], corners[i + 1]);
  }
}

function annulus(mesh: SolidMesh, outer: readonly Vec3[], inner: readonly Vec3[], reversed: boolean): void {
  const count = outer.length;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    if (reversed) {
      triangle(mesh, outer[i], inner[j], outer[j]);
      triangle(mesh, outer[i], inner[i], inner[j]);
    } else {
      triangle(mesh, outer[i], outer[j], inner[j]);
      triangle(mesh, outer[i], inner[j], inner[i]);
    }
  }
}

/** A hull section: flat faces between matching outlines, closed by flat ends, or a shell with a wall. */
export function loftMesh(part: LoftPart): SolidMesh {
  const mesh: SolidMesh = { positions: [], normals: [], closed: true };
  const { sections, axis } = part;
  if (sections.length < 2) return mesh;
  const rings = sections.map((section) => ring(axis, section.atM, section.outline));
  for (let k = 0; k < rings.length - 1; k += 1) joinRings(mesh, rings[k], rings[k + 1], false);
  const last = rings.length - 1;
  if (part.wallM && part.wallM > 0) {
    const inner = sections.map((section) => ring(axis, section.atM, insetOutline(section.outline, part.wallM as number)));
    for (let k = 0; k < last; k += 1) joinRings(mesh, inner[k], inner[k + 1], true);
    annulus(mesh, rings[0], inner[0], true);
    annulus(mesh, rings[last], inner[last], false);
  } else {
    cap(mesh, rings[0], true);
    cap(mesh, rings[last], false);
  }
  return outward(mesh);
}

/** Whether a turned profile bounds a solid: it starts and ends on the axis, or returns to where it began. */
export function profileCloses(profile: readonly Point2[]): boolean {
  if (profile.length < 3) return false;
  const first = profile[0];
  const last = profile[profile.length - 1];
  const onAxis = Math.abs(first[1]) < 1e-9 && Math.abs(last[1]) < 1e-9;
  const loops = Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9;
  return onAxis || loops;
}

/** A profile turned about the part's axis. Round about the axis; creased or smooth along the profile. */
export function revolveMesh(part: RevolvePart): SolidMesh {
  const mesh: SolidMesh = { positions: [], normals: [], closed: profileCloses(part.profile) };
  const { profile } = part;
  const sides = Math.max(3, Math.round(part.sides ?? REVOLVE_SIDES));
  const a = AXIS_INDEX[part.axis];
  const [u, v] = crossAxes(part.axis);
  const point = (along: number, radius: number, angle: number): Vec3 => {
    const out: Vec3 = [0, 0, 0];
    out[a] = along;
    out[u] = radius * Math.cos(angle);
    out[v] = radius * Math.sin(angle);
    return out;
  };
  // Outward in the profile's own plane for each segment: (along, radial).
  const segmentNormal = (j: number): [number, number] => {
    const ds = profile[j + 1][0] - profile[j][0];
    const dr = profile[j + 1][1] - profile[j][1];
    const length = Math.hypot(ds, dr) || 1;
    return [-dr / length, ds / length];
  };
  const segments = profile.length - 1;
  // About y the two cross axes (x, z) run the other way round, so the corners are taken in the other order.
  const mirrored = part.axis === 'y';
  const flat = Array.from({ length: segments }, (_, j) => segmentNormal(j));
  const blended = (j: number, end: 0 | 1): [number, number] => {
    if (!part.smooth) return flat[j];
    const other = end === 0 ? j - 1 : j + 1;
    if (other < 0 || other >= segments) return flat[j];
    const s = flat[j][0] + flat[other][0];
    const r = flat[j][1] + flat[other][1];
    const length = Math.hypot(s, r);
    return length < 1e-9 ? flat[j] : [s / length, r / length];
  };
  const normal = (n: readonly [number, number], angle: number): Vec3 => {
    const out: Vec3 = [0, 0, 0];
    out[a] = n[0];
    out[u] = n[1] * Math.cos(angle);
    out[v] = n[1] * Math.sin(angle);
    return out;
  };
  for (let j = 0; j < segments; j += 1) {
    const [s0, r0] = profile[j];
    const [s1, r1] = profile[j + 1];
    if (Math.abs(r0) < 1e-12 && Math.abs(r1) < 1e-12) continue;
    const n0 = blended(j, 0);
    const n1 = blended(j, 1);
    for (let i = 0; i < sides; i += 1) {
      const from = (i / sides) * 2 * Math.PI;
      const to = ((i + 1) / sides) * 2 * Math.PI;
      const p00 = point(s0, r0, from);
      const p01 = point(s0, r0, to);
      const p10 = point(s1, r1, from);
      const p11 = point(s1, r1, to);
      if (mirrored) {
        triangle(mesh, p00, p11, p01, normal(n0, from), normal(n1, to), normal(n0, to));
        triangle(mesh, p00, p10, p11, normal(n0, from), normal(n1, from), normal(n1, to));
      } else {
        triangle(mesh, p00, p01, p11, normal(n0, from), normal(n0, to), normal(n1, to));
        triangle(mesh, p00, p11, p10, normal(n0, from), normal(n1, to), normal(n1, from));
      }
    }
  }
  return outward(mesh);
}

/** A round bar from one end to the other, about its middle. */
export function rodMesh(part: RodPart): SolidMesh {
  const mesh: SolidMesh = { positions: [], normals: [], closed: true };
  const [sx, sy, sz] = part.spanM;
  const length = Math.hypot(sx, sy, sz);
  if (length < 1e-9) return mesh;
  const along: Vec3 = [sx / length, sy / length, sz / length];
  const seed: Vec3 = Math.abs(along[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let px = along[1] * seed[2] - along[2] * seed[1];
  let py = along[2] * seed[0] - along[0] * seed[2];
  let pz = along[0] * seed[1] - along[1] * seed[0];
  const pl = Math.hypot(px, py, pz);
  px /= pl;
  py /= pl;
  pz /= pl;
  const qx = along[1] * pz - along[2] * py;
  const qy = along[2] * px - along[0] * pz;
  const qz = along[0] * py - along[1] * px;
  const around = (angle: number): Vec3 => [
    px * Math.cos(angle) + qx * Math.sin(angle), py * Math.cos(angle) + qy * Math.sin(angle), pz * Math.cos(angle) + qz * Math.sin(angle)
  ];
  const at = (end: 1 | -1, out: ReadonlyVec3): Vec3 => [
    (end * sx) / 2 + out[0] * part.radiusM, (end * sy) / 2 + out[1] * part.radiusM, (end * sz) / 2 + out[2] * part.radiusM
  ];
  const tail: Vec3 = [-sx / 2, -sy / 2, -sz / 2];
  const head: Vec3 = [sx / 2, sy / 2, sz / 2];
  const sides = Math.max(3, Math.round(part.sides ?? ROD_SIDES));
  for (let i = 0; i < sides; i += 1) {
    const n0 = around((i / sides) * 2 * Math.PI);
    const n1 = around(((i + 1) / sides) * 2 * Math.PI);
    triangle(mesh, at(-1, n0), at(-1, n1), at(1, n1), n0, n1, n1);
    triangle(mesh, at(-1, n0), at(1, n1), at(1, n0), n0, n1, n0);
    triangle(mesh, tail, at(-1, n1), at(-1, n0));
    triangle(mesh, head, at(1, n0), at(1, n1));
  }
  return outward(mesh);
}

export type ShapedPart = LoftPart | RevolvePart | RodPart;

export function solidMesh(part: ShapedPart): SolidMesh {
  return part.shape === 'loft' ? loftMesh(part) : part.shape === 'revolve' ? revolveMesh(part) : rodMesh(part);
}

/** What the physics needs of a shaped solid, about the part's own centre. */
export interface SolidMeasure {
  volumeM3: number;
  /** Centre of volume, m. */
  centroidM: Vec3;
  /** Moments about the centre of volume along x, y, z for unit mass, m². */
  unitInertia: Vec3;
  /** The box that holds it, m. */
  lowM: Vec3;
  highM: Vec3;
  /** Half the vector area of each triangle of its convex outside, three numbers each: for the shadow. */
  shadow: Float64Array;
}

function convexHull(points: readonly Point2[]): Point2[] {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o: Point2, p: Point2, q: Point2): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const lower: Point2[] = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop();
    lower.push(point);
  }
  const upper: Point2[] = [];
  for (const point of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop();
    upper.push(point);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * The convex body a part casts its shadow as: a loft with its ends closed, a
 * turned profile filled in to the axis, a rod as it is. A hollow or waisted
 * part shades a little less than this.
 */
function shadowBody(part: ShapedPart): SolidMesh {
  if (part.shape === 'loft') return loftMesh({ ...part, wallM: undefined });
  if (part.shape === 'rod') return rodMesh(part);
  const along = part.profile.map((point) => point[0]);
  const hull = convexHull([...part.profile, [Math.min(...along), 0], [Math.max(...along), 0]]);
  // Start at the point on the axis that the outline leaves from, so it ends on the axis at the far end.
  const onAxis = (point: Point2): boolean => Math.abs(point[1]) < 1e-12;
  const start = hull.findIndex((point, i) => onAxis(point) && !onAxis(hull[(i + 1) % hull.length]));
  const profile = start < 0 ? hull : [...hull.slice(start), ...hull.slice(0, start)];
  return revolveMesh({ ...part, profile, smooth: false });
}

const MEASURES = new WeakMap<ShapedPart, SolidMeasure>();

/** Volume, centre, inertia, extent and shadow of a shaped part, measured once from its triangles. */
export function solidMeasure(part: ShapedPart): SolidMeasure {
  const kept = MEASURES.get(part);
  if (kept) return kept;
  const mesh = solidMesh(part);
  const { positions } = mesh;
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      low[k] = Math.min(low[k], positions[i + k]);
      high[k] = Math.max(high[k], positions[i + k]);
    }
  }
  if (positions.length === 0) {
    low.fill(0);
    high.fill(0);
  }

  // Sums over the triangles: the size (volume or area), first moments, second moments.
  let size = 0;
  const first: Vec3 = [0, 0, 0];
  const second: Vec3 = [0, 0, 0];
  for (let i = 0; i < positions.length; i += 9) {
    const a = [positions[i], positions[i + 1], positions[i + 2]];
    const b = [positions[i + 3], positions[i + 4], positions[i + 5]];
    const c = [positions[i + 6], positions[i + 7], positions[i + 8]];
    let weight: number;
    let momentShare: number;
    let squareShare: number;
    if (mesh.closed) {
      // The tetrahedron from the origin to this triangle, signed.
      weight = (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      momentShare = 1 / 4;
      squareShare = 1 / 10;
    } else {
      const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
      const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      weight = Math.hypot(nx, ny, nz) / 2;
      momentShare = 1 / 3;
      squareShare = 1 / 6;
    }
    size += weight;
    for (let k = 0; k < 3; k += 1) {
      first[k] += weight * momentShare * (a[k] + b[k] + c[k]);
      second[k] += weight * squareShare * (a[k] * a[k] + b[k] * b[k] + c[k] * c[k] + a[k] * b[k] + a[k] * c[k] + b[k] * c[k]);
    }
  }
  const centroid: Vec3 = size > 0 ? [first[0] / size, first[1] / size, first[2] / size] : [0, 0, 0];
  // Mean squares about the centre of volume; a moment about x is the sum of the other two.
  const square: Vec3 = size > 0
    ? [second[0] / size - centroid[0] ** 2, second[1] / size - centroid[1] ** 2, second[2] / size - centroid[2] ** 2]
    : [0, 0, 0];
  const shell = part.shape === 'revolve' ? part.shellM ?? SHELL_M : SHELL_M;

  const body = shadowBody(part).positions;
  const shadow = new Float64Array(body.length / 3);
  for (let i = 0; i < body.length; i += 9) {
    const ux = body[i + 3] - body[i];
    const uy = body[i + 4] - body[i + 1];
    const uz = body[i + 5] - body[i + 2];
    const vx = body[i + 6] - body[i];
    const vy = body[i + 7] - body[i + 1];
    const vz = body[i + 8] - body[i + 2];
    shadow[i / 3] = (uy * vz - uz * vy) / 2;
    shadow[i / 3 + 1] = (uz * vx - ux * vz) / 2;
    shadow[i / 3 + 2] = (ux * vy - uy * vx) / 2;
  }

  const measure: SolidMeasure = {
    volumeM3: mesh.closed ? size : size * shell,
    centroidM: centroid,
    unitInertia: [square[1] + square[2], square[0] + square[2], square[0] + square[1]],
    lowM: low,
    highM: high,
    shadow
  };
  MEASURES.set(part, measure);
  return measure;
}

/** Shadow area of a shaped part along a unit direction, m²: half the summed face areas turned toward or away from it. */
export function solidShadowM2(part: ShapedPart, direction: ReadonlyVec3): number {
  const { shadow } = solidMeasure(part);
  let sum = 0;
  for (let i = 0; i < shadow.length; i += 3) {
    sum += Math.abs(shadow[i] * direction[0] + shadow[i + 1] * direction[1] + shadow[i + 2] * direction[2]);
  }
  return sum / 2;
}
