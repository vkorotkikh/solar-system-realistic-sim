import { describe, expect, it } from 'vitest';
import { Group, Matrix4, Mesh, PerspectiveCamera, Raycaster, Texture, Vector3 } from 'three';
import { NO_HEIGHTS, type HeightSource } from './terrain/heightSource';
import { LEAF, PATCH_CAP } from './terrain/patches';
import { surfacePoint } from './terrain/shape';
import { PATCH_GROUND_INDICES, PlanetQuadtree } from './quadtreeLOD';

const R = 6371;
const camera = (x: number, y: number, z: number) => {
  const c = new PerspectiveCamera(45, 1, 1, 1e8);
  c.position.set(x, y, z);
  c.lookAt(0, 0, 0);
  return c;
};

/** The selection's leaves, drawn and culled, cover each face once; every drawn patch is in the one instanced draw. */
function audit(tree: PlanetQuadtree) {
  const { selection } = tree;
  selection.area.forEach((area) => expect(Math.abs(area - 1)).toBeLessThan(1e-12));
  expect(selection.count).toBeLessThanOrEqual(PATCH_CAP);
  const draws = tree.group.children.filter((child) => child !== tree.clouds?.mesh);
  expect(draws).toHaveLength(1); // no height textures: one draw
  expect((draws[0] as unknown as { geometry: { instanceCount: number } }).geometry.instanceCount).toBe(selection.count);
  return selection.count + selection.culled;
}

// Compare against the six host quadtree matrices independently of the generated face layout.
it('preserves all six faces and their orientation', () => {
  const before = [
    new Matrix4().makeTranslation(0, 0, 0.5),
    new Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -0.5),
    new Matrix4().makeRotationY(Math.PI / 2).setPosition(0.5, 0, 0),
    new Matrix4().makeRotationY(-Math.PI / 2).setPosition(-0.5, 0, 0),
    new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.5, 0),
    new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -0.5, 0),
  ];
  // Close enough to split every face once or more: level 1 and deeper patches show each face's u and v.
  const tree = new PlanetQuadtree('earth', R, camera(0, 0, 3 * R));
  tree.update();
  const { leaves } = tree.selection;
  let checked = 0;
  for (let i = 0; i < tree.selection.count; i++) {
    const l = i * LEAF, face = leaves[l], size = 2 ** -leaves[l + 3];
    const s = (leaves[l + 1] + 0.5) * size - 0.5, t = (leaves[l + 2] + 0.5) * size - 0.5;
    const expected = surfacePoint(new Vector3(s, t, 0).applyMatrix4(before[face]).normalize().toArray());
    expected.forEach((c, axis) => expect(Math.abs(leaves[l + 5 + axis] - c)).toBeLessThan(1e-9));
    if (leaves[l + 3] > 0) checked++;
  }
  expect(checked).toBeGreaterThan(8);
  tree.dispose();
});

