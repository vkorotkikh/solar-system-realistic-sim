import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import layout from './layout.json' with { type: 'json' };
import { makeDecks, makeScirocco } from './model.mjs';

const ship = makeScirocco(), decks = makeDecks();
ship.updateMatrixWorld(true);
decks.updateMatrixWorld(true);
const bounds = node => new Box3().setFromObject(node, true);
const ray = (from, direction) => new Raycaster(new Vector3(...from), new Vector3(...direction));

function compare(actual, expected, label) {
  assert.equal(actual.length, expected.length, label);
  assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) < 1e-4), label);
}

// Measure from the chine independently of the mounted assemblies.
function flank(sign) {
  const up = new Vector3(-sign * 14.5, 21, 0).normalize();
  const out = new Vector3(sign * 21, 14.5, 0).normalize();
  const at = (t, depth, z) => new Vector3(sign * 31, -4, z).addScaledVector(up, t).addScaledVector(out, depth);
  return { out, at };
}

test('Scirocco exports the 200 m hull bow up with each assembly in place', async () => {
  const bytes = readFileSync(new URL('./scirocco.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  const [root] = scene.children;
  assert.equal(root.name, 'Scirocco');
  assert.equal(root.userData.lengthM, 200);
  const hull = bounds(scene);
  compare([hull.min.y, hull.max.y], [0, 200], 'stern and bow stations');
  assert.ok(hull.max.x - hull.min.x <= 72, 'overall beam');
  const groups = new Map(root.children.map(g => [g.userData.name, g]));
  assert.deepEqual([...groups.keys()].sort(), ship.children.map(g => g.name).sort());
  for (const name of ['Armored troop hull', 'Dorsal command spine', 'Bow armor',
    'Recessed bow launchers', 'Thrust frame', 'Port railgun', 'Starboard railgun']) {
    assert.ok(groups.has(name), name);
  }

  // A change inside a batch can leave its bounds unchanged. Compare the
  // vertex buffers and their placements through the +Z to +Y conversion.
  const bowUp = new Matrix4().makeRotationX(-Math.PI / 2);
  for (const group of ship.children) {
    const exported = groups.get(group.name);
    assert.ok(group.children.length > 0 && !group.userData.interior, group.name);
    assert.equal(exported.children.length, group.children.length, group.name);
    for (const mesh of group.children) {
      const label = mesh.name + ' differs from scirocco.glb. Run node build.mjs.';
      const copy = exported.children.find(m => m.material.name === mesh.material.name);
      assert.ok(copy?.isMesh, label);
      compare(copy.matrixWorld.elements, bowUp.clone().multiply(mesh.matrixWorld).elements, label);
      assert.equal(copy.geometry.index, null, label);
      for (const key of ['position', 'normal']) {
        compare(copy.geometry.attributes[key].array, mesh.geometry.attributes[key].array, label + ' ' + key);
      }
    }
  }
});

test('the bow and troop hull taper from a single chine into the dorsal spine', () => {
  // Sample bare armor clear of the flank fittings. The bow follows the
  // same section as the hull even though its front plate is raked.
  for (const sign of [-1, 1]) {
    function checkWidth(name, y, z, halfWidth) {
      const [hit] = ray([sign * 50, y, z], [-sign, 0, 0]).intersectObject(ship.getObjectByName(name));
      assert.ok(Math.abs(hit?.point.x - sign * halfWidth) < .05,
        `${name} at y=${y}, z=${z}: expected x=${sign * halfWidth}, got ${hit?.point.x}`);
    }
    for (const y of [-18, -12, -4.1, 0, 4, 10, 16]) {
      const halfWidth = 31 - Math.abs(y + 4) * (y < -4 ? 10 / 16 : 14.5 / 21);
      checkWidth('Armored troop hull', y, 177, halfWidth);
      checkWidth('Bow armor', y, 184 + .32 * y - .1, halfWidth);
    }
    for (const y of [19, 24, 30]) {
      checkWidth('Dorsal command spine', y, 151, 16.6 - (y - 17.7) * 8.7 / 12.7);
    }
  }
});

test('the bow view shows high shoulders and a launcher recess narrowing toward the brow', () => {
  for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
    const fromBow = (x, y) => ray([sign * x, y, 210], [0, 0, -1]).intersectObject(ship)[0];
    // The railguns project beyond the chine, with clear space below them.
    assert.equal(fromBow(33, 19)?.object.parent.name, side + ' railgun');
    assert.ok(!fromBow(33, 2), side + ' shoulder');
    for (const [y, inside, outside] of [[7, 19.4, 21.5], [12, 16.55, 18.45]]) {
      const recess = fromBow(inside, y), cheek = fromBow(outside, y);
      assert.equal(recess?.object.parent.name, 'Recessed bow launchers');
      assert.equal(cheek?.object.parent.name, 'Bow armor');
      assert.ok(cheek.point.z - recess.point.z > 1, 'recess depth at y=' + y);
    }
  }
});

test('both railgun bearings sit flat against the sloped shoulders and the rails point forward', () => {
  const armor = ship.getObjectByName('Armored troop hull');
  const normal = hit => hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
    const gun = ship.getObjectByName(side + ' railgun');
    const { out, at } = flank(sign);
    compare(gun.position.toArray(), at(20.1, 8.4, 69).toArray(), side + ' seat');
    const housing = gun.clone();
    housing.position.set(0, 0, 0);
    housing.quaternion.identity();
    const local = bounds(housing);
    assert.ok(local.max.y > 9.8 && local.max.y < 10.1, side + ' full-height housing and sight');
    const box = bounds(gun);
    assert.ok(box.max.y <= 26.2 && Math.max(-box.min.x, box.max.x) <= 36, side + ' turret envelope');
    compare(new Vector3(0, 1, 0).transformDirection(gun.matrixWorld).toArray(),
      out.toArray(), side + ' bearing axis');
    compare(gun.getWorldDirection(new Vector3()).toArray(), [0, 0, 1], side + ' firing axis');

    // Probe the two mating surfaces at four points around the race. A gun
    // pivot alone can touch the shoulder while the edge of its base floats.
    for (const [x, z] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) {
      const probe = y => gun.localToWorld(new Vector3(x, y, z));
      const [seat] = new Raycaster(probe(10), out.clone().negate()).intersectObject(armor);
      const [race] = new Raycaster(probe(-2), out).intersectObject(gun);
      const label = side + ' bearing at ' + [x, z];
      assert.ok(seat && race, label);
      assert.ok(normal(seat).dot(out) > .9999 && normal(race).dot(out) < -.9999, label);
      const inset = seat.point.sub(race.point).dot(out);
      assert.ok(inset >= -1e-4 && inset <= .4, label + ' inset ' + inset);
    }

    // Sight down the channel from the bow. Both rails end at station 90,
    // with an uninterrupted gap back to the mantlet.
    for (const offset of [-.5, 0, .5]) {
      const { x, y } = gun.localToWorld(new Vector3(0, 5.85 + offset, 0));
      const [hit] = ray([x, y, 210], [0, 0, -1]).intersectObject(ship);
      assert.equal(hit?.object.parent.name, gun.name);
      if (offset === 0) assert.ok(hit.point.z < 79, side + ' clear channel');
      else assert.ok(Math.abs(hit.point.z - 90) < 1e-4, side + ' muzzle');
    }
  }
});

