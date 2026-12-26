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

test('Scirocco exports the 200 m hull bow up with each assembly in place', async () => {
  const bytes = readFileSync(new URL('./scirocco.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  const [root] = scene.children;
  assert.equal(root.name, 'Scirocco');
  assert.equal(root.userData.lengthM, 200);
  const hull = bounds(scene);
  compare([hull.min.y, hull.max.y], [0, 200], 'stern and bow stations');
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
      compare(copy.geometry.attributes.position.array, mesh.geometry.attributes.position.array, label);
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

test('six separate breaching pods on each flank line up with boarding locks', () => {
  assert.equal(layout.podStations.length, 6);
  for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
    const bank = ship.getObjectByName(side + ' breaching pods');
    const across = z => ray([sign * 50, bank.position.y, z], [-sign, 0, 0]);
    for (const [i, z] of layout.podStations.entries()) {
      const [hatch] = across(z).intersectObject(ship);
      const [lock] = across(z).intersectObject(decks.getObjectByName('Boarding locks'));
      assert.equal(hatch?.object.parent.name, bank.name, side + ' hatch at ' + z);
      assert.ok(Math.abs(lock?.point.x - bank.position.x) < .5, side + ' lock at ' + z);
      if (i === 0) continue;
      const [gap] = across((z + layout.podStations[i - 1]) / 2).intersectObject(ship);
      assert.ok(gap.distance > hatch.distance + 1, side + ' separation at ' + z);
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