describe('earth quadtree regressions', () => {
  it('binds colour by the draw face and clears it for an unavailable or mixed-face draw', () => {
    const tree = new PlanetQuadtree('earth', R, camera(0, 0, 3 * R));
    const colour = new Texture();
    tree.setHeightSource({ ...NO_HEIGHTS, textures: [new Texture(), new Texture(), new Texture()], drawFaces: [4, 5] });
    tree.setColourSource({ manifest: { size: 16384, border: 4 }, texture: (face) => face === 4 ? colour : undefined });
    const draws = tree.group.children;
    for (const [index, ready] of [[0, 1], [1, 0], [0, 1], [2, 0]]) {
      (draws[index].onBeforeRender as () => void)();
      expect(tree.material.uniforms.uColourReady.value).toBe(ready);
      expect(tree.material.uniforms.uColourMap.value).toBe(ready ? colour : null);
    }
    expect(tree.material.uniforms.uColourMapTransform.value.toArray()).toEqual([16376 / 16384, 4 / 16384]);
    tree.dispose();
  });
  it('returns to the six root patches after near and far views, with one count for one view', () => {
    const view = camera(0, 0, 10 * R);
    const tree = new PlanetQuadtree('earth', R, view);
    tree.update();
    expect(audit(tree)).toBe(6);
    expect(tree.selection.deepest).toBe(0);
    let nearCount = 0;
    for (let cycle = 0; cycle < 12; cycle++) {
      view.position.set(0, 0, 1.08 * R);
      tree.update();
      const count = audit(tree);
      expect(count).toBeGreaterThan(6);
      if (cycle === 0) nearCount = count;
      expect(count).toBe(nearCount);
      view.position.set(0, 0, 10 * R);
      tree.update();
      expect(audit(tree)).toBe(6);
    }
    tree.dispose();
  });

  it('measures detail in the current planet frame, including parented cameras and moved planets', () => {
    const view = new PerspectiveCamera(45, 1, 1, 1e8);
    const cameraParent = new Group();
    cameraParent.position.set(11 * R, -7 * R, 4 * R);
    cameraParent.add(view);
    const planetParent = new Group();
    const tree = new PlanetQuadtree('earth', R, view);
    planetParent.add(tree.group);
    planetParent.position.set(11 * R, -7 * R, 4 * R);
    planetParent.rotation.y = Math.PI / 2;
    view.position.set(1.08 * R, 0, 0);
    view.lookAt(planetParent.position);
    tree.update();
    expect(audit(tree)).toBeGreaterThan(6);
    planetParent.position.x += 100 * R;
    view.lookAt(planetParent.position);
    tree.update();
    expect(audit(tree)).toBe(6);
    tree.dispose();
  });

  it('picks the ellipsoid nonrecursively, near and far', () => {
    const parent = new Group();
    parent.position.set(3 * R, -2 * R, R);
    parent.rotation.set(0.7, -0.5, 0.3);
    const view = new PerspectiveCamera();
    const tree = new PlanetQuadtree('earth', R, view);
    parent.add(tree.group);
    parent.updateMatrixWorld();
    // The world's -Z, as seen from inside the planet: where a ray down -Z meets the ellipsoid.
    const toward = new Vector3(0, 0, 1).transformDirection(new Matrix4().copy(tree.group.matrixWorld).invert());
    const radius = 1 / Math.hypot(toward.x / 6378.137, toward.y / 6356.752, toward.z / 6378.137);
    expect(Math.abs(radius - R)).toBeGreaterThan(1); // the test would not see a sphere otherwise
    for (const distance of [1.08, 20]) {
      view.position.copy(parent.position).add(new Vector3(0, 0, R * distance));
      tree.update();
      const ray = new Raycaster(view.position, new Vector3(0, 0, -1));
      const hits = ray.intersectObjects([tree.group], false);
      expect(hits).toHaveLength(1);
      expect(hits[0].object.userData.bodyId).toBe('earth');
      expect(hits[0].distance).toBeCloseTo(R * distance - radius, 6);
      expect(tree.group.children.every((mesh) => mesh.userData.bodyId === 'earth')).toBe(true);
      expect(ray.intersectObjects([tree.group], true)).toHaveLength(1); // the drawn patches answer no picks
      ray.far = R * distance - radius - 1;
      expect(ray.intersectObject(tree.group, false)).toHaveLength(0);
      ray.far = Infinity;
      ray.ray.origin.x += R * 1.1;
      expect(ray.intersectObject(tree.group, false)).toHaveLength(0);
    }
    parent.visible = false;
    const ray = new Raycaster(parent.position.clone().add(new Vector3(0, 0, 2 * R)), new Vector3(0, 0, -1));
    expect(ray.intersectObject(tree.group, false)).toHaveLength(0);
    tree.dispose();
  });
});

