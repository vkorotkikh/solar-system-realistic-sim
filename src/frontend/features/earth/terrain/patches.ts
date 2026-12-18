// Which patches of the cube-face quadtree are drawn this frame (T16 item 2), and their instance
// records (item 3). Each frame walks the tree from the six faces into reused typed arrays: nothing is
// allocated per node and nothing is kept between frames.
import { Sphere, type Frustum } from 'three';
import layout from '../shared/cube-faces.json' with { type: 'json' };
import type { HeightSource, PatchRead } from './heightSource';
import { geodetic, surfacePoint, WGS84 } from './shape';

/** A node splits when the camera is nearer than this many times its longest edge on the ground (review D3). */
export const SPLIT_FACTOR = 3.5;
/** A patch slides into its parent's shape as the parent's distance goes from 75% to 95% of its merge distance. */
export const MORPH_START = 0.75;
export const MORPH_END = 0.95;
/** At most this many patches are drawn. Past it the deepest level in view is not split; no ground is dropped. */
export const PATCH_CAP = 4000;
/** Skirts hang this share of a patch's width straight down, closing the cracks between levels. */
export const SKIRT_SHARE = 0.15;

// The six faces of shared/cube-faces.json (T3): a point of face f is origin + s u + t v, s and t in [-0.5, 0.5].
const ORIGIN = Float64Array.from(layout.faces.flatMap((f) => f.origin));
const U = Float64Array.from(layout.faces.flatMap((f) => f.u));
const V = Float64Array.from(layout.faces.flatMap((f) => f.v));

/** The unit direction of (s, t) on a face, written to out. */
function direction(face: number, s: number, t: number, out: Float64Array) {
  const k = 3 * face;
  const x = ORIGIN[k] + s * U[k] + t * V[k], y = ORIGIN[k + 1] + s * U[k + 1] + t * V[k + 1], z = ORIGIN[k + 2] + s * U[k + 2] + t * V[k + 2];
  const l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
}

// A node in the walk: face, x, y (its place at its level), its four corners on the ground (s - h, t - h),
// (s + h, t - h), (s + h, t + h), (s - h, t + h), the ratio its parent's distance bore to the parent's
// split distance, then what this frame measured: its centre on the ground, longest edge, ratio, state.
const F = 0, X = 1, Y = 2, CORNERS = 3, PARENT_RATIO = 15, CENTRE = 16, EDGE = 19, RATIO = 20, STATE = 21, NODE = 22;
const KEEP = 0, SPLIT = 1, CULLED = 2;
/** A drawn patch: face, x, y, level, morph, centre on the ground (body frame, km), longest edge (km). */
export const LEAF = 9;

export class PatchSelection {
  /** The drawn patches, LEAF numbers each. */
  readonly leaves = new Float64Array(PATCH_CAP * LEAF);
  /** Drawn patches this frame. */
  count = 0;
  /** Leaves outside the view or behind the horizon: not drawn, not split. */
  culled = 0;
  /** Whether the cap stopped a split this frame. */
  capHit = false;
  /** The deepest level drawn. */
  deepest = 0;
  /** Each face's share covered by this frame's leaves, drawn or culled: 1 when the walk is whole. */
  readonly area = new Float64Array(6);

  private list = new Float64Array(PATCH_CAP * NODE);
  private next = new Float64Array(PATCH_CAP * NODE);
  private readonly roots = new Float64Array(6 * NODE);
  private readonly n = new Float64Array(3);
  private readonly p = new Float64Array(3);
  private readonly points = new Float64Array(27);
  private readonly range = new Float64Array(2);
  private readonly camera = { n: new Float64Array(3), heightKm: 0 };
  private readonly sphere = new Sphere();

  constructor() {
    for (let f = 0; f < 6; f++) {
      const o = f * NODE;
      this.roots[o + F] = f;
      [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([s, t], c) => {
        direction(f, s, t, this.n);
        this.roots.set(surfacePoint(this.n, 0, WGS84, this.p), o + CORNERS + 3 * c);
      });
    }
  }

