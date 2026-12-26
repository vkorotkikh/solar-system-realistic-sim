import type { ReadonlyVec3 } from '../physics/vec';
import type { PlacedPart } from './assembly';
import { partHalfExtentM, partProjectedAreaM2 } from './spacecraftModel';

/**
 * The shadow of a whole spacecraft, with its parts hiding one another.
 *
 * Adding up each part's own shadow counts a tank inside a truss, a module
 * behind a module and a wing behind a wing once each, although the flow or
 * the sunlight meets only the first of them. Here every part's shadow is laid
 * on one grid across the direction, and a cell that several parts cover is
 * counted once.
 *
 * A part is laid down as the shadow of the box round it. A box fills that
 * shadow; a cylinder, a sphere, a dish or a lattice fills only a share of it,
 * and screens each cell by that share (times its `areaFactor`). Parts that
 * fall on one cell are combined as independent screens: two solid parts cover
 * it once, and a lattice in front of open space lets through what its members
 * do not stop. Alone, a part's shadow comes out as `partProjectedAreaM2`.
 */

/**
 * Cells across the longer side of the shadow: more for a spacecraft of many
 * parts, whose small parts fall behind one another, fewer for a simple one.
 * A cell holds how much of it is covered, so a coarse grid still measures a
 * lone part's shadow exactly.
 */
function cellsAcross(parts: number): number {
  return Math.max(48, Math.min(192, Math.round(16 * Math.sqrt(parts))));
}
/** Scan lines taken across each row of cells that a part's shadow crosses. */
const LINES = 4;

interface Laid {
  /** Corners of the box's shadow, counter-clockwise, as u, v pairs. */
  corners: number[];
  /** Share of each covered cell that the part screens. */
  screen: number;
}

let through = new Float32Array(0);
let row = new Float32Array(0);

/** Two unit vectors across a direction, so that u, v and the direction are right-handed. */
function across(direction: ReadonlyVec3): [ReadonlyVec3, ReadonlyVec3] {
  const [dx, dy, dz] = direction;
  const length = Math.hypot(dx, dy, dz) || 1;
  const d: ReadonlyVec3 = [dx / length, dy / length, dz / length];
  // Start from the body axis the direction leans on least.
  const ax = Math.abs(d[0]);
  const ay = Math.abs(d[1]);
  const az = Math.abs(d[2]);
  const seed: ReadonlyVec3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1];
  const along = seed[0] * d[0] + seed[1] * d[1] + seed[2] * d[2];
  const ux = seed[0] - along * d[0];
  const uy = seed[1] - along * d[1];
  const uz = seed[2] - along * d[2];
  const un = Math.hypot(ux, uy, uz);
  const u: ReadonlyVec3 = [ux / un, uy / un, uz / un];
  const v: ReadonlyVec3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return [u, v];
}

/**
 * The shadow of the box round a placed part: the outline swept by its three
 * half-edges, which is a hexagon at most. If the part's own shadow is larger
 * than its box's (a flat lattice seen edge-on has members with a thickness
 * its box lacks), the outline is widened to hold it.
 */
function lay({ shape, centreM, rotation: r }: PlacedPart, direction: ReadonlyVec3, u: ReadonlyVec3, v: ReadonlyVec3): Laid | null {
  const local: ReadonlyVec3 = [
    r[0] * direction[0] + r[3] * direction[1] + r[6] * direction[2],
    r[1] * direction[0] + r[4] * direction[1] + r[7] * direction[2],
    r[2] * direction[0] + r[5] * direction[1] + r[8] * direction[2]
  ];
  const own = partProjectedAreaM2(shape, local);
  if (!(own > 1e-12)) return null;
  const half = partHalfExtentM(shape);
  // The three half-edges of the box in the body frame, laid across the direction and turned to point up the grid.
  const edges: [number, number][] = [];
  for (let k = 0; k < 3; k += 1) {
    const ex = r[k] * half[k];
    const ey = r[3 + k] * half[k];
    const ez = r[6 + k] * half[k];
    let gu = ex * u[0] + ey * u[1] + ez * u[2];
    let gv = ex * v[0] + ey * v[1] + ez * v[2];
    if (gv < 0 || (gv === 0 && gu < 0)) {
      gu = -gu;
      gv = -gv;
    }
    if (Math.hypot(gu, gv) > 1e-9) edges.push([gu, gv]);
  }
  const outlineArea = (): number => {
    let area = 0;
    for (let i = 0; i < edges.length; i += 1) {
      for (let j = i + 1; j < edges.length; j += 1) area += 4 * Math.abs(edges[i][0] * edges[j][1] - edges[i][1] * edges[j][0]);
    }
    return area;
  };
  let boxArea = outlineArea();
  if (boxArea < own) {
    if (edges.length === 0) {
      // Seen as a point: a square of the part's own area.
      const side = Math.sqrt(own) / 2;
      edges.push([side, 0], [0, side]);
    } else {
      // Widen across the longest edge until the outline holds the part's own shadow.
      let longest = 0;
      for (let i = 1; i < edges.length; i += 1) {
        if (Math.hypot(edges[i][0], edges[i][1]) > Math.hypot(edges[longest][0], edges[longest][1])) longest = i;
      }
      const [lu, lv] = edges[longest];
      const length = Math.hypot(lu, lv);
      const more = (own - boxArea) / (4 * length);
      let wu = (-lv / length) * more;
      let wv = (lu / length) * more;
      if (wv < 0 || (wv === 0 && wu < 0)) {
        wu = -wu;
        wv = -wv;
      }
      edges.push([wu, wv]);
    }
    boxArea = outlineArea();
  }
  // Walk the outline: up one side adding the edges in order of their turn, down the other taking them off again.
  edges.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  let pu = centreM[0] * u[0] + centreM[1] * u[1] + centreM[2] * u[2];
  let pv = centreM[0] * v[0] + centreM[1] * v[1] + centreM[2] * v[2];
  for (const [gu, gv] of edges) {
    pu -= gu;
    pv -= gv;
  }
  const corners: number[] = [];
  for (const [gu, gv] of edges) {
    corners.push(pu, pv);
    pu += 2 * gu;
    pv += 2 * gv;
  }
  for (const [gu, gv] of edges) {
    corners.push(pu, pv);
    pu -= 2 * gu;
    pv -= 2 * gv;
  }
  return { corners, screen: Math.min(1, own / boxArea) };
}

