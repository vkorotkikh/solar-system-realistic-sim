import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Texture, Vector3 } from 'three';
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

test('the glow pass can recover distinct, right-handed lens boxes across the hull', () => {
  const centres = [], floods = [];
  for (const {userData: {key}, geometry, matrixWorld} of batches) {
    if (key === 'running-armour') continue;
    const {index, attributes: {position}} = geometry;
    const vertex = i => new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
    assert.equal(position.count % 24, 0, key);
    assert.ok(centres.length + position.count / 24 <= 600, 'lens budget exceeded');
    assert.equal(index?.count, position.count / 24 * 36, key);
    assert.ok(index.array.every((v, i) => Math.floor(v / 24) === Math.floor(i / 36)), key);
    for (let i = 0; i < position.count; i += 24) {
      // BoxGeometry puts +++ at 0, its three neighbours at 5, 2, 1 and --- at 6.
      const corner = vertex(i);
      const edge = j => new Vector3().subVectors(corner, vertex(i + j));
      assert.ok(edge(5).cross(edge(2)).dot(edge(1)) > 0, key + ' lens ' + i / 24);
      const centre = corner.lerp(vertex(i + 6), .5);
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
