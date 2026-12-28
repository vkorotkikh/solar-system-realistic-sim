import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeInterior } from './interior.mjs';
import { axialScale, lengthM, makeAcheron, makePavonis } from './model.mjs';
import { bowTubes, dock, launch, lockY, lockZ, plateauHalf, raisedZ, wingEdge } from './stations.mjs';

const pavonis = makePavonis();
const ascraeus = makeAcheron();
const wings = [['Port wing', -1], ['Starboard wing', 1]];
const shutters = [['Upper shutters', 1], ['Lower shutters', -1]];
const common = [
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
  ['pavonis', 'Pavonis', pavonis, [
    'Upper shutters', 'Lower shutters', 'Forecastle', 'Port rail', 'Starboard rail', 'Dorsal 1', 'Ventral 1', 'Wing numbers',
  ]],
  ['ascraeus', 'Acheron', ascraeus, [
    'Upper bow', 'Lower bow', 'Missile bank', 'Superstructure',
    'Dorsal 1', 'Dorsal 2', 'Ventral 1', 'Outer drive 1', 'Outer drive 2',
    'Radiator wing 1', 'Radiator wing 2', 'Radiator wing 3', 'Radiator wing 4',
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

  test(`${name} is 455 m long with its corner exhausts in the stern plane`, () => {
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
      // Pavonis's frame starts farther aft, between the casings.
      const aft = ship === pavonis ? [[40, 122], [50, 130]] : [];
      for (const [radius, z] of [...aft, [39, 144], [36, 160], [32, 180]]) {
        const x = side * radius;
        const ray = new Raycaster(new Vector3(x, 0, z * axialScale), new Vector3(0, sign, 0));
        const [strut] = ray.intersectObject(group);
        const skin = verticalHit(wing, x, z, sign);
        // Pavonis's frame is open, so a ray can pass straight through it.
        assert.ok(strut && (skin || ship === pavonis), group.name + ' strut');
        if (skin) assert.ok(strut.distance > sign * skin.point.y, group.name + ' wing clearance');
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

  test(`${name} has continuous wing roots`, () => {
    for (const [part, side] of wings) {
      const wing = ship.getObjectByName(part);
      for (let z = ship === pavonis ? 130 : 141; z < 308; z += 4) {
        const ray = new Raycaster(new Vector3(0, 0, z * axialScale), new Vector3(side, 0, 0));
        const [root] = ray.intersectObject(wing);
        // The hull's flank is 28.6 m from the centerline.
        assert.ok(root?.distance <= 28.6, `${part} gap at z=${z}`);
      }
    }
  });

  test(`${name} has wings with straight outer edges`, () => {
    // Pavonis's cargo collars stand off the outline of her wings.
    const outline = ship === pavonis ? wingEdge : [[140, 51], [198, 70], [274, 70], [308, 34.5]];
    const beam = ship === pavonis ? dock.lip + .5 : 71.5;
    for (const [part, side] of wings) {
      const wing = ship.getObjectByName(part);
      const box = bounds(wing);
      assert.ok(Math.abs(box.min.z / axialScale - outline[0][0]) < .5, part);
      // Acheron's inboard guns lean out a little past the end of the wing.
      const ahead = box.max.z / axialScale - 308;
      assert.ok(ship === pavonis ? Math.abs(ahead) < 1e-3 : ahead < 4, part);
      assert.ok(box.min.y > -19 && box.max.y < 19, part);
      assert.ok(Math.max(-box.min.x, box.max.x) < beam, part);

      // Sample just inside and outside each edge from above, including
      // the midpoints of both sweeps. The engine struts overlap this view.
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

  test(`${name} has no openings in the front of its wings`, () => {
    for (const [part, side] of wings) {
      for (const sign of [-1, 1]) {
        for (const column of [37.25, 43.25]) {
          const front = bowDepth(ship, part, side * column, sign * 2.75);
          const edge = 308 - (column - 34.5) * 34 / 35.5;
          assert.ok(front > (edge - 2) * axialScale, `${part} at x=${side * column}`);
        }
      }
    }
  });
}

test('Pavonis has two launch bays in the upper face of each wing', () => {
  const { bays, z: [z0, z1], store } = launch;
  assert.equal(bays.length, 2);
  assert.equal(store.banks.reduce((sum, [, count]) => sum + count, 0) * store.rows.length, 84);
  const open = makePavonis([0, 1]);
  open.updateMatrixWorld(true);
  for (const [part, side] of wings) {
    for (const [x0, x1] of bays) {
      const x = side * ((x0 + x1) / 2 + 1), z = (z0 + z1) / 2;
      const door = verticalHit(pavonis.getObjectByName(part), x, z);
      assert.ok(door.point.y > 13.1 && door.point.y < 14.2, `${part} doors shut`);
      // Open, the cradle has lifted its missiles clear of the wing.
      const missile = verticalHit(open.getObjectByName(part), side * (x0 + x1) / 2, z);
      assert.ok(missile.point.y > 14.3, `${part} missile`);
      const belly = verticalHit(open.getObjectByName(part), x, z, -1);
      assert.ok(belly.point.y < -12.8 && belly.point.y > -14, `${part} belly`);
    }
  }
});

test('Pavonis has thicker wings, a tenth more at the front, and an open frame behind', () => {
  for (const [part, side] of wings) {
    const wing = pavonis.getObjectByName(part);
    const deepest = (from, to) => {
      let most = 0;
      for (let z = from; z <= to; z += 7) for (let x = 34; x <= 62; x += 7) {
        const [top, belly] = [1, -1].map(sign => verticalHit(wing, side * x, z, sign));
        if (top && belly) most = Math.max(most, top.point.y - belly.point.y);
      }
      return most;
    };
    const front = deepest(launch.aft + 2, 290), frame = deepest(130, dock.aft - 2);
    assert.ok(front > 26.4 && front < 28.4 && frame > 22 && front > frame * 1.08, `${part}: ${front}, ${frame}`);
  }
  const wing = pavonis.getObjectByName('Starboard wing');
  const rays = [];
  // An uneven grid, so that it does not line up with the members of the frame.
  for (let z = 130; z <= 208; z += 1.7) for (let y = -5.65; y <= 6; y += 1.3) {
    const ray = new Raycaster(new Vector3(90, y, z * axialScale), new Vector3(-1, 0, 0));
    rays.push(ray.intersectObject(wing)[0]);
  }
  // From the beam, many lines of sight run past the outer edge into the frame.
  assert.ok(rays.filter(hit => !hit || hit.point.x < 48).length > rays.length * .3);
});

test('Pavonis has a cargo port on each beam, with a collar that runs out to a supply ship', () => {
  const docked = makePavonis([], true);
  docked.updateMatrixWorld(true);
  const z = lockZ(false);
  assert.ok(z > dock.aft && z < dock.fore && lockY(false) < dock.half, 'the locks in the keel open into the transfer hull');
  // How far from the centerline lines of sight end, in a grid across the tunnel,
  // which is 14 m wide with clipped corners. The port wing is the starboard one
  // turned over, so its grid is too.
  const grid = [-6.7, -4.9, -3.1, -1.3, 1.3, 3.1, 4.9, 6.7];
  const look = (wing, side) => {
    const ends = [];
    for (const y of grid) for (const dz of grid) {
      if (Math.abs(y) + Math.abs(dz) > 11.4) continue;
      const ray = new Raycaster(new Vector3(side * 120, side * y, (z + dz) * axialScale), new Vector3(-side, 0, 0));
      ends.push(side * ray.intersectObject(wing)[0].point.x);
    }
    return ends;
  };
  const [shut, open] = [[pavonis, 0], [docked, 12]].map(([ship, run]) => wings.map(([part, side]) => {
    const wing = ship.getObjectByName(part), box = bounds(wing);
    const lip = side > 0 ? box.max.x : -box.min.x;
    assert.ok(Math.abs(lip - dock.lip - run) < 2, part + ' collar');
    return look(wing, side);
  }));
  for (const [i, [part]] of wings.entries()) {
    assert.ok(Math.min(...shut[i]) > dock.wall, part + ' doors shut');
    // Run out, only a load on its rails stands in the way.
    const load = open[i].filter(x => x > dock.wall - 9);
    assert.ok(load.length < open[i].length * .7, part + ' tunnel');
    assert.ok(Math.max(...load) - Math.min(...load) < 1, part + ' load');
  }
  for (const [port, starboard] of [shut, open]) {
    assert.ok(port.every((x, i) => Math.abs(x - starboard[i]) < .01), 'the same port on both beams');
  }
  // What the cutaway shows of the docks stays inside the transfer hulls.
  const inside = bounds(makeInterior('Pavonis').getObjectByName('Cargo docks and missile lifts'));
  assert.ok(inside.min.z > dock.aft && inside.max.z < dock.fore + .5, 'length');
  assert.ok(Math.max(-inside.min.x, inside.max.x) < dock.lip, 'beam');
  assert.ok(Math.max(-inside.min.y, inside.max.y) < dock.half, 'depth');
});

test('Pavonis wears one red orange course along each corner of her hull', () => {
  const hull = ['Armored keel', 'Forward shoulders'].map(name => pavonis.getObjectByName(name));
  // A second, gray layer hides most of it over the cabins and command decks.
  for (const [from, to] of [[184, 232], [238, 258], [312, 330]]) {
    for (const side of [-1, 1]) for (const sign of [-1, 1]) {
      let red = 0, count = 0;
      for (let z = from; z < to; z += 1.7) for (const across of [-2.4, 2.4]) {
        // Square to the middle of the chamfer, which leans at 45 degrees.
        const at = new Vector3(side * (43.9 + across * .7071), sign * (40.3 - across * .7071), z * axialScale);
        const [hit] = new Raycaster(at, new Vector3(-side, -sign, 0).normalize()).intersectObjects(hull);
        count++;
        if (hit.object.material.name === 'oxide') red++;
      }
      assert.ok(red > count * .6, `${red} of ${count} red from ${from} at ${side}, ${sign}`);
    }
  }
});

test('Pavonis has one small turret above the command decks and one below', () => {
  for (const [part, sign] of [['Dorsal 1', 1], ['Ventral 1', -1]]) {
    const turret = pavonis.getObjectByName(part), { x, y, z } = turret.position;
    assert.deepEqual([x, y, z], [0, sign * 29.1, 304]);
    const box = bounds(turret);
    assert.ok(box.max.x - box.min.x < 11);
    // The gun's lowest edge swings clear of everything within its reach.
    const reach = 15.6 * axialScale;
    for (let a = 0; a < 360; a += 5) for (const r of [6, 9, 12, reach]) {
      const px = r * Math.sin(a * Math.PI / 180), pz = z + r * Math.cos(a * Math.PI / 180) / axialScale;
      for (const name of ['Armored keel', 'Forward shoulders', 'Forecastle']) {
        const deck = verticalHit(pavonis.getObjectByName(name), px, pz, sign);
        assert.ok(!deck || sign * deck.point.y < 29.1 + 1.2, `${part} at ${a}`);
      }
    }
  }
});

test('Acheron looks, listens and shoots from the front edges of its wings', () => {
  for (const [part, side] of wings) {
    const wing = ascraeus.getObjectByName(part);
    const normal = new Vector3(side * .6917, 0, .7223);
    // Along the edge from the tip: a gun, the telescopes, an array, a gun.
    for (const [run, least] of [[5.2, 3], [12.2, .3], [17.8, .3], [25.6, -.5], [34.6, -.5], [44.4, 3]]) {
      const at = new Vector3(side * (70 - run * .7223), 0, (274 + run * .6917) * axialScale);
      const ray = new Raycaster(at.clone().addScaledVector(normal, 20), normal.clone().negate());
      const [hit] = ray.intersectObject(wing);
      assert.ok(hit && 20 - hit.distance > least, `${part} at ${run} m from the tip`);
    }
  }
});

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

test('Acheron carries two packs of four tubes over an equipment deck', () => {
  const upper = bounds(ascraeus.getObjectByName('Upper bow'));
  const lower = bounds(ascraeus.getObjectByName('Lower bow'));
  assert.ok(Math.abs(upper.max.x - upper.min.x - 100) < 2);
  assert.ok(lower.max.x - lower.min.x < upper.max.x - upper.min.x);
  assert.ok(upper.max.z - lower.max.z > 25, 'the lower half ends first');
  assert.equal(bowTubes.columns.length * bowTubes.rows.length, 8);
  for (const x of bowTubes.columns) {
    for (const y of bowTubes.rows) {
      const lip = bowDepth(ascraeus, 'Missile bank', x, y + 2.4);
      assert.ok(lip < upper.max.z);
      assert.ok(lip - bowDepth(ascraeus, 'Missile bank', x, y) > 6);
    }
  }
  // The main sensors look ahead from the deck below the tubes.
  for (const x of [-4.4, 0, 4.4]) {
    assert.ok(bowDepth(ascraeus, 'Missile bank', x, -10) > 450 * axialScale);
  }
});

test('Acheron has six exhausts in two triangles, with a radiator wing in each gap', () => {
  const drives = ascraeus.children.filter(group => /^(Drive|Outer drive) /.test(group.name));
  assert.equal(drives.length, 6);
  for (const drive of drives) assert.equal(bounds(drive).min.z, 0, drive.name);
  assert.deepEqual([1, 2].map(i => ascraeus.getObjectByName('Outer drive ' + i).position.x), [58, -58]);
  for (let i = 1; i <= 4; i++) {
    const wing = ascraeus.getObjectByName('Radiator wing ' + i);
    const box = bounds(wing);
    assert.ok(box.min.z > 30 * axialScale, 'ahead of the nozzles');
    assert.ok(Math.max(-box.min.x, box.max.x) < 112);
    // Halfway along the root, the nearest casing on either side is touching.
    const { x, y } = wing.position, turn = wing.rotation.z;
    for (const side of [-1, 1]) {
      const at = new Vector3(8.6, side * 6.2, 0).applyAxisAngle(new Vector3(0, 0, 1), turn);
      const touching = drives.some(drive => Math.hypot(x + at.x - drive.position.x, y + at.y - drive.position.y) < 18.4);
      assert.ok(touching, `${wing.name} root on side ${side}`);
    }
  }
  // The name reads from the beam on both outer casings.
  for (const i of [1, 2]) {
    const drive = ascraeus.getObjectByName('Outer drive ' + i);
    const name = bounds(drive.children.find(mesh => mesh.material.name === 'cream'));
    assert.ok(name.max.z - name.min.z > 55 && name.max.y < 5 && name.min.y > -5);
  }
});

test('Acheron fires all eighteen aft steering packs clear of her own hull', () => {
  const ahead = 129.6 * axialScale, astern = 25.9 * axialScale;
  const packs = [];
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      packs.push([[s*39, t*53.3, ahead], [0, t, 0]], [[s*39, t*55.6, astern], [0, t, 0]]);
      packs.push([[s*56.3, t*36, ahead], [s, 0, 0]], [[s*70.2, t*12.2, ahead], [s, t, 0]]);
    }
    packs.push([[s*77.6, 0, astern], [s, 0, 0]]);
  }
  assert.equal(packs.length, 18);
  for (const [at, out] of packs) {
    const axis = new Vector3(...out).normalize(), mouth = new Vector3(...at);
    // There is a pack just inboard of each mouth.
    const [face] = new Raycaster(mouth.clone().addScaledVector(axis, 3), axis.clone().negate()).intersectObject(ascraeus);
    assert.match(face.object.parent.name, /^(Outer d|D)rive/);
    assert.ok(face.distance < 5.5, `pack at ${at}`);
    // The core of the jet spreads about 20 degrees around the axis.
    const u = new Vector3().crossVectors(axis, new Vector3(0, 0, 1)), v = new Vector3().crossVectors(axis, u);
    for (let i = 0; i < 24; i++) for (const spread of [0, .18, .36]) {
      const a = i * Math.PI / 12;
      const ray = axis.clone().addScaledVector(u, spread * Math.cos(a)).addScaledVector(v, spread * Math.sin(a)).normalize();
      const hits = new Raycaster(mouth.clone().addScaledVector(axis, 1.5), ray).intersectObject(ascraeus);
      assert.equal(hits.length, 0, `exhaust from ${at} lands on ${hits[0]?.object.parent.name}`);
    }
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
    ['Ventral 1', 'Lower bow', -32, 352, 0],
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

test('Acheron turrets have open slots ahead and an ammunition bay behind', () => {
  for (const part of ['Dorsal 1', 'Dorsal 2', 'Ventral 1']) {
    const turret = ascraeus.getObjectByName(part);
    const { y, z } = turret.position;
    const axis = y + Math.sign(y) * 5.2;
    const box = bounds(turret);
    assert.ok(box.max.x - box.min.x < 19, part + ' width');
    // The bay swings inside the circle that the guns already need.
    assert.ok(Math.abs(box.max.z - (z + 26) * axialScale) < .01, part + ' tip');
    assert.ok(box.min.z > (z - 21) * axialScale && box.min.z < (z - 19) * axialScale, part + ' bay');
    for (const x of [-4.5, 4.5]) {
      const slot = bowDepth(ascraeus, part, x, axis);
      for (const sign of [-1, 1]) {
        assert.ok(bowDepth(ascraeus, part, x, axis + sign * 1.4) - slot > .9, `${part} slot at x=${x}`);
      }
    }
  }
});

test('both ships expose the instrument harness beneath the bow', () => {
  for (const [ship, part, z] of [[pavonis, 'Forecastle', 414], [ascraeus, 'Lower bow', 381.5]]) {
    for (const side of [-1, 1]) {
      const lens = verticalHit(ship, side * 13.5, z + 24.5, -1);
      const bed = verticalHit(ship, side * 13.5, z + 28.9, -1);
      assert.equal(lens?.object.parent.name, part);
      assert.ok(bed.point.y - lens.point.y > 1, ship.name + ' tracking camera');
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
