import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { Box3, Matrix4, Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { poseBowCovers } from './bowCovers.mjs';
import { makeInterior } from './interior.mjs';
import { axialScale, lengthM, makeAcheron, makePavonis } from './model.mjs';
import {
  bowTubes, cornerDrive, deckhousePdcElevation, dock, flankDriveX, launch, lockY, lockZ, plateauHalf, raisedZ, spineEndZ,
  underbowRiseZ, wingEdge,
} from './stations.mjs';

const pavonis = makePavonis();
const ascraeus = makeAcheron();
const wings = [['Port wing', -1], ['Starboard wing', 1]];
const shutters = [['Upper shutters', 1], ['Lower shutters', -1]];
const sensorBanks = ['Port sensor bank', 'Center sensor bank', 'Starboard sensor bank'];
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
    assert.equal(copy.material.userData.casing, mesh.material.userData.casing, label);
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
    'Upper bow', 'Lower bow', 'Missile bank', ...sensorBanks, 'Superstructure',
    'Deckhouse outer plate', 'Kevlar blankets',
    'Port bow pivot', 'Port bow arms', 'Port bow cover', 'Starboard bow pivot', 'Starboard bow arms', 'Starboard bow cover',
    'Port inboard bow PDC', 'Port outboard bow PDC', 'Starboard inboard bow PDC', 'Starboard outboard bow PDC',
    'Port aft PDC', 'Port forward PDC', 'Starboard aft PDC', 'Starboard forward PDC',
    'Port lower aft PDC', 'Port lower forward PDC', 'Starboard lower aft PDC', 'Starboard lower forward PDC',
    'Port forward underbow PDC', 'Starboard forward underbow PDC',
    'Port outer underbow PDC', 'Starboard outer underbow PDC',
    'Port aft underbow PDC', 'Starboard aft underbow PDC',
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
    const [x, y] = ship === pavonis ? [39, 36] : [41, 32];
    assert.deepEqual(axes.sort(), [[x,y,0], [-x,y,0], [-x,-y,0], [x,-y,0]].sort());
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
  const ray = new Raycaster(new Vector3(x, y, lengthM + 50), new Vector3(0, 0, -1));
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

test('Acheron extends the two mandibles around the side banks while keeping the chin recessed', () => {
  const upper = bounds(ascraeus.getObjectByName('Upper bow'));
  const lower = bounds(ascraeus.getObjectByName('Lower bow'));
  assert.ok(Math.abs(upper.max.x - upper.min.x - 100) < 2);
  assert.ok(lower.max.x - lower.min.x < upper.max.x - upper.min.x);
  assert.ok(upper.max.z > lower.max.z && upper.max.z - lower.max.z < 10);
  for (const side of [-1, 1]) {
    assert.ok(bowDepth(ascraeus, 'Upper bow', side * 11, 12) > 462 * axialScale);
    const chin = bowDepth(ascraeus, 'Lower bow', side * 2, -17);
    assert.ok(chin < 456 * axialScale);
    // Probe the upright and the return below the optics on each side.
    for (const [x, y] of [[29, -11], [20, -18.7]]) {
      const lip = bowDepth(ascraeus, 'Lower bow', side * x, y);
      assert.ok(lip > 459 * axialScale && lip - chin > 3, 'short mandible at x=' + side * x);
    }
  }
});

test('Acheron exposes three separately selectable sensor banks in a stepped profile', () => {
  const center = bounds(ascraeus.getObjectByName('Center sensor bank'));
  // The rangefinder and the two X-ray telescopes occupy the higher middle bay.
  for (const [x, y] of [[0, -9.5], [0, -12.1], [-5, -10.2], [5, -10.2]]) {
    assert.ok(bowDepth(ascraeus, 'Center sensor bank', x, y) > 450 * axialScale);
  }
  for (const [name, side] of [['Port sensor bank', -1], ['Starboard sensor bank', 1]]) {
    const bank = ascraeus.getObjectByName(name);
    const outer = bounds(bank);
    assert.ok(!outer.intersectsBox(center), name + ' crosses the center bank');
    assert.ok(side * bank.getWorldDirection(new Vector3()).x > .1, name + ' must face outboard');
    assert.ok(outer.min.y < center.min.y - 2, name + ' must extend below the center');
    // The mirrored banks must each expose a camera, receiver and lower tracker.
    for (const [x, y] of [[13.8, -10.74], [20.1, -12], [12.2, -15], [17.6, -12.17]]) {
      assert.ok(bowDepth(ascraeus, name, side * x, y) > 450 * axialScale);
    }
  }
  // Rotation around vertical pins keeps these parts above all sensor sightlines.
  const top = Math.max(...sensorBanks.map(name => bounds(ascraeus.getObjectByName(name)).max.y));
  for (const side of ['Port', 'Starboard']) {
    for (const part of ['pivot', 'arms', 'cover']) {
      const name = side + ' bow ' + part;
      assert.ok(bounds(ascraeus.getObjectByName(name)).min.y > top, name + ' masks sensors');
    }
  }
});

test('Acheron swings both covers under the brow and clears all eight bores', () => {
  const ship = ascraeus.clone();
  ship.updateMatrixWorld(true);
  const bank = ship.getObjectByName('Missile bank');
  const brow = bounds(ship.getObjectByName('Upper bow'));
  const doors = [['Port', -1], ['Starboard', 1]].map(([name, side]) => ({
    side, cover: ship.getObjectByName(name + ' bow cover'),
    pivot: ship.getObjectByName(name + ' bow pivot'), arms: ship.getObjectByName(name + ' bow arms'),
  }));
  assert.equal(bowTubes.columns.length * bowTubes.rows.length, 8);
  function checkBores(open) {
    for (const x of bowTubes.columns) for (const y of bowTubes.rows) {
      const cover = doors.find(door => door.side * x > 0).cover;
      const lip = bowDepth(bank, bank.name, x, y + 2.34);
      assert.ok(Math.abs(lip - bowTubes.seatZ * axialScale) < .002);
      assert.ok(lip < brow.max.z);
      if (open) assert.equal(bowDepth(ship, bank.name, x, y + 2.34), lip);
      // Probe the center and just inside the rim, so partial obstructions fail.
      for (const [dx, dy] of [[0, 0], [-1.9, 0], [1.9, 0], [0, -1.9], [0, 1.9]]) {
        if (open) assert.ok(lip - bowDepth(ship, bank.name, x + dx, y + dy) > 6);
        else assert.ok(bowDepth(ship, cover.name, x + dx, y + dy) > lip);
      }
    }
  }

  // Work in metres after the hull's longitudinal scale. Keep the swept
  // plate separate from the projecting wrist, which runs beside the tubes.
  const triangle = new Triangle();
  function triangles(group, frame, visit) {
    for (const mesh of group.children) {
      const matrix = new Matrix4().multiplyMatrices(frame, mesh.matrixWorld);
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i += 3) {
        triangle.setFromAttributeAndIndices(positions, i, i+1, i+2);
        for (const point of [triangle.a, triangle.b, triangle.c]) point.applyMatrix4(matrix);
        visit(triangle);
      }
    }
  }
  // Only fixed triangles in the bow recess can enter the swing.
  const recess = new Box3(new Vector3(-35, -7, 440 * axialScale), new Vector3(35, 7, lengthM));
  const obstacles = [];
  for (const part of ['Upper bow', 'Lower bow', 'Missile bank', ...sensorBanks]) {
    triangles(ship.getObjectByName(part), new Matrix4(), tri => {
      if (recess.intersectsTriangle(tri)) obstacles.push([part, tri.clone()]);
    });
  }
  for (const door of doors) {
    const { pivot, arms, cover } = door;
    const base = pivot.getWorldPosition(new Vector3());
    const wrist = cover.getWorldPosition(new Vector3());
    const reach = arms.worldToLocal(wrist.clone());
    const plate = new Box3(), brackets = [new Box3(), new Box3()];
    triangles(cover, cover.matrixWorld.clone().invert(), ({ a,b,c }) => {
      const box = Math.min(a.z,b.z,c.z) + wrist.z < bowTubes.seatZ * axialScale ? brackets[a.y > 0 ? 1 : 0] : plate;
      box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    });
    // Align the arm envelope to the pin-to-pin axis, not the keel.
    const align = new Matrix4().makeRotationY(-Math.atan2(reach.x, reach.z));
    const bosses = [new Box3(), new Box3()], links = [new Box3(), new Box3()];
    triangles(arms, align.clone().multiply(arms.matrixWorld.clone().invert()), ({ a,b,c }) => {
      // The bearing boss is wider than the web and the wrist.
      const pair = Math.max(a.z,b.z,c.z) < 1.2 ? bosses : links;
      pair[a.y > 0 ? 1 : 0].expandByPoint(a).expandByPoint(b).expandByPoint(c);
    });
    Object.assign(door, { base, reach, plate, brackets, align, links, bosses });
  }

  checkBores(false);
  const poses = Array.from({ length: 13 }, (_, i) => i / 12);
  for (const fraction of [...poses, 1.1, .75, .5, .25, 0, -.1, NaN]) {
    const travel = Math.min(1, Math.max(0, fraction || 0));
    poseBowCovers(ship, fraction);
    ship.updateMatrixWorld(true);
    for (const { side, pivot, arms, cover, base, reach, plate, brackets, align, links, bosses } of doors) {
      const label = `${cover.name} at ${fraction}`;
      const angle = side * travel * Math.PI / 2;
      assert.ok(pivot.matrix.equals(ascraeus.getObjectByName(pivot.name).matrix), label + ' moved bearing');
      assert.ok(arms.getWorldPosition(new Vector3()).distanceTo(base) < 1e-6, label + ' pivot');
      for (const [part, yaw] of [[arms, angle], [cover, angle / 3]]) {
        const face = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        assert.ok(part.getWorldDirection(new Vector3()).distanceTo(face) < 1e-6, label + ' yaw ' + part.name);
      }
      const wrist = cover.getWorldPosition(new Vector3());
      assert.ok(arms.localToWorld(reach.clone()).distanceTo(wrist) < 1e-6, label + ' wrist');
      assert.ok(Math.abs(wrist.distanceTo(base) - reach.length()) < 1e-6, label + ' arm length');
      // Probe both links at their two pins and halfway along the web.
      for (const sign of [-1, 1]) {
        const up = new Vector3(0, sign, 0);
        for (const [point, part] of [[base, pivot], [wrist, cover]]) {
          const origin = point.clone().add(new Vector3(.1, sign * 2, 0));
          checkContact(part, arms, origin, up, 5);
          checkContact(arms, part, origin, up, 5);
        }
        const mid = base.clone().lerp(wrist, .5);
        const [web] = new Raycaster(mid, up).intersectObject(arms);
        assert.ok(web && Math.abs(web.distance - 4.25) < .8, label + ' missing arm');
      }
      const plateFrame = cover.matrixWorld.clone().invert();
      const armFrame = align.clone().multiply(arms.matrixWorld.clone().invert());
      // Each cylindrical boss turns in place. Its closed bounding box
      // already contains the entire circle swept about the vertical pin.
      const armBoxes = travel ? links : [...links, ...bosses];
      const coverBoxes = [plate, ...brackets];
      for (const [part, obstacle] of obstacles) {
        for (const [frame, boxes] of [[plateFrame, coverBoxes], [armFrame, armBoxes]]) {
          triangle.copy(obstacle);
          triangle.a.applyMatrix4(frame);
          triangle.b.applyMatrix4(frame);
          triangle.c.applyMatrix4(frame);
          assert.ok(!boxes.some(box => box.intersectsTriangle(triangle)), label + ' hits ' + part);
        }
      }
      // Project the two painted digits from their closed positions and
      // check the first surface the viewer sees looking down the bow.
      const closed = ascraeus.getObjectByName(cover.name);
      for (const dx of [-2.15, side < 0 ? 1.36 : 2.2]) {
        const mark = new Vector3(side * 10.39 + dx, .55, 461.405 * axialScale);
        const { x, y } = cover.localToWorld(closed.worldToLocal(mark));
        const ray = new Raycaster(new Vector3(x, y, lengthM + 50), new Vector3(0, 0, -1));
        const [hit] = ray.intersectObject(ship);
        assert.equal(hit?.object.parent.name, cover.name, label + ' stencil obscured');
        assert.equal(hit.object.material.name, 'stencil', label + ' stencil');
      }
      const face = bounds(cover);
      assert.ok(face.max.z < brow.max.z, label + ' ahead of brow');
      if (travel === 1) {
        assert.ok(Math.max(-face.min.x, face.max.x) < 32.5, label + ' outside beam');
        const center = cover.localToWorld(closed.worldToLocal(new Vector3(side * 11.25, 0, 459.35 * axialScale)));
        const [roof] = new Raycaster(center, new Vector3(0, 1, 0)).intersectObject(ship.getObjectByName('Upper bow'));
        assert.ok(roof?.point.y > face.max.y, label + ' outside brow');
        assert.ok(Math.abs(side * center.x - 25) < .5, label + ' parked center');
      }
      if (travel === 0) {
        for (const part of [cover, pivot, arms]) {
          const original = ascraeus.getObjectByName(part.name);
          assert.ok(part.matrix.equals(original.matrix), part.name + ' return');
          part.children.forEach((mesh, i) => assert.ok(mesh.matrix.equals(original.children[i].matrix), mesh.name + ' return'));
        }
      }
    }
    if (travel === 1) checkBores(true);
  }
  checkBores(false);
});

