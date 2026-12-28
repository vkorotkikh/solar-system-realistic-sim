import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Group, Matrix4, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { makeDecks, makeScirocco } from './model.mjs';
import { pressureRoom } from './interior.mjs';
import { lander, landingRamp, landingStations } from './dropshipHull.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { engineeringScreens, engineeringSeats } from './engineeringStations.mjs';
import { carrierDecks, deckSection } from './deckTour.mjs';

// Inspect individual fittings before the material batches erase their outlines.
// A whole component must fit between the same two slabs and clear the lift.
const marineQuarters = 'Marine quarters and Force Recon';
const inventory = new Map(), occupied = new Set(), misplaced = [];
const carrier = makeScirocco(), decks = makeDecks(root => {
  const [bottomLeft, , chine, shoulder] = pressureRoom;
  const slope = (chine.x - shoulder.x) / (shoulder.y - chine.y);
  const p = new Vector3(), box = new Box3();
  root.updateMatrixWorld(true);
  for (const name of [marineQuarters, 'Crew quarters', 'Training and briefing', 'Recreation and mess',
    'Medical, services and engineering', 'Flight control and avionics']) {
    const rooms = root.children.find(group => group.name.startsWith(name));
    assert.ok(rooms, name);
    for (const part of rooms.children) {
      box.makeEmpty();
      let outside = false;
      const vertices = part.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        p.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld);
        box.expandByPoint(p);
        const wall = chine.x - slope * Math.max(0, p.y - chine.y);
        if (Math.abs(p.x) > wall + 1e-4 || p.y < bottomLeft.y || p.y > shoulder.y) outside = true;
      }
      const { min, max } = box;
      const deck = carrierDecks.find(d => min.z >= d.z - 1e-4);
      const inLift = min.x < 2 && max.x > -2 && min.y < 2 && max.y > -2;
      if (!deck || max.z > deck.z + deck.height - .24 + 1e-4 || outside || inLift) {
        misplaced.push(name + ' at ' + part.position.toArray());
        continue;
      }
      if (max.z > deck.z + .5) occupied.add(deck.id);
      if (part.geometry.type !== 'BoxGeometry') continue;
      // Orient transverse bunks lengthwise for the same measurement in both layouts.
      const { x, y, z } = part.scale;
      const key = [deck.z, Math.max(x, y), Math.min(x, y), z].join();
      if (!inventory.has(key)) inventory.set(key, []);
      inventory.get(key).push(part.position);
    }
  }
});
// Compare the export and mating surfaces in metres. Shared geometry lets
// us also inspect the original hull stations and individual deck plans
// without changing world transforms under the export's asynchronous load.
const mountedDecks = decks.clone(), drawing = carrier.clone();
mountedDecks.position.z = layout.deckOffsetM;
drawing.scale.setScalar(1);
carrier.updateMatrixWorld(true);
mountedDecks.updateMatrixWorld(true);
drawing.updateMatrixWorld(true);
decks.updateMatrixWorld(true);
const bounds = node => new Box3().setFromObject(node, true);
const ray = (from, direction) => new Raycaster(new Vector3(...from), new Vector3(...direction));
const fittings = (z, length, width, height) => inventory.get([z, length, width, height].join()) ?? [];
const count = (...dimensions) => fittings(...dimensions).length;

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

