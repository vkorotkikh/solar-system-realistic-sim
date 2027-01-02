import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Group, Matrix4, Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { dockedCabins } from './chariot.mjs';
import { cabinLayout } from './embarkedCabin.mjs';
import { makeDecks, makeScirocco } from './model.mjs';
import { pressureRoom } from './interior.mjs';
import { lander, landingRamp, landingStations } from './dropshipHull.mjs';
import { setSkiffPDC } from './skiffPDC.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { landingCrew } from './landingCrew.mjs';
import { capsuleScreens, capsuleSeats } from './capsuleConsoles.mjs';
import { supportScreens } from './commandSupport.mjs';
import { engineeringScreens, engineeringSeats } from './engineeringStations.mjs';
import { carrierDecks, deckSection, flankLifts, isAftDeck, stackIndex } from './deckTour.mjs';
import { dorsalRoom } from './dorsalLayout.mjs';
import { createReactor } from './reactors.mjs';

// Measure both aisles through the junction, above the D19 roller crowns.
// The armored CIC diverts traffic to its ventral cross passage. The D20
// passage narrows at the rails of the machinery wells.
function blocksPassage({ id, z }, { min, max }) {
  if (max.z <= z + .15 || min.z >= z + 2.3) return false;
  if (id === 'D09') {
    return (min.x < 17 && max.x > -17 && min.y < -2.43 && max.y > -4.43) ||
      (min.x < 1.2 && max.x > -1.2 && min.y < 1.25 && max.y > -3.43);
  }
  // The infirmary has 1.736 m portals between the two-metre passage sections.
  const x = id === 'D07' ? .96 : id === 'D08' ? 1.16 : id === 'D19' ? 1.6 : 1.2;
  const y = id === 'D07' ? .85 : id === 'D08' ? 1.14 : id === 'D19' ? 1.6 : 1.25;
  return (min.y < y && max.y > -y) ||
    (min.x < x && max.x > -x && min.y < 5 && max.y > (id === 'D20' ? -3.5 : -5));
}

