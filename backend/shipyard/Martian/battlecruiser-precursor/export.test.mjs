import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { axialScale, lengthM, makeAcheron, makePavonis } from './model.mjs';
import { plateauHalf, raisedZ } from './stations.mjs';

const pavonis = makePavonis();
const ascraeus = makeAcheron();
const wings = [['Port wing', -1], ['Starboard wing', 1]];
const shutters = [['Upper shutters', 1], ['Lower shutters', -1]];
const common = [
  'Upper shutters', 'Lower shutters',
  'Armored keel', 'Forward shoulders', 'Port wing', 'Starboard wing',
  'Drive 1', 'Drive 2', 'Drive 3', 'Drive 4',
];
const bounds = node => new Box3().setFromObject(node, true);

function verticalHit(ship, x, z, sign = 1) {
  const ray = new Raycaster(new Vector3(x, sign * 120, z * axialScale), new Vector3(0, -sign, 0));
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

for (const [id, name, ship, assemblies] of [
  ['pavonis', 'Pavonis', pavonis, ['Forecastle', 'Port rail', 'Starboard rail']],
  ['ascraeus', 'Acheron', ascraeus, [
    'Upper bow', 'Lower bow', 'Missile bank', 'Superstructure',
    'Dorsal 1', 'Dorsal 2', 'Ventral 1',
  ]],
]) {
  ship.updateMatrixWorld(true);
  test(`${name} exports bow up with all named assemblies at model scale`, async () => {
    const data = readFileSync(new URL(`./${id}.glb`, import.meta.url));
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
      if (part.endsWith(' shutters')) {
        assert.equal(group.userData.travel, source.userData.travel, part + ' travel');
      }
      const rotated = bounds(source).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2));
      const exported = bounds(group);
      assert.ok(exported.min.distanceTo(rotated.min) < 1e-4, part + ' minimum');
      assert.ok(exported.max.distanceTo(rotated.max) < 1e-4, part + ' maximum');
    }
  });

  test(`${name} is 455 m long with four exhausts in the stern plane`, () => {
    assert.equal(ship.name, name);
    assert.equal(ship.userData.lengthM, 455);
    assert.equal(ship.userData.yearsBeforeHyperion, 20);
    const hull = bounds(ship);
    assert.equal(hull.min.z, 0);
    assert.equal(hull.max.z, 455);
    const drives = ship.children.filter(group => group.name.startsWith('Drive '));
    const axes = drives.map(group => {
      const drive = bounds(group);
      assert.equal(drive.min.z, 0);
      assert.equal(drive.max.z, 194 * axialScale, group.name + ' strut');

      // Sample the gap along each tapered strut, looking up from the
      // wing plane and back down toward the corresponding wing skin.
      const side = Math.sign(group.position.x), sign = Math.sign(group.position.y);
      const wing = ship.getObjectByName(side < 0 ? 'Port wing' : 'Starboard wing');
      for (const [radius, z] of [[39, 144], [36, 160], [32, 180]]) {
        const x = side * radius;
        const ray = new Raycaster(new Vector3(x, 0, z * axialScale), new Vector3(0, sign, 0));
        const [strut] = ray.intersectObject(group);
        const skin = verticalHit(wing, x, z, sign);
        assert.ok(strut && skin && strut.distance > sign * skin.point.y, group.name + ' wing clearance');
      }
      return group.position.toArray();
    });
    assert.deepEqual(axes.sort(), [[39,36,0], [-39,36,0], [-39,-36,0], [39,-36,0]].sort());
  });

  test(`${name} has a taller aft hull within its original beam`, () => {
    const keel = ship.getObjectByName('Armored keel');
    const box = bounds(keel);
    assert.ok(box.min.x >= -31 && box.max.x <= 31);
    for (const sign of [-1, 1]) {
      for (const x of [-8, 0, 8]) {
        assert.ok(sign * verticalHit(keel, x, 80, sign)?.point.y >= 40, `aft hull at x=${x}`);
      }
    }
  });

  test(`${name} keeps the lettering clear of continuous wing roots`, () => {
    const keel = ship.getObjectByName('Armored keel');
    const lettering = bounds(keel.children.find(mesh => mesh.material.name === 'cream'));
    for (const [part, side] of wings) {
      const wing = ship.getObjectByName(part);
      assert.ok(lettering.max.z < bounds(wing).min.z);
      for (let z = 141; z < 308; z += 4) {
        const ray = new Raycaster(new Vector3(0, 0, z * axialScale), new Vector3(side, 0, 0));
        const [root] = ray.intersectObject(wing);
        assert.ok(root?.distance <= 28, `${part} gap at z=${z}`);
      }
    }
  });

  test(`${name} has swept wings with straight outer edges`, () => {
    for (const [part, side] of wings) {
      const wing = ship.getObjectByName(part);
      const box = bounds(wing);
      assert.equal(box.min.z, 140 * axialScale, part);
      assert.equal(box.max.z, 308 * axialScale, part);
      assert.ok(box.min.y > -19 && box.max.y < 19, part);
      assert.ok(Math.max(-box.min.x, box.max.x) < 71, part);

      // Sample just inside and outside each edge from above, including
      // the midpoints of both sweeps. The engine struts overlap this view.
      const outline = [[140, 51], [198, 70], [274, 70], [308, 34.5]];
      for (let i = 1; i < outline.length; i++) {
        const [z0, x0] = outline[i - 1], [z1, x1] = outline[i];
        for (const t of [.03, .5, .97]) {
          const z = z0 + t * (z1 - z0), x = x0 + t * (x1 - x0);
          assert.ok(verticalHit(wing, side * (x - 1), z), `${part} too narrow at z=${z}`);
          assert.ok(!verticalHit(wing, side * (x + 1), z), `${part} too wide at z=${z}`);
        }
      }
    }
  });

  test(`${name} has three heavy defense mounts on each face of each wing`, () => {
    for (const [part, side] of wings) {
      for (const sign of [-1, 1]) {
        for (const [radius, z] of [[53, 186], [60, 225], [55, 264]]) {
          // Sample the head and both feed housings, independent of barrel angle.
          for (const offset of [-4, 0, 4]) {
            const mount = verticalHit(ship, side * radius + offset, z, sign);
            assert.equal(mount?.object.parent.name, part);
            assert.ok(sign * mount.point.y > 16, `${part} mount at z=${z}`);
          }
        }
      }
    }
  });

  test(`${name} has four forward launchers per wing`, () => {
    for (const [part, side] of wings) {
      for (const sign of [-1, 1]) {
        for (const column of [37.25, 43.25]) {
          const x = side * column, y = sign * 2.75;
          const throat = bowDepth(ship, part, x, y);
          const rim = bowDepth(ship, part, x + 2.1, y);
          assert.ok(Math.abs(throat - 276 * axialScale) < .01, `${part} throat at x=${x}, y=${y}`);
          assert.ok(Math.abs(rim - 283 * axialScale) < .01, `${part} rim at x=${x}, y=${y}`);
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

// Keep the original at rest for the closed-port and GLB checks.
function withOpenShutters(ship) {
  const open = ship.clone();
  for (const [part, sign] of shutters) {
    const group = open.getObjectByName(part);
    assert.equal(group.position.y, 0, part + ' should start closed');
    assert.ok(sign * group.userData.travel > 0, part + ' should slide away from the bore');
    group.position.y = group.userData.travel;
  }
  open.updateMatrixWorld(true);
  return open;
}

test('Pavonis shutters cover both recessed rails and slide clear of the channels', () => {
  const open = withOpenShutters(pavonis);
  const forecastle = bounds(pavonis.getObjectByName('Forecastle'));
  for (const name of ['Port rail', 'Starboard rail']) {
    const rail = pavonis.getObjectByName(name);
    const bay = bounds(rail);
    assert.ok(forecastle.containsBox(bay));
    assert.ok(forecastle.max.z - bay.max.z > 12);
    const { x } = rail.position;
    const lip = bowDepth(open, name, x + 2.8, 8);
    assert.ok(bay.max.z - lip < 1, name + ' muzzle');
    const breech = bowDepth(open, name, x, 8);
    assert.ok(lip - breech > 75, name + ' channel');
    for (const [part, sign] of shutters) {
      const y = 8 + sign * 2;
      assert.ok(bowDepth(pavonis, part, x, y) > lip);
      assert.ok(Math.abs(bowDepth(open, name, x, y) - breech) < .01, name + ' opening');
    }
  }
});

test('Acheron carries four recessed tubes and two sensor heads between the two halves of the bow', () => {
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
  assert.equal(bounds(hump).max.y, 46);
  assert.equal(verticalHit(hump, 0, raisedZ)?.point.y, 46);
  for (const sign of [-1, 1]) {
    const edge = raisedZ + sign * plateauHalf;
    assert.equal(verticalHit(hump, 0, edge - sign * .5)?.point.y, 46);
    assert.ok(verticalHit(hump, 0, edge + sign * .5)?.point.y < 46);
  }
  assert.equal(bounds(hump).min.z, 187 * axialScale);
  assert.ok(bounds(hump).max.z < bounds(ascraeus.getObjectByName('Dorsal 1')).min.z);
  for (const [ship, z] of [[ascraeus, 157], [pavonis, 187]]) {
    const collar = verticalHit(ship, 0, z);
    assert.equal(collar.object.parent.name, 'Armored keel');
    assert.ok(collar.point.y > 29);
  }
  // The old side walls stood above the lower rails. Check the whole
  // upper jaw, including both flanks, against the undersides of the guns.
  assert.ok(bounds(ascraeus.getObjectByName('Upper bow')).max.y < 34);
  for (const [name, support, y, oldZ, shiftM] of [
    ['Dorsal 1', 'Upper bow', 30, 348, 6],
    ['Dorsal 2', 'Superstructure', 46, 297, -6],
    ['Ventral 1', 'Lower bow', -27, 352, 0],
  ]) {
    const turret = ascraeus.getObjectByName(name);
    const { z } = turret.position;
    assert.equal(turret.position.x, 0);
    assert.equal(turret.position.y, y);
    assert.ok(Math.abs((z - oldZ) * axialScale - shiftM) < .001, name + ' longitudinal shift');
    for (const [dx, dz] of [[0,-7], [0,7], [-7,0], [7,0]]) {
      const sign = Math.sign(y);
      const ray = new Raycaster(new Vector3(dx, y + sign, (z + dz) * axialScale), new Vector3(0, -sign, 0));
      const [seat] = ray.intersectObject(ascraeus.getObjectByName(support));
      assert.equal(seat?.point.y, y, name + ' requires a flat seat');
    }
  }
});

test('Acheron shutters cover all six shortened guns and reveal both rails when open', () => {
  const open = withOpenShutters(ascraeus);
  for (const part of ['Dorsal 1', 'Dorsal 2', 'Ventral 1']) {
    const turret = ascraeus.getObjectByName(part);
    const { y, z } = turret.position;
    const axis = y + Math.sign(y) * 5.2;
    const muzzle = (z + 26) * axialScale;
    const box = bounds(turret);
    assert.ok(box.max.x - box.min.x < 19, part + ' width');
    for (const x of [-4.5, 4.5]) {
      const gap = bowDepth(open, part, x, axis);
      assert.ok(muzzle - gap > 15, `${part} channel at x=${x}`);
      for (const [leaf, sign] of shutters) {
        const sample = axis + sign * .8;
        assert.ok(bowDepth(ascraeus, leaf, x, sample) > muzzle);
        const lip = bowDepth(open, part, x, sample);
        assert.ok(Math.abs(lip - muzzle) < .01, `${part} rail at x=${x}`);
      }
    }
  }
});

test('both ships expose the instrument harness beneath the bow', () => {
  for (const [ship, part, z] of [[pavonis, 'Forecastle', 438.5], [ascraeus, 'Lower bow', 443]]) {
    for (const side of [-1, 1]) {
      const tray = verticalHit(ship, side * 11, z, -1);
      const tank = verticalHit(ship, side * 13.5, z, -1);
      assert.equal(tank?.object.parent.name, part);
      assert.ok(tray.point.y - tank.point.y > 1.5, ship.name + ' exposed accumulator');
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
