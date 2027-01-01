import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Raycaster, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Keep the flight materials, including emissive strength. Only image decoding needs a browser.
const file = new URL('../models/battlecruiser-heavy-v3.glb', import.meta.url);
const loader = new GLTFLoader().register(() => ({
  name: 'skip-images', loadTexture: async () => new Texture(),
}));
const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
const hull = scene.children[0];
hull.rotation.set(0, 0, 0);
hull.updateMatrixWorld();
const meshes = hull.getObjectsByProperty('isMesh', true);
const batches = meshes.filter(m => m.userData.key?.startsWith('running-'));
const lamps = batches.filter(m => m.userData.key !== 'running-armour');

function lensBoxes({userData: {key}, geometry, matrixWorld}) {
  const {position} = geometry.attributes;
  const vertex = i => new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
  return Array.from({length: position.count / 24}, (_, index) => {
    // BoxGeometry puts +++ at 0, its three neighbours at 5, 2, 1 and --- at 6.
    const i = index * 24, corner = vertex(i);
    const edge = j => new Vector3().subVectors(corner, vertex(i + j));
    const centre = vertex(i + 6).lerp(corner, .5);
    return {key, index, centre, depth: edge(5), across: edge(2), along: edge(1)};
  });
}

test('the flight GLB batches four emissive finishes separately from the painted fittings', () => {
  assert.deepEqual(batches.map(m => m.userData.key).sort(),
    ['running-armour', 'running-ice', 'running-port', 'running-red', 'running-warm']);
  const light = {};
  for (const {userData: {key}, geometry, material} of batches) {
    const {position, normal, color} = geometry.attributes;
    assert.ok(position.count > 0 && position.count === normal.count, key);
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite), key);
    if (key === 'running-armour') assert.equal(color.count, position.count);
    const emission = material.emissive.clone().multiplyScalar(material.emissiveIntensity);
    assert.ok(emission.toArray().every(v => Number.isFinite(v) && v >= 0), key);
    light[key.replace('running-', '')] = emission;
  }
  const {ice, port, warm, red, armour} = light;
  assert.equal(armour.getHex(), 0);
  assert.ok(ice.b > ice.r && port.b > port.r && ice.b > port.b && port.b > 0);
  assert.ok(warm.r > warm.b && warm.b > 0);
  assert.ok(red.r > 2 * red.g && red.r > 2 * red.b);
});

function lensSeat(lens, axis, label, maxGap = 1) {
  // Sight back through the lens to its trim and supporting plate. Start
  // outside the hull, just off the diagonal shared by the face triangles.
  const distance = 650;
  const normal = lens[axis].clone().normalize();
  const tangent = axis === 'across' ? lens.along : lens.across;
  const origin = lens.centre.clone().addScaledVector(normal, distance).addScaledVector(tangent, .01);
  const hits = new Raycaster(origin, normal.negate(), 0, distance + maxGap).intersectObjects(meshes, false);
  const [front, trim] = hits;
  assert.equal(front?.object.userData.key, lens.key, label + ' obstructed');
  assert.equal(Math.floor(front.faceIndex / 12), lens.index, label + ' obscured by another lens');
  assert.equal(trim?.object.userData.key, 'running-armour', label + ' missing trim');
  assert.ok(trim.distance - front.distance <= lens[axis].length(), label + ' detached lens');
  const mount = hits.find(h => !h.object.userData.key?.startsWith('running-'));
  assert.ok(mount, label + ' detached housing');
  return mount.object.userData.key;
}

test('the tower lights are exposed and seated on the waist, casemates and docking trunks', () => {
  const seats = {};
  for (const lens of lamps.flatMap(lensBoxes)) {
    if (lens.centre.z < 290 || lens.centre.z > 410) continue;
    const axis = lens.key === 'running-ice' ? 'across' : 'depth';
    // Mirrored tower lights share the same box orientation on both sides.
    if (lens[axis].dot(lens.centre) < 0) lens[axis].negate();
    const key = lensSeat(lens, axis, lens.key + ' at ' + lens.centre.toArray(), .35);
    seats[key] = (seats[key] ?? 0) + 1;
  }
  assert.deepEqual(seats, {tower: 10, shoulder: 12, 'docking-guards': 12, umbilical: 16});
});