// Inspect individual fittings before the material batches erase their outlines.
// A whole component must fit between the same two slabs and clear the aisles.
const marineQuarters = 'Marine quarters and Force Recon';
const aftFittings = 'Aft service decks';
const dorsalFittings = 'Dorsal service rooms';
const dorsalDecks = ['D14', 'D15', 'D18', 'D19'];
const boardingDecks = ['D17', 'D13', 'D09'].map(id => carrierDecks.find(d => d.id === id));
const inventory = new Map(), occupied = new Set(), misplaced = [];
const carrier = makeScirocco(), decks = makeDecks(root => {
  const [bottomLeft, , chine, shoulder] = pressureRoom;
  const slope = (chine.x - shoulder.x) / (shoulder.y - chine.y);
  const p = new Vector3(), box = new Box3();
  root.updateMatrixWorld(true);
  for (const name of [marineQuarters, 'Crew quarters', 'Training and briefing', 'Recreation and mess',
    'Medical, services and engineering', 'Command capsule and avionics', 'Flight control', 'Marine prep and boarding',
    aftFittings, dorsalFittings]) {
    const rooms = root.children.find(group => group.name.startsWith(name));
    assert.ok(rooms, name);
    for (const part of rooms.children) {
      box.makeEmpty();
      let outside = false;
      const vertices = part.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        p.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld);
        box.expandByPoint(p);
        if (name === aftFittings) {
          const { armX, armY, spanX, spanY } = layout.aftRoom;
          const x = Math.abs(p.x), y = Math.abs(p.y);
          if (x > spanX + 1e-4 || y > spanY + 1e-4 || (x > armX + 1e-4 && y > armY + 1e-4)) outside = true;
        } else if (name === dorsalFittings && p.y > dorsalRoom.wallY) {
          const width = p.y < dorsalRoom.shoulder - 1e-4 ? dorsalRoom.hatch : dorsalRoom.half;
          if (Math.abs(p.x) > width + 1e-4 || p.y > dorsalRoom.end + 1e-4) outside = true;
        } else {
          const wall = chine.x - slope * Math.max(0, p.y - chine.y);
          if (Math.abs(p.x) > wall + 1e-4 || p.y < bottomLeft.y || p.y > shoulder.y) outside = true;
        }
      }
      const { min, max } = box;
      const deck = carrierDecks.find(d => min.z >= d.z - 1e-4);
      if (!deck || isAftDeck(deck) !== (name === aftFittings) ||
          (name === dorsalFittings && !dorsalDecks.includes(deck.id)) ||
          max.z > deck.z + deck.height - .24 + 1e-4 || outside || blocksPassage(deck, box)) {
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
const skiffMechanisms = ['Forward PDC', 'Lift ram', 'Port shutter', 'Starboard shutter'];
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
  const floors = ray([3, 5, 265], [0, 0, -1]).intersectObject(pressure);
  const corners = ray([6, 5, 265], [0, 0, -1]).intersectObject(pressure);
  assert.equal(carrierDecks.length, 25);
  for (const { id, z, height, stationM } of carrierDecks) {
    const rooms = mountedDecks.getObjectsByProperty('name', id);
    assert.ok(rooms.length, id + ' has fittings');
    const floor = z + layout.deckOffsetM;
    assert.equal(stationM, floor, id + ' lift directory');
    assert.ok(floors.some(hit => Math.abs(hit.point.z - floor) < 1e-4), id + ' floor station');
    assert.equal(corners.some(hit => Math.abs(hit.point.z - floor) < 1e-4), z >= 86, id + ' slab footprint');
    for (const room of rooms) {
      compare(room.getWorldScale(new Vector3()).toArray(), [1, 1, 1], id + ' fittings');
      const box = bounds(room);
      assert.ok(box.min.z >= floor - 1e-4 && box.max.z <= floor + height - .24 + 1e-4, id + ' between slabs');
    }
  }
});

test('the pressure hull has continuous slabs and no central lift hardware on all 25 decks', () => {
  const hull = decks.getObjectByName('Pressure decks and lift');
  const levels = [172, layout.aftRoom.roof, ...carrierDecks.map(deck => deck.z)];
  for (const x of [-1.95, 0, 1.95]) for (const y of [-1.95, 0, 1.95]) {
    const steel = ray([x, y, 173], [0, 0, -1]).intersectObject(hull)
      .filter(hit => hit.object.material.name === 'Interior · steel');
    for (const z of levels) for (const face of [z, z - .24]) {
      assert.ok(steel.some(hit => Math.abs(hit.point.z - face) < 1e-4), 'missing plate at ' + [x, y, face]);
    }
  }
  // Slab faces and painted lanes are horizontal. A car, guide, door or
  // sleeve left anywhere in the old opening also has vertical faces.
  const center = new Box3(new Vector3(-2, -2, carrierDecks.at(-1).z - .24), new Vector3(2, 2, 172));
  const triangle = new Triangle();
  const crossings = [[layout.infirmaryDeck,1.08], [layout.lifeSupportDeck,1.25]];
  for (const { points, box } of faces(hull)) {
    if (box.max.z === box.min.z || !center.intersectsBox(box)) continue;
    // Only a flush sill or a retracted cassette can cross the former
    // opening on D07 and D08. Vertical shaft hardware remains forbidden.
    if (crossings.some(([floor,cut]) => box.min.z >= floor && box.max.z <= floor+2.66 &&
        (box.min.z >= floor+2.42 || box.max.z <= floor+.011) &&
        points.every(p => Math.abs(Math.abs(p.y)-cut) < .13))) continue;
    assert.ok(!center.intersectsTriangle(triangle.set(...points)), 'shaft hardware at ' + box.min.toArray());
  }
});

test('both perimeter shafts have guide rails and two door leaves at every landing', () => {
  const hull = decks.getObjectByName('Pressure decks and lift');
  assert.deepEqual(flankLifts, [{ name:'Port', side:-1, width:2 }, { name:'Freight', side:1, width:3 }]);
  for (const { name, side, width } of flankLifts) for (const { id, z } of carrierDecks) {
    for (const sign of [-1, 1]) {
      const label = id + ' ' + name + ' ' + sign;
      const [stripe, door] = ray([side * 17, sign * width / 4, z + .94], [side, 0, 0]).intersectObject(hull);
      assert.equal(stripe?.object.material.name, side < 0 ? 'Interior · ion' : 'Interior · oxide', label);
      assert.equal(door?.object.material.name, 'Interior · steel', label);
      compare([side * stripe.point.x, side * door.point.x], [19.59, 19.594], label + ' door and stripe');
      // Look above the parked cars on D03 and D19.
      const [rail] = ray([side * 20.58, 0, z + 3.2], [0, sign, 0]).intersectObject(hull);
      assert.equal(rail?.object.material.name, 'Interior · edge', label);
      compare([sign * rail.point.y], [width / 2 + .41], label + ' guide');
    }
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
  assert.ok(hull.max.x - hull.min.x <= 76 * hullScale, 'overall beam');
  const groups = new Map(root.children.map(g => [g.userData.name, g]));
  assert.deepEqual([...groups.keys()].sort(), carrier.children.map(g => g.name).sort());
  for (const name of ['Armored troop hull', 'Dorsal command spine', 'Bow armor',
    'Recessed bow launchers', 'Thrust frame', 'Port railgun', 'Starboard railgun']) {
    assert.ok(groups.has(name), name);
  }

  // A change inside a batch can leave its bounds unchanged. Compare the
  // vertex buffers and their placements through the +Z to +Y conversion.
  const bowUp = new Matrix4().makeRotationX(-Math.PI / 2);
  function checkAssembly(group, exported) {
    assert.ok(group.children.length > 0 && !group.userData.interior, group.name);
    assert.equal(exported.children.length, group.children.length, group.name);
    // A moving assembly can use the same paint as its parent or siblings.
    // Match the original group name before comparing its own material batches.
    for (const part of group.children) {
      const label = part.name + ' differs from scirocco.glb. Run node build.mjs.';
      const copy = part.isMesh
        ? exported.children.find(m => m.isMesh && m.material.name === part.material.name)
        : exported.children.find(g => !g.isMesh && g.userData.name === part.name);
      assert.ok(copy, label);
      compare(copy.matrixWorld.elements, bowUp.clone().multiply(part.matrixWorld).elements, label);
      if (!part.isMesh) {
        checkAssembly(part, copy);
        continue;
      }
      assert.equal(copy.geometry.index, null, label);
      for (const key of ['position', 'normal']) {
        compare(copy.geometry.attributes[key].array, part.geometry.attributes[key].array, label + ' ' + key);
      }
    }
  }
  for (const group of carrier.children) checkAssembly(group, groups.get(group.name));

  // A stowed model can look identical even after losing its lift metadata.
  // Exercise all four joints on copies so the clearance checks stay stowed.
  const deployed = lander(true);
  deployed.updateMatrixWorld(true);
  for (const i of layout.dropshipStations.keys()) {
    const name = 'Dropship ' + (i + 1);
    for (const source of [carrier.getObjectByName(name), groups.get(name)]) {
      const craft = source.clone();
      setSkiffPDC(craft, 1);
      craft.updateMatrixWorld(true);
      for (const part of skiffMechanisms) {
        const joint = craft.children.find(child => (child.userData.name ?? child.name) === part);
        assert.ok(joint && !joint.isMesh, name + ' ' + part);
        compare(joint.matrix.elements, deployed.getObjectByName(part).matrix.elements, name + ' raised ' + part);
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
    check(side * 4.9, 18.6, 'slate', 0);
    check(side * 6.7, 18.6, 'oxide', 0);
    check(side * 2.25, 29.8, 'oxide', 0);
  }
});

test('twenty main and five light tubes meet their recessed covers ahead of the avionics ceiling', () => {
  const tubes = mountedDecks.getObjectByName('Forward launch tubes and magazines');
  const launchers = carrier.getObjectByName('Recessed bow launchers');
  const ceiling = bounds(mountedDecks.getObjectByName('Pressure decks and lift')).max.z;
  const mouth = 180.8 * hullScale;
  compare([ceiling, bounds(tubes).min.z], [200, 200], 'pressure cap and aft magazine wall');
  function checkRim(x, y, radius) {
    // Start behind the backing plate to catch a plate intruding into the bore.
    for (const side of [-1, 1]) {
      const u = (x + side * radius) * hullScale, v = y * hullScale;
      const [rim] = ray([u, v, 265], [0, 0, -1]).intersectObject(tubes);
      const [seat] = ray([u, v, 179 * hullScale], [0, 0, 1]).intersectObject(launchers);
      compare([rim?.point.z, seat?.point.z], [mouth, mouth], 'rim at ' + [u, v]);
    }
  }
  function cell(x, y, radius) {
    const label = 'tube at ' + [x, y];
    const axis = ray([x * hullScale, y * hullScale, 265], [0, 0, -1]);
    const [cover] = axis.intersectObject(carrier);
    const [tip] = axis.intersectObject(tubes);
    assert.equal(cover?.object.parent.name, launchers.name, label);
    compare([tip?.point.z], [180.05 * hullScale], label + ' loaded below the rim');
    checkRim(x, y, radius);
  }
  for (let i = -2; i <= 2; i++) {
    checkRim(i * 6.5, 8.9, 2.68 * .9);
    checkRim(i * 5.26, 13.48, 1.14 * .9);
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) cell(i * 6.5 + dx, 8.9 + dy, .7);
    cell(i * 5.26, 13.48, .4);
  }
});

test('each inspection cut exposes its equipment on both sides of the ship', () => {
  // Sight from the cut face along the viewer's inspection angle. Check the
  // finish to distinguish a helmet or a case latch from the shelf behind it.
  const direction = new Vector3(.045, -.065, -1).normalize();
  for (const [z, x, y, name, paint] of [
    [32, 18.5 * hullScale, 0, 'Nacelle CO₂ buffers', 'steel'],
    [93, 8, -21.09, 'Secondary cooling', 'oxide'],
    [136, 2.92 * hullScale, 19.53 * hullScale, 'Dorsal truss and cable covers', 'oxide'],
    ...[127.5, 143.5, 159.5].map(z => [z, 16.58, -16.5, 'Chariot ready rooms', 'oxide']),
    [147, 26.35, -9.42, 'Flank service galleries', 'steel'],
    [154.5, 4.6, 18.35, 'Ventilation risers', 'edge'],
    [188, 1.75 * hullScale, 22.4 * hullScale, 'Dorsal truss and cable covers', 'black'],
    [197.5, 4.3 * hullScale, -13.3 * hullScale, 'Forward replenishment', 'steel'],
    [210.5, 6.3 * hullScale, -17.3 * hullScale, 'Forward replenishment', 'edge'],
    [215, hullScale, 0, 'Forward launch tubes and magazines', 'black'],
    [236.5, 5.26 * hullScale, 13.48 * hullScale, 'Forward launch tubes and magazines', 'black'],
  ]) {
    for (const side of [-1, 1]) {
      const origin = new Vector3(side * x, y, z);
      const sight = new Raycaster(origin, direction, 0, 4);
      const [hit] = sight.intersectObjects([carrier, mountedDecks]);
      assert.equal(hit?.object.parent.name, name, 'section at ' + origin.toArray());
      assert.equal(hit.object.material.name, 'Interior · ' + paint, name + ' at ' + origin.toArray());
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
      checkWidth('Dorsal command spine', y, 151, 15.16 - (y - 17.7) * 8.7 / 12.7);
    }
  }
});

test('the flat spine narrows gradually to the brow before turning in at the nose', () => {
  const spine = drawing.getObjectByName('Dorsal command spine');
  for (const side of [-1, 1]) {
    // Skim the cheek just below the roof, between the raised bands.
    const width = z => {
      const [hit] = ray([side * 35, 30.38, z], [-side, 0, 0]).intersectObject(spine);
      assert.ok(hit, 'spine edge at ' + [side, z]);
      return side * hit.point.x;
    };
    const aft = width(61), brow = width(180);
    assert.ok(Math.abs(aft - 9) < .2 && Math.abs(width(96) - aft) < .15, 'parallel aft edges');
    assert.ok(Math.abs(brow / aft - .54) < .025, 'brow to aft roof ratio');
    for (const z of [120, 150, 165]) {
      const expected = aft + (brow - aft) * (z - 104) / (180 - 104);
      assert.ok(Math.abs(width(z) - expected) < .15, 'forward taper at ' + [side, z]);
    }
    const tip = width(192.9);
    assert.ok(tip > .4 * brow && tip < .55 * brow, 'narrow raked nose');
  }
});

test('two separate centreline PDCs sit clear of the forward spine fittings', () => {
  const bank = drawing.getObjectByName('Dorsal PDCs');
  const spine = drawing.getObjectByName('Dorsal command spine');
  // Batching joins the two turrets by paint. Recover their individual
  // footprints from the gap between the aft muzzle and forward bearing.
  const guns = [];
  for (const face of [...faceBoxes(bank)].sort((a, b) => a.min.z - b.min.z)) {
    const last = guns.at(-1);
    if (last && last.max.z >= face.min.z) last.union(face);
    else guns.push(face);
  }
  assert.equal(guns.length, 2);
  const fittings = [...faceBoxes(spine)].filter(face => face.max.y > 30.41);
  for (const [i, gun] of guns.entries()) {
    const centre = gun.getCenter(new Vector3()), size = gun.getSize(new Vector3());
    const fraction = (200 - centre.z) / (200 - 54); // Tip to start of the flat roof.
    assert.ok(Math.abs(fraction - [.25, .18][i]) < .01, 'PDC station ' + centre.z);
    assert.ok(Math.abs(centre.x) < .1 && size.x > 2.6 && size.x < 3.2, 'centred turret ' + i);
    assert.ok(size.z > 4.8 && size.z < 5.8, 'PDC length ' + i);
    assert.ok(!fittings.some(face => face.intersectsBox(gun)), 'clear of roof fittings ' + i);
    const seat = gun.min.z + size.x / 2;
    const [roof] = ray([0, 35, seat], [0, -1, 0]).intersectObject(spine);
    const [race] = ray([0, 29, seat], [0, 1, 0]).intersectObject(bank);
    assert.ok(roof && race, 'roof and bearing ' + i);
    const inset = roof.point.y - race.point.y;
    assert.ok(inset >= -1e-4 && inset < .35, 'bearing seated on roof ' + i);
    for (const [x, z] of [[0, seat], [.16, gun.max.z - .1]]) {
      const [hit] = ray([x, 40, z], [0, -1, 0]).intersectObject(drawing);
      assert.equal(hit?.object.parent.name, bank.name, 'visible housing and barrel at ' + z);
      assert.ok(hit.point.y > roof.point.y + 1, 'clear of roof at ' + z);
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
    compare(gun.position.toArray(), at(20.5, 11.1, 69).toArray(), side + ' seat');
    const housing = gun.clone();
    housing.position.set(0, 0, 0);
    housing.quaternion.identity();
    const local = bounds(housing);
    assert.ok(local.max.y > 10.5 && local.max.y < 10.75, side + ' full-height housing and sight');
    const box = bounds(gun);
    assert.ok(box.max.y <= 27.8 && Math.max(-box.min.x, box.max.x) <= 38.1, side + ' turret envelope');
    compare(new Vector3(0, 1, 0).transformDirection(gun.matrixWorld).toArray(),
      out.toArray(), side + ' bearing axis');
    compare(gun.getWorldDirection(new Vector3()).toArray(), [0, 0, 1], side + ' firing axis');

    // Both the turret and the fixed shoulder have forward-looking optics.
    for (const [group,x,y] of [[gun,-sign*.49,10.03],[armor,-sign*2.01,-5.28]]) {
      const start = gun.localToWorld(new Vector3(x,y,63));
      const [lens] = new Raycaster(start,new Vector3(0,0,-1)).intersectObject(group);
      assert.equal(lens?.object.material.name,'Railgun optics',side + ' ' + group.name);
    }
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
  const galleries = mountedDecks.getObjectByName('Flank service galleries');
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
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
        const [lock] = probe.intersectObjects([locks, galleries]);
        assert.equal(lock?.object.parent.name, locks.name, label);
        assert.ok(lock && facesOut(lock) && Math.abs(lock.distance - toFloor) < 1e-4, 'lock ' + label);
        assert.ok(!probe.intersectObject(armor).some(hit => hit.distance < lock.distance - 1e-4), 'socket ' + label);
      }
      // Above and below each lock, a second barrier protects the pressure vessel.
      for (const y of [-9, 10]) {
        const probe = ray([sign * 50, y, z * hullScale], [-sign, 0, 0]);
        const [skin] = probe.intersectObject(armor);
        const [liner] = probe.intersectObject(galleries);
        const [wall] = probe.intersectObject(pressure);
        assert.ok(skin?.distance + .9 * hullScale < liner?.distance && liner.distance < wall?.distance,
          'spaced armor ' + label + ' at y=' + y);
      }
      if (i === 0) continue;
      const [gap] = across((z + layout.podStations[i - 1]) / 2).intersectObject(carrier);
      assert.equal(gap?.object.parent.name, bank.name, 'recess floor ' + label);
      assert.ok(Math.abs(gap.distance - toFloor) < 1e-4 && gap.distance > hatch.distance + 1, 'separation ' + label);
    }
  }
});

// Batches contain non-indexed triangles. Individual face bounds reject
// most of the ship before the clearance check at the sloping ramp.
function* faces(node) {
  if (node.isMesh) {
    const p = node.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const points = [i, i + 1, i + 2].map(j => new Vector3().fromBufferAttribute(p, j).applyMatrix4(node.matrixWorld));
      yield { points, box: new Box3().setFromPoints(points) };
    }
  }
  for (const child of node.children) yield* faces(child);
}

function* faceBoxes(group) {
  for (const { box } of faces(group)) yield box;
}

// Separating axes for a triangle swept along -Y against a stationary
// triangle. Orient each axis toward +Y, so only the moving triangle's
// lower bound goes to -infinity. Allow contact at the closed ramp.
function clearsOnRelease(moving, fixed) {
  const axis = new Vector3(), up = new Vector3(0, 1, 0);
  const edges = points => points.map((p, i) => p.clone().sub(points[(i + 1) % 3]));
  const a = edges(moving), b = edges(fixed);
  function separates(u, v) {
    axis.crossVectors(u, v);
    if (axis.lengthSq() < 1e-20) return false;
    axis.normalize();
    if (axis.y < 0) axis.negate();
    const m = moving.map(p => p.dot(axis)), f = fixed.map(p => p.dot(axis));
    return Math.max(...m) <= Math.min(...f) + 1e-4 ||
      (axis.y < 1e-12 && Math.max(...f) <= Math.min(...m) + 1e-4);
  }
  return separates(a[0], a[1]) || separates(b[0], b[1]) ||
    [...a, ...b].some(edge => separates(edge, up)) ||
    a.some(edge => b.some(other => separates(edge, other)));
}

test('three dropships face their ramps into the carrier and can unberth independently', () => {
  const bay = carrier.getObjectByName('Ventral launch bay');
  assert.equal(layout.dropshipStations.length, 3);
  assert.deepEqual([layout.dropshipLengthM, layout.dropshipWidthM, layout.dropshipJetOffsetM], [22, 17.6, 4.06]);
  assert.equal(carrier.children.filter(g => /^Dropship \d+$/.test(g.name)).length, 3);
  layout.dropshipStations.forEach((station, i) => {
    const z = station * hullScale;
    const craft = carrier.getObjectByName('Dropship ' + (i + 1));
    assert.deepEqual(craft.children.filter(part => !part.isMesh).map(part => part.name).sort(),
      skiffMechanisms, craft.name + ' independently moving assemblies');
    const nose = -22.2 * hullScale, stern = nose - layout.dropshipLengthM;
    compare(craft.getWorldPosition(new Vector3()).toArray(), [0, stern, z], craft.name + ' stern');
    compare(craft.getWorldScale(new Vector3()).toArray(), [1, 1, 1], craft.name + ' scale');
    compare(craft.getWorldDirection(new Vector3()).toArray(), [0, 1, 0], craft.name + ' ramp faces inboard');
    const hinge = craft.localToWorld(new Vector3(0, landingRamp.y, landingRamp.z));
    compare(hinge.toArray(), [0, nose - 3.05, z - 2.58], craft.name + ' ramp hinge below the flight deck');
    // The aft light and both departure nozzles must face open space
    // even before release. Include the guides and neighboring boats.
    const fromOutside = x => ray([x, -60, z], [0, 1, 0]).intersectObject(carrier)[0];
    const lamp = fromOutside(0);
    assert.equal(lamp?.object.material.name, 'Chariot red');
    compare([lamp.point.y], [stern], craft.name + ' aft signal');
    for (const side of [-1, 1]) {
      const x = side * layout.dropshipJetOffsetM;
      const jet = fromOutside(x);
      assert.equal(jet?.object.parent.name, craft.name, craft.name + ' unobstructed jet');
      compare([jet.point.y], [stern + .55], craft.name + ' nozzle throat');
      // A ray can reach an off-centre throat. Measure both edges of its lip.
      const lip = [-1, 1].map(d => ray([x + d * .9, stern + .13, z], [-d, 0, 0]).intersectObject(craft)[0]);
      compare([(lip[0]?.point.x + lip[1]?.point.x) / 2], [x], craft.name + ' jet origin');
      assert.ok(Math.abs(lip[1].point.x - lip[0].point.x - 1.45) < .05, craft.name + ' jet rim diameter');
    }
    // Check the upper and lower ends of both seals. A probe through
    // the middle of the passage would miss the mating surfaces.
    for (const x of [-2.15, 2.15]) for (const rise of [.25, 1.3, 2.35]) {
      const height = hinge.z + rise;
      const [seal] = ray([x, -60, height], [0, 1, 0]).intersectObject(bay);
      const [ramp] = ray([x, 0, height], [0, -1, 0]).intersectObject(craft);
      const slope = 1.62 / 2.61;
      const contact = hinge.y + rise * slope + .16 * Math.hypot(1, slope);
      compare([seal?.point.y, ramp?.point.y], [contact, contact], craft.name + ' seal at ' + [x, height]);
    }

    // Sweep all the way out along -Y, allowing contact at the seal.
    const corridor = bounds(craft);
    compare([corridor.max.y, corridor.min.y], [nose, stern], craft.name + ' nose to stern');
    compare([corridor.min.x, corridor.max.x], [-8.8, 8.8], craft.name + ' 17.6 m beam');
    compare([corridor.max.z - z], [5.05], craft.name + ' stowed roof and shutters');
    corridor.min.y = -Infinity;
    corridor.max.y -= 1e-4;
    const sweep = [...faces(craft)];
    for (const { box } of sweep) box.min.y = -Infinity;
    for (const part of [...carrier.children, ...mountedDecks.children]) {
      if (part === craft || !corridor.intersectsBox(bounds(part))) continue;
      for (const { box, points } of faces(part)) {
        if (!corridor.intersectsBox(box)) continue;
        const hit = sweep.find(face => face.box.intersectsBox(box) && !clearsOnRelease(face.points, points));
        assert.ok(!hit, craft.name + ' hits ' + part.name + ' at ' + box.min.toArray());
      }
    }
  });
});

test('the pressure slab, embarkation hall and ramp hinge share a level threshold at each berth', () => {
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
  const hall = mountedDecks.getObjectByName('Chariot ready rooms');
  for (const [i, { id, stationM: floor }] of boardingDecks.entries()) {
    const craft = carrier.getObjectByName('Dropship ' + (i + 1));
    const hinge = craft.localToWorld(new Vector3(0, landingRamp.y, landingRamp.z));
    compare([hinge.z], [floor], id + ' ramp hinge');
    const gate = [0, -14.73, floor + 1.3];
    for (const side of [-1, 1]) {
      const [jamb] = ray(gate, [side, 0, 0]).intersectObject(pressure);
      compare([jamb?.distance], [1.8], id + ' pressure door jamb');
    }
    const [head] = ray(gate, [0, 0, 1]).intersectObject(pressure);
    compare([head?.point.z], [floor + 3.1], id + ' pressure door lintel');
    // Sample both sides of the pressure wall, keel and external sill.
    for (const y of [-13.35, -14.73, -14.91, -19.86, -24.99, -25.01, -26.5, -29.14]) {
      for (const x of [-1.68, 0, 1.68]) {
        const probe = ray([x, y, floor + 1.3], [0, 0, -1]);
        const [slab] = probe.intersectObjects([pressure, hall]);
        compare([slab?.point.z], [floor], id + ' floor at ' + [x, y]);
      }
    }
    // The carrier cutaway keeps its pressure door shut. Sight through
    // the full route to the slanted ramp at both boot and helmet height.
    for (const x of [-1.3, 0, 1.3]) for (const rise of [.12, 1.3, 2.45]) {
      const [ramp] = ray([x, -13.35, floor + rise], [0, -1, 0]).intersectObjects([carrier, mountedDecks]);
      assert.equal(ramp?.object.parent.name, craft.name, id + ' clear approach at ' + [x, rise]);
      const slope = 1.62 / 2.61;
      // The steel rim, black seam and raised panels sit at different
      // depths measured normal to the ramp.
      const depth = rise > 2.3 ? .16 : x === 0 ? .196 : .2525;
      compare([ramp.point.y], [hinge.y + rise * slope + depth * Math.hypot(1, slope)], id + ' closed ramp');
    }
  }
});

test('three 16 by 4 metre openings through the keel and gantry fit the staging aprons', () => {
  const armor = carrier.getObjectByName('Armored troop hull');
  // Check the complete projected volume between the wall and ramp.
  // Keep a millimetre at the edges for contact with the armor lining.
  const openings = boardingDecks.map(({ stationM: floor }) =>
    new Box3(new Vector3(-8, -29.15, floor - .24), new Vector3(8, -25, floor + 3.76)).expandByScalar(-.001));
  const face = new Triangle();
  for (const part of carrier.children) {
    const region = bounds(part);
    if (!openings.some(opening => opening.intersectsBox(region))) continue;
    for (const { points, box } of faces(part)) {
      for (const opening of openings) {
        if (!opening.intersectsBox(box)) continue;
        assert.ok(!opening.intersectsTriangle(face.set(...points)), part.name + ' in apron at ' + box.min.toArray());
      }
    }
  }
  for (const { id, stationM: floor } of boardingDecks) {
    const through = (x, h) => ray([x, -25, floor + h], [0, -1, 0]);
    // Recover the inner armored lip at all four sides of the opening.
    for (const [x, h] of [[-8.01, 1.5], [8.01, 1.5], [0, -.25], [0, 3.77]]) {
      const [edge] = through(x, h).intersectObject(armor);
      compare([edge?.point.y], [-19.1 * hullScale], id + ' keel around apron at ' + [x, h]);
    }
  }
});

test('the Chariot has four clipped corners and a recess in each bank of side armor', () => {
  const craft = lander();
  craft.updateMatrixWorld(true);
  // Bracket the visible outline from overhead at both ends and the
  // midpoint of each bank, including the diagonals at bow and stern.
  const outline = [
    [.22,5.81], [1.7,7.29], [3.21,8.8], [5.7,8.8], [7.35,8.8],
    [7.8,8.38], [11,8.38], [14.21,8.38], [14.65,8.8],
    [16.4,8.8], [18.84,8.8], [20.32,7.34], [21.8,5.86],
  ];
  for (const [z, edge] of outline) for (const side of [-1, 1]) {
    const overhead = x => ray([side * x, 8, z], [0, -1, 0]).intersectObject(craft);
    assert.ok(overhead(edge - .04).length, 'missing armor at ' + [side * edge, z]);
    assert.equal(overhead(edge + .04).length, 0, 'overhang at ' + [side * edge, z]);
  }
});

test('Chariot turnaround locates the offset lamp, hatch and three pairs of aft tube covers', () => {
  const craft = lander(true);
  craft.updateMatrixWorld(true);
  const front = x => ray([x,2.50,24],[0,0,-1]).intersectObject(craft)[0].object;
  assert.equal(front(1.52).name,'Searchlight lens');
  assert.equal(front(-.59).parent.name,'Forward dispenser');
  const rack = craft.getObjectByName('Aft rocket tubes');
  assert.equal(rack.children.filter(p=>p.name==='Twin canister').length,3);
  for (const x of [-1.46,0,1.46]) for (const offset of [-.286,.286]) {
    const [aft, forward] = [1.3, 1.8].map(z => {
      const [cover] = ray([x+offset,8,z],[0,-1,0]).intersectObject(craft);
      assert.equal(cover.object.parent.name,'Twin canister');
      return cover.point.y;
    });
    compare([Math.atan2(aft - forward, .5) * 180 / Math.PI], [12], 'tube cover rake');
  }
  const hatch = bounds(craft.getObjectByName('Roof access hatch'));
  assert.ok(hatch.min.z > bounds(craft.getObjectByName('Aft optical array')).max.z);
  assert.ok(hatch.max.z < bounds(craft.getObjectByName('Forward sensor housing')).min.z);
  const whip = bounds(craft.getObjectByName('Whip antenna'));
  assert.ok(whip.min.x > 4 && whip.max.y > 6 && whip.min.z < 4.5 && whip.max.z > 10);
});

test('the tapered flight deck meets a sensor tower raked 70 degrees from the deck', () => {
  const craft = lander();
  craft.updateMatrixWorld(true);
  const [lower, upper] = [1.8, 4.6].map(y => {
    const [front] = ray([0, y, 24], [0, 0, -1]).intersectObject(craft);
    assert.equal(front?.object.parent.name, 'Forward sensor housing');
    return front.point;
  });
  const angle = Math.atan2(upper.y - lower.y, lower.z - upper.z);
  assert.ok(Math.abs(angle * 180 / Math.PI - 70) < .1, 'tower angle');
  const housing = bounds(craft.getObjectByName('Forward sensor housing'));
  const spine = bounds(craft.getObjectByName('Flight deck roof'));
  compare([spine.max.z, housing.min.z], [12.3, 12.3], 'tower step');
  const height = (x, z) => ray([x, 9, z], [0, -1, 0]).intersectObject(craft)[0]?.point.y;
  assert.ok(Math.abs(height(0, 6) - 3.99) < .1, 'raised spine over the cockpit');
  for (const side of [-1, 1]) {
    compare([height(side * 2.1, 6), height(side * 2.45, 14)], [3.99, 4.83], 'roof edges');
    assert.ok(height(side * 2.55, 6) < 3.7, 'flight deck bevel');
    assert.ok(height(side * 2.75, 14) < 4.5, 'tower bevel');
  }
});

test('the Chariot sensor tower has an open gun well inside a continuous armored rim', () => {
  const craft = lander();
  craft.updateMatrixWorld(true);
  const tower = craft.getObjectByName('Forward sensor housing');
  // Inspect the skin without the gun or shutters. The well must extend
  // all the way to its floor, including the four corners.
  for (const x of [-1.92, -1.8, 0, 1.8, 1.92]) for (const z of [12.92, 13.08, 15.48, 17.87, 18.03]) {
    const [hit] = ray([x, 9, z], [0, -1, 0]).intersectObject(tower);
    const inside = Math.abs(x) < 1.86 && z > 13 && z < 17.95;
    compare([hit?.point.y], [inside ? 2.14 : 4.83], 'gun well at ' + [x, z]);
  }
});

test('the Chariot lowers its PDC into the tower before closing the shutters', () => {
  const craft = lander(), landing = lander(true);
  craft.updateMatrixWorld(true);
  landing.updateMatrixWorld(true);
  const mount = craft.getObjectByName('Retractable PDC');
  const gun = mount.getObjectByName('Forward PDC');
  const ram = mount.getObjectByName('Lift ram');
  const shutters = ['Port shutter', 'Starboard shutter'].map(name => mount.getObjectByName(name));
  const stowed = bounds(gun), raised = bounds(landing.getObjectByName('Forward PDC'));
  compare([bounds(craft).max.y], [5.05], 'closed flight profile');
  assert.ok(stowed.max.y < 4.83 && stowed.min.y >= 2.14 - 1e-4, 'gun inside the well');
  assert.ok(raised.max.y > 7.8 && raised.max.y < 8.2, 'gun raised for landing');
  // Scale the front and side views of the 03 B sheet to a 17.6 × 22 m hull.
  const size = raised.getSize(new Vector3());
  assert.ok(Math.abs(size.x - 63*17.6/368) < .06, 'armored PDC width');
  assert.ok(Math.abs(size.z - 83*22/460) < .08, 'PDC length including muzzle');
  // The head and ram only move vertically. Their plan footprints must clear
  // the guide ribs and all four clipped corners of the octagonal hatch.
  const p = new Vector3();
  for (const part of [gun, ram]) part.traverse(mesh => {
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position;
    for (let i=0; i<pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const x = Math.abs(p.x), z = Math.abs(p.z - 15.475);
      assert.ok(x < 1.615 && z < 2.16 && x + z < 3.28, part.name + ' clears the frame');
    }
  });
  for (const [i, shutter] of shutters.entries()) {
    const side = i ? 1 : -1;
    for (const x of [.2, 1.5]) {
      const [cover] = ray([side * x, 9, 15.48], [0, -1, 0]).intersectObject(shutter);
      assert.ok(cover && cover.point.y >= 4.83, shutter.name + ' over the gun well');
    }
    // The underside passes about a centimetre above the fixed frame near
    // the forward hinge. Probe both surfaces independently at full travel.
    const x = side * 1.715, z = 17.055;
    const [rim] = ray([x, 6, z], [0, -1, 0]).intersectObject(mount);
    const [underside] = ray([x, 4, z], [0, 1, 0]).intersectObject(landing.getObjectByName(shutter.name));
    assert.ok(underside?.point.y > rim?.point.y, shutter.name + ' clears its frame');
  }
  // Exercise the same assembly in both directions. Compare the endpoints
  // against the independent flight and landing configurations.
  for (let step = 0; step <= 40; step++) {
    const progress = Math.min(step, 40 - step) / 20;
    setSkiffPDC(craft, progress);
    craft.updateMatrixWorld(true);
    const box = bounds(gun), lift = bounds(ram);
    assert.ok(Math.abs(lift.min.y - 2.14) < 1e-4, 'lift anchored to well floor at ' + progress);
    assert.ok(lift.intersectsBox(box) && lift.max.y - box.min.y < .02, 'gun rests on lift at ' + progress);
    for (const [i, shutter] of shutters.entries()) {
      const panel = bounds(shutter);
      assert.ok(!panel.intersectsBox(box), shutter.name + ' clears gun at ' + progress);
      if (box.max.y > stowed.max.y + 1e-4) {
        assert.ok(i ? panel.min.x > 1.65 : panel.max.x < -1.65, shutter.name + ' open before lift');
      }
      if (progress === 0) assert.ok(panel.max.y < 5.1, shutter.name + ' returns flush');
    }
    if (progress === 0 || progress === 1) {
      const target = progress ? raised : stowed;
      compare(box.min.toArray(), target.min.toArray(), 'gun base at ' + progress);
      compare(box.max.toArray(), target.max.toArray(), 'gun top at ' + progress);
    }
  }
});

test('the Chariot has one roof PDC and diagonally opposed heavy guns', () => {
  const craft = lander(true);
  craft.updateMatrixWorld(true);
  const housing = bounds(craft.getObjectByName('Forward sensor housing'));
  assert.equal(craft.getObjectByName('Aft PDC'), undefined);
  // The six 40 mm bores and their rims share one casting. Probe the
  // actual muzzle plane perpendicular to the elevated Hyperion barrels.
  const pitch = 12 * Math.PI / 180;
  const axis = new Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const muzzle = new Vector3(0, 6.91, 14.8).addScaledVector(axis, 2.75);
  for (let i = 0; i < 6; i++) {
    const radial = new Vector3(0, axis.z, -axis.y).applyAxisAngle(axis, i * Math.PI / 3);
    for (const offset of [-.05, -.03, -.014, 0, .014, .03, .05]) {
      const from = muzzle.clone().addScaledVector(radial, .119 + offset).addScaledVector(axis, 8);
      const [hit] = new Raycaster(from, axis.clone().negate()).intersectObject(craft);
      const label = 'PDC barrel ' + (i + 1) + ' at radial offset ' + offset;
      if (Math.abs(offset) > .045) assert.ok(!hit || hit.distance > 8.01, label);
      else compare([hit?.distance], [Math.abs(offset) < .02 ? 8.09 : 8], label);
    }
  }
  for (const [name,sign] of [['Port remote gun',1],['Starboard remote gun',-1]]) {
    const gun = craft.getObjectByName(name);
    const box = bounds(gun);
    const tip = sign>0 ? box.max.z : box.min.z;
    const {x,y} = gun.position;
    const [first] = ray([x,y+1.5,tip+sign*2], [0,0,-sign]).intersectObject(craft);
    assert.equal(first?.object.parent,gun);
    compare([first?.point.z,tip], sign>0 ? [22.85,22.85] : [-.85,-.85],name + ' clear muzzle');
    assert.ok(box.max.y < housing.max.y && box.max.y > 3.7, name + ' below the PDC');
    assert.ok(sign>0 ? box.max.x < 0 : box.min.x > 0, name + ' at the correct corner');
  }
});

test('the short 40 mm grenade launcher matches the port gun base inside the 22 m envelope', () => {
  for (const open of [false,true]) {
    const craft = lander(open);
    craft.updateMatrixWorld(true);
    const mount = craft.getObjectByName('40 mm remote grenade launcher');
    const gun = craft.getObjectByName('Port remote gun');
    const cradle = mount.getObjectByName('Launcher cradle');
    // Measure the actual foot at the deck, independently of the cradle and barrel.
    for (const station of [mount,gun]) {
      const foot = station.children.find(p => p.isMesh && bounds(p).min.y < station.position.y);
      assert.ok(foot,station.name + ' seated on the deck');
      const size = bounds(foot).getSize(new Vector3());
      compare([size.x,size.z],[1.8,1.8],station.name + ' pad diameter');
    }
    compare(mount.position.toArray(),[4.28,1.55,19.82],'starboard station');
    const box = bounds(mount);
    assert.ok(box.min.x > 3.3 && box.max.x < 5.2 && box.min.z > 18.8 && box.max.z < 22);
    assert.ok(bounds(cradle).getSize(new Vector3()).x > 1.5 && box.max.y < bounds(gun).max.y);
    const [hit] = ray([4.28,8,19.82],[0,-1,0]).intersectObject(craft);
    assert.equal(hit.object.parent,cradle);

    // Probe both edges of the modeled aperture along the elevated barrel.
    const axis = cradle.getWorldDirection(new Vector3());
    const from = cradle.getWorldPosition(new Vector3()).addScaledVector(axis,3);
    for (const offset of [-.021,-.019,.019,.021]) {
      const origin = from.clone().add(new Vector3(offset,0,0));
      const [tip] = new Raycaster(origin,axis.clone().negate()).intersectObject(craft);
      assert.equal(tip.object.parent,cradle);
      assert.equal(tip.object.material.name,Math.abs(offset)<.02 ? 'black' : 'steel');
    }
  }
});

test('each dropship fits twelve Marines and four Goliaths below a side-by-side pilot pair', () => {
  const craft = lander();
  dropshipInterior(craft);
  craft.updateMatrixWorld(true);
  const seats = craft.children.filter(g => g.name.startsWith('Marine seat '));
  const clamps = craft.children.filter(g => g.name === 'Goliath clamp');
  const crew = craft.children.filter(g => g.name === 'Flight station');
  assert.deepEqual([layout.dropshipSeats, layout.dropshipClamps, layout.dropshipCrew], [12, 4, 2]);
  assert.deepEqual([seats.length, clamps.length, crew.length],
    [layout.dropshipSeats, layout.dropshipClamps, layout.dropshipCrew]);
  assert.equal(clamps.length * layout.dropshipStations.length, layout.forceRecon);
  assert.equal(seats.filter(g => g.getObjectByName('Folded pan')).length, 2);
  for (const side of [-1, 1]) {
    const pilot = crew.find(g => Math.sign(g.position.x) === side);
    assert.ok(pilot, 'pilot on side ' + side);
    compare(pilot.getWorldPosition(new Vector3()).toArray(), [side * 1.03, .25, 7.375], 'pilot station');
    compare(pilot.getWorldDirection(new Vector3()).toArray(), [0, 0, 1], 'pilot faces forward');
    const display = pilot.getObjectByName('Flight instruments');
    assert.ok(display && bounds(display).min.z > bounds(pilot.getObjectByName('Seat pan')).max.z,
      'instruments ahead of the pilot');
    const row = [...seats, ...clamps].filter(g => Math.sign(g.position.x) === side);
    row.sort((a,b) => a.position.z - b.position.z);
    assert.equal(row.length, 8);
    assert.equal(row.filter(g => g.name === 'Goliath clamp').length, 2);
    for (const [i, place] of row.entries()) {
      if (i) assert.ok(bounds(row[i-1]).max.z <= bounds(place).min.z, 'separate mounting frames');
    }
  }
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
  const cabin = new Box3(new Vector3(-3, -2.58, 4.6), new Vector3(3, .03, 14.96));
  const cockpit = new Box3(new Vector3(-2.36, .25, 2.8), new Vector3(2.36, 2.65, 8.72));
  for (const g of [...seats, ...clamps]) assert.ok(cabin.containsBox(bounds(g)), g.name);
  const racks = [...seats, ...clamps].map(bounds);
  const inside = Math.min(...racks.map(b => Math.min(Math.abs(b.min.x),Math.abs(b.max.x))));
  compare([2*inside], [3.615], 'aisle between fully loaded racks');
  for (const g of crew) assert.ok(cockpit.containsBox(bounds(g)), g.name);
  for (const x of [-.35, .35]) for (const y of [.3, 1.2, 2.1]) {
    const aisle = ray([x, y, 4.83], [0, 0, 1]);
    aisle.far = cockpit.max.z - aisle.ray.origin.z - .01;
    assert.equal(aisle.intersectObject(craft).length, 0, 'ladder to pilots at ' + [x, y]);
  }
});

test('the cutaway exposes a level ramp and two open pressure doors at every berth', () => {
  const boats = carrier.children.filter(child => child.name.startsWith('Dropship '));
  const open = dockedCabins(boats, () => {});
  open.updateMatrixWorld(true);
  assert.equal(open.children.length,3);
  for (const [i,deck] of [17,13,9].entries()) {
    const floor = carrierDecks[deck-1].stationM;
    const craft = open.children[i];
    for (const x of [-.475,0,.475]) {
      for (const y of [cabinLayout.dockY-.1,cabinLayout.hingeY+.1,cabinLayout.aisleY]) {
        const [hit] = ray([x,y,floor+1],[0,0,-1]).intersectObject(craft);
        assert.ok(Math.abs(hit.point.z-floor)<.03,'D'+deck+' ramp or cabin floor');
      }
      for (const h of [.1,1.6,2.24]) {
        const [hit] = ray([x,cabinLayout.dockY,floor+h],[0,-1,0]).intersectObject(craft);
        assert.ok(hit && hit.point.y < cabinLayout.aisleY,'D'+deck+' open airlock to cabin');
      }
    }
  }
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
    const doors = craft.getObjectsByProperty('name','Pressure door').map(door => door.position.z);
    compare(doors,[15.15,18.65],'3.50 m between pressure door centers');
    for (const wall of craft.getObjectsByProperty('name','Airlock lining')) {
      const lining = bounds(wall);
      assert.ok(lining.min.z >= doors[0]+.2 && lining.max.z <= doors[1]-.2, 'lining clears frames');
    }
    const extension = craft.getObjectByName('Ramp extension');
    assert.equal(Boolean(extension), open);
    if (open) {
      compare([run, drop, bounds(extension).min.y], [4.25, 2.23, -4.94], 'extended ramp on skid plane');
      const [toe] = ray([0,-6,23.10],[0,1,0]).intersectObject(extension);
      compare([toe.point.y], [-4.94], 'flat ramp toe');
    }
    // The wide aisle runs through both equipment banks, then steps in
    // exactly at the inner door. Check the floor and roof across the step.
    for (const side of [-1,1]) {
      for (const h of [.08,1.25,2.24]) {
        const [jamb] = ray([side*1.79,y+h,4.8],[0,0,1]).intersectObject(craft);
        assert.equal(jamb.object.parent.name,'Pressure door');
        assert.ok(Math.abs(jamb.point.z-15.15)<.26);
        if (open) assert.equal(ray([side*1.45,y+h,4.8],[0,0,1]).intersectObject(craft).length,0);
      }
      for (const station of [5.4,10.9,14.49,14.9]) for (const sign of [-1,1]) {
        const [surface] = ray([side*2.96,-1,station],[0,sign,0]).intersectObject(craft.getObjectByName('Chariot pressure hull'));
        compare([surface.point.y], [sign>0 ? .03 : -2.58], 'continuous cabin shell');
      }
    }
    for (const side of [-1, 1]) for (const [jet, station, skid, footZ] of landingStations) {
      const below = (x,z) => ray([side*x,-6,z],[0,1,0]).intersectObject(craft)[0];
      compare([below(skid,footZ).point.y],[open?-4.94:-3.78],'skid at '+[side,footZ]);
      for (const offset of [-.4,0,.4]) {
        const hit = below(jet+offset,station);
        if (open) {
          compare([hit.point.y],[-3.61],'deployed nozzle');
          assert.equal(hit.object.material.name,'lamp');
        } else {
          assert.match(hit.object.name || hit.object.parent.name,/shield|lower seal/);
          assert.ok(hit.point.y > -3.4 && hit.point.y < -3, 'flush shield');
        }
      }
      if (open) for (const offset of [-.7,.7]) {
        assert.ok(below(jet+offset,station).point.y > -3.61,'outside the lift jet');
      }
    }
    // Both bulkheads close independently of the ramp. Probe beyond the
    // shoulders of two Goliaths walking side by side in the vestibule.
    for (const x of [-1.46, -.42, 0, .42, 1.46]) for (const height of [.05, 1.7, 2.395]) {
      const probe = ray([x, y + height, 14.55], [0, 0, 1]);
      probe.far = 4.3;
      const hits = probe.intersectObject(craft);
      if (open) assert.equal(hits.length, 0, 'open pressure doors at ' + [x, height]);
      else {
        for (const centre of [15.15,18.65]) {
          assert.ok(hits.some(h => Math.abs(h.point.z - centre) < .2), 'sealed door at ' + [x, height, centre]);
        }
      }
    }
    // The clear opening is bounded by actual jambs and lintels in both
    // states. Removing a bulkhead wholesale must not count as opening it.
    for (const [x, height] of [[-1.49, 1], [1.49, 1], [0, 2.44]]) {
      const frames = ray([x, y + height, 14.55], [0, 0, 1]).intersectObject(craft);
      for (const centre of [15.15, 18.65]) {
        assert.ok(frames.some(hit => hit.object.parent.name === 'Pressure door' &&
          Math.abs(hit.point.z - centre) < .2), 'door frame at ' + [x, height, centre]);
      }
    }
    const aisle = ray([0, y + 2.24, 4.8], [0, 0, 1]);
    aisle.far = 9.75;
    assert.equal(aisle.intersectObject(craft).length, 0, 'Goliath clears overhead monitor');
    for (const x of [-.95, .95]) {
      for (const height of [.13, 2.24]) {
        const hits = ray([x, y + height, 4.8], [0, 0, 1]).intersectObject(craft);
        if (open) assert.equal(hits.length, 0, 'clear of seats, clamps and doors');
        else compare(hits.slice(0, 2).map(hit => hit.point.z), [15.07, 18.57], 'both airlock doors');
      }
      if (!open) continue;
      for (const t of [.1, .5, .9]) {
        const [tread] = ray([x, y + 1, z + t * run], [0, -1, 0]).intersectObject(craft);
        assert.ok(Math.abs(tread?.point.y - (y - t * drop)) < .04, 'ramp surface');
      }
    }
  }
});

