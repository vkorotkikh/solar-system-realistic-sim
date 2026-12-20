import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { makeHull } from '../model.mjs';
import { damageModel, hullContact } from './damage.mjs';

function ship() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hull = makeHull(JSON.parse(html.match(/window\.shipData=(.*?);<\/script>/)[1]));
  hull.rotation.x = 0;
  return hull;
}

const forward = new T.Vector3(0, 0, 1);
const flatPlate = () => new T.Mesh(new T.PlaneGeometry(100, 100), new T.MeshStandardMaterial());
const sample = (plate, x, y) => new T.Raycaster(
  new T.Vector3(x, y, 30), forward.clone().negate()
).intersectObject(plate)[0].point.z;

test('an interior hit on two large triangles changes shape, shading and ray intersections locally', () => {
  const plate = flatPlate();
  const damage = damageModel(plate);
  const point = new T.Vector3(12, 10, 0);
  const deep = damage.strike(point, forward, 'kinetic');
  assert.equal(deep.parts, 1);
  assert.ok(deep.depth > 3);
  assert.ok(sample(plate, 12, 10) < -3);
  assert.equal(sample(plate, 17, 10), 0);
  const hot = plate.geometry.attributes.color.array;
  assert.ok(hot.some(v => v > 1));
  damage.step(3);
  assert.ok(hot.every(v => v <= 1));
  assert.ok(hot.some(v => v < .1));
  assert.ok(sample(plate, 12, 10) < -3);
  damage.reset();
  assert.equal(sample(plate, 12, 10), 0);

  const wide = damage.strike(point, forward, 'blast');
  assert.ok(wide.depth < deep.depth);
  assert.ok(sample(plate, 17, 10) < -1);
  assert.equal(sample(plate, 30, 10), 0);
  for (const key of ['position', 'color', 'normal', 'uv']) {
    assert.ok(plate.geometry.attributes[key].array.every(Number.isFinite));
  }
});

test('overlapping cooling times do not bake a hot rim into an earlier dent', () => {
  const plate = flatPlate();
  const damage = damageModel(plate);
  damage.strike(new T.Vector3(-10, 0, 0), forward, 'kinetic');
  damage.step(.3);
  damage.strike(new T.Vector3(10, 0, 0), forward, 'kinetic');
  damage.step(2);
  assert.ok(plate.geometry.attributes.color.array.every(v => v <= 1));
  assert.ok(sample(plate, -10, 0) < -3);
  assert.ok(sample(plate, 10, 0) < -3);
});

test('starboard hits deform the live hull without mutating shared port geometry or materials', () => {
  const hull = ship();
  hull.updateMatrixWorld();
  const damage = damageModel(hull);
  const normal = new T.Vector3(1, 0, 0);
  const plate = hull.getObjectByName('channels-1');
  const port = hull.getObjectByName('channels-2');
  const { geometry, material } = plate;
  assert.equal(geometry, port.geometry);
  assert.equal(material, port.material);
  const initial = geometry.attributes.position.array.slice();
  assert.deepEqual(damage.strike(new T.Vector3(210, 0, 315), normal, 'blast'), { parts: 0, depth: 0 });
  for (const [y, z, kind] of [[4, 318, 'kinetic'], [-7, 336, 'blast']]) {
    const ray = new T.Raycaster(new T.Vector3(120, y, z), normal.clone().negate());
    const hit = () => ray.intersectObject(hull)[0];
    const start = hit();
    assert.equal(start.object, plate);
    const { parts, depth } = damage.strike(start.point, normal, kind);
    assert.ok(parts >= 2);
    assert.ok(Math.abs(start.point.x - hit().point.x - depth) < .01);
    assert.ok(plate.material.vertexColors);
    assert.notEqual(plate.geometry, geometry);
    assert.notEqual(plate.material, material);
    assert.equal(port.geometry, geometry);
    assert.equal(port.material, material);
    assert.deepEqual(geometry.attributes.position.array, initial);
  }
  let disposals = 0;
  plate.geometry.addEventListener('dispose', () => disposals++);
  plate.material.addEventListener('dispose', () => disposals++);
  damage.reset();
  damage.reset();
  assert.equal(disposals, 2);
  assert.equal(plate.geometry, geometry);
  assert.equal(plate.material, material);
});