test('four open drive bells meet the stern plane on the flight axes', () => {
  assert.equal(layout.nozzles.length, 4);
  layout.nozzles.forEach(([x, y], i) => {
    const drive = ship.getObjectByName('Drive ' + (i + 1));
    assert.deepEqual(drive.position.toArray(), [x, y, 0]);
    const depth = dx => ray([x + dx, y, -1], [0, 0, 1]).intersectObject(drive)[0]?.point.z;
    assert.ok(depth(0) > layout.nozzleRadiusM, drive.name + ' throat');
    assert.ok(Math.abs(depth(layout.nozzleRadiusM + .2)) < 1e-4, drive.name + ' rim');
  });
});

test('six recessed pods on each flank meet the boarding locks normal to the sloped armor', () => {
  assert.equal(layout.podStations.length, 6);
  const locks = decks.getObjectByName('Boarding locks');
  const armor = ship.getObjectByName('Armored troop hull');
  for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
    const bank = ship.getObjectByName(side + ' breaching pods');
    const { out, at } = flank(sign);
    const toArmor = 20, toFloor = toArmor + 1.45;
    const across = (z, offset = 0) => new Raycaster(at(5.5 + offset, toArmor, z), out.clone().negate());
    const facesOut = hit => hit.face.normal.clone().transformDirection(hit.object.matrixWorld).dot(out) > .9999;
    for (const [i, z] of layout.podStations.entries()) {
      const label = side + ' at ' + z;
      const axis = across(z);
      const [hatch] = axis.intersectObject(ship);
      assert.equal(hatch?.object.parent.name, bank.name, label);
      assert.ok(facesOut(hatch) && Math.abs(hatch.distance - toArmor) < .2, 'flush hatch ' + label);
      for (const edge of [-1, 1]) {
        const [collar] = across(z, edge * 2.65).intersectObject(ship);
        const [skin] = across(z, edge * 4.3).intersectObject(armor);
        assert.equal(collar?.object.parent.name, bank.name, label);
        assert.ok(facesOut(collar) && collar.distance > hatch.distance && collar.distance < toArmor + .2,
          'recessed collar ' + label);
        assert.ok(skin && facesOut(skin) && Math.abs(skin.distance - toArmor) < 1e-4, 'slot edge ' + label);
      }
      // Check both sides of each lock cap so an offset tube cannot pass
      // merely by crossing the center ray. No hull plate spans the socket.
      for (const probe of [axis, across(z, -2.9), across(z, 2.9), across(z - 2.9), across(z + 2.9)]) {
        const [lock] = probe.intersectObject(locks);
        assert.ok(lock && facesOut(lock) && Math.abs(lock.distance - toFloor) < 1e-4, 'lock ' + label);
        assert.ok(!probe.intersectObject(armor).some(hit => hit.distance < lock.distance - 1e-4), 'socket ' + label);
      }
      if (i === 0) continue;
      const [gap] = across((z + layout.podStations[i - 1]) / 2).intersectObject(ship);
      assert.equal(gap?.object.parent.name, bank.name, 'recess floor ' + label);
      assert.ok(Math.abs(gap.distance - toFloor) < 1e-4 && gap.distance > hatch.distance + 1, 'separation ' + label);
    }
  }
});

