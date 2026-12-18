import { describe, expect, it } from 'vitest';
import { Frustum, Group, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { directionToFace, faceDirection } from '../sim/cubeFaces';
import { NO_HEIGHTS, type HeightSource, type PatchRead } from './heightSource';
import { LEAF, PATCH_CAP, PatchSelection, RECORD, pack } from './patches';
import { geodetic, surfacePoint } from './shape';

const DEG = Math.PI / 180;
const RADIUS = 6371;
const up = (lat: number, lon: number): [number, number, number] => [Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG), Math.cos(lat * DEG) * Math.cos(lon * DEG)];
/** A camera `heightKm` above the ellipsoid at a place, in the body frame. */
const over = (lat: number, lon: number, heightKm: number) => surfacePoint(up(lat, lon), heightKm);
/** The smooth ellipsoid with the mesh allowed to `maxLevel`, and heights from `low` to `high` km everywhere. */
const flat = (maxLevel: number, low = 0, high = 0): HeightSource => ({
  ...NO_HEIGHTS, maxLevel, bounds: (_f, _l, _x, _y, out) => { out[0] = low; out[1] = high; },
});
const PLACES = { 'the middle of a face': [0, 0], 'the Grand Canyon': [36.1, -112.1], 'Everest': [27.99, 86.93], 'a cube corner': [35.2644, 45] } as const;
const select = (camera: ArrayLike<number>, source: HeightSource, frustum: Frustum | null = null, exaggeration = 1, splitScale = 1) => {
  const selection = new PatchSelection();
  selection.select(camera, frustum, source, exaggeration, splitScale);
  return selection;
};
const leafAt = (selection: PatchSelection, i: number) => {
  const l = i * LEAF, level = selection.leaves[l + 3], size = 2 ** -level;
  return { face: selection.leaves[l], x: selection.leaves[l + 1], y: selection.leaves[l + 2], level, size, morph: selection.leaves[l + 4],
    s: (selection.leaves[l + 1] + 0.5) * size - 0.5, t: (selection.leaves[l + 2] + 0.5) * size - 0.5 };
};
const leaves = (selection: PatchSelection) => Array.from({ length: selection.count }, (_, i) => leafAt(selection, i));

/** A camera at a place looking along a heading and pitch, with the view's frustum in the body frame. */
function view(lat: number, lon: number, heightKm: number, heading: number, pitch: number) {
  const n = new Vector3(...up(lat, lon));
  const east = new Vector3(n.z, 0, -n.x);
  if (east.lengthSq() < 1e-12) east.set(1, 0, 0);
  east.normalize();
  const north = new Vector3().crossVectors(n, east);
  const level = north.clone().multiplyScalar(Math.cos(heading * DEG)).addScaledVector(east, Math.sin(heading * DEG));
  const forward = level.clone().multiplyScalar(Math.cos(pitch * DEG)).addScaledVector(n, Math.sin(pitch * DEG));
  const camera = new PerspectiveCamera(45, 16 / 9, Math.max(0.01, heightKm * 0.01), 2e10);
  camera.position.fromArray(over(lat, lon, heightKm));
  camera.up.copy(n).multiplyScalar(Math.cos(pitch * DEG)).addScaledVector(level, -Math.sin(pitch * DEG));
  camera.lookAt(camera.position.clone().add(forward));
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return { camera, frustum, position: camera.position.toArray() };
}