test('a long sweep of new impact locations cannot grow a plate past its subdivision budget', () => {
  const plate = flatPlate();
  const originalCount = plate.geometry.attributes.position.count;
  const damage = damageModel(plate);
  for (let x = -42; x <= 42; x += 14) {
    for (let y = -42; y <= 42; y += 14) {
      damage.strike(new T.Vector3(x, y, 0), forward, 'kinetic');
      damage.step(2);
    }
  }
  assert.equal(plate.geometry.attributes.position.count, originalCount + 32000);
  assert.ok(sample(plate, -42, -42) < -3);
  damage.reset();
  assert.equal(plate.geometry.attributes.position.count, originalCount);
});

test('picking follows the moving hull and preserves rigged parts and occlusion', () => {
  const hull = new T.Group(), plate = flatPlate(), battery = new T.Group();
  battery.userData.key = 'battery';
  battery.position.z = 2;
  const cover = flatPlate();
  battery.add(cover);
  hull.add(plate, battery);
  hull.rotation.y = Math.PI / 2;
  hull.position.set(45, 3, -7);
  const ray = new T.Raycaster(new T.Vector3(99, 7, -10), new T.Vector3(-1, 0, 0));
  assert.equal(hullContact(hull, ray), null);
  battery.visible = false;
  const {point, normal} = hullContact(hull, ray);
  assert.ok(point.distanceTo(new T.Vector3(3, 4, 0)) < 1e-6);
  assert.ok(normal.distanceTo(forward) < 1e-6);
  battery.visible = true;
  const before = cover.geometry;
  assert.equal(damageModel(hull).strike(point, normal, 'blast').parts, 1);
  assert.equal(cover.geometry, before);
  battery.visible = false;
  assert.ok(hullContact(hull, ray).point.z < -1);
});

function trace(hull, origin, direction) {
  const ray = new T.Raycaster(origin, direction);
  return () => hullContact(hull, ray);
}

for (const [kind, y, z, stages] of [
  ['kinetic', 4, 318, ['buckled', 'cracked', 'breached']],
  ['blast', -7, 336, ['cracked', 'breached']],
]) {
  test(kind + ' opens a local hole through both belt layers, then leaves it open', () => {
    const hull = ship();
    const damage = damageModel(hull);
    const aim = trace(hull, new T.Vector3(120, y, z), new T.Vector3(-1, 0, 0));
    const first = aim();
    const skin = hull.getObjectByName('channels-1'), backing = hull.getObjectByName('tower-1');
    const original = skin.geometry, initialChildren = hull.children.length;
    let result;
    for (const [i, stage] of stages.entries()) {
      const {point, normal} = aim();
      result = damage.strike(point, normal, kind);
      assert.equal(result.stage, stage);
      assert.equal(result.hits, i + 1);
      assert.ok(result.point.distanceTo(first.point) < 1e-6);
      assert.ok(result.normal.distanceTo(first.normal) < 1e-6);
      assert.equal(result.removed > 0, stage === 'breached');
      assert.ok(result.parts >= 2);
      damage.step(3);
    }
    assert.ok(result.color.isColor);
    assert.ok(result.diameter > (kind === 'blast' ? 10 : 4));
    const ray = new T.Raycaster(new T.Vector3(120, y, z), new T.Vector3(-1, 0, 0), 0, 95);
    // The hole must change intersections with the plates themselves.
    assert.equal(ray.intersectObjects([skin, backing], false).length, 0);
    const contact = aim();
    assert.ok(contact.point.x < first.point.x - 4);
    assert.equal(contact.label, 'Open breach');
    const lining = hull.getObjectByName('Open breach');
    for (const attribute of Object.values(lining.geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite));
    }
    let disposals = 0;
    lining.geometry.addEventListener('dispose', () => disposals++);
    lining.material.addEventListener('dispose', () => disposals++);
    const breached = skin.geometry;
    for (let hit = 0; hit < 100; hit++) {
      const repeat = damage.strike(contact.point, contact.normal, kind);
      assert.equal(repeat.stage, 'open');
      assert.equal(repeat.hits, stages.length + hit + 1);
      assert.equal(repeat.removed, 0);
      assert.equal(repeat.depth, 0);
      assert.equal(repeat.diameter, result.diameter);
      assert.equal(skin.geometry, breached);
    }
    damage.reset();
    assert.equal(disposals, 2);
    assert.equal(skin.geometry, original);
    assert.equal(hull.children.length, initialChildren);
    assert.ok(aim().point.distanceTo(first.point) < 1e-6);
    assert.equal(damage.strike(first.point, first.normal, kind).stage, stages[0]);
  });
}

