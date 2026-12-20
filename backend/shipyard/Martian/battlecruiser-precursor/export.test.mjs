import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { Box3, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeAscraeus, makePavonis } from './model.mjs';

const pavonis = makePavonis();
const ascraeus = makeAscraeus();
const common = [
  'Armored keel', 'Forward shoulders', 'Port pod', 'Starboard pod',
  'Drive 1', 'Drive 2', 'Drive 3', 'Drive 4',
];
const bounds = node => new Box3().setFromObject(node, true);

function fromAbove(ship, x, z) {
  const ray = new Raycaster(new Vector3(x, 120, z), new Vector3(0, -1, 0));
  return ray.intersectObject(ship)[0];
}

// Changes inside an assembly (e.g. a new stencil or a sealed bore) can
// leave its bounds unchanged. Each finish is batched into one local mesh.
function checkGeometry(source, exported) {
  assert.ok(source.children.length > 0, source.name);
  assert.equal(exported.children.length, source.children.length, source.name);
  for (const mesh of source.children) {
    const label = mesh.name + ' differs from its GLB. Run node build.mjs.';
    const copy = exported.children.find(child => child.material.name === mesh.material.name);
    assert.ok(copy?.isMesh, label);
    const expected = mesh.geometry.attributes.position.array;
    const actual = copy.geometry.attributes.position.array;
    assert.equal(actual.length, expected.length, label);
    assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) < 1e-4), label);
  }
}