describe('patch selection', () => {
  it('keeps visible WGS84 seafloor patches beyond the water horizon in a grazing view', () => {
    const source = { ...flat(9), solidBounds: flat(9, -11, -11).bounds };
    let witnesses = 0;
    for (const [lat, lon] of [[0, 0], [35.2644, 45], [89.9, 0]]) {
      const { frustum, position } = view(lat, lon, 2, 90, -4);
      const selection = new PatchSelection();
      selection.select(position, frustum, source);
      const proxy = leaves(selection);
      selection.select(position, frustum, source, 1, 1, true);
      const solid = leaves(selection);
      const vertical = new Vector3(...up(lat, lon)), east = new Vector3(...up(0, lon + 90));
      const north = new Vector3().crossVectors(vertical, east);
      for (const bearing of [65, 90, 115]) {
        const along = north.clone().multiplyScalar(Math.cos(bearing * DEG)).addScaledVector(east, Math.sin(bearing * DEG));
        const normal = vertical.clone().multiplyScalar(Math.cos(3.4 * DEG)).addScaledVector(along, Math.sin(3.4 * DEG));
        const point = new Vector3(...surfacePoint(normal.toArray(), -11));
        // For a constant inward offset of WGS84 the local normal is unchanged. A camera on the
        // exterior side of this tangent plane has a clear line of sight to the convex surface.
        expect(frustum.containsPoint(point)).toBe(true);
        expect(new Vector3(...position).sub(point).dot(normal)).toBeGreaterThan(0);
        const at = directionToFace(normal.toArray());
        const contains = (p: ReturnType<typeof leafAt>) => p.face === at.face
          && Math.abs(at.s - p.s) <= p.size / 2 && Math.abs(at.t - p.t) <= p.size / 2;
        expect(solid.some(contains)).toBe(true);
        if (!proxy.some(contains)) witnesses++;
      }
    }
    expect(witnesses).toBeGreaterThan(0);
  });

  it('moves the L8 split threshold with the solid surface and restores the proxy on the next frame', () => {
    const source = { ...flat(9), solidBounds: flat(9, -11, -11).bounds };
    // The first L8 patch above face centre has a 49.83 km edge, so its split distance is 174.4 km.
    // The camera sits 170 km above the proxy and 181 km above the solid, directly over this node.
    const camera = surfacePoint(faceDirection(0, 1 / 512, 1 / 512), 170);
    const selection = new PatchSelection();
    const under = (solid: boolean) => {
      selection.select(camera, null, source, 1, 1, solid);
      return leaves(selection).find((p) => p.face === 0 && p.s === p.size / 2 && p.t === p.size / 2);
    };
    expect(under(false)).toMatchObject({ level: 9, morph: 1 });
    expect(under(true)).toMatchObject({ level: 8, morph: 0 });
    expect(under(false)).toMatchObject({ level: 9, morph: 1 });
  });

  it('covers each face exactly once at 20 camera heights from 2 km to 60 radii', () => {
    for (let k = 0; k < 20; k++) {
      const heightKm = 2 * (60 * RADIUS / 2) ** (k / 19);
      const [lat, lon] = Object.values(PLACES)[k % 4];
      const selection = select(over(lat, lon, heightKm), flat(13));
      selection.area.forEach((area) => expect(Math.abs(area - 1)).toBeLessThan(1e-12));
      expect(selection.count).toBeGreaterThan(0);
      expect(selection.count).toBeLessThanOrEqual(PATCH_CAP);
    }
  });

  it('selects about as many patches from 2 km anywhere: within 1.6 times between four places', () => {
    const counts = Object.values(PLACES).map(([lat, lon]) => {
      const selection = select(over(lat, lon, 2), flat(13));
      expect(selection.deepest).toBe(13);
      return selection.count + selection.culled;
    });
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(1.6);
  });

  it('stops splitting at the cap without dropping ground', () => {
    const selection = select(over(35.2644, 45, 2), flat(13), null, 1, 4);
    expect(selection.capHit).toBe(true);
    expect(selection.count).toBeLessThanOrEqual(PATCH_CAP);
    expect(selection.count).toBeGreaterThan(PATCH_CAP / 4);
    selection.area.forEach((area) => expect(Math.abs(area - 1)).toBeLessThan(1e-12));
    expect(select(over(35.2644, 45, 2), flat(13)).capHit).toBe(false);
  });

  it('scales the heights by the exaggeration before culling and measuring', () => {
    const camera = over(10, 20, 10);
    // From 10 km a 9 km peak shows up to 696 km away, a 450 km one (9 km times 50) up to 2,752 km.
    const seen = (peakKm: number) => Math.sqrt(2 * RADIUS * 10) + Math.sqrt(2 * RADIUS * peakKm);
    const beyond = (selection: PatchSelection) => leaves(selection).filter(({ face, s, t, size }) => {
      // Patches whose nearest ground lies past where any 9 km peak shows, with a 30% margin for the
      // culling's own allowances (chords, skirts), but where 450 km peaks still would.
      const [x, y, z] = surfacePoint(faceDirection(face, s, t));
      const nearest = Math.hypot(x - camera[0], y - camera[1], z - camera[2]) - size * RADIUS * 2;
      return nearest > 1.5 * seen(9) && nearest < seen(450);
    }).length;
    const plain = select(camera, flat(13, 0, 9), null, 1);
    const tall = select(camera, flat(13, 0, 9), null, 50);
    expect(beyond(plain)).toBe(0);
    expect(beyond(tall)).toBeGreaterThan(0);
    // Measured to the top of 450 km mountains, the camera is near more of them, so more patches split.
    expect(tall.count).toBeGreaterThan(plain.count);
  });

  it('keeps every patch a ray from the camera can hit, and culls the rest of the planet', () => {
    const views = [view(36.1, -112.1, 2, 320, -3), view(35.2644, 45, 6, 225, -10), view(0, 0, 400, 0, -90),
      view(89.9, 0, 50, 30, -20), view(-20, 180, 3000, 90, -30), view(0, 0, 10 * RADIUS, 0, -90)];
    for (const { camera, frustum, position } of views) {
      const selection = select(position, flat(13), frustum);
      expect(selection.culled).toBeGreaterThan(0);
      const drawn = leaves(selection);
      const origin = camera.position.clone(), direction = new Vector3(), hit = new Vector3();
      let hits = 0;
      for (let i = 0; i < 48; i++) for (let j = 0; j < 27; j++) {
        direction.set(((i + 0.5) / 48) * 2 - 1, ((j + 0.5) / 27) * 2 - 1, 0.5).unproject(camera).sub(origin).normalize();
        // Ray against the ellipsoid: scale it to the unit sphere.
        const o = [origin.x / 6378.137, origin.y / 6356.752, origin.z / 6378.137];
        const d = [direction.x / 6378.137, direction.y / 6356.752, direction.z / 6378.137];
        const a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = 2 * (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]), c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1;
        const disc = b * b - 4 * a * c;
        if (disc < 0) continue;
        const distance = (-b - Math.sqrt(disc)) / (2 * a);
        if (distance < 0) continue;
        hits++;
        hit.copy(origin).addScaledVector(direction, distance);
        const { face, s, t } = directionToFace(geodetic(hit.toArray()).n);
        const inside = drawn.some((p) => p.face === face && Math.abs(s - p.s) <= p.size / 2 + 1e-12 && Math.abs(t - p.t) <= p.size / 2 + 1e-12);
        expect(inside, `ray (${i}, ${j}) hits face ${face} at ${s.toFixed(6)}, ${t.toFixed(6)}`).toBe(true);
      }
      expect(hits).toBeGreaterThan(0);
    }
  });

  it('brings new children in fully morphed and the patch under the camera unmorphed', () => {
    const source = flat(13);
    let before = new Set<string>();
    let fresh = 0;
    for (let k = 0; k <= 400; k++) {
      const selection = select(over(20, 30, 40 * 0.999 ** k), source);
      const now = leaves(selection);
      for (const p of now) {
        expect(p.morph).toBeGreaterThanOrEqual(0);
        expect(p.morph).toBeLessThanOrEqual(1);
        if (p.level === 0) expect(p.morph).toBe(0);
        // A leaf whose parent was a leaf a step ago has just been split off: its parent sits just inside
        // its split distance, above 95% of it, so the child starts with its parent's shape.
        const parent = `${p.face}:${p.level - 1}:${p.x >> 1}:${p.y >> 1}`;
        if (k > 0 && before.has(parent)) { fresh++; expect(p.morph).toBe(1); }
      }
      before = new Set(now.map((p) => `${p.face}:${p.level}:${p.x}:${p.y}`));
    }
    expect(fresh).toBeGreaterThan(0);
    const low = leaves(select(over(20, 30, 2), source));
    const under = low.find(({ face, s, t, size }) => {
      const at = directionToFace(up(20, 30));
      return face === at.face && Math.abs(at.s - s) <= size / 2 && Math.abs(at.t - t) <= size / 2;
    })!;
    expect(under.level).toBe(13);
    expect(under.morph).toBe(0);
  }, 20_000); // Exercise 401 selections, allowing for slower CI runners.
});