test('the 265 m carrier weighs 88,000 tonnes dry and keeps its occupied decks at human scale', () => {
  assert.deepEqual([layout.lengthM, layout.referenceLengthM, layout.dryMassT, layout.deckOffsetM],
    [265, 200, 88000, 28]);
  assert.deepEqual([carrier.userData.lengthM, carrier.userData.dryMassT], [265, 88000]);
  const hull = bounds(carrier);
  compare([hull.min.z, hull.max.z], [0, 265], 'physical stern and bow');
  compare(carrier.scale.toArray(), [1.325, 1.325, 1.325], 'hull scale');
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
  const floors = ray([6, 5, 265], [0, 0, -1]).intersectObject(pressure);
  for (const { id, z, height, stationM } of carrierDecks) {
    const room = mountedDecks.getObjectByName(id);
    compare(room.getWorldScale(new Vector3()).toArray(), [1, 1, 1], id + ' fittings');
    const floor = z + layout.deckOffsetM, box = bounds(room);
    assert.equal(stationM, floor, id + ' lift directory');
    assert.ok(floors.some(hit => Math.abs(hit.point.z - floor) < 1e-4), id + ' floor station');
    assert.ok(box.min.z >= floor - 1e-4 && box.max.z <= floor + height - .24 + 1e-4, id + ' between slabs');
  }
});

test('the enlarged hull framing reaches the unscaled pressure vessel on both sides', () => {
  const framing = mountedDecks.getObjectByName('Hull framing and service lines');
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
  for (const side of [-1, 1]) for (const station of [94, 118, 142]) {
    const z = station * hullScale;
    for (const y of [3.55 * hullScale, -9.05 * hullScale]) {
      const [saddle] = ray([0, y, z], [side, 0, 0]).intersectObject(framing);
      const [wall] = ray([side * 21, y, z], [-side, 0, 0]).intersectObject(pressure);
      compare([saddle?.point.x, wall?.point.x], [side * 20, side * 20], 'saddle at ' + [side, y, z]);
    }
  }
});