test('the landing party fits the open airlock and plants all six boots on the ramp', () => {
  const craft = lander(true), party = landingCrew();
  dropshipInterior(craft, true);
  craft.updateMatrixWorld(true);
  party.updateMatrixWorld(true);
  const { y, z, run, drop, tread } = landingRamp;
  const armor = bounds(party.getObjectByName('Airlock Goliath'));
  const opening = new Box3(new Vector3(-1.46, y, 14.9), new Vector3(1.46, y + 2.395, z));
  assert.ok(opening.containsBox(armor), 'the fourth suit stands in the lock');
  const racks = craft.children.filter(g => g.name === 'Goliath clamp');
  assert.equal(racks.filter(g => g.getObjectByName('Goliath')).length, 3);

  const boots = party.getObjectsByProperty('name', 'Ramp boot');
  assert.equal(boots.length, 6);
  const normal = new Vector3(0, run, drop).normalize();
  const hinge = new Vector3(0, y, z);
  for (const boot of boots) {
    const box = bounds(boot);
    assert.ok(box.min.z >= z && box.max.z <= z + run, 'boot on ramp');
    assert.ok(box.min.x > -2 && box.max.x < 2, 'boot inside side rails');
    // A trailing boot can pivot on its toe. Check the lowest point in
    // ramp-normal coordinates, rather than using its vertical bounds.
    let sole = Infinity, planted = false;
    const ramp = craft.getObjectByName('Boarding ramp');
    const point = new Vector3();
    boot.traverse(mesh => {
      if (!mesh.isMesh) return;
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
        sole = Math.min(sole,point.clone().sub(hinge).dot(normal));
        if (!planted) {
          const probe = new Raycaster(point.addScaledVector(normal,.01),normal.clone().negate(),0,.02);
          const [contact] = probe.intersectObject(ramp);
          planted = !!contact && Math.abs(contact.distance-.01) < 1e-5;
        }
      }
    });
    compare([sole], [tread], 'sole meets tread tops');
    assert.ok(planted, 'boot contacts a physical tread');
  }
});