/**
 * Shadow area, m², of placed parts along a body-frame direction, each cell of
 * the shadow counted once however many parts cover it.
 */
export function shadedAreaM2(placed: readonly PlacedPart[], direction: ReadonlyVec3): number {
  const [u, v] = across(direction);
  const laid: Laid[] = [];
  let lowU = Infinity;
  let lowV = Infinity;
  let highU = -Infinity;
  let highV = -Infinity;
  for (const part of placed) {
    const one = lay(part, direction, u, v);
    if (!one) continue;
    laid.push(one);
    for (let i = 0; i < one.corners.length; i += 2) {
      lowU = Math.min(lowU, one.corners[i]);
      highU = Math.max(highU, one.corners[i]);
      lowV = Math.min(lowV, one.corners[i + 1]);
      highV = Math.max(highV, one.corners[i + 1]);
    }
  }
  if (laid.length === 0) return 0;
  const cell = Math.max(highU - lowU, highV - lowV, 1e-9) / cellsAcross(laid.length);
  const wide = Math.max(1, Math.ceil((highU - lowU) / cell));
  const high = Math.max(1, Math.ceil((highV - lowV) / cell));
  if (through.length < wide * high) through = new Float32Array(wide * high);
  if (row.length < wide) row = new Float32Array(wide);
  through.fill(1, 0, wide * high);

  for (const { corners, screen } of laid) {
    const count = corners.length / 2;
    let bottom = Infinity;
    let top = -Infinity;
    for (let i = 0; i < count; i += 1) {
      bottom = Math.min(bottom, corners[2 * i + 1]);
      top = Math.max(top, corners[2 * i + 1]);
    }
    const firstRow = Math.max(0, Math.min(high - 1, Math.floor((bottom - lowV) / cell)));
    const lastRow = Math.max(0, Math.min(high - 1, Math.floor((top - lowV) / cell)));
    for (let line = firstRow; line <= lastRow; line += 1) {
      // The part of this row the outline crosses, cut into scan lines of equal weight.
      const from = Math.max(bottom, lowV + line * cell);
      const to = Math.min(top, lowV + (line + 1) * cell);
      const span = to - from;
      if (!(span > 0)) continue;
      const weight = span / (cell * LINES);
      let firstCell = wide;
      let lastCell = -1;
      for (let s = 0; s < LINES; s += 1) {
        const y = from + ((s + 0.5) * span) / LINES;
        // Where this scan line enters and leaves the outline.
        let enter = Infinity;
        let leave = -Infinity;
        for (let i = 0; i < count; i += 1) {
          const j = (i + 1) % count;
          const y0 = corners[2 * i + 1];
          const y1 = corners[2 * j + 1];
          if ((y0 <= y && y < y1) || (y1 <= y && y < y0)) {
            const x = corners[2 * i] + ((y - y0) / (y1 - y0)) * (corners[2 * j] - corners[2 * i]);
            enter = Math.min(enter, x);
            leave = Math.max(leave, x);
          }
        }
        if (!(leave > enter)) continue;
        const a = (enter - lowU) / cell;
        const b = (leave - lowU) / cell;
        const c0 = Math.max(0, Math.min(wide - 1, Math.floor(a)));
        const c1 = Math.max(0, Math.min(wide - 1, Math.floor(b)));
        for (let c = c0; c <= c1; c += 1) row[c] += weight * Math.max(0, Math.min(b, c + 1) - Math.max(a, c));
        firstCell = Math.min(firstCell, c0);
        lastCell = Math.max(lastCell, c1);
      }
      const base = line * wide;
      for (let c = firstCell; c <= lastCell; c += 1) {
        through[base + c] *= 1 - screen * Math.min(1, row[c]);
        row[c] = 0;
      }
    }
  }
  let covered = 0;
  for (let i = 0; i < wide * high; i += 1) covered += 1 - through[i];
  return covered * cell * cell;
}
