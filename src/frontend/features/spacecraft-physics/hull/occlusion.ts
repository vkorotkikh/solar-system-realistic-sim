import type { ReadonlyVec3 } from './hull';

/**
 * Whether anything stands between a point on a wall and open space in a
 * given direction: rays against the hull's triangles, sorted into a tree of
 * boxes so that a ray looks at a few dozen triangles and not all of them.
 */
export interface Occluder {
  /** True when a ray from `origin` along the unit vector `direction` meets a triangle within `reachM`. */
  blocked(origin: ReadonlyVec3, direction: ReadonlyVec3, reachM?: number): boolean;
  triangleCount: number;
}

const LEAF_SIZE = 6;

export function buildOccluder(triangles: Float64Array): Occluder {
  const count = Math.floor(triangles.length / 9);
  const order = new Uint32Array(count);
  const centre = new Float64Array(count * 3);
  for (let t = 0; t < count; t += 1) {
    order[t] = t;
    for (let axis = 0; axis < 3; axis += 1) {
      centre[t * 3 + axis] = (triangles[t * 9 + axis] + triangles[t * 9 + 3 + axis] + triangles[t * 9 + 6 + axis]) / 3;
    }
  }
  // Nodes: box (6 numbers), then either two children or a run of triangles.
  const boxList: number[] = [];
  const leftList: number[] = [];
  const rightList: number[] = [];
  const firstList: number[] = [];
  const sizeList: number[] = [];

  const build = (from: number, to: number): number => {
    const node = leftList.length;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = from; k < to; k += 1) {
      const t = order[k] * 9;
      for (let corner = 0; corner < 9; corner += 3) {
        for (let axis = 0; axis < 3; axis += 1) {
          const value = triangles[t + corner + axis];
          if (value < box[axis]) box[axis] = value;
          if (value > box[axis + 3]) box[axis + 3] = value;
        }
      }
    }
    boxList.push(...box);
    leftList.push(-1);
    rightList.push(-1);
    firstList.push(from);
    sizeList.push(to - from);
    if (to - from <= LEAF_SIZE) return node;
    let axis = 0;
    if (box[4] - box[1] > box[3] - box[0]) axis = 1;
    if (box[5] - box[2] > box[axis + 3] - box[axis]) axis = 2;
    const run = Array.from(order.subarray(from, to)).sort((p, q) => centre[p * 3 + axis] - centre[q * 3 + axis]);
    order.set(run, from);
    const middle = (from + to) >> 1;
    sizeList[node] = 0;
    leftList[node] = build(from, middle);
    rightList[node] = build(middle, to);
    return node;
  };
  if (count > 0) build(0, count);
  const boxes = Float64Array.from(boxList);
  const left = Int32Array.from(leftList);
  const right = Int32Array.from(rightList);
  const first = Int32Array.from(firstList);
  const size = Int32Array.from(sizeList);
  // The triangles again, in the order the leaves list them.
  const sorted = new Float64Array(count * 9);
  for (let k = 0; k < count; k += 1) sorted.set(triangles.subarray(order[k] * 9, order[k] * 9 + 9), k * 9);

  const stack = new Int32Array(128);

  const blocked = (origin: ReadonlyVec3, direction: ReadonlyVec3, reachM = 1e4): boolean => {
    if (count === 0) return false;
    const [ox, oy, oz] = origin;
    const [dx, dy, dz] = direction;
    const ix = 1 / dx;
    const iy = 1 / dy;
    const iz = 1 / dz;
    let top = 0;
    stack[top++] = 0;
    while (top > 0) {
      const node = stack[--top];
      const b = node * 6;
      // Slab test.
      let t0 = 0;
      let t1 = reachM;
      let near = (boxes[b] - ox) * ix;
      let far = (boxes[b + 3] - ox) * ix;
      if (near > far) { const swap = near; near = far; far = swap; }
      if (near > t0) t0 = near;
      if (far < t1) t1 = far;
      near = (boxes[b + 1] - oy) * iy;
      far = (boxes[b + 4] - oy) * iy;
      if (near > far) { const swap = near; near = far; far = swap; }
      if (near > t0) t0 = near;
      if (far < t1) t1 = far;
      near = (boxes[b + 2] - oz) * iz;
      far = (boxes[b + 5] - oz) * iz;
      if (near > far) { const swap = near; near = far; far = swap; }
      if (near > t0) t0 = near;
      if (far < t1) t1 = far;
      if (!(t0 <= t1)) continue;
      if (size[node] === 0) {
        stack[top++] = left[node];
        stack[top++] = right[node];
        continue;
      }
      for (let k = first[node]; k < first[node] + size[node]; k += 1) {
        const t = k * 9;
        // Möller and Trumbore.
        const e1x = sorted[t + 3] - sorted[t];
        const e1y = sorted[t + 4] - sorted[t + 1];
        const e1z = sorted[t + 5] - sorted[t + 2];
        const e2x = sorted[t + 6] - sorted[t];
        const e2y = sorted[t + 7] - sorted[t + 1];
        const e2z = sorted[t + 8] - sorted[t + 2];
        const px = dy * e2z - dz * e2y;
        const py = dz * e2x - dx * e2z;
        const pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-14 && det < 1e-14) continue;
        const inv = 1 / det;
        const sx = ox - sorted[t];
        const sy = oy - sorted[t + 1];
        const sz = oz - sorted[t + 2];
        const u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y;
        const qy = sz * e1x - sx * e1z;
        const qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const distance = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (distance > 0 && distance < reachM) return true;
      }
    }
    return false;
  };

  return { blocked, triangleCount: count };
}