test('each reactor meets four drive harnesses and feeds both railgun bearings', () => {
  const feeds = mountedDecks.getObjectByName('Power distribution');
  const core = createReactor();
  core.scale.setScalar(hullScale);
  core.position.z *= hullScale;
  core.updateMatrixWorld(true);
  for (const [i, station] of [23, 37].entries()) {
    const name = 'Reactor ' + (i + 1), ring = core.getObjectByName(name);
    const paint = 'Interior · ' + name + ' feed';
    for (const [x, y] of layout.nozzles) {
      const out = new Vector3(x, y, 0).normalize();
      // Probe off axis to miss the shared vertex of each end cap.
      const from = new Vector3(-out.y * .02, out.x * .02, station * hullScale + .03);
      const [cable] = new Raycaster(from, out).intersectObject(feeds);
      const [port] = new Raycaster(from.addScaledVector(out, 11), out.negate()).intersectObject(ring);
      assert.equal(cable?.object.material.name, paint, 'drive feed at ' + [x, y]);
      assert.equal(port?.object.material.name, 'edge', name + ' disconnect at ' + [x,y]);
      compare(cable.point.toArray(), port.point.toArray(), name + ' drive terminal at ' + [x,y]);
    }
    for (const [side, sign] of [['Port', -1], ['Starboard', 1]]) {
      const gun = carrier.getObjectByName(side + ' railgun');
      const seat = gun.getWorldPosition(new Vector3());
      seat.z += i ? .55 : -.55;
      const { out } = flank(sign);
      const [line] = new Raycaster(seat.add(out), out.negate()).intersectObject(feeds);
      assert.equal(line?.object.material.name, paint, side + ' railgun feed');
      compare([line.distance], [1], name + ' lands on the ' + side + ' railgun seat');
    }
  }
});

