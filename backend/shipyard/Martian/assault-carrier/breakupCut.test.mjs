import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BoxGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3,
} from 'three';
import { createHullCuts } from './breakupCut.mjs';

function binding(geometry, matrix = new Matrix4()) {
  const material = new MeshBasicMaterial({ side:DoubleSide });
  return { mesh:new Mesh(geometry, material), geometry, matrix };
}

function checkIndex(source, result) {
  const ids = result.userData.originalFaces;
  assert.ok(ids instanceof Uint32Array);
  assert.equal(ids.length * 3, result.index.count);
  for (const [i,f] of ids.entries()) {
    for (let k = 0; k < 3; ++k) {
      const v = source.index ? source.index.getX(3*f+k) : 3*f+k;
      assert.equal(result.index.getX(3*i+k), v);
    }
  }
}

test('indexed cuts remain selectable through the far surface until the last hit', () => {
  const { cut, reset } = createHullCuts();
  const record = binding(new BoxGeometry(2,2,2));
  const { mesh, geometry } = record;
  const part = { meshes:[record], center:[0,0,0] };
  const before = geometry.index.array.slice();
  const ray = new Raycaster(new Vector3(4,.1,.2), new Vector3(-1,0,0));
  const hit = health => cut(part, health, [1,.1,.2], [-1,0,0]);
  let disposed = 0;
  geometry.addEventListener('dispose', () => assert.fail('disposed source'));
  assert.deepEqual(hit(1), []);
  const [first] = hit(.82);
  assert.deepEqual(new Set(first.faces), new Set([0,1]));
  assert.equal(first.geometry, geometry);
  assert.equal(first.mesh, mesh);
  assert.equal(first.matrix, record.matrix);
  assert.ok(first.faces instanceof Uint32Array);
  const partial = mesh.geometry;
  const index = partial.index;
  partial.addEventListener('dispose', () => ++disposed);
  checkIndex(geometry, partial);
  assert.equal(partial.attributes.normal, geometry.attributes.normal);
  assert.equal(partial.attributes.uv, geometry.attributes.uv);
  assert.equal(partial.groups[0].materialIndex, 1);
  assert.equal(partial.groups[0].start, 0);
  assert.equal(ray.intersectObject(mesh)[0].point.x, -1);
  assert.deepEqual(hit(.82), []);

  const [second] = hit(.1);
  assert.equal(mesh.geometry, partial);
  assert.equal(partial.index, index);
  checkIndex(geometry, partial);
  assert.equal(ray.intersectObject(mesh)[0].point.x, -1);
  const [last] = hit(0);
  assert.equal(disposed, 1);
  assert.deepEqual([...first.faces,...second.faces,...last.faces].sort((a,b) => a-b),
    Array.from({length:12}, (_,i) => i));
  assert.equal(mesh.geometry.index.array.length, 0);
  assert.deepEqual(ray.intersectObject(mesh), []);
  assert.deepEqual(hit(0), []);
  checkIndex(geometry, mesh.geometry);
  mesh.geometry.addEventListener('dispose', () => ++disposed);
  reset();
  reset();
  assert.equal(disposed, 2);
  assert.equal(mesh.geometry, geometry);
  assert.deepEqual(geometry.userData, {});
  assert.deepEqual(geometry.index.array, before);
  assert.equal(ray.intersectObject(mesh)[0].point.x, 1);
});

test('hull-space ranking spans non-indexed material batches without cutting shared copies', () => {
  const { cut, reset } = createHullCuts();
  const shared = new BoxGeometry(2,2,2).toNonIndexed();
  const far = binding(shared);
  const matrix = new Matrix4().makeRotationY(Math.PI/2).scale(new Vector3(1,2,3));
  matrix.setPosition(30,0,0);
  const near = binding(shared, matrix);
  const spare = binding(shared);
  const part = { meshes:[far,near], center:[15,0,0] };
  const [removed] = cut(part, .92, [33,0,0]);
  assert.equal(removed.mesh, near.mesh);
  assert.deepEqual(new Set(removed.faces), new Set([8,9]));
  checkIndex(shared, near.mesh.geometry);
  assert.equal(far.mesh.geometry, shared);
  assert.equal(spare.mesh.geometry, shared);
  assert.equal(shared.index, null);
  assert.ok(near.mesh.geometry.boundingBox.containsPoint(new Vector3(-1,-1,-1)));
  assert.ok(Math.abs(near.mesh.geometry.boundingSphere.radius - Math.sqrt(3)) < 1e-9);
  reset();
  assert.equal(near.mesh.geometry, shared);
});