// Batches contain non-indexed triangles. The saddles reach inside each
// craft's overall bounds, so check the smaller boxes of individual faces.
function* faceBoxes(group) {
  const vertex = new Vector3();
  for (const mesh of group.children) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const box = new Box3();
      for (let j = i; j < i + 3; j++) {
        box.expandByPoint(vertex.fromBufferAttribute(p, j).applyMatrix4(mesh.matrixWorld));
      }
      yield box;
    }
  }
}

test('three dropships seal to their cradles and can unberth independently', () => {
  const bay = ship.getObjectByName('Ventral launch bay');
  assert.equal(layout.dropshipStations.length, 3);
  layout.dropshipStations.forEach((z, i) => {
    const craft = ship.getObjectByName('Dropship ' + (i + 1));
    const [seal] = ray([0, -60, z], [0, 1, 0]).intersectObject(bay);
    const [hatch] = ray([0, 0, z], [0, -1, 0]).intersectObject(craft);
    compare(craft.position.toArray(), [0, seal.point.y, z], craft.name);
    assert.ok(hatch.point.distanceTo(seal.point) < 1e-4, craft.name + ' seal');
    assert.ok(craft.getWorldDirection(new Vector3()).y < -.9999, craft.name);

    // Sweep all the way out along -Y, allowing contact at the seal.
    const corridor = bounds(craft);
    corridor.min.y = -Infinity;
    corridor.max.y -= 1e-4;
    const sweep = [...faceBoxes(craft)];
    for (const box of sweep) box.min.y = -Infinity;
    for (const part of ship.children) {
      if (part === craft || !corridor.intersectsBox(bounds(part))) continue;
      for (const box of faceBoxes(part)) {
        if (!corridor.intersectsBox(box)) continue;
        assert.ok(!sweep.some(face => face.intersectsBox(box)), craft.name + ' hits ' + part.name);
      }
    }
  });
});

test('the cutaway fits the tanks aft of the pressure hull and outfits every occupied deck', () => {
  const pressure = decks.getObjectByName('Pressure decks and lift');
  const tanks = decks.getObjectByName('CO₂ tanks and power trunk');
  const { tankAftM, tankLengthM, tankRadiusM } = layout;
  assert.ok(bounds(tanks).max.z < bounds(pressure).min.z);
  assert.equal(layout.tankAxes.length, 4);
  for (const [x, y] of layout.tankAxes) {
    const [aft] = ray([x, y, 0], [0, 0, 1]).intersectObject(tanks);
    const [fore] = ray([x, y, 200], [0, 0, -1]).intersectObject(tanks);
    // Measure between the reinforcing rings.
    const [wall] = ray([0, y, tankAftM + tankLengthM / 3], [Math.sign(x), 0, 0]).intersectObject(tanks);
    compare([aft.point.z, fore.point.z - aft.point.z, Math.abs(x - wall.point.x)],
      [tankAftM, tankLengthM, tankRadiusM], 'tank at ' + [x, y]);
  }
  assert.deepEqual([layout.troopDecks.length, layout.crewDecks.length], [8, 2]);
  const through = ray([6, 5, 200], [0, 0, -1]);
  const floors = through.intersectObject(pressure);
  for (const [name, stations] of [['Troop decks', layout.troopDecks], ['Crew quarters', layout.crewDecks]]) {
    const rooms = decks.children.find(g => g.name.startsWith(name));
    assert.ok(bounds(pressure).containsBox(bounds(rooms)), name);
    const hits = through.intersectObject(rooms);
    for (const z of stations) {
      assert.ok(floors.some(hit => Math.abs(hit.point.z - z) < 1e-4), 'floor at ' + z);
      assert.ok(hits.some(hit => hit.point.z > z + .5 && hit.point.z < z + 3), name + ' at ' + z);
    }
  }
});