function checkDriveFace(lenses, name) {
  function bank(finish, aft, fore, count, seat, axis = 'depth') {
    const row = lenses.filter(({key, centre: {z}}) => key === 'running-' + finish && z > aft && z < fore);
    const label = name + ' ' + finish + ' at ' + aft + '–' + fore + ' m';
    assert.equal(row.length, count, label);
    for (const lens of row) {
      assert.equal(lensSeat(lens, axis, label), seat, label + ' at ' + lens.centre.toArray());
    }
    return row;
  }
  assert.equal(lenses.length, 18, name);
  const slits = bank('ice', 29, 108, 4, 'pod-mantle').sort((a, b) => a.centre.z - b.centre.z);
  for (const [i, {centre, across, along}] of slits.entries()) {
    assert.ok(across.length() > 3 * along.length() && Math.abs(across.z) < .01, name + ' transverse slit');
    if (i) assert.ok(centre.z - slits[i - 1].centre.z > 20, name + ' slit spacing');
  }
  bank('ice', 115, 126, 5, 'pod-mantle');
  // The shoulder markers shine along +Z, perpendicular to the bulkhead.
  bank('ice', 178, 179, 2, 'pod-bulkheads', 'along');
  bank('port', 88, 90, 1, 'radiators');
  bank('port', 155, 156, 3, 'pod-ribs');
  bank('red', 14, 18, 2, 'pod-lips');
  bank('warm', 18, 21, 1, 'pod-lips');
}

test('each nacelle carries a full set of exposed lights on both cheeks, fins and shoulder plates', () => {
  const aft = lamps.flatMap(lensBoxes).filter(({centre}) => centre.z < 180);
  for (const side of [-1, 1]) for (const face of [-1, 1]) {
    const corner = aft.filter(({centre: p}) => p.x * side > 20 && p.y * face > 20);
    // The nozzle axis lies on the diagonal. Check both sides of it independently.
    for (const sign of [-1, 1]) {
      const row = corner.filter(({centre: p}) => (p.x * side - p.y * face) * sign > 0);
      checkDriveFace(row, 'drive ' + [side, face, sign]);
    }
  }
});

test('the glow pass can recover distinct, right-handed lens boxes across the hull', () => {
  const centres = [], floods = [];
  for (const batch of lamps) {
    const {userData: {key}, geometry} = batch;
    const {index, attributes: {position}} = geometry;
    assert.equal(position.count % 24, 0, key);
    assert.ok(centres.length + position.count / 24 <= 600, 'lens budget exceeded');
    assert.equal(index?.count, position.count / 24 * 36, key);
    assert.ok(index.array.every((v, i) => Math.floor(v / 24) === Math.floor(i / 36)), key);
    for (const {index: i, centre, depth, across, along} of lensBoxes(batch)) {
      assert.ok(depth.cross(across).dot(along) > 0, key + ' lens ' + i);
      assert.ok(!centres.some(p => p.distanceTo(centre) < .1), 'coincident lenses at ' + centre.toArray());
      centres.push(centre);
      if (key === 'running-ice') floods.push(centre);
    }
  }

  for (const side of [-1, 1]) {
    assert.ok(floods.filter(p => p.x * side > 0 && p.y < 0 && p.z > 415).length >= 6, 'underbow ' + side);
    assert.ok(centres.some(p => p.x * side > 35 && p.z > 340 && p.z < 410), 'casemate ' + side);
    for (const face of [-1, 1]) {
      const corner = floods.filter(p => p.x * side > 20 && p.y * face > 20);
      assert.ok(corner.filter(p => p.z < 175).length >= 4, 'drive ' + [side, face]);
      assert.ok(corner.filter(p => p.z > 180 && p.z < 284).length >= 8, 'shoulder ' + [side, face]);
    }
  }

  assert.ok(!meshes.some(m => m.userData.key === 'hull-lights'), 'old docking bars overlap the new banks');
  const sockets = meshes.filter(m => m.userData.key === 'socket');
  assert.equal(sockets.length, 4);
  for (const socket of sockets) {
    const {x, y, z} = new Box3().setFromObject(socket, true).getCenter(new Vector3());
    const near = p => Math.hypot(p.x - x, p.y - y) < 5 && Math.abs(p.z - z) < 20;
    if (Math.abs(x) > Math.abs(y)) {
      assert.ok(!centres.some(near), socket.name + ' behind the railgun bearing');
      continue;
    }
    const bars = floods.filter(near);
    assert.ok(bars.filter(p => p.z < z - 5).length >= 4, socket.name + ' aft bank');
    assert.ok(bars.filter(p => p.z > z + 5).length >= 4, socket.name + ' forward bank');
  }
});