test('the four reserve banks alternate shoulders alongside their loads', () => {
  for (const [side, z] of [[-1,116], [1,144], [-1,167], [1,196]]) {
    const [grip] = ray([side * 16.1, 19.03, z + 1.5], [0,0,-1]).intersectObjects([carrier, mountedDecks]);
    assert.equal(grip?.object.parent.name, 'Emergency reserves', 'bank at ' + z);
    assert.equal(grip.object.material.name, 'Interior · oxide', 'drawer handle');
    compare([grip.point.z], [z + .86], 'handle elevation at ' + z);
  }
});

test('four main CO₂ tanks flank the aft decks and their cradle feet meet the hull liner', () => {
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
  const tanks = mountedDecks.getObjectByName('CO₂ main tanks');
  const armor = carrier.getObjectByName('Armored troop hull');
  const start = layout.tankAftM * hullScale, length = layout.tankLengthM * hullScale;
  const [frame] = ray([0, 0, 100], [0, 0, -1]).intersectObject(carrier.getObjectByName('Thrust frame'));
  compare([frame?.point.z, start - frame?.point.z], [53 * hullScale, 2.65], 'thrust frame and tank setback');
  assert.deepEqual(layout.tankAxes, [[10.75,8.8],[-10.75,8.8],[-10.75,-8.8],[10.75,-8.8]]);
  for (const axis of layout.tankAxes) {
    const [x, y] = axis.map(v => v * hullScale);
    const [aft] = ray([x, y, 0], [0, 0, 1]).intersectObject(tanks);
    const [fore] = ray([x, y, layout.lengthM], [0, 0, -1]).intersectObject(tanks);
    // Measure between the reinforcing rings.
    const [wall] = ray([0, y, start + length / 3], [Math.sign(x), 0, 0]).intersectObject(tanks);
    compare([aft.point.z, fore.point.z - aft.point.z, Math.abs(x - wall.point.x)],
      [start, length, layout.tankRadiusM * hullScale], 'tank at ' + [x, y]);
    const [ceiling] = ray([x, y, start], [0, 0, 1]).intersectObject(pressure);
    compare([ceiling?.point.z], [114 - .24], 'tank recess up to D20');
    for (const dx of [-3.4, 3.4]) for (const station of [55.3, 61, 67, 73, 78.7]) {
      const u = x + dx * hullScale, z = station * hullScale, sign = Math.sign(y);
      const [skin] = ray([u, 0, z], [0, sign, 0]).intersectObject(armor);
      const [foot] = ray([u, sign * 32, z], [0, -sign, 0]).intersectObject(tanks);
      compare([foot?.point.y], [skin?.point.y], 'hull contact at ' + [u, y, z]);
    }
  }
});

