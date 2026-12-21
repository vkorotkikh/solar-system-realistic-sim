import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { axialScale, lengthM, makeAscraeus, makePavonis } from './model.mjs';

const pavonis = makePavonis();
const ascraeus = makeAscraeus();
const common = [
  'Armored keel', 'Forward shoulders', 'Port wing', 'Starboard wing',
  'Drive 1', 'Drive 2', 'Drive 3', 'Drive 4',
];
const bounds = node => new Box3().setFromObject(node, true);

function fromAbove(ship, x, z) {
  const ray = new Raycaster(new Vector3(x, 120, z * axialScale), new Vector3(0, -1, 0));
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
    'Dorsal 1', 'Dorsal 2', 'Ventral 1',
  ]],
]) {
  ship.updateMatrixWorld(true);
  test(`${name} exports bow up with all named assemblies at model scale`, async () => {
    const data = readFileSync(new URL(`./${name.toLowerCase()}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
    const [root] = scene.children;
    assert.equal(root.name, name);
    assert.equal(Math.round(bounds(scene).getSize(new Vector3()).y), lengthM);
    assert.ok(root.getWorldDirection(new Vector3()).y > 0.99999);
    const expected = [...common, ...assemblies].sort();
    assert.deepEqual(ship.children.map(group => group.name).sort(), expected);
    assert.deepEqual(root.children.map(group => group.userData.name).sort(), expected);
    for (const group of root.children) {
      const part = group.userData.name;
      const source = ship.getObjectByName(part);
      checkGeometry(source, group);
      const rotated = bounds(source).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2));
      const exported = bounds(group);
      assert.ok(exported.min.distanceTo(rotated.min) < 1e-4, part + ' minimum');
      assert.ok(exported.max.distanceTo(rotated.max) < 1e-4, part + ' maximum');
    }
  });

  test(`${name} is 455 m long with four exhausts in the stern plane`, () => {
    assert.equal(ship.name, name);
    assert.equal(ship.userData.lengthM, 455);
    assert.equal(ship.userData.yearsBeforeArsia, 20);
    const hull = bounds(ship);
    assert.equal(hull.min.z, 0);
    assert.equal(hull.max.z, 455);
    const drives = ship.children.filter(group => group.name.startsWith('Drive '));
    const axes = drives.map(group => {
      assert.equal(bounds(group).min.z, 0);
      return group.position.toArray();
    });
    assert.deepEqual(axes.sort(), [[39,36,0], [-39,36,0], [-39,-36,0], [39,-36,0]].sort());
  });

  test(`${name} has compact wings with defense mounts on both faces and recessed launchers`, () => {
    for (const [part, side] of [['Port wing', -1], ['Starboard wing', 1]]) {
      const wing = bounds(ship.getObjectByName(part));
      const reach = side < 0 ? -wing.min.x : wing.max.x;
      assert.ok(reach > 59 && reach < 61, part);
      assert.ok(wing.min.y > -17 && wing.max.y < 17, part);
      assert.ok(wing.min.z >= 229 && wing.max.z <= 329, part);
      for (const sign of [-1, 1]) {
        const start = new Vector3(side * 52, sign * 100, 266 * axialScale);
        const ray = new Raycaster(start, new Vector3(0, -sign, 0));
        const [mount] = ray.intersectObject(ship);
        assert.equal(mount.object.parent.name, part);
        assert.ok(sign * mount.point.y > 12, part);
      }
      for (const z of [255, 260.5, 266, 271.5]) {
        for (const [height, depth] of [[0, 51], [2.1, 58]]) {
          const start = new Vector3(side * 100, height, z * axialScale);
          const ray = new Raycaster(start, new Vector3(-side, 0, 0));
          const [tube] = ray.intersectObject(ship);
          assert.equal(tube.object.parent.name, part);
          assert.ok(Math.abs(side * tube.point.x - depth) < .01, `${part} tube at ${z}`);
        }
      }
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
    assert.ok(Math.abs(bowDepth(pavonis, name, rail.position.x, 8) - 371 * axialScale) < .001);
  }
});

test('Ascraeus carries four recessed tubes and two sensor heads between the two halves of the bow', () => {
  const upper = bounds(ascraeus.getObjectByName('Upper bow'));
  const lower = bounds(ascraeus.getObjectByName('Lower bow'));
  assert.ok(upper.max.x - upper.min.x >= 95);
  assert.ok(lower.max.x - lower.min.x < upper.max.x - upper.min.x);
  for (const x of [-16, -6.5, 6.5, 16]) {
    const lip = bowDepth(ascraeus, 'Missile bank', x + 3.65, 0);
    assert.ok(lip < Math.min(upper.max.z, lower.max.z));
    assert.ok(lip - bowDepth(ascraeus, 'Missile bank', x, 0) > 6);
  }
  for (const y of [2.92, -2.12]) {
    assert.ok(bowDepth(ascraeus, 'Missile bank', 0, y) > 456 * axialScale);
  }
});

test('the raised battery extends to the former docking collar and clears the first turret', () => {
  const hump = ascraeus.getObjectByName('Superstructure');
  assert.equal(fromAbove(hump, 0, 297)?.point.y, 50);
  assert.equal(bounds(hump).max.y, 50);
  assert.equal(bounds(hump).min.z, 187 * axialScale);
  assert.ok(bounds(hump).max.z < bounds(ascraeus.getObjectByName('Dorsal 1')).min.z);
  for (const [ship, z] of [[ascraeus, 157], [pavonis, 187]]) {
    const collar = fromAbove(ship, 0, z);
    assert.equal(collar.object.parent.name, 'Armored keel');
    assert.ok(collar.point.y > 29);
  }
  // The old side walls stood above the lower rails. Check the whole
  // upper jaw, including both flanks, against the undersides of the guns.
  assert.ok(bounds(ascraeus.getObjectByName('Upper bow')).max.y < 34);
  for (const [name, support, y, z] of [
    ['Dorsal 1', 'Upper bow', 30, 348],
    ['Dorsal 2', 'Superstructure', 50, 297],
    ['Ventral 1', 'Lower bow', -27, 352],
  ]) {
    const turret = ascraeus.getObjectByName(name);
    assert.deepEqual(turret.position.toArray(), [0, y, z]);
    for (const [dx, dz] of [[0,-9], [0,9], [-9,0], [9,0]]) {
      const sign = Math.sign(y);
      const ray = new Raycaster(new Vector3(dx, y + sign, (z + dz) * axialScale), new Vector3(0, -sign, 0));
      const [seat] = ray.intersectObject(ascraeus.getObjectByName(support));
      assert.equal(seat?.point.y, y, name + ' requires a flat seat');
    }
  }
});

test('three compact Ascraeus turrets each have two unobstructed rail channels', () => {
  for (const [part, y, muzzle] of [
    ['Dorsal 1', 36.5, 387], ['Dorsal 2', 56.5, 336], ['Ventral 1', -33.5, 391],
  ]) {
    for (const x of [-4.5, 4.5]) {
      const gap = bowDepth(ascraeus, part, x, y);
      for (const offset of [-1.28, 1.28]) {
        const lip = bowDepth(ascraeus, part, x, y + offset);
        assert.ok(Math.abs(lip - muzzle * axialScale) < .01, `${part} muzzle at x=${x}`);
        assert.ok(lip - gap > 20, `${part} channel at x=${x}`);
      }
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