  /**
   * Walks the tree for a camera at `camera` (body frame, km). `frustum` holds the view's planes in the
   * body frame, or null to keep everything in front of the horizon. Heights come from `source`, times
   * `exaggeration`. `splitScale` stretches the split distance (1 normally; the probe varies it).
   */
  select(camera: ArrayLike<number>, frustum: Frustum | null, source: HeightSource, exaggeration = 1, splitScale = 1,
    range: boolean | HeightSource['bounds'] = false, horizon = true) {
    if (!Number.isFinite(exaggeration) || exaggeration < 0) throw new RangeError('Terrain exaggeration must be finite and nonnegative');
    const bounds = typeof range === 'function' ? range : range ? source.solidBounds : source.bounds;
    if (!bounds) throw new Error('Solid terrain requires its own bounds');
    geodetic(camera, WGS84, this.camera);
    this.count = 0; this.culled = 0; this.capHit = false; this.deepest = 0; this.area.fill(0);
    // The horizon is the ellipsoid lowered to the lowest height anywhere, and by 1 km more for the
    // chords of the coarsest patches (0.5 km at level 0), so nothing a ray can reach is culled.
    let lowest = 0;
    for (let f = 0; f < 6; f++) { bounds.call(source, f, 0, 0, 0, this.range); lowest = Math.min(lowest, this.range[0] * exaggeration); }
    const occluder = 1 + (lowest - 1) / WGS84.equatorialKm;
    this.list.set(this.roots);
    let count = 6;
    for (let level = 0; count > 0; level++) {
      const size = 2 ** -level;
      let keeps = 0, splits = 0;
      for (let i = 0; i < count; i++) {
        const state = this.measure(i * NODE, level, size, camera, frustum, source, exaggeration, splitScale, occluder, bounds, horizon);
        if (state === SPLIT) splits++; else if (state === KEEP) keeps++;
      }
      const split = this.count + keeps + 4 * splits <= PATCH_CAP;
      if (!split && splits > 0) this.capHit = true;
      let made = 0;
      for (let i = 0; i < count; i++) {
        const o = i * NODE, face = this.list[o + F], state = this.list[o + STATE];
        if (state === SPLIT && split) { this.children(o, size, made); made += 4; continue; }
        this.area[face] += size * size;
        if (state === CULLED) { this.culled++; continue; }
        const k = this.count++ * LEAF, ratio = this.list[o + PARENT_RATIO];
        this.leaves[k] = face; this.leaves[k + 1] = this.list[o + X]; this.leaves[k + 2] = this.list[o + Y]; this.leaves[k + 3] = level;
        this.leaves[k + 4] = Math.min(1, Math.max(0, (ratio - MORPH_START) / (MORPH_END - MORPH_START)));
        this.leaves[k + 5] = this.list[o + CENTRE]; this.leaves[k + 6] = this.list[o + CENTRE + 1]; this.leaves[k + 7] = this.list[o + CENTRE + 2];
        this.leaves[k + 8] = this.list[o + EDGE];
        this.deepest = Math.max(this.deepest, level);
      }
      const done = this.list;
      this.list = this.next;
      this.next = done;
      count = made;
    }
  }