// Cast from inside each part towards the other. The two facing surfaces
// have to meet or overlap along the line joining them.
function checkContact(part, support, origin, direction, run) {
  const end = origin.clone().addScaledVector(direction, run);
  const [skin] = new Raycaster(origin, direction).intersectObject(support);
  const [mount] = new Raycaster(end, direction.clone().negate()).intersectObject(part);
  assert.ok(skin && mount && skin.distance + mount.distance <= run,
    `${part.name} gap to ${support.name} at z=${origin.z / axialScale}`);
}

test('Acheron has six exhausts in two triangles, with a radiator wing in each gap', () => {
  const drives = ascraeus.children.filter(group => /^(Drive|Outer drive) /.test(group.name));
  assert.equal(drives.length, 6);
  const keel = ascraeus.getObjectByName('Armored keel');
  for (const drive of drives) {
    assert.equal(bounds(drive).min.z, 0, drive.name);
    // Look in along each web or pylon, then out from inside the keel.
    const inward = new Vector3(-1, 0, 0).transformDirection(drive.matrixWorld);
    for (const z of [45, 76, 107]) {
      const axis = drive.localToWorld(new Vector3(0, 0, z));
      checkContact(drive, keel, axis, inward, 50);
    }
  }
  assert.deepEqual([1, 2].map(i => ascraeus.getObjectByName('Outer drive ' + i).position.toArray()), [[66, 0, 0], [-66, 0, 0]]);
  for (let i = 1; i <= 4; i++) {
    const wing = ascraeus.getObjectByName('Radiator wing ' + i);
    const box = bounds(wing);
    assert.ok(box.min.z > 30 * axialScale, 'ahead of the nozzles');
    assert.ok(Math.abs(Math.max(-box.min.x, box.max.x) - 110.5) < 1.5, wing.name + ' span');
    // Check the actual spar against both casings along the root.
    const outer = wing.position.x > 0 ? 'Outer drive 1' : 'Outer drive 2';
    for (const side of [-1, 1]) {
      const normal = new Vector3(0, side, 0).transformDirection(wing.matrixWorld);
      const drive = ascraeus.getObjectByName(normal.y * wing.position.y > 0 ? 'Drive ' + i : outer);
      for (const z of [45, 70, 97]) {
        const spar = wing.localToWorld(new Vector3(8.6, 0, z));
        checkContact(wing, drive, spar, normal, 15);
      }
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
  const { x, y } = cornerDrive(true);
  const packs = [];
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      packs.push([[s*x, t*(y+17.3), ahead], [0, t, 0]], [[s*x, t*(y+19.6), astern], [0, t, 0]]);
      packs.push([[s*(x+17.3), t*y, ahead], [s, 0, 0]], [[s*(flankDriveX+12.2), t*12.2, ahead], [s, t, 0]]);
    }
    packs.push([[s*(flankDriveX+19.6), 0, astern], [s, 0, 0]]);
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

test('the raised battery joins the reactor casing and clears the first turret', () => {
  const hump = ascraeus.getObjectByName('Superstructure');
  assert.equal(bounds(hump).max.y, 50);
  assert.equal(verticalHit(hump, 0, raisedZ)?.point.y, 50);
  const bow = ascraeus.getObjectByName('Upper bow');
  const forward = ascraeus.getObjectByName('Dorsal 1');
  // Only the pedestals rise above the existing roofs.
  assert.equal(verticalHit(bow, 0, forward.position.z - 14)?.point.y, 30);
  for (const sign of [-1, 1]) {
    const edge = raisedZ + sign * plateauHalf;
    assert.equal(verticalHit(hump, 0, edge - sign * .5)?.point.y, 46);
    assert.ok(verticalHit(hump, 0, edge + sign * .5)?.point.y < 46);
  }
  assert.equal(bounds(hump).min.z, spineEndZ * axialScale);
  const keel = ascraeus.getObjectByName('Armored keel');
  for (const x of [-12, 0, 12]) {
    assert.ok(verticalHit(keel, x, spineEndZ - .01)?.point.y >= 42, 'casing at x=' + x);
    assert.ok(verticalHit(hump, x, spineEndZ + .01)?.point.y >= 42, 'house at x=' + x);
  }
  assert.ok(bounds(hump).max.z < bounds(ascraeus.getObjectByName('Dorsal 1')).min.z);
  for (const [ship, z] of [[ascraeus, 157], [pavonis, 187]]) {
    const collar = verticalHit(ship, 0, z);
    assert.equal(collar.object.parent.name, 'Armored keel');
    assert.ok(collar.point.y > (ship === ascraeus ? 45 : 29));
  }
  // The old side walls stood above the lower rails. Check the whole
  // upper jaw, including both flanks, against the undersides of the guns.
  assert.ok(bounds(bow).max.y < 34);
  for (const [name, support, y, oldZ, shiftM] of [
    ['Dorsal 1', 'Upper bow', 33, 348, 6],
    ['Dorsal 2', 'Superstructure', 50, 297, -30],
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

test('Dorsal 2 has three flat shoulder ledges per side and a stepped fixed bearing seat', () => {
  const house = ascraeus.getObjectByName('Superstructure');
  const cover = ascraeus.getObjectByName('Deckhouse outer plate');
  for (const sign of [-1, 1]) {
    // From either end, climb from the deck to the bearing while staying on the centerline.
    for (const [offset, y] of [[22.4, 46], [18, 47.35], [13, 48.7], [7, 50]]) {
      const z = raisedZ + sign * offset;
      assert.ok(Math.abs(verticalHit(house, 0, z).point.y - y) < .01, 'bearing approach ' + z);
    }
    // Two distant points on each landing distinguish a ledge from a painted stripe.
    for (const [width, y] of [[24, 37.35], [20.8, 41.7], [17.55, 45.76]]) {
      for (const dx of [-.55, .55]) {
        const hit = verticalHit(cover, sign * (width + dx), raisedZ + 1);
        assert.ok(Math.abs(hit?.point.y - y) < .05 && hit.face.normal.y > .99, 'missing ledge at ' + y);
      }
    }
  }
});

// Pick through the whole ship, then look back along the six-barrel cluster.
function checkPdc(gun, out) {
  const rotor = gun.localToWorld(new Vector3(.05, 4.92, 0));
  const eye = rotor.clone().addScaledVector(out, 50);
  const [hit] = new Raycaster(eye, out.negate()).intersectObject(ascraeus);
  assert.equal(hit?.object.parent.name, gun.name);
  const a = deckhousePdcElevation;
  const axis = new Vector3(0, Math.sin(a), Math.cos(a)).transformDirection(gun.matrixWorld);
  const start = rotor.clone().addScaledVector(axis, lengthM);
  const [muzzle] = new Raycaster(start, axis.clone().negate()).intersectObject(ascraeus);
  assert.equal(muzzle?.object.parent.name, gun.name, gun.name + ' line of fire');
  assert.ok(lengthM - muzzle.distance > 3.5 * gun.scale.z, gun.name + ' barrel cluster');
  return axis;
}

test('Acheron exposes eight selectable PDCs around the raised battery and leaves the terrace clear', () => {
  const clearance = bounds(ascraeus.getObjectByName('Dorsal 2')).min.y;
  const guns = ascraeus.children.filter(part => part.name.endsWith(' PDC') && !part.name.endsWith('bow PDC'));
  assert.equal(guns.length, 8);
  for (const gun of guns) {
    const { name, position } = gun;
    assert.ok(bounds(gun).max.y < clearance, name + ' turret clearance');
    if (name.includes('lower')) assert.ok(position.y < 20 && Math.abs(position.x) > 26);
    else assert.ok(position.y > 35 && Math.abs(position.x) > 20);
    checkPdc(gun, new Vector3(Math.sign(position.x), 0, 0));
  }
  for (const offset of [9, 13, 17]) {
    const deck = verticalHit(ascraeus, 0, raisedZ + plateauHalf + offset);
    assert.ok(Math.abs(deck?.point.y - 37.4) < .01, 'forward terrace at ' + offset);
  }
});

test('Acheron staggers six chin guns with clear forward sightlines above Ventral 1', () => {
  const chin = ascraeus.getObjectByName('Lower bow');
  const [aft, turn, fore] = [-6, 0, 6].map(dz => verticalHit(chin, 0, underbowRiseZ + dz, -1).point.y);
  assert.ok(Math.abs(aft - turn) < .1 && fore - turn > 2, 'flat keel turning up behind the lips');
  const bore = ascraeus.getObjectByName('Ventral 1').localToWorld(new Vector3(4.5, 5.2, 26));
  for (const side of [-1, 1]) {
    assert.ok(verticalHit(ascraeus, side * 18, 457.5, -1).point.y > -21, 'bare lip');
    assert.ok(verticalHit(chin, side * 27.3, 390, -1)?.point.y < -31, 'missing side gun');
    assert.ok(verticalHit(chin, side * 27.3, 412, -1)?.point.y > -30, 'duplicate side gun');
  }
  const guns = ascraeus.children.filter(part => part.name.endsWith(' underbow PDC'));
  assert.equal(guns.length, 6);
  for (const gun of guns) {
    const { name, position } = gun;
    const side = name.startsWith('Port') ? -1 : 1;
    const [x, z] = name.includes('forward') ? [10.5, 445.5] : name.includes('outer') ? [16.7, 424.5] : [6.7, 403];
    assert.equal(position.x, side * x, name);
    assert.equal(position.z, z, name);
    assert.ok(bounds(gun).min.y >= bore.y + .3, name + ' level rail clearance');
    const inward = new Vector3(0, -1, 0).transformDirection(gun.matrixWorld);
    for (const dz of [-2, 2]) {
      checkContact(gun, chin, gun.localToWorld(new Vector3(0, .5, dz)), inward, 1.5);
    }
    const axis = checkPdc(gun, new Vector3(0, -1, 0));
    assert.ok(side * axis.x > 0 && axis.y < 0 && axis.z > .8, name + ' aim');

    // Check from the trunnion, excluding only the gun being trained.
    const pivot = gun.localToWorld(new Vector3(0, 4.92, 0));
    const others = ascraeus.children.filter(part => part !== gun);
    for (const dx of [-1, -.5, 0, .5, 1]) {
      const ray = new Raycaster(pivot, new Vector3(dx, 0, 1).normalize());
      assert.equal(ray.intersectObjects(others).length, 0, name + ' forward clearance ' + dx);
    }
  }
});

test('Acheron has a full forward turret sweep and a clear line of fire over it', () => {
  const forward = ascraeus.getObjectByName('Dorsal 1');
  const raised = ascraeus.getObjectByName('Dorsal 2');
  const house = ascraeus.getObjectByName('Superstructure');
  // The outboard muzzle corners sweep farther aft than the barrel length alone.
  const pivot = forward.getWorldPosition(new Vector3());
  let reach = 0;
  for (const mesh of forward.children) {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      // Yaw happens in ship space, before the final longitudinal scale.
      reach = Math.max(reach, Math.hypot(positions.getX(i), positions.getZ(i)));
    }
  }
  assert.ok(pivot.z - reach * axialScale > bounds(house).max.z, 'forward turret sweep intersects the superstructure');
  // From either quarter, both barrel centerlines now clear the house at
  // 30 degrees off the stern. Test the two offsets, not just the pivot.
  for (const yaw of [-Math.PI/6, Math.PI/6]) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const direction = new Vector3(s, 0, -c * axialScale).normalize();
    for (const x of [-4.5, 4.5]) {
      const origin = pivot.clone().add(new Vector3(x * c, 5.2, x * s * axialScale));
      assert.equal(new Raycaster(origin, direction).intersectObjects(ascraeus.children.filter(part => part !== forward)).length, 0);
    }
  }
  // Even the bottom of the raised mount sits above the highest forward fitting.
  assert.ok(bounds(raised).min.y > bounds(forward).max.y, 'raised battery clearance at zero elevation');
});

test('Acheron fires both raised railguns across the entire stern at zero elevation', () => {
  const raised = ascraeus.getObjectByName('Dorsal 2');
  const forward = ascraeus.getObjectByName('Dorsal 1');
  assert.ok(Math.abs(bounds(raised).max.y - bounds(forward).max.y - 17) < 1e-4, 'turret crown separation');

  // The open slots checked below stay at the same height through yaw.
  // Precise bounds use the actual world vertices, including the fin tips.
  // Keeping every other triangle below both bores covers all azimuths
  // between the beams, even obstructions too narrow for sampled rays.
  const bores = [-4.5, 4.5].map(x => raised.localToWorld(new Vector3(x, 5.2, 26)));
  for (const part of ascraeus.children) {
    if (part === raised) continue;
    const top = bounds(part).max.y;
    for (const bore of bores) {
      const gap = bore.y - top;
      assert.ok(gap >= 2, `rail x=${bore.x} clears ${part.name} by ${gap} m`);
    }
  }
});

test('both rotating dorsal cages leave the four magazine panels and the gunnery sight open', () => {
  for (const name of ['Dorsal 1', 'Dorsal 2']) {
    const turret = ascraeus.getObjectByName(name);
    function firstHit(x, y, z, dx, dy, dz) {
      const from = turret.localToWorld(new Vector3(x,y,z));
      return new Raycaster(from, new Vector3(dx,dy,dz)).intersectObject(turret)[0];
    }
    for (const side of [-1,1]) {
      const screen = firstHit(side*12, 5.6, -12, -side, 0, 0);
      assert.ok(Math.abs(screen.point.x) > 8.9, name + ' side screen');
      const bearing = firstHit(side*12, 1.15, .81, -side, 0, 0);
      assert.ok(Math.abs(bearing.point.x) > 8.4, name + ' traverse teeth');
      for (const z of [-11,-17]) {
        const panel = firstHit(side*3, 12, z, 0, -1, 0);
        const height = panel.point.y - turret.position.y;
        assert.ok(height > 7.6 && height < 9, name + ' open blow-off panel');
      }
    }
    assert.equal(firstHit(-.4,8.35,27,0,0,-1).object.material.name, 'lamp');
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
