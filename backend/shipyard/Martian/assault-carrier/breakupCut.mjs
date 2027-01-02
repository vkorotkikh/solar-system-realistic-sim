import {
  Box3, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Ray, Sphere, Triangle, Vector3,
} from 'three';

const faceCount = geometry => (geometry.index ?? geometry.attributes.position).count / 3;
const lengthOf = binding => binding.faces?.length ?? faceCount(binding.geometry);
const vertex = (geometry, i) => geometry.index ? geometry.index.getX(i) : i;

// Each mesh owns its cut, even when three docked boats share vertex buffers.
// Only the index is dynamic. Never dispose a borrowed attribute on repair.
function replacement(source, count) {
  const geometry = new BufferGeometry();
  geometry.name = source.name;
  geometry.attributes = { ...source.attributes };
  geometry.morphAttributes = { ...source.morphAttributes };
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  geometry.userData = { ...source.userData };
  geometry.boundingBox = new Box3();
  geometry.boundingSphere = new Sphere();
  const Indices = source.attributes.position.count > 65535 ? Uint32Array : Uint16Array;
  geometry.setIndex(new BufferAttribute(new Indices(3*count), 1).setUsage(DynamicDrawUsage));
  return geometry;
}

function release(geometry) {
  // Three removes the GPU buffers of every attached attribute on dispose.
  // Expose only our own index during that event, preserving the CPU copy.
  const { attributes, morphAttributes } = geometry;
  geometry.attributes = {};
  geometry.morphAttributes = {};
  geometry.dispose();
  geometry.attributes = attributes;
  geometry.morphAttributes = morphAttributes;
}

function compact(state, source) {
  const { gone, count } = state;
  if (!state.geometry || count === 0) {
    // WebGL buffers cannot resize in place. Retire the old buffer on the
    // final cut so even code reading the raw index sees an empty surface.
    if (state.geometry) release(state.geometry);
    state.geometry = replacement(source, count);
  }
  const { geometry } = state;
  const { index, boundingBox, boundingSphere } = geometry;
  const original = new Uint32Array(count);
  const offsets = new Uint32Array(gone.length + 1);
  const p = new Vector3();
  boundingBox.makeEmpty();
  let n = 0;
  for (let f = 0; f < gone.length; ++f) {
    offsets[f] = 3*n;
    if (gone[f]) continue;
    original[n] = f;
    for (let k = 0; k < 3; ++k) {
      const v = vertex(source, 3*f+k);
      index.array[3*n+k] = v;
      boundingBox.expandByPoint(p.fromBufferAttribute(source.attributes.position, v));
    }
    ++n;
  }
  offsets[gone.length] = 3*n;
  boundingBox.getBoundingSphere(boundingSphere);
  geometry.userData.originalFaces = original;
  index.count = 3*n;
  index.array.fill(0, index.count);
  index.needsUpdate = true;

  // Translate the source's material groups and draw range into the
  // compacted index without changing winding or reordering triangles.
  const offset = i => offsets[Math.min(gone.length, i/3)];
  geometry.clearGroups();
  for (const {start, count, materialIndex} of source.groups) {
    const length = offset(start + count) - offset(start);
    if (length) geometry.addGroup(offset(start), length, materialIndex);
  }
  const range = source.drawRange;
  const start = offset(range.start);
  geometry.setDrawRange(start, offset(range.start + range.count) - start);
}