test('sparse tiles on a common mesh compact groups and restore the uncut drawing', () => {
  const { cut, setActive, reset } = createHullCuts();
  const source = new BoxGeometry();
  const canonical = source.toNonIndexed();
  canonical.setDrawRange(3, 27);
  const mesh = new Mesh(source);
  const record = { mesh, source, geometry:canonical, matrix:new Matrix4() };
  const tile = faces => ({ meshes:[{ ...record, faces:Uint32Array.from(faces) }], center:[0,0,0] });
  const a = tile([0,3,6,7,11]), b = tile([1,2,4,5,8,9,10]);
  const [first] = cut(a, 0, [0,0,0]);
  assert.equal(first.geometry, canonical);
  const partial = mesh.geometry;
  checkIndex(canonical, partial);
  assert.deepEqual([...partial.userData.originalFaces], [...b.meshes[0].faces]);
  assert.deepEqual(partial.drawRange, {start:0, count:18});
  assert.deepEqual(partial.groups.map(g => [g.start,g.count,g.materialIndex]), [
    [0,3,0], [3,3,1], [6,6,2], [12,6,4], [18,3,5],
  ]);
  assert.deepEqual(cut(a,0,[0,0,0]), []);
  setActive(false);
  assert.equal(mesh.geometry, source);
  const [second] = cut(b, .6, [.5,0,0]);
  assert.equal(mesh.geometry, source);
  setActive(true);
  assert.equal(mesh.geometry, partial);
  checkIndex(canonical, partial);
  const [third] = cut(b, 0, [0,0,0]);
  assert.deepEqual(new Set([...second.faces,...third.faces]), new Set(b.meshes[0].faces));
  assert.equal(mesh.geometry.index.count, 0);
  assert.equal(mesh.geometry.groups.length, 0);
  reset();
  assert.equal(mesh.geometry, source);
  assert.equal(canonical.index, null);
  assert.deepEqual(canonical.drawRange, {start:3, count:27});
  assert.deepEqual(cut(a,0,[0,0,0])[0].faces, first.faces);
  reset();
});

test('one-sided plates keep a visible target and emit removed faces in source order', () => {
  const { cut, reset } = createHullCuts();
  const geometry = new BoxGeometry(2,2,2);
  const mesh = new Mesh(geometry, new MeshBasicMaterial());
  const part = { center:[0,0,0], meshes:[{mesh, geometry, matrix:new Matrix4()}] };
  const ray = new Raycaster(new Vector3(4,.1,.2), new Vector3(-1,0,0));
  for (const hp of [.6,.2,.01,0]) {
    const [removed] = cut(part, hp, [1,.1,.2], [-1,0,0]);
    assert.ok(removed.faces.length > 0);
    assert.deepEqual(removed.faces, removed.faces.slice().sort());
    const visible = ray.intersectObject(mesh);
    assert.equal(visible.length, hp ? 1 : 0);
    if (hp) assert.equal(visible[0].point.x, 1);
  }
  reset();
});

test('one blast spanning neighboring plates uploads one index per affected mesh', () => {
  const { batch, cut, reset } = createHullCuts();
  const record = binding(new BoxGeometry());
  const {mesh, geometry} = record;
  const tile = faces => ({
    center:[0,0,0], meshes:[{...record, faces:Uint32Array.from(faces)}],
  });
  const a = tile([0,1,2]), b = tile([4,5,6]);
  const hit = part => cut(part,0,[1,0,0]);
  batch(() => {
    assert.deepEqual([...hit(a)[0].faces], [0,1,2]);
    assert.deepEqual(hit(a), []);
    batch(() => hit(b));
    assert.equal(mesh.geometry, geometry);
  });
  assert.equal(mesh.geometry.index.version, 1);
  assert.deepEqual([...mesh.geometry.userData.originalFaces], [3,7,8,9,10,11]);
  checkIndex(geometry, mesh.geometry);
  // A failed FX callback must not strand the display in deferred mode.
  assert.throws(() => batch(() => {
    hit(tile([7]));
    throw new Error('interrupted');
  }), /interrupted/);
  assert.equal(mesh.geometry.index.version, 2);
  hit(tile([8]));
  assert.equal(mesh.geometry.index.version, 3);
  reset();
  assert.equal(mesh.geometry, geometry);
});

test('a damaged mount loses its overhang while the bearing and contact rim stay attached', () => {
  const { cut, reset } = createHullCuts();
  const box = (y,z) => binding(new BoxGeometry(2,2,2).toNonIndexed().translate(0,y,z));
  const foot = box(0,0), side = box(5,0), reach = box(5,20);
  const gun = { kind:'railgun', center:[0,5,0], meshes:[foot,side,reach] };
  cut(gun, .6, [1,5,0], [-1,0,0]);
  assert.equal(reach.mesh.geometry.index.count, 0);
  assert.equal(foot.mesh.geometry, foot.geometry);
  const ray = new Raycaster(new Vector3(4,5,0), new Vector3(-1,0,0));
  assert.ok(ray.intersectObject(side.mesh).length);
  assert.ok(side.mesh.geometry.index.count > 3);
  cut(gun, 0, [1,5,0]);
  for (const {mesh} of gun.meshes) assert.equal(mesh.geometry.index.count, 0);
  reset();
});
