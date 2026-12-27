import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { rangeEffects } from './effects.mjs';
const pt = new T.Vector3(-9, 8, 7);
const dir = new T.Vector3(0.4, -0.3, -1.9);

function setup() {
  const scene = new T.Scene();
  const fx = rangeEffects(scene);
  const light = scene.children.find((x) => x.isPointLight);
  const meshes = scene.children.filter((x) => x.geometry);
  const lines = meshes.find((x) => x.isLineSegments);
  const plates = meshes.filter((x) => x.name === 'Detached armour');
  return { scene, fx, light, meshes, lines, plates };
}

test('synchronous flash, direction in world-space, copies inputs and clears', () => {
  const { fx, light, meshes, lines } = setup();
  const start = pt.clone(),
    axis = dir.clone();
  fx.flash(start, axis);
  assert.equal(light.intensity > 0, true);
  assert.deepEqual(start, pt);
  assert.deepEqual(axis, dir);
  start.set(1, 2, 3);
  axis.set(4, 5, 6);
  fx.step(0.08);
  assert.equal(
    light.position.distanceTo(pt.clone().addScaledVector(dir.clone().normalize(), 1.8)) < 1e-6,
    true,
  );
  const attrib = lines.geometry.attributes.position;
  const norm = dir.clone().normalize();
  for (let i = 0; i < lines.geometry.drawRange.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(attrib, i).sub(pt);
    if (v.length() > 1e-5) assert.ok(v.normalize().dot(norm) > 0.95);
  }
  const paused = attrib.array.slice();
  fx.step(0);
  assert.deepEqual(attrib.array, paused);
  fx.step(0.3);
  assert.equal(light.intensity, 0);
  assert.ok(meshes.every((x) => !x.visible));
});

test('blast expands more widely, both impact types leave transient spall', () => {
  const { fx, light, meshes, lines, plates } = setup();
  let n = 0;
  for (const kind of ['kinetic', 'blast']) {
    fx.hit(pt, dir, kind);
    fx.step(0.09);
    assert.ok(meshes.every(x => x.visible === !plates.includes(x)));
    assert.ok(meshes.filter(x => x.material.transparent).every(x => x.material.blending === T.AdditiveBlending));
    assert.ok(lines.geometry.drawRange.count > n);
    n = lines.geometry.drawRange.count;
    fx.step(1.2);
    assert.equal(light.intensity, 0);
    assert.equal(lines.visible, false);
    assert.ok(meshes.some((x) => x.visible && x.isInstancedMesh));
    fx.step(1);
    assert.ok(meshes.every((x) => !x.visible));
  }
});

test('only a new breach releases armour, and a pass through an open hole has no flash', () => {
  const { fx, light, meshes, plates } = setup();
  for (const stage of ['buckled', 'cracked', 'open']) {
    fx.hit(pt, dir, 'kinetic', {stage});
    assert.ok(plates.every(m => !m.visible && !m.count));
    if (stage === 'open') {
      assert.ok(meshes.every(m => !m.visible));
      assert.equal(light.intensity, 0);
    } else assert.ok(light.intensity > 0);
    fx.reset();
  }
});

function pose(mesh) {
  const m = new T.Matrix4();
  const position = new T.Vector3(), scale = new T.Vector3(), rotation = new T.Quaternion();
  mesh.getMatrixAt(0, m);
  m.decompose(position, rotation, scale);
  return { m, position, scale, rotation };
}

for (const [kind, diameter] of [['kinetic', 5.6], ['blast', 13]]) {
  test(kind + ' releases thick painted fragments with independent spin and constant world velocity', () => {
    const { fx, plates } = setup();
    const axis = dir.clone().normalize();
    const drift = axis.clone().multiplyScalar(-12);
    const paint = new T.Color(0xadb39e);
    const input = {stage: 'breached', diameter, color: paint.clone()};
    const velocity = drift.clone();
    fx.hit(pt, dir, kind, input, velocity);
    velocity.set(0, 0, 0);
    input.color.set(0);
    assert.ok(plates.length > 1 && plates.every(m => m.visible && m.count === 1));
    const start = plates.map(pose);
    let extent = 0;
    plates.forEach((mesh, i) => {
      const vertices = mesh.geometry.attributes.position;
      assert.ok(mesh.geometry.boundingBox.getSize(new T.Vector3()).z > .05);
      for (let j = 0; j < vertices.count; j++) {
        const v = new T.Vector3().fromBufferAttribute(vertices, j).applyMatrix4(start[i].m).sub(pt);
        extent = Math.max(extent, v.projectOnPlane(axis).length());
      }
    });
    assert.ok(extent >= diameter * .48 && extent <= diameter * .54);

    fx.step(1);
    const mid = plates.map(pose);
    fx.step(0);
    assert.deepEqual(plates.map(pose), mid);
    fx.step(1);
    plates.forEach((mesh, i) => {
      const end = pose(mesh);
      const v = mid[i].position.clone().sub(start[i].position);
      assert.ok(end.position.clone().sub(mid[i].position).distanceTo(v) < 1e-5);
      assert.ok(v.dot(axis) < 0 && v.sub(drift).dot(axis) > 0);
      assert.ok(mid[i].rotation.angleTo(start[i].rotation) > .1);
      assert.ok(start[i].scale.distanceTo(end.scale) < 1e-5);
      const cooled = new T.Color();
      mesh.getColorAt(0, cooled);
      assert.equal(cooled.getHex(), paint.getHex());
    });
    fx.step(3);
    assert.ok(plates.every(m => m.visible));
    fx.step(3);
    assert.ok(plates.every(m => !m.visible && !m.count));
  });
}

test('fixed buffers and reset after 2000 consecutive bursts', () => {
  const { scene, fx, light, meshes, lines, plates } = setup();
  const meshesInitial = scene.children.slice();
  const geometries = meshes.map((m) => m.geometry);
  for (let i = 0; i < 2000; i++) {
    if (i % 5 === 0) fx.flash(pt, dir);
    else if (i % 11 === 0) fx.hit(pt, dir, 'kinetic');
    else fx.hit(pt, dir, 'blast', {stage: 'breached', diameter: 13, color: new T.Color(0x75787e)});
    fx.step(0.01);
    assert.equal(lines.geometry.drawRange.count <= lines.geometry.attributes.position.count, true);
    for (const mesh of meshes) {
      if (mesh.isInstancedMesh) {
        assert.ok(mesh.count <= mesh.instanceMatrix.count);
        if (mesh.instanceColor) assert.ok(mesh.count <= mesh.instanceColor.count);
      }
      if (mesh.geometry.isInstancedBufferGeometry)
        assert.ok(mesh.geometry.instanceCount <= mesh.geometry.attributes.centre.count);
    }
  }
  for (const mesh of meshes) {
    for (const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  assert.ok(plates.every(m => m.count === m.instanceMatrix.count));
  assert.deepEqual(scene.children, meshesInitial);
  assert.deepEqual(
    meshes.map((m) => m.geometry),
    geometries,
  );
  fx.reset();
  assert.equal(light.intensity, 0);
  assert.ok(meshes.every((m) => !m.visible));
  assert.ok(plates.every(m => !m.count));
});