// Rank a whole component across material batches in hull metres. The
// centroid term stops one long triangle breaking off a whole panel just
// because its tip grazes the impact. Favour peeling the near skin first.
function rank(part, point, direction, states, scores) {
  const impact = new Vector3(...point);
  const axis = direction ? new Vector3(...direction) : new Vector3(...part.center).sub(impact);
  axis.normalize();
  const ray = new Ray(impact.clone().addScaledVector(axis, -.001), axis);
  const tri = new Triangle(), p = new Vector3();
  // The gun batches share the bearing origin. A docked skiff's ramp is
  // inboard at the upper Y extent, even for its articulated submeshes.
  const mount = part.kind === 'railgun'
    ? new Vector3().setFromMatrixPosition(part.meshes[0].matrix)
    : part.kind === 'dropship' && part.bounds ? new Vector3(part.center[0], part.bounds.max[1], part.center[2]) : null;
  let support;
  let cursor = 0, anchor = -1, depth = -1, front = false;
  for (const binding of part.meshes) {
    const { mesh, geometry, matrix, faces } = binding;
    const gone = states.get(mesh)?.gone;
    const length = lengthOf(binding);
    for (let i = 0; i < length; ++i, ++cursor) {
      const face = faces ? faces[i] : i;
      if (gone?.[face]) {
        scores[cursor] = -Infinity;
        continue;
      }
      const j = 3*face;
      tri.setFromAttributeAndIndices(geometry.attributes.position,
        vertex(geometry, j), vertex(geometry, j+1), vertex(geometry, j+2));
      tri.a.applyMatrix4(matrix);
      tri.b.applyMatrix4(matrix);
      tri.c.applyMatrix4(matrix);
      const near = tri.closestPointToPoint(impact, p).distanceToSquared(impact);
      tri.getMidpoint(p);
      const radius = mount ? p.distanceToSquared(mount) : 0;
      p.sub(impact);
      const inward = Math.max(0, p.dot(axis));
      const distance = .64*near + .36*p.lengthSq() + .45*inward*inward;
      // A broken cantilever sheds its unsupported end. Keep the base and
      // the plate roots attached instead of leaving optics and rails afloat.
      if (mount) {
        const root = Math.min(tri.a.distanceToSquared(mount), tri.b.distanceToSquared(mount),
          tri.c.distanceToSquared(mount));
        // The directly struck skin tears even on a long supported assembly.
        const contact = 100/(1 + distance/6);
        scores[cursor] = .3*distance - .6*radius - .4*root - contact;
      } else scores[cursor] = distance;

      // Retain the deepest *visible* skin on the shot line until the
      // terminal break. A back face alone would only hit in the solver.
      if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, p)) {
        const visible = mesh.material.side === DoubleSide || tri.isFrontFacing(axis);
        const d = ray.origin.distanceToSquared(p);
        if ((visible && !front) || (visible === front && d > depth)) {
          front = visible;
          depth = d;
          anchor = cursor;
          if (mount) support = { binding, face, start:cursor-i };
        }
      }
    }
  }
  if (support) {
    // Keep the contact skin connected to its rim. Batching duplicates
    // corner positions, so shared indices alone cannot find neighbors.
    const { binding, face, start } = support;
    const { geometry, faces } = binding;
    const position = geometry.attributes.position;
    tri.setFromAttributeAndIndices(position, vertex(geometry,3*face),
      vertex(geometry,3*face+1), vertex(geometry,3*face+2));
    for (let i = 0; i < lengthOf(binding); ++i) {
      if (scores[start+i] === -Infinity) continue;
      const j = 3*(faces ? faces[i] : i);
      for (let k = 0; k < 3; ++k) {
        p.fromBufferAttribute(position, vertex(geometry,j+k));
        if (p.equals(tri.a) || p.equals(tri.b) || p.equals(tri.c)) {
          scores[start+i] = Number.MAX_VALUE;
          break;
        }
      }
    }
  }
  if (anchor >= 0) scores[anchor] = Infinity;
}

function select(part, health, point, direction, states) {
  const cuts = new Map();
  let scores, cutoff, ties;
  if (health > 0) {
    // Cumulative loss includes already removed faces (score -∞). Keep
    // some supporting frame for the last hit even at very low health.
    const total = part.meshes.reduce((sum,binding) => sum + lengthOf(binding), 0);
    const desired = Math.min(total - 1, Math.ceil(.84 * (1-health) * total));
    if (desired <= 0) return cuts;
    scores = new Float64Array(total);
    rank(part, point, direction, states, scores);
    // Sort only scalar distances. Walk the original face order below so
    // fragment construction can join adjacent faces into panels.
    const sorted = scores.slice().sort();
    cutoff = sorted[desired - 1];
    if (cutoff === -Infinity) return cuts;
    ties = 1;
    while (ties < desired && sorted[desired - 1 - ties] === cutoff) ++ties;
  }
  let cursor = 0;
  for (const binding of part.meshes) {
    const gone = states.get(binding.mesh)?.gone;
    const length = lengthOf(binding), removed = [];
    for (let i = 0; i < length; ++i, ++cursor) {
      const face = binding.faces ? binding.faces[i] : i;
      if (gone?.[face]) continue;
      if (!scores || scores[cursor] < cutoff || (scores[cursor] === cutoff && ties-- > 0)) {
        removed.push(face);
      }
    }
    if (removed.length) cuts.set(binding, removed);
  }
  return cuts;
}

export function createHullCuts() {
  const states = new Map(), dirty = new Map();
  let active = true, batching = false;

  function commit() {
    for (const [mesh, geometry] of dirty) {
      const state = states.get(mesh);
      compact(state, geometry);
      if (active) mesh.geometry = state.geometry;
    }
    dirty.clear();
  }

  // A blast can touch dozens of plates in the same material batch. Record
  // every removed face immediately but compact each mesh just once.
  function batch(callback) {
    if (batching) return callback();
    batching = true;
    try {
      return callback();
    } finally {
      batching = false;
      commit();
    }
  }

  function cut(part, health, point, direction) {
    if (health >= 1) return [];
    const removed = [];
    for (const [binding, faces] of select(part, health, point, direction, states)) {
      const {mesh, geometry} = binding;
      let state = states.get(mesh);
      if (!state) {
        const count = faceCount(geometry);
        state = { original:binding.source ?? mesh.geometry, gone:new Uint8Array(count), count };
        states.set(mesh, state);
      }
      for (const face of faces) state.gone[face] = 1;
      state.count -= faces.length;
      dirty.set(mesh, geometry);
      removed.push({ ...binding, faces:Uint32Array.from(faces) });
    }
    if (!batching) commit();
    return removed;
  }

  function setActive(value) {
    active = value;
    for (const [mesh, state] of states) mesh.geometry = active ? state.geometry : state.original;
  }
  function reset() {
    for (const [mesh, state] of states) {
      mesh.geometry = state.original;
      if (state.geometry) release(state.geometry);
    }
    dirty.clear();
    states.clear();
  }
  return { cut, batch, reset, setActive };
}