test('Scirocco exports the 265 m hull bow up with each assembly in place', async () => {
  const bytes = readFileSync(new URL('./scirocco.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  const [root] = scene.children;
  assert.equal(root.name, 'Scirocco');
  assert.equal(root.userData.lengthM, 265);
  assert.equal(root.userData.dryMassT, 88000);
  const hull = bounds(scene);
  compare([hull.min.y, hull.max.y], [0, 265], 'stern and bow stations');
  assert.ok(hull.max.x - hull.min.x <= 72 * hullScale, 'overall beam');
  const groups = new Map(root.children.map(g => [g.userData.name, g]));
  assert.deepEqual([...groups.keys()].sort(), carrier.children.map(g => g.name).sort());
  for (const name of ['Armored troop hull', 'Dorsal command spine', 'Bow armor',
    'Recessed bow launchers', 'Thrust frame', 'Port railgun', 'Starboard railgun']) {
    assert.ok(groups.has(name), name);
  }

  // A change inside a batch can leave its bounds unchanged. Compare the
  // vertex buffers and their placements through the +Z to +Y conversion.
  const bowUp = new Matrix4().makeRotationX(-Math.PI / 2);
  for (const group of carrier.children) {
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

test('the forecastle has a raked red rim and two projecting lips around the centre notch', () => {
  function check(x, y, material, inset) {
    const [face] = ray([x * hullScale, y * hullScale, 270], [0, 0, -1]).intersectObject(carrier);
    const label = 'forecastle at ' + [x, y];
    assert.equal(face?.object.parent.name, 'Dorsal command spine', label);
    assert.equal(face.object.material.name, material, label);
    const rake = (y - 17.7) * 6.75 / 12.7;
    compare([face.point.z], [265 - (rake + inset) * hullScale], label);
  }
  check(0, 18.6, 'black', .83);
  for (const side of [-1, 1]) {
    check(side * 8, 18.6, 'slate', 0);
    check(side * 11.1, 18.6, 'oxide', 0);
    check(side * 3.5, 29.8, 'oxide', 0);
  }
});

test('all ten launch tubes reach their bow housings ahead of the flight deck ceiling', () => {
  const tubes = mountedDecks.getObjectByName('Forward launch tubes and magazines');
  const launchers = carrier.getObjectByName('Recessed bow launchers');
  const ceiling = bounds(mountedDecks.getObjectByName('Pressure decks and lift')).max.z;
  const mouth = 180.8 * hullScale;
  compare([ceiling, bounds(tubes).min.z], [200, 200], 'pressure cap and aft magazine wall');
  for (const [pitch, y, radius] of [[6.5, 8.9, 2.68], [5.26, 13.48, 1.14]]) {
    for (let i = -2; i <= 2; i++) for (const side of [-1, 1]) {
      // Sample both edges of the annular mouth from opposite directions.
      const x = (i * pitch + side * radius * .9) * hullScale;
      const [rim] = ray([x, y * hullScale, 265], [0, 0, -1]).intersectObject(tubes);
      const [seat] = ray([x, y * hullScale, mouth - .4], [0, 0, 1]).intersectObject(launchers);
      compare([rim?.point.z, seat?.point.z], [mouth, mouth], 'launcher at ' + [x, y * hullScale]);
    }
  }
});

test('the bow and troop hull taper from a single chine into the dorsal spine', () => {
  // Sample bare armor clear of the flank fittings. The bow follows the
  // same section as the hull even though its front plate is raked.
  for (const sign of [-1, 1]) {
    function checkWidth(name, y, z, halfWidth) {
      const [hit] = ray([sign * 50, y, z], [-sign, 0, 0]).intersectObject(drawing.getObjectByName(name));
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
    const fromBow = (x, y) => ray([sign * x, y, 210], [0, 0, -1]).intersectObject(drawing)[0];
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
  const armor = drawing.getObjectByName('Armored troop hull');
  const normal = hit => hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
    const gun = drawing.getObjectByName(side + ' railgun');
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
      const [hit] = ray([x, y, 210], [0, 0, -1]).intersectObject(drawing);
      assert.equal(hit?.object.parent.name, gun.name);
      if (offset === 0) assert.ok(hit.point.z < 79, side + ' clear channel');
      else assert.ok(Math.abs(hit.point.z - 90) < 1e-4, side + ' muzzle');
    }
  }
});

test('four open drive bells meet the stern plane on the flight axes', () => {
  assert.equal(layout.nozzles.length, 4);
  layout.nozzles.forEach(([x, y], i) => {
    const drive = drawing.getObjectByName('Drive ' + (i + 1));
    assert.deepEqual(drive.position.toArray(), [x, y, 0]);
    const depth = dx => ray([x + dx, y, -1], [0, 0, 1]).intersectObject(drive)[0]?.point.z;
    assert.ok(depth(0) > layout.nozzleRadiusM, drive.name + ' throat');
    assert.ok(Math.abs(depth(layout.nozzleRadiusM + .2)) < 1e-4, drive.name + ' rim');
  });
});

test('six recessed pods on each flank meet the boarding locks normal to the sloped armor', () => {
  assert.equal(layout.podStations.length, 6);
  const locks = mountedDecks.getObjectByName('Boarding locks');
  const armor = carrier.getObjectByName('Armored troop hull');
  for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
    const bank = carrier.getObjectByName(side + ' breaching pods');
    const { out, at } = flank(sign);
    const toArmor = 20 * hullScale, toFloor = toArmor + 1.45 * hullScale;
    const across = (z, offset = 0) =>
      new Raycaster(at(5.5 + offset, 20, z).multiplyScalar(hullScale), out.clone().negate());
    const facesOut = hit => hit.face.normal.clone().transformDirection(hit.object.matrixWorld).dot(out) > .9999;
    for (const [i, z] of layout.podStations.entries()) {
      const label = side + ' at ' + z;
      const axis = across(z);
      const [hatch] = axis.intersectObject(carrier);
      assert.equal(hatch?.object.parent.name, bank.name, label);
      assert.ok(facesOut(hatch) && Math.abs(hatch.distance - toArmor) < .2, 'flush hatch ' + label);
      for (const edge of [-1, 1]) {
        const [collar] = across(z, edge * 2.65).intersectObject(carrier);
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
      const [gap] = across((z + layout.podStations[i - 1]) / 2).intersectObject(carrier);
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
  const bay = carrier.getObjectByName('Ventral launch bay');
  assert.equal(layout.dropshipStations.length, 3);
  assert.equal(layout.dropshipLengthM, 20);
  assert.equal(carrier.children.filter(g => /^Dropship \d+$/.test(g.name)).length, 3);
  layout.dropshipStations.forEach((station, i) => {
    const z = station * hullScale;
    const craft = carrier.getObjectByName('Dropship ' + (i + 1));
    const [seal] = ray([0, -60, z], [0, 1, 0]).intersectObject(bay);
    const [hatch] = ray([0, 0, z], [0, -1, 0]).intersectObject(craft);
    compare(craft.getWorldPosition(new Vector3()).toArray(), [0, seal.point.y, z], craft.name);
    compare(craft.getWorldScale(new Vector3()).toArray(), [1, 1, 1], craft.name + ' scale');
    assert.ok(hatch.point.distanceTo(seal.point) < 1e-4, craft.name + ' seal');
    assert.ok(craft.getWorldDirection(new Vector3()).y < -.9999, craft.name);

    // Sweep all the way out along -Y, allowing contact at the seal.
    const corridor = bounds(craft);
    compare([corridor.max.y, corridor.min.y], [seal.point.y, seal.point.y - layout.dropshipLengthM],
      craft.name + ' docking seal to nose');
    corridor.min.y = -Infinity;
    corridor.max.y -= 1e-4;
    const sweep = [...faceBoxes(craft)];
    for (const box of sweep) box.min.y = -Infinity;
    for (const part of carrier.children) {
      if (part === craft || !corridor.intersectsBox(bounds(part))) continue;
      for (const box of faceBoxes(part)) {
        if (!corridor.intersectsBox(box)) continue;
        assert.ok(!sweep.some(face => face.intersectsBox(box)), craft.name + ' hits ' + part.name);
      }
    }
  });
});

test('ventral boarding passages join the scaled berths between the occupied deck slabs', () => {
  const locks = mountedDecks.getObjectByName('Boarding locks');
  for (const station of layout.dropshipStations) {
    const berth = station * hullScale;
    const deck = carrierDecks.find(d => d.stationM <= berth);
    // Probe just outside the pressure wall and at the opposite end of
    // the sleeve. Each centreline must slope from the deck to the berth.
    for (const [y, z] of [[-14.9, deck.stationM + deck.height / 2], [1.02 - 20 * hullScale, berth]]) {
      for (const side of [-1, 1]) {
        const [wall] = ray([0, y, z], [0, 0, side]).intersectObject(locks);
        assert.ok(Math.abs(wall?.distance - 1.58) < .01, 'passage at ' + [y, z]);
      }
    }
  }
});

test('each dropship fits twelve Marines and four Goliaths below four flight stations', () => {
  const craft = lander();
  dropshipInterior(craft);
  craft.updateMatrixWorld(true);
  const seats = craft.children.filter(g => g.name.startsWith('Marine seat '));
  const clamps = craft.children.filter(g => g.name === 'Goliath clamp');
  const crew = craft.children.filter(g => g.name === 'Flight station');
  assert.deepEqual([layout.dropshipSeats, layout.dropshipClamps, layout.dropshipCrew], [12, 4, 4]);
  assert.deepEqual([seats.length, clamps.length, crew.length],
    [layout.dropshipSeats, layout.dropshipClamps, layout.dropshipCrew]);
  assert.equal(clamps.length * layout.dropshipStations.length, layout.forceRecon);
  assert.equal(seats.filter(g => g.getObjectByName('Folded pan')).length, 2);
  const places = [];
  for (const seat of [...seats, ...crew]) {
    assert.ok(seat.getObjectByName('Harness frame'), seat.name);
    const pan = seat.getObjectByName('Seat pan') || seat.getObjectByName('Folded pan');
    assert.ok(pan, seat.name);
    places.push(bounds(pan));
  }
  for (const rack of clamps) {
    const suit = bounds(rack.getObjectByName('Goliath'));
    assert.ok(suit.max.y - suit.min.y > 2.2, 'full-height powered suit');
    places.push(suit);
  }
  for (const [i, box] of places.entries()) {
    assert.ok(!places.slice(0, i).some(other => other.intersectsBox(box)), 'separate seats and suits');
  }
  const cabin = new Box3(new Vector3(-2.25, -2.58, 4.6), new Vector3(2.25, .03, 13.7));
  const cockpit = new Box3(new Vector3(-2.15, .25, 2.8), new Vector3(2.15, 2.65, 8.72));
  for (const g of [...seats, ...clamps]) assert.ok(cabin.containsBox(bounds(g)), g.name);
  for (const g of crew) assert.ok(cockpit.containsBox(bounds(g)), g.name);
});

test('the docked cutaway keeps all suits in the D13 shop until the deployment view', () => {
  const craft = lander();
  dropshipInterior(craft, false, false);
  assert.equal(craft.getObjectByName('Goliath'), undefined);
  assert.equal(craft.children.filter(g => g.name === 'Goliath clamp').length, layout.dropshipClamps);
});

test('deploying the landing gear and ramp clears the jets and opens the forward airlock', () => {
  const { y, z, run, drop } = landingRamp;
  assert.equal(landingStations.length, 2);
  for (const open of [false, true]) {
    const craft = lander(open);
    dropshipInterior(craft, open);
    craft.updateMatrixWorld(true);
    for (const side of [-1, 1]) for (const [jet, station, skid] of landingStations) {
      const beneath = x => ray([side * x, -6, station], [0, 1, 0]).intersectObject(craft)[0]?.point.y;
      compare([beneath(skid), beneath(jet - .7), beneath(jet + .7)],
        [open ? -4.94 : -3.78, -3.61, -3.61], 'pad and nozzle at ' + [side, station]);
    }
    for (const x of [-.95, .95]) {
      for (const height of [.13, 2.24]) {
        const hits = ray([x, y + height, 4.8], [0, 0, 1]).intersectObject(craft);
        if (open) assert.equal(hits.length, 0, 'clear of seats, clamps and doors');
        else compare(hits.slice(0, 2).map(hit => hit.point.z), [13.77, 16.57], 'both airlock doors');
      }
      if (!open) continue;
      for (const t of [.1, .5, .9]) {
        const [tread] = ray([x, y + 1, z + t * run], [0, -1, 0]).intersectObject(craft);
        assert.ok(Math.abs(tread?.point.y - (y - t * drop)) < .04, 'ramp surface');
      }
    }
  }
});

test('the four enlarged CO₂ tanks fit aft of the pressure hull', () => {
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
  const tanks = mountedDecks.getObjectByName('CO₂ tanks and power trunk');
  const start = layout.tankAftM * hullScale, length = layout.tankLengthM * hullScale;
  assert.ok(bounds(tanks).max.z < bounds(pressure).min.z);
  assert.equal(layout.tankAxes.length, 4);
  for (const axis of layout.tankAxes) {
    const [x, y] = axis.map(v => v * hullScale);
    const [aft] = ray([x, y, 0], [0, 0, 1]).intersectObject(tanks);
    const [fore] = ray([x, y, layout.lengthM], [0, 0, -1]).intersectObject(tanks);
    // Measure between the reinforcing rings.
    const [wall] = ray([0, y, start + length / 3], [Math.sign(x), 0, 0]).intersectObject(tanks);
    compare([aft.point.z, fore.point.z - aft.point.z, Math.abs(x - wall.point.x)],
      [start, length, layout.tankRadiusM * hullScale], 'tank at ' + [x, y]);
  }
});

test('the cutaway outfits every occupied deck inside the pressure hull', () => {
  const pressure = decks.getObjectByName('Pressure decks and lift');
  assert.deepEqual([layout.troopDecks.length, layout.crewDecks.length, layout.watchDecks.length], [3, 2, 5]);
  const through = ray([-6, 5, 200], [0, 0, -1]);
  const floors = through.intersectObject(pressure);
  const crewStations = [...layout.crewDecks, ...layout.watchDecks];
  for (const [name, stations] of [[marineQuarters, layout.troopDecks], ['Crew quarters', crewStations]]) {
    const rooms = decks.children.find(g => g.name.startsWith(name));
    assert.ok(bounds(pressure).containsBox(bounds(rooms)), name);
    const hits = through.intersectObject(rooms);
    for (const z of stations) {
      assert.ok(floors.some(hit => Math.abs(hit.point.z - z) < 1e-4), 'floor at ' + z);
      assert.ok(hits.some(hit => hit.point.z > z + .5 && hit.point.z < z + 3), name + ' at ' + z);
    }
  }
});

test('the crew and marines have dedicated berths, washrooms and enough dining places', () => {
  let crewBerths = 0, marineBerths = 0;
  for (const z of [...layout.crewDecks, ...layout.watchDecks, ...layout.troopDecks]) {
    const troop = layout.troopDecks.includes(z);
    const berths = count(z, 2.12, .96, .14);
    assert.equal(berths, layout.watchDecks.includes(z) ? 72 : 48, 'full-length mattresses at ' + z);
    assert.equal(count(z, 2, 2, .14), troop ? 8 : 24, 'wet head floors at ' + z);
    if (troop) {
      marineBerths += berths;
      const couches = count(z, 1.86, 1.37, .22) + count(z, 1.86, 1, .22);
      assert.equal(couches, 0, 'no separate crash couches at ' + z);
      assert.equal(count(z, .71, .09, 1.27), berths, 'kit lockers at ' + z);
    } else {
      crewBerths += berths;
      const lockerWidth = layout.watchDecks.includes(z) ? .56 : .86;
      assert.equal(count(z, lockerWidth, .09, 2.55), berths, 'crew lockers at ' + z);
    }
  }
  assert.deepEqual([layout.crew, layout.marines, layout.forceRecon], [430, 120, 12]);
  assert.equal(crewBerths - layout.crew, 26, 'spare crew berths');
  assert.equal(marineBerths - layout.marines - layout.forceRecon, 12, 'spare marine berths');
  const seats = count(142, .72, .44, .095);
  assert.equal(seats, 240, 'places per sitting');
  assert.equal(Math.ceil((layout.crew + layout.marines + layout.forceRecon) / seats), 3, 'mess sittings');
  assert.equal(count(138, 2.19, 1.04, .16), 16, 'ward mattresses');
});

test('each Marine room has four crash bunks with shoulder and lap belts on the mattress', () => {
  for (const { id, z } of carrierDecks.filter(deck => layout.troopDecks.includes(deck.z))) {
    const floor = decks.getObjectByName(id);
    const belts = floor.children.find(mesh => mesh.material.name === 'Interior · Woven webbing');
    const bunks = fittings(z, 2.12, .96, .14);
    const rooms = fittings(z, 4.64, 4.38, .064);
    assert.equal(rooms.length, 12, id);
    for (const room of rooms) {
      const inside = bunks.filter(b => Math.abs(b.x - room.x) < 2.32 && Math.abs(b.y - room.y) < 2.19);
      assert.equal(inside.length, 4, id + ' room at ' + room.toArray());
    }
    assert.equal(count(z, .09, .085, .022), bunks.length, id + ' harness releases');
    // Probe both ends of each diagonal. A reflected rack must also mirror
    // the straps, or they diverge at the central buckle in half the rooms.
    for (const { x, y, z: height } of bunks) {
      for (const side of [-1, 1]) {
        for (const [along, across] of [[.08, .05], [.38, .23], [-.036, .3]]) {
          const from = [x + Math.sign(x) * along, y + side * across, height + .45];
          const [strap] = ray(from, [0, 0, -1]).intersectObject(belts);
          assert.ok(strap?.distance < .3, id + ' restraint at ' + from);
        }
      }
    }
  }
});

test('D13 alone has two facing rows of six Goliath suits with a clear service aisle', () => {
  const quarters = decks.getObjectByName(marineQuarters);
  const visor = 'Interior · Goliath visor';
  assert.deepEqual(quarters.children.filter(g => g.children.some(m => m.material.name === visor))
    .map(g => g.name), ['D13']);
  const recon = quarters.getObjectByName('D13');
  const { z } = carrierDecks.find(deck => deck.id === recon.name);
  const racks = fittings(z, 1.44, 1.34, .12);
  assert.equal(racks.length, layout.forceRecon);
  const aisle = 5.95;
  for (const side of [-1, 1]) {
    const row = racks.filter(r => Math.sign(r.y - aisle) === side);
    assert.equal(new Set(row.map(r => r.x)).size, 6);
    for (const { x, y } of row) {
      const [face] = ray([x, aisle, z + 2.25], [0, side, 0]).intersectObject(recon);
      assert.equal(face?.object.material.name, visor, 'suit at ' + [x, y]);
      assert.ok(Math.abs(face.point.y - y) < .3);
    }
    const path = ray([4.3, aisle + side * .8, z + 1.1], [1, 0, 0]);
    path.far = 11.3;
    assert.equal(path.intersectObject(recon).length, 0, 'open aisle');
  }
});

test('all occupied deck fittings clear the lift, sloping shoulders and overhead slabs', () => {
  assert.deepEqual(misplaced, []);
  assert.deepEqual(occupied, new Set(carrierDecks.map(d => d.id)));
});

test('D19 cargo stacks leave both crane aisles clear and the cold stores separate', () => {
  const stores = decks.getObjectByName('D19');
  const lockers = fittings(90, 3.31, 2.5, 3.12);
  assert.equal(lockers.length, 10);
  assert.ok(lockers.every(p => p.y > 0));
  const corners = fittings(90, .26, .21, .98);
  assert.equal(corners.length, 30 * 4, 'four twist-lock corners per container');
  assert.ok(corners.every(p => p.y < 0));
  for (const side of [-1, 1]) {
    for (const y of [-9, -7]) {
      for (const z of [90.2, 92.2]) {
        const [end] = ray([0, y, z], [side, 0, 0]).intersectObject(stores);
        assert.ok(end?.distance > 17, 'transfer lane at ' + [side, y, z]);
      }
    }
    // Probe the centre of each lid, .03 m below the twist-lock corners.
    const tiers = [];
    for (const y of [-11.71, -4.29]) for (const x of [4.61, 7.96, 11.31, 14.66]) {
      const [lid] = ray([side * x, y, 93.7], [0, 0, -1]).intersectObject(stores);
      tiers.push((lid.point.z + .03 - 90.07) / .98);
    }
    compare(tiers.sort((a, b) => a - b), [1, 1, 1, 2, 2, 2, 3, 3], 'stack heights');
  }
});

test('D20 has six clear watch stations and open wells above the machinery', () => {
  const room = decks.getObjectByName('D20');
  assert.equal(engineeringSeats.length,6);
  assert.equal(engineeringScreens.length,6);
  for (const [i,seat] of engineeringSeats.entries()) {
    const screen = engineeringScreens[i];
    const eye = new Vector3(seat.x,seat.y,87.49);
    const forward = new Vector3(-Math.sin(seat.yaw),Math.cos(seat.yaw),0);
    eye.addScaledVector(forward,-.08);
    for (const dz of [-.35,0,.35]) {
      const target = new Vector3(screen.x,screen.y,screen.z+dz).sub(eye);
      const sight = new Raycaster(eye,target.clone().normalize(),0,target.length());
      assert.equal(sight.intersectObject(room).length,0,'console '+(i+1));
    }
  }
  const slab = decks.getObjectByName('Pressure decks and lift');
  const plant = decks.getObjectByName('Engineering machinery well');
  for (const sign of [-1,1]) {
    for (const [x,y] of [[12,3],[12,-3],[3,-8]]) {
      const sight = ray([sign*x,y,87],[0,0,-1]);
      assert.equal(sight.intersectObject(slab).length,0);
      const top = sight.intersectObject(plant)[0]?.point.z;
      assert.ok(top >= 84 && top < 86);
    }
    for (const y of [-6,6]) {
      const floor = ray([sign*12,y,87],[0,0,-1]).intersectObject(slab)[0];
      assert.ok(Math.abs(floor.point.z-86)<.001);
    }
  }
});

test('four insulated reactor fuel tanks stay separate from the CO₂ plant and living spaces', () => {
  const fuel = mountedDecks.getObjectByName('Deuterium · reactor fuel');
  const plant = mountedDecks.getObjectByName('CO₂ tanks and power trunk');
  assert.ok(bounds(fuel).max.z < bounds(mountedDecks.getObjectByName('Pressure decks and lift')).min.z);
  const z = (layout.tankAftM + layout.tankLengthM / 2 + 2) * hullScale;
  for (const side of [-1, 1]) for (const y of [-3.6, 3.6]) {
    // Between the reinforcing bands, the jacket and the inner vessel are distinct.
    const hits = ray([side * 30 * hullScale, y * hullScale, z], [-side, 0, 0]).intersectObject(fuel);
    const vessel = hits.find(hit => hit.object.material.name === 'Interior · oxide');
    compare([side * hits[0]?.point.x, side * vessel?.point.x],
      [21.78 * hullScale, 21.45 * hullScale], 'fuel tank at ' + [side, y]);
  }
  // Only the lateral supports of the power trunk extend as far as the fuel tanks.
  const faces = [...faceBoxes(fuel)];
  const inboard = Math.min(...faces.map(box => Math.min(Math.abs(box.min.x), Math.abs(box.max.x))));
  for (const part of faceBoxes(plant)) {
    if (part.min.x > -inboard && part.max.x < inboard) continue;
    assert.ok(!faces.some(face => face.intersectsBox(part)), 'fuel system intersects the CO₂ plant');
  }
});

test('both life support lines reach high and low vents on each of the 20 decks', () => {
  const hull = decks.getObjectByName('Pressure decks and lift');
  const plant = decks.getObjectByName('Dorsal services and air treatment');
  for (const side of [-1,1]) for (const [x, height] of [[4.6,3.11], [6.2,.55]]) {
    for (const d of carrierDecks) {
      const sight = ray([x*side,14,d.z+height],[0,1,0]);
      const vent = sight.intersectObject(hull)[0];
      assert.ok(vent && vent.point.y < 14.44, 'grille at ' + [side,d.id,x]);
      const trunk = sight.intersectObject(plant)[0];
      assert.ok(trunk && trunk.point.y < 15, 'trunk at ' + [side,d.id,x]);
    }
  }
});

test('deck plans hide other fittings and restore every floor for cutaways', () => {
  const directory = new Map(carrierDecks.map(deck => [deck.id, deck.name]));
  assert.equal(directory.get('D01'), 'Flight deck');
  assert.equal(directory.get('D02'), 'Bridge / CIC');
  assert.equal(directory.get('D11'), 'Marine quarters');
  assert.equal(directory.get('D12'), 'Marine quarters');
  assert.equal(directory.get('D13'), 'Force Recon');
  const assembly = new Group();
  const section = deckSection(decks,assembly);
  const rooms = decks.children.filter(group => group.userData.fittings);
  const visible = () => rooms.filter(g => g.visible)
    .flatMap(group => group.children.filter(f => f.visible).map(f => f.userData.deck));
  section.show(false);
  for (const deck of carrierDecks) {
    section.highlight(deck);
    assert.deepEqual(visible(),[deck.id]);
  }
  section.show(true);
  section.highlight(carrierDecks[3]);
  assert.equal(new Set(visible()).size,20);
  section.hide();
  assert.equal(new Set(visible()).size,20);
  section.dispose();
});