  /** Measures node `o` this frame: its centre, longest edge, distance ratio, and whether it is culled or splits. */
  private measure(o: number, level: number, size: number, camera: ArrayLike<number>, frustum: Frustum | null,
    source: HeightSource, exaggeration: number, splitScale: number, occluder: number, bounds: HeightSource['bounds'], horizon: boolean) {
    const node = this.list, face = node[o + F], h = size / 2;
    const s = (node[o + X] + 0.5) * size - 0.5, t = (node[o + Y] + 0.5) * size - 0.5;
    bounds.call(source, face, level, node[o + X], node[o + Y], this.range);
    const low = this.range[0] * exaggeration, high = this.range[1] * exaggeration;
    direction(face, s, t, this.n);
    surfacePoint(this.n, 0, WGS84, this.p);
    node[o + CENTRE] = this.p[0]; node[o + CENTRE + 1] = this.p[1]; node[o + CENTRE + 2] = this.p[2];
    let edge = 0, reach = 0, nearest = Infinity;
    for (let c = 0; c < 4; c++) {
      const a = o + CORNERS + 3 * c, b = o + CORNERS + 3 * ((c + 1) % 4);
      edge = Math.max(edge, Math.hypot(node[a] - node[b], node[a + 1] - node[b + 1], node[a + 2] - node[b + 2]));
      reach = Math.max(reach, Math.hypot(node[a] - this.p[0], node[a + 1] - this.p[1], node[a + 2] - this.p[2]));
      nearest = Math.min(nearest, Math.hypot(node[a] - camera[0], node[a + 1] - camera[1], node[a + 2] - camera[2]));
    }
    node[o + EDGE] = edge;
    // The node's nearest surface point: the camera's local vertical met on this face's plane, kept
    // inside the node, at the camera's height kept inside the node's heights. A camera over the far
    // side of the planet from this face (no meeting point) is measured to the nearest corner.
    const cn = this.camera.n, k = 3 * face;
    const along = 2 * (cn[0] * ORIGIN[k] + cn[1] * ORIGIN[k + 1] + cn[2] * ORIGIN[k + 2]);
    if (along > 1e-9) {
      const x = cn[0] * 0.5 / along - ORIGIN[k], y = cn[1] * 0.5 / along - ORIGIN[k + 1], z = cn[2] * 0.5 / along - ORIGIN[k + 2];
      const cs = Math.min(s + h, Math.max(s - h, x * U[k] + y * U[k + 1] + z * U[k + 2]));
      const ct = Math.min(t + h, Math.max(t - h, x * V[k] + y * V[k + 1] + z * V[k + 2]));
      direction(face, cs, ct, this.n);
      surfacePoint(this.n, Math.min(high, Math.max(low, this.camera.heightKm)), WGS84, this.p);
      nearest = Math.hypot(this.p[0] - camera[0], this.p[1] - camera[1], this.p[2] - camera[2]);
    }
    const ratio = nearest / (SPLIT_FACTOR * splitScale * edge);
    node[o + RATIO] = ratio;
    let state = ratio < 1 && level < source.maxLevel
      && (source.canSplit?.(face, level, node[o + X], node[o + Y]) ?? true) ? SPLIT : KEEP;
    // The view: a sphere round the centre holding the node's corners, its heights and its skirts.
    if (frustum) {
      this.sphere.center.set(node[o + CENTRE], node[o + CENTRE + 1], node[o + CENTRE + 2]);
      this.sphere.radius = reach * 1.01 + Math.max(Math.abs(low), Math.abs(high)) + SKIRT_SHARE * edge;
      if (!frustum.intersectsSphere(this.sphere)) state = CULLED;
    }
    // The horizon: the corners and centre, raised to the node's highest height and by how far the
    // curved ground bulges above the plane of any three of them (edge^2 / 8R, with a fifth to spare).
    // The hidden region is convex, so when all five are hidden the whole node is.
    if (horizon && state !== CULLED) {
      const raise = high + (1.2 * edge * edge) / (8 * WGS84.polarKm);
      let hidden = behindHorizon(camera, node, o + CENTRE, raise, occluder);
      for (let c = 0; hidden && c < 4; c++) hidden = behindHorizon(camera, node, o + CORNERS + 3 * c, raise, occluder);
      if (hidden) state = CULLED;
    }
    node[o + STATE] = state;
    return state;
  }

  /** Writes node o's four children into the next list from slot `at`: the parent hands down its corners and centre, plus four new edge midpoints. */
  private children(o: number, size: number, at: number) {
    const node = this.list, next = this.next, points = this.points, face = node[o + F], x = node[o + X], y = node[o + Y], h = size / 2;
    const s = (x + 0.5) * size - 0.5, t = (y + 0.5) * size - 0.5;
    this.ground(face, s, t - h, 0); this.ground(face, s + h, t, 3); this.ground(face, s, t + h, 6); this.ground(face, s - h, t, 9);
    for (let i = 0; i < 3; i++) {
      points[12 + i] = node[o + CENTRE + i];
      for (let c = 0; c < 4; c++) points[15 + 3 * c + i] = node[o + CORNERS + 3 * c + i];
    }
    for (let q = 0; q < 4; q++) {
      const c = (at + q) * NODE, row = 6 * q;
      next[c + F] = face; next[c + X] = 2 * x + CHILDREN[row]; next[c + Y] = 2 * y + CHILDREN[row + 1];
      for (let corner = 0; corner < 4; corner++) {
        const from = 3 * CHILDREN[row + 2 + corner], to = c + CORNERS + 3 * corner;
        next[to] = points[from]; next[to + 1] = points[from + 1]; next[to + 2] = points[from + 2];
      }
      next[c + PARENT_RATIO] = node[o + RATIO];
    }
  }

  /** The ground point of (s, t) on a face, written into `points` at `at`. */
  private ground(face: number, s: number, t: number, at: number) {
    direction(face, s, t, this.n);
    surfacePoint(this.n, 0, WGS84, this.p);
    this.points[at] = this.p[0]; this.points[at + 1] = this.p[1]; this.points[at + 2] = this.p[2];
  }
}