describe('instance records', () => {
  // Preserve metre-scale terrain placement with the Earth node in heliocentric display AU.
  it.each([149_597_870.7, 190_044.152884])('keeps nearby centres within 1 mm at %f km per display AU', (kmPerAu) => {
    const { camera, frustum, position } = view(36.1, -112.1, 2, 320, -3);
    const source = flat(11);
    const selection = select(position, source, frustum);
    const earth = new Group();
    earth.position.set(0.8, -0.02, 0.6);
    earth.rotation.set(0.4, 1.1, -0.3);
    earth.scale.setScalar(1 / kmPerAu);
    earth.updateMatrixWorld();

    // Transfer the pose into the simulator while keeping the camera at unit scale.
    const solar = camera.clone();
    solar.position.applyMatrix4(earth.matrixWorld);
    solar.quaternion.premultiply(earth.quaternion);
    solar.updateMatrixWorld();
    const modelView = new Matrix4().multiplyMatrices(solar.matrixWorldInverse, earth.matrixWorld);
    const records = [new Float32Array(PATCH_CAP * RECORD)], counts = new Int32Array(1);
    const read: PatchRead = { texture: 0, layer: 0, scaleU: 0, scaleV: 0, offsetU: 0, offsetV: 0, level: 0, fade: 1 };
    pack(selection, source, modelView.elements, records, counts, read);

    let near = 0;
    for (let i = 0; i < counts[0]; i++) {
      const expected = new Vector3().fromArray(selection.leaves, i * LEAF + 5).applyMatrix4(camera.matrixWorldInverse);
      if (expected.length() > 10) continue;
      const placed = new Vector3().fromArray(records[0], i * RECORD + 4).multiplyScalar(kmPerAu);
      expect(placed.distanceTo(expected)).toBeLessThan(1e-6);
      near++;
    }
    expect(near).toBeGreaterThan(0);
  });

  it('writes each patch centre in view space as the direct double-precision product, rounded once', () => {
    const { camera, frustum } = view(36.1, -112.1, 2, 320, -3);
    const earth = new Group();
    earth.position.set(1.2e8, -9e7, 3e4);
    earth.rotation.set(0.4, 1.1, -0.3);
    earth.updateMatrixWorld();
    // The same camera, carried with the moved Earth.
    camera.matrixWorld.premultiply(earth.matrixWorld);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const selection = select(view(36.1, -112.1, 2, 320, -3).position, flat(13), frustum);
    const modelView = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, earth.matrixWorld);
    const records = [new Float32Array(PATCH_CAP * RECORD)], counts = new Int32Array(1);
    const read: PatchRead = { texture: 0, layer: 0, scaleU: 0, scaleV: 0, offsetU: 0, offsetV: 0, level: 0, fade: 1 };
    pack(selection, flat(13), modelView.elements, records, counts, read);
    expect(counts[0]).toBe(selection.count);
    let near = 0;
    for (let i = 0; i < counts[0]; i++) {
      const r = records[0].subarray(i * RECORD, (i + 1) * RECORD);
      const centre = new Vector3(...surfacePoint(faceDirection(r[3], r[0], r[1]))).applyMatrix4(modelView);
      // Rounded to single precision once, at the end: within one unit in the last place.
      centre.toArray().forEach((c, axis) => expect(Math.abs(r[4 + axis] - c)).toBeLessThanOrEqual(Math.abs(c) * 2 ** -23));
      if (centre.length() < 20) near++;
    }
    expect(near).toBeGreaterThan(0);
  });

  it('packs each patch\'s fade over the coarse texture into the record\'s last float, per patch', () => {
    const fading: HeightSource = { ...flat(13), patch(_f, _level, x, y, out) { NO_HEIGHTS.patch(0, 0, 0, 0, out); out.fade = ((x + y) % 4) / 4; } };
    const selection = select(over(36.1, -112.1, 2), fading);
    const records = [new Float32Array(PATCH_CAP * RECORD)], counts = new Int32Array(1);
    const read: PatchRead = { texture: 0, layer: 0, scaleU: 0, scaleV: 0, offsetU: 0, offsetV: 0, level: 0, fade: 1 };
    pack(selection, fading, new Matrix4().elements, records, counts, read);
    const fades = new Set<number>();
    for (let i = 0; i < counts[0]; i++) {
      const leaf = leafAt(selection, i);
      expect(records[0][i * RECORD + 15]).toBe(((leaf.x + leaf.y) % 4) / 4);
      fades.add(records[0][i * RECORD + 15]);
    }
    expect(fades.size).toBe(4);
  });
});