describe('Solar System integration', () => {
  it('keeps km selection and camera position through AU scale changes, projecting each centre only once', () => {
    const camera = new PerspectiveCamera(45, 1, 1e-10, 1e4);
    const parent = new Group();
    parent.position.set(-0.32, 0.01, 0.91);
    parent.rotation.set(0.31, 0.24, 0.19);
    const tree = new PlanetQuadtree('earth', 0.01, camera);
    parent.add(tree.group);
    let count = 0;
    for (const radius of [0.01, R / 149597870.7, 0.01]) {
      tree.setRadius(radius);
      expect(tree.baseRadius).toBe(radius);
      const p = new Vector3(0, 0, 6378.137 + 50);
      camera.position.copy(tree.group.localToWorld(p.clone()));
      camera.lookAt(parent.position);
      tree.update();
      expect(tree.cameraLocalPosition.distanceTo(p)).toBeLessThan(1e-6);
      expect(tree.material.uniforms.uCameraPositionLocal.value.equals(tree.cameraLocalPosition)).toBe(true);
      const { selection } = tree;
      expect(selection.count).toBeGreaterThan(0);
      expect(selection.deepest).toBe(NO_HEIGHTS.maxLevel);
      count ||= selection.count;
      expect(selection.count).toBe(count);
      const packed = (tree.group.children[0] as Mesh).geometry.getAttribute('aCentre');
      for (let i = 0; i < selection.count; i++) {
        const point = new Vector3().fromArray(selection.leaves, i * LEAF + 5);
        point.applyMatrix4(tree.group.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        const centre = new Vector3(packed.getX(i), packed.getY(i), packed.getZ(i));
        expect(centre.distanceTo(point) / point.length()).toBeLessThan(1e-6);
      }
    }
    for (const invalid of [NaN, -0.01, 0, Infinity]) expect(() => tree.setRadius(invalid)).toThrow(RangeError);
    tree.dispose();
  });

  it('rejects stale packed views and exposes a single pick even with clouds and skirts', () => {
    const view = new PerspectiveCamera(45, 1, 1e-9, 10);
    view.position.z = 0.03;
    const tree = new PlanetQuadtree('earth', 0.01, view);
    tree.setSurfaceMaps({ clouds: new Texture() });
    expect(tree.matchesView()).toBe(false);
    tree.update();
    expect(tree.matchesView()).toBe(true);
    const hits = new Raycaster(view.position, new Vector3(0, 0, -1)).intersectObject(tree.group, true);
    expect(hits).toHaveLength(1);
    expect(hits[0].distance).toBeCloseTo(0.03 - 6378.137 * 0.01 / R, 12);
    const geometry = (tree.group.children[0] as Mesh).geometry;
    const skirt = geometry.getAttribute('aSkirt'), indices = geometry.getIndex()!;
    expect(PATCH_GROUND_INDICES).toBe(64 * 64 * 6);
    expect(indices.count).toBeGreaterThan(PATCH_GROUND_INDICES);
    expect(Array.from(indices.array.slice(0, PATCH_GROUND_INDICES)).every(i => !skirt.getX(i))).toBe(true);
    expect(skirt.getX(indices.getX(PATCH_GROUND_INDICES + 1))).toBe(1);
    for (const change of [
      () => { view.position.x += 1e-7; },
      () => { tree.group.rotation.z += 0.1; },
      () => { view.fov += 1; view.updateProjectionMatrix(); },
      () => tree.setRadius(0.009),
      () => tree.bindHeightMaps({ heights: new Texture(), inland: new Texture() }),
      () => tree.setHeightSource(NO_HEIGHTS),
    ]) {
      change();
      expect(tree.matchesView()).toBe(false);
      tree.update();
      expect(tree.matchesView()).toBe(true);
    }
    tree.dispose();
    expect(tree.matchesView()).toBe(false);
  });

  it('falls back to proxy culling and clears static samplers together when the reference pair detaches', () => {
    const tree = new PlanetQuadtree('earth', R, camera(0, 0, 1.08 * R));
    let proxyCalls = 0, solidCalls = 0;
    const source: HeightSource = {
      ...NO_HEIGHTS,
      bounds(_f, _l, _x, _y, out) { proxyCalls++; out[0] = 0; out[1] = 0; },
      solidBounds(_f, _l, _x, _y, out) { solidCalls++; out[0] = 4; out[1] = 4.1; },
    };
    tree.setHeightSource(source);
    const heights = new Texture(), inland = new Texture();
    tree.bindHeightMaps({ heights, inland });
    expect(tree.heightSource).toBe(source);
    expect(tree.material.defines.PLANET_EARTH_HEIGHTS).toBe(1);
    tree.update();
    expect(solidCalls).toBeGreaterThan(6);
    expect(proxyCalls).toBe(0);
    const replacement = new Texture();
    tree.bindHeightMaps({ heights, inland: replacement });
    expect(tree.material.uniforms.uInlandWater.value).toBe(replacement);
    tree.bindHeightMaps();
    solidCalls = 0;
    tree.update();
    expect(tree.material.defines.PLANET_EARTH_HEIGHTS).toBeUndefined();
    expect(tree.material.uniforms.uEarthHeights.value).toBeNull();
    expect(tree.material.uniforms.uInlandWater.value).toBeNull();
    expect(solidCalls).toBe(0);
    expect(proxyCalls).toBeGreaterThan(6);
    tree.dispose();
  });

  it('binds fine and coarse mip endpoints per draw and releases only the borrowed references on fallback', () => {
    const tree = new PlanetQuadtree('earth', R, camera(0, 0, 3 * R));
    const base = new Texture(), fine = new Texture();
    let disposed = false;
    for (const texture of [base, fine]) texture.addEventListener('dispose', () => { disposed = true; });
    tree.setHeightSource({
      ...NO_HEIGHTS, textures: [base, fine], coarse: [undefined, base],
      levels: index => index === 0 ? [2, 14] : [0, 0],
      coarseLevels: index => index === 0 ? [0, 0] : [2, 14],
    });
    const { uniforms, defines } = tree.material;
    expect(defines.TERRAIN_HEIGHTS).toBe(1);
    expect(defines.TERRAIN_COARSE).toBe(1);
    for (const index of [1, 0, 1]) {
      tree.material.uniformsNeedUpdate = false;
      (tree.group.children[index].onBeforeRender as () => void)();
      expect(tree.material.uniformsNeedUpdate).toBe(true);
      expect(uniforms.uHeights.value).toBe(index ? fine : base);
      expect(uniforms.uCoarseHeights.value).toBe(base);
      expect(uniforms.uUseCoarse.value).toBe(index);
      expect(uniforms.uSeaLevels.value.toArray()).toEqual(index ? [0, 0] : [2, 14]);
      expect(uniforms.uCoarseLevels.value.toArray()).toEqual(index ? [2, 14] : [0, 0]);
    }
    tree.setHeightSource(NO_HEIGHTS);
    expect(tree.group.children).toHaveLength(1);
    expect(defines.TERRAIN_HEIGHTS).toBeUndefined();
    expect(defines.TERRAIN_COARSE).toBeUndefined();
    expect(uniforms.uHeights.value).toBeNull();
    expect(uniforms.uCoarseHeights.value).toBeNull();
    tree.dispose();
    expect(disposed).toBe(false);
  });
});