for (const [name, ship, assemblies] of [
  ['Pavonis', pavonis, ['Forecastle', 'Port rail', 'Starboard rail']],
  ['Ascraeus', ascraeus, [
    'Upper bow', 'Lower bow', 'Missile bank', 'Superstructure',
    'Dorsal 1', 'Dorsal 2', 'Dorsal 3', 'Ventral 1',
  ]],
]) {
  ship.updateMatrixWorld(true);
  test(`${name} exports bow up with all named assemblies at model scale`, async () => {
    const data = readFileSync(new URL(`./${name.toLowerCase()}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
    const [root] = scene.children;
    assert.equal(root.name, name);
    assert.equal(Math.round(bounds(scene).getSize(new Vector3()).y), 463);
    assert.ok(root.getWorldDirection(new Vector3()).y > 0.99999);
    const expected = [...common, ...assemblies].sort();
    assert.deepEqual(ship.children.map(group => group.name).sort(), expected);
    assert.deepEqual(root.children.map(group => group.userData.name).sort(), expected);
    for (const group of root.children) {
      const part = group.userData.name;
      const source = ship.getObjectByName(part);
      checkGeometry(source, group);
      const rotated = bounds(source).applyMatrix4(root.matrixWorld);
      const exported = bounds(group);
      assert.ok(exported.min.distanceTo(rotated.min) < 1e-4, part + ' minimum');
      assert.ok(exported.max.distanceTo(rotated.max) < 1e-4, part + ' maximum');
    }
  });

  test(`${name} is 463 m long with four exhausts in the stern plane`, () => {
    assert.equal(ship.name, name);
    assert.equal(ship.userData.lengthM, 463);
    assert.equal(ship.userData.yearsBeforeArsia, 20);
    const hull = bounds(ship);
    assert.equal(hull.min.z, 0);
    assert.equal(hull.max.z, 463);
    const drives = ship.children.filter(group => group.name.startsWith('Drive '));
    const axes = drives.map(group => {
      assert.equal(bounds(group).min.z, 0);
      return group.position.toArray();
    });
    assert.deepEqual(axes.sort(), [[39,36,0], [-39,36,0], [-39,-36,0], [39,-36,0]].sort());
  });

  test(`${name} has two outboard pods separated from the hull between their struts`, () => {
    for (const [part, side] of [['Port pod', -1], ['Starboard pod', 1]]) {
      const pod = bounds(ship.getObjectByName(part));
      const reach = side < 0 ? -pod.min.x : pod.max.x;
      assert.ok(reach > 85 && reach <= 100, part);
      assert.ok(pod.min.y >= -14 && pod.max.y <= 14, part);
      assert.ok(pod.min.z >= 175 && pod.max.z <= 360 && pod.max.z - pod.min.z > 165, part);
      for (const z of [240, 305]) {
        assert.equal(fromAbove(ship, side * 44, z)?.object.parent.name, part, `${part} strut at z=${z}`);
      }
      assert.equal(fromAbove(ship, side * 44, 272), undefined, part + ' gap');
    }
  });
}

// Look straight down a bore from beyond the bow. Intersect the complete ship
// so a blocked opening or a higher tier obscured by a lower one also fails.
function bowDepth(ship, part, x, y) {
  const ray = new Raycaster(new Vector3(x, y, 470), new Vector3(0, 0, -1));
  const [hit] = ray.intersectObject(ship);
  assert.equal(hit?.object.parent.name, part, `${part} at x=${x}, y=${y}`);
  return hit.point.z;
}

test('both Pavonis rail bays open through the bow', () => {
  const forecastle = bounds(pavonis.getObjectByName('Forecastle'));
  for (const name of ['Port rail', 'Starboard rail']) {
    const rail = pavonis.getObjectByName(name);
    const bay = bounds(rail);
    assert.ok(forecastle.containsBox(bay));
    assert.ok(forecastle.max.z - bay.max.z > 12);
    assert.equal(bowDepth(pavonis, name, rail.position.x, 8), 371);
  }
});

test('Ascraeus carries eight recessed tubes between the two halves of the bow', () => {
  const upper = bounds(ascraeus.getObjectByName('Upper bow'));
  const lower = bounds(ascraeus.getObjectByName('Lower bow'));
  assert.ok(upper.max.x - upper.min.x >= 95);
  assert.ok(lower.max.x - lower.min.x < upper.max.x - upper.min.x);
  for (const x of [-21, -15, -9, -3, 3, 9, 15, 21]) {
    const lip = bowDepth(ascraeus, 'Missile bank', x + 2.45, 0);
    assert.ok(lip < Math.min(upper.max.z, lower.max.z));
    assert.ok(lip - bowDepth(ascraeus, 'Missile bank', x, 0) > 6);
  }
});

test('Ascraeus has two raised turret decks and a clear reserve behind them', () => {
  const tower = ascraeus.getObjectByName('Superstructure');
  assert.equal(fromAbove(tower, 0, 367)?.point.y, 50);
  assert.equal(fromAbove(tower, 0, 324)?.point.y, 70);
  for (const x of [-12, 0, 12]) {
    for (const z of [288, 294, 300]) {
      assert.equal(fromAbove(ascraeus, x, z)?.point.y, 70, `reserve at x=${x}, z=${z}`);
    }
  }
});

test('all four Ascraeus turrets have three open, forward-facing barrels', () => {
  for (const [part, y, muzzle] of [
    ['Dorsal 1', 39, 457], ['Dorsal 2', 59, 414], ['Dorsal 3', 79, 371], ['Ventral 1', -35, 448],
  ]) {
    for (const x of [-7.6, 0, 7.6]) {
      const lip = bowDepth(ascraeus, part, x, y + 1.28);
      assert.ok(Math.abs(lip - muzzle) < .01, `${part} muzzle at x=${x}`);
      assert.ok(lip - bowDepth(ascraeus, part, x, y) > 20, `${part} bore at x=${x}`);
    }
  }
});

test('offline viewer contains one bundled script and the Three.js license', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.ok(html.includes(readFileSync(new URL('./views/comparison.jpg', import.meta.url), 'base64')));
  const [, attributes, code] = scripts[0];
  assert.equal(attributes, '');
  assert.match(code, /WebGLRenderer/);
  new Script(code);
  assert.match(html, /The MIT License\s+Copyright .*three\.js authors/);
});