test('the four nacelle buffers share the original CO₂ capacity and sit behind the drive casings', () => {
  const buffers = mountedDecks.getObjectByName('Nacelle CO₂ buffers');
  const liners = buffers.children.find(m => m.material.name === 'Interior · CO₂ liner');
  const { aftM, lengthM, radiusM } = layout.nacelleTank;
  // Compare cylinder volumes per main and buffer pair, cancelling π and the common scale.
  assert.equal(layout.tankRadiusM ** 2 * layout.tankLengthM + radiusM ** 2 * lengthM, 6.25 ** 2 * 28);
  for (const [i, axis] of layout.nozzles.entries()) {
    const drive = carrier.getObjectByName('Drive ' + (i + 1));
    const [x, y] = axis.map(v => v * hullScale);
    const [aft] = ray([x, y, 0], [0, 0, 1]).intersectObject(liners);
    const [fore] = ray([x, y, 100], [0, 0, -1]).intersectObject(liners);
    // Probe perpendicular to the outboard feed line at the 32 m inspection cut.
    const dx = -Math.sign(y), dy = Math.sign(x);
    const probe = ray([x + dx * 15, y + dy * 15, 32], [-dx, -dy, 0]);
    const [casing] = probe.intersectObject(drive);
    const [shield] = probe.intersectObject(buffers);
    const [wall] = probe.intersectObject(liners);
    assert.ok(casing?.distance < shield?.distance && shield.distance < wall?.distance, drive.name);
    compare([aft?.point.z, fore?.point.z, 15 - wall.distance],
      [aftM, aftM + lengthM, radiusM].map(v => v * hullScale), drive.name + ' CO₂ buffer');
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
  assert.equal(layout.marines - layout.forceRecon, 108, 'regular Marines');
  assert.equal(crewBerths - layout.crew, 26, 'spare crew berths');
  assert.equal(marineBerths - layout.marines, 24, 'spare marine berths');
  const seats = count(layout.messDeck, .72, .44, .095);
  assert.equal(seats, 240, 'places per sitting');
  assert.equal(Math.ceil((layout.crew + layout.marines) / seats), 3, 'mess sittings');
});

test('the cutaway mounts the ICU and long-term ward on D07 and the secondary clinic on D19', () => {
  const primary = fittings(layout.infirmaryDeck, 2.19, 1.04, .16);
  assert.equal(primary.length, 36, 'D07 patient mattresses');
  assert.equal(primary.filter(p => p.y > 0).length, layout.marines / 4, 'ICU including isolation');
  assert.equal(primary.filter(p => p.x < 0 && p.y < 0).length, 6, 'long-term care');
  assert.equal(count(90, 2.19, 1.04, .16), 6, 'D19 aid station');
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

test('the D13 prep lanes stage a kit per Chariot seat and a Goliath check frame per clamp', () => {
  const prep = decks.getObjectByName('Marine prep and boarding');
  assert.deepEqual(prep.children.map(g => g.name), ['D13']);
  const { z, note } = carrierDecks[12];
  assert.match(note, /Marine prep.*Chariot 02/);
  assert.doesNotMatch(carrierDecks[8].note, /prep|Goliath/i);
  // Look from the approach to each bench at the real helmet and boots.
  for (const [x, height, paint] of [[10.7,1.502,'visor'], [-10.5,1.14,'shadow'], [-10.9,1.14,'shadow']]) {
    const [tool] = ray([x,-3.58,z+height], [0,1,0]).intersectObject(decks);
    assert.equal(tool?.object.parent.name,'D13');
    assert.equal(tool.object.material.name,'Interior · Goliath ' + paint);
    assert.ok(tool.distance < .9);
  }
  const kits = fittings(z, 1.052, .105, 2.772);
  const frames = fittings(z, 1.733, .225, 2.884);
  for (const s of [-1,1]) {
    const inLane = p => s*p.x > 0 && p.y < 0;
    assert.equal(kits.filter(inLane).length, layout.dropshipSeats/2);
    assert.equal(frames.filter(inLane).length, layout.dropshipClamps/2);
  }
});

test('all occupied deck fittings clear the cross passages, sloping shoulders and overhead slabs', () => {
  assert.deepEqual(misplaced, []);
  assert.deepEqual(occupied, new Set(carrierDecks.map(d => d.id)));
});

test('D09 holds one compact armored bridge with clear side passages and a split flight watch', () => {
  const room = mountedDecks.getObjectByName('D09');
  const { stationM:z, height } = carrierDecks[8];
  assert.deepEqual([z,height], [158,7]);
  const box = bounds(room);
  assert.ok(box.min.x >= -4.65 && box.max.x <= 4.65 && box.min.y >= 2.4 && box.max.y <= 13.6);
  for (const side of [-1,1]) {
    for (const y of [5.5,6.2,6.9]) for (const h of [.15,1,2.2]) {
      const passage = ray([side*2.4,y,z+h],[side,0,0]);
      passage.far = 2.6;
      assert.equal(passage.intersectObject(room).length,0,'open hatch at '+[side,y,h]);
    }
  }
  const clear = (eye, screen) => {
    const target = new Vector3(screen.x,screen.y,z+screen.z).sub(eye);
    const sight = new Raycaster(eye,target.clone().normalize(),0,target.length());
    assert.equal(sight.intersectObject(room).length,0,screen.role + ' ' + screen.kind);
  };
  assert.equal(capsuleSeats.length,6);
  assert.equal(capsuleSeats.filter(s => s.z === 2.65).length,2);
  for (const seat of capsuleSeats) {
    const eye = new Vector3(seat.x,seat.y,z+seat.z+1.49);
    eye.addScaledVector(new Vector3(-Math.sin(seat.yaw),Math.cos(seat.yaw),0),-.08);
    const displays = capsuleScreens.filter(p => p.role === seat.role);
    assert.equal(displays.length,2);
    for (const screen of displays) clear(eye,screen);
  }
  const plots = capsuleScreens.filter(p => p.kind === 'plot');
  assert.equal(plots.length,1);
  clear(new Vector3(0,10,z+2.65+1.65),plots[0]);
});

test('D09 exposes both support displays and the local air and water plants', () => {
  const room = mountedDecks.getObjectByName('Flight control').getObjectByName('D09');
  const z = carrierDecks[8].stationM;
  assert.equal(supportScreens.length, 2);
  for (const screen of supportScreens) {
    const front = new Vector3(screen.x, screen.y, z + screen.z);
    const ahead = new Vector3(-Math.sin(screen.yaw), Math.cos(screen.yaw), 0);
    const eye = front.clone().addScaledVector(ahead, -2.9);
    const [panel] = new Raycaster(eye, ahead).intersectObject(room);
    assert.equal(panel?.object.material.name, 'Interior · Command glass', 'visible support display');
    compare([panel.distance], [2.903], '3 mm clearance behind the live display');
  }
  for (const [x, h, kind] of [[-12.8, 1.617, 'water'], [13.86, 1.67, 'air']]) {
    const [part] = ray([x, -8.25, z + h], [0,-1,0]).intersectObject(room);
    assert.equal(part?.object.material.name, 'Interior · ECLSS ' + kind);
  }
});

test('four dorsal storerooms have clear passages through the hull and floors up to the workbenches', () => {
  const pressure = mountedDecks.getObjectByName('Pressure decks and lift');
  const stores = mountedDecks.getObjectByName(dorsalFittings);
  assert.deepEqual(stores.children.map(g => g.name).sort(), dorsalDecks);
  for (const { id, z, stationM } of carrierDecks.filter(d => dorsalDecks.includes(d.id))) {
    assert.equal(count(z, 1.56, 1.22, .7), 18, id + ' sealed cases');
    for (const y of [16, 23, 29]) {
      const [floor] = ray([0,y,stationM + 1], [0,0,-1]).intersectObject(pressure);
      compare([floor?.point.z], [stationM], id + ' dorsal floor at ' + y);
    }
    for (const x of [-.95,.95]) for (const h of [.13,2.24]) {
      const path = ray([x,14,stationM + h], [0,1,0]);
      path.far = 17;
      const [hit] = path.intersectObjects([carrier, mountedDecks]);
      assert.ok(!hit, id + ' blocked at ' + [x,h] + ' by ' + hit?.object.parent.name);
    }
  }
});

test('D19 cargo stacks leave both crane aisles clear and the cold stores separate', () => {
  const stores = decks.getObjectByName('Medical, services and engineering').getObjectByName('D19');
  const lockers = fittings(90, 3.31, 1.24, 3.12);
  assert.equal(lockers.length, 10);
  assert.ok(lockers.every(p => p.x < 0 && p.y - 3.31 / 2 > 10.25), 'behind the port cold aisle');
  const corners = fittings(90, .26, .21, .98);
  assert.equal(corners.length, 48 * 4, 'four twist-lock corners per container');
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
    compare(tiers, Array(8).fill(3), 'stack heights');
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
  const equipment = [plant, decks.getObjectByName('CO₂ main tanks'), decks.getObjectByName('Power distribution')];
  for (const x of [-1.95,0,1.95]) for (const y of [-1.95,0,1.95]) {
    const below = ray([x,y,86], [0,0,-1]);
    assert.equal(below.intersectObjects(equipment).length, 0, 'clearance under the D20 crossing at ' + [x,y]);
  }
  for (const sign of [-1,1]) {
    const [handle] = ray([sign*2.24,-4.46,87],[0,0,-1]).intersectObject(plant);
    assert.equal(handle?.object.material.name, 'Interior · oxide', 'breaker handle');
    compare([handle.point.z], [85.703], 'breaker handle elevation');
    for (const [x,y] of [[12,3],[12,-3],[3,-8]]) {
      const sight = ray([sign*x,y,87],[0,0,-1]);
      // The new aft pressure roof forms the back of the view through each well.
      const [roof] = sight.intersectObject(slab);
      compare([roof?.point.z], [layout.aftRoom.roof], 'clear well at ' + [sign*x,y]);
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
  const plant = mountedDecks.getObjectByName('CO₂ main tanks');
  const z = (70 + 2) * hullScale; // Deuterium stays at station 70 as the main CO₂ tanks shorten.
  for (const side of [-1, 1]) for (const y of [-3.6, 3.6]) {
    // Between the reinforcing bands, the jacket and the inner vessel are distinct.
    const hits = ray([side * 30 * hullScale, y * hullScale, z], [-side, 0, 0]).intersectObject(fuel);
    const vessel = hits.find(hit => hit.object.material.name === 'Interior · oxide');
    compare([side * hits[0]?.point.x, side * vessel?.point.x],
      [21.78 * hullScale, 21.45 * hullScale], 'fuel tank at ' + [side, y]);
  }
  // The aft decks now share the tank stations. Even the outboard lift
  // casings must stay inboard of every fuel jacket, clamp and line.
  const faces = [...faceBoxes(fuel)];
  const inboard = Math.min(...faces.map(box => Math.min(Math.abs(box.min.x), Math.abs(box.max.x))));
  const pressure = bounds(mountedDecks.getObjectByName('Pressure decks and lift'));
  assert.ok(inboard > Math.max(-pressure.min.x, pressure.max.x), 'fuel clears the pressure hull');
  for (const part of faceBoxes(plant)) {
    if (part.min.x > -inboard && part.max.x < inboard) continue;
    assert.ok(!faces.some(face => face.intersectsBox(part)), 'fuel system intersects the CO₂ plant');
  }
});

test('both life support lines reach high and low vents on each of the 25 decks', () => {
  const hull = decks.getObjectByName('Pressure decks and lift');
  const plant = decks.getObjectByName('Ventilation risers');
  for (const d of carrierDecks) {
    const aft = isAftDeck(d);
    const vents = aft ? [[4.6,3.04], [2.8,.5]] : [[4.6,3.11], [6.2,.55]];
    for (const side of [-1,1]) for (const [x, height] of vents) {
      const sight = ray([x*side,aft ? 13 : 14,d.z+height],[0,1,0]);
      const [vent] = sight.intersectObject(hull);
      assert.equal(vent?.object.material.name, 'Interior · edge', 'grille at ' + [side,d.id,x]);
      assert.ok(vent.point.y < (aft ? 13.44 : 14.44), 'exposed grille at ' + [side,d.id,x]);
      const [riser] = sight.intersectObject(plant);
      compare([riser?.point.y], [aft ? 13.82 : 14.96], 'riser at ' + [side,d.id,x]);
    }
  }
});

test('the stack selects the correct hall on either side of each five-centimetre service gap', () => {
  const hall = decks.getObjectByName('Chariot ready rooms');
  for (const [i, lower] of boardingDecks.slice(0,-1).entries()) {
    const upper = boardingDecks[i+1];
    // The lower skid roof and upper rack floor are both slightly above
    // the halfway point between the two pressure decks.
    for (const side of [-1, 1]) {
      const gap = [side * 10, -20, lower.z + 8.185];
      for (const [direction, deck] of [[-1, lower], [1, upper]]) {
        const [hit] = ray(gap, [0, 0, direction]).intersectObject(hall);
        compare([hit?.distance], [.025], deck.id + ' service gap');
        assert.equal(carrierDecks[stackIndex(hit.point.z,hit.object)].id, deck.id, 'pick at ' + hit.point.toArray());
      }
    }
  }
});

test('deck plans hide other fittings and restore every floor for cutaways', () => {
  const directory = new Map(carrierDecks.map(deck => [deck.id, deck.name]));
  assert.equal(directory.get('D01'), 'Avionics');
  assert.equal(directory.get('D02'), 'Briefing');
  assert.equal(directory.get('D09'), 'Bridge / CIC');
  assert.equal(directory.get('D11'), 'Marine quarters');
  assert.equal(directory.get('D12'), 'Marine quarters');
  assert.equal(directory.get('D13'), 'Force Recon');
  assert.deepEqual(carrierDecks.slice(20).map(d => [d.id, d.name, d.stationM, d.height]), [
    ['D21', 'Repair stores', 107, 3.76],
    ['D22', 'Filter stores', 103, 4],
    ['D23', 'Power switching', 99, 4],
    ['D24', 'Pump service', 95, 4],
    ['D25', 'Recovery', 91, 4],
  ]);
  const assembly = new Group();
  const section = deckSection(decks,assembly);
  const rooms = decks.children.filter(group => group.userData.fittings);
  // Deck plans retain the pressure shell and plant beneath the open D20 wells.
  const retained = ['Pressure decks and lift', 'Engineering machinery well',
    'CO₂ main tanks', 'Deuterium · reactor fuel'];
  const hall = decks.getObjectByName('Chariot ready rooms');
  const hallRoof = hall.children.filter(part => /Hall (overhead|lighting)$/.test(part.name));
  assert.equal(hallRoof.length,2);
  function checkCutaway(showAll, showHall) {
    for (const group of decks.children) {
      if (group.userData.fittings) continue;
      assert.ok(group.userData.interior && group.children.length, group.name);
      assert.equal(group.visible, showAll || retained.includes(group.name) || (group===hall && showHall), group.name);
    }
  }
  const canopies = rooms.flatMap(group => group.getObjectByName('D09')?.children ?? [])
    .filter(part => part.userData.canopy);
  assert.equal(canopies.length,2,'CIC and flight control overheads');
  const visible = () => rooms.filter(g => g.visible)
    .flatMap(group => group.children.filter(f => f.visible).map(f => f.userData.deck));
  section.show(false);
  for (const deck of carrierDecks) {
    section.highlight(deck);
    checkCutaway(false,boardingDecks.includes(deck));
    for (const part of hallRoof) assert.equal(part.visible,false,deck.id+' open hall plan');
    const paired = deck.id === 'D09' || deck.id === 'D13' || dorsalDecks.includes(deck.id);
    assert.deepEqual(visible(), paired ? [deck.id,deck.id] : [deck.id]);
    if (deck.id === 'D09') for (const canopy of canopies) assert.equal(canopy.visible,false);
  }
  section.highlight(carrierDecks[8],true);
  for (const canopy of [...canopies,...hallRoof]) assert.equal(canopy.visible,true,'roof in crew view');
  section.highlight(carrierDecks[8]);
  section.show(true);
  checkCutaway(false,true);
  const tank = decks.getObjectByName('CO₂ main tanks').children[0];
  for (const [index, deck] of carrierDecks.entries()) {
    section.highlight(deck);
    const fitting = decks.getObjectByName(deck.id).children[0];
    assert.equal(stackIndex(deck.z + 1, fitting), index, deck.id + ' stack selection');
    if (isAftDeck(deck)) assert.equal(stackIndex(deck.z + 1, tank), 19, deck.id + ' adjacent tanks');
    if (boardingDecks.includes(deck)) {
      const [roof] = ray([0,-20,deck.z+deck.height], [0,0,-1]).intersectObjects(hallRoof);
      assert.equal(stackIndex(roof.point.z,roof.object),index,deck.id + ' hall roof');
      compare([bounds(assembly).min.y], [-29.15], deck.id + ' selection reaches apron');
    }
  }
  assert.deepEqual(new Set(visible()), new Set(directory.keys()));
  for (const canopy of [...canopies,...hallRoof]) assert.equal(canopy.visible,true,'roof in stack');
  section.hide();
  checkCutaway(true,true);
  assert.deepEqual(new Set(visible()), new Set(directory.keys()));
  section.dispose();
});