test('taps on a moving plate remember damage locally, including mixed impacts', () => {
  const hull = new T.Group(), plate = flatPlate();
  hull.add(plate);
  const damage = damageModel(hull);
  const mark = new T.Vector3(8, 11, 0);
  const first = damage.strike(mark, forward, 'kinetic');
  assert.equal(first.stage, 'buckled');
  assert.equal(damage.strike(new T.Vector3(-8, -11, 0), forward, 'kinetic').hits, 1);
  hull.rotation.y = Math.PI / 2;
  hull.position.set(-5, 7, 4);
  const aim = trace(hull, new T.Vector3(50, 18, -4), new T.Vector3(-1, 0, 0));
  const tapped = aim();
  const mixed = damage.strike(tapped.point, tapped.normal, 'blast');
  assert.equal(mixed.stage, 'breached');
  assert.equal(mixed.hits, 2);
  assert.equal(aim().label, 'Open breach');
  assert.equal(damage.strike(mark, forward, 'kinetic').stage, 'open');
  damage.reset();
  assert.equal(hull.children.length, 1);
  assert.ok(aim().point.distanceTo(mark) < 1e-6);
});

test('sequential breaches cut the runners at both presets within the same mesh budget', () => {
  const hull = ship(), damage = damageModel(hull);
  const runners = hull.getObjectByName('stringers-1');
  const start = runners.geometry.attributes.position.count;
  hull.updateMatrixWorld();
  for (const [kind, y, z, runnerY, runnerZ] of [
    ['kinetic', 4, 318, 4, 318.5], ['blast', -7, 336, -9.5, 336],
  ]) {
    const inward = new T.Vector3(-1, 0, 0);
    const runner = new T.Raycaster(new T.Vector3(120, runnerY, runnerZ), inward);
    assert.ok(runner.intersectObject(runners).length > 0);
    const aim = trace(hull, new T.Vector3(120, y, z), inward);
    for (let i = 0; i < (kind === 'kinetic' ? 3 : 2); i++) {
      const {point, normal} = aim();
      damage.strike(point, normal, kind);
    }
    assert.equal(runner.intersectObject(runners).length, 0);
  }
  assert.ok(runners.geometry.attributes.position.count <= start + 32000);
});

test('a tapped avionics cover can break on the first hit', () => {
  const hull = ship(), damage = damageModel(hull);
  const aim = trace(hull, new T.Vector3(300, 0, 475), new T.Vector3(-1, 0, 0));
  const {key, point, normal} = aim();
  assert.equal(key, 'fore-covers');
  const result = damage.strike(point, normal, 'kinetic', key);
  assert.equal(result.stage, 'breached');
  assert.ok(result.removed > 0);
  assert.equal(aim().label, 'Open breach');
});