// The nine points a split hands to its children, as stored in `points`: 0 below (s, t - h), 1 right
// (s + h, t), 2 above (s, t + h), 3 left (s - h, t), 4 the centre, 5 to 8 the parent's corners. Each child:
// dx, dy, then which of those are its corners, in the order (s - h, t - h), (s + h, t - h), (s + h, t + h), (s - h, t + h).
const CHILDREN = Int8Array.from([0, 0, 5, 0, 4, 3, 1, 0, 0, 6, 1, 4, 1, 1, 4, 1, 7, 2, 0, 1, 3, 4, 2, 8]);

/**
 * Whether the ground point at `points[k]` (body frame, km), raised `raise` km, is behind the horizon:
 * in the space where the ellipsoid is the unit sphere, behind the plane of the horizon and inside the
 * cone that the occluder (a sphere of radius `occluder` there) casts from the camera.
 */
function behindHorizon(camera: ArrayLike<number>, points: Float64Array, k: number, raise: number, occluder: number) {
  const a = WGS84.equatorialKm, b = WGS84.polarKm;
  const cx = camera[0] / a, cy = camera[1] / b, cz = camera[2] / a;
  const d = Math.hypot(cx, cy, cz);
  if (d <= occluder) return false;
  const ex = cx / d, ey = cy / d, ez = cz / d;
  // Raised along the line from the centre: within 0.19 degrees of the local vertical, a negligible slant here.
  const scale = 1 + raise / Math.hypot(points[k], points[k + 1], points[k + 2]);
  const qx = (points[k] * scale) / a, qy = (points[k + 1] * scale) / b, qz = (points[k + 2] * scale) / a;
  const along = qx * ex + qy * ey + qz * ez;
  if (along >= (occluder * occluder) / d) return false; // in front of the horizon's plane
  const sin = occluder / d, cos = Math.sqrt(1 - sin * sin);
  return (d - along) * sin >= Math.hypot(qx - along * ex, qy - along * ey, qz - along * ez) * cos;
}

/**
 * The instance record, 20 floats a patch, read by the vertex shader as five vec4 attributes:
 *
 *   aPatch     s, t of the patch centre on its face | size (face units) | face id
 *   aCentre    patch centre on the ground in view units (from doubles on the CPU) | morph 0..1
 *   aTileRect  scale u, scale v, offset u, offset v: the patch's own xy (-0.5..0.5) to the height texture's uv
 *   aTile      texture layer | texture level for vertex heights | skirt depth, km | fade over the coarse texture
 *
 *   aAncestor  streamed tile's fallback rectangle (scale, offset u, offset v) and layer
 *
 * Writes each drawn patch into the array of the texture it reads (`records[texture]`) and sets
 * `counts[texture]`. `modelView` is the column-major body-frame-to-view matrix (camera.matrixWorldInverse
 * times the tree's matrixWorld), in doubles.
 */
export const RECORD = 20;
export function pack(selection: PatchSelection, source: HeightSource, modelView: ArrayLike<number>,
  records: Float32Array[], counts: Int32Array, read: PatchRead) {
  counts.fill(0);
  const e = modelView, leaves = selection.leaves;
  for (let i = 0; i < selection.count; i++) {
    const l = i * LEAF, face = leaves[l], x = leaves[l + 1], y = leaves[l + 2], level = leaves[l + 3];
    source.patch(face, level, x, y, read);
    const r = records[read.texture], k = counts[read.texture]++ * RECORD, size = 2 ** -level;
    const px = leaves[l + 5], py = leaves[l + 6], pz = leaves[l + 7];
    r[k] = (x + 0.5) * size - 0.5; r[k + 1] = (y + 0.5) * size - 0.5; r[k + 2] = size; r[k + 3] = face;
    r[k + 4] = e[0] * px + e[4] * py + e[8] * pz + e[12];
    r[k + 5] = e[1] * px + e[5] * py + e[9] * pz + e[13];
    r[k + 6] = e[2] * px + e[6] * py + e[10] * pz + e[14];
    r[k + 7] = leaves[l + 4];
    r[k + 8] = read.scaleU; r[k + 9] = read.scaleV; r[k + 10] = read.offsetU; r[k + 11] = read.offsetV;
    r[k + 12] = read.layer; r[k + 13] = read.level; r[k + 14] = SKIRT_SHARE * leaves[l + 8]; r[k + 15] = read.fade;
    const ancestor = read.ancestor;
    r[k + 16] = ancestor?.scaleU ?? 0; r[k + 17] = ancestor?.offsetU ?? 0;
    r[k + 18] = ancestor?.offsetV ?? 0; r[k + 19] = ancestor?.layer ?? 0;
  }
}
