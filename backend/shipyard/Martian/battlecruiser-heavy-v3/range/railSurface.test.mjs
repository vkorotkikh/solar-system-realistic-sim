import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Color, Raycaster, Vector3 } from 'three';
import { headFrame } from '../pdcFinish.mjs';
import { makeHull } from '../model.mjs';
import { surfaceTextures } from '../armour.mjs';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const data = JSON.parse(page.match(/window\.shipData=(.*?);<\/script>/)[1]);
const hull = makeHull(data, surfaceTextures());
const bytes = readFileSync(new URL('../models/battlecruiser-heavy-v3.glb', import.meta.url));
const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
const shrouds = ['rail-shields', 'rail-jackets', 'battery-cladding', 'battery-vents'];

test('both batteries share the machined finish and keep it separate from the hull plates', () => {
  const finish = hull.getObjectByName('rail-shields-1').material;
  const armour = hull.getObjectByName('tower-1').material;
  for (const key of shrouds) {
    const left = hull.getObjectByName(key + '-1');
    const right = hull.getObjectByName(key + '-2');
    assert.equal(left.material, right.material);
    const { position, uv } = left.geometry.attributes;
    assert.equal(position.count, uv.count);
    for (const map of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
      assert.ok(left.material[map]?.isDataTexture);
      assert.equal(left.material[map], finish[map]);
      assert.notEqual(left.material[map], armour[map]);
    }
  }
  // Normal variation must run across the barrel. The raised lands and
  // recessed grooves catch the moving light on opposite slopes.
  const {data: rgb} = finish.normalMap.image;
  const deviation = axis => rgb.reduce((sum, v, i) => i % 4 === axis ? sum + Math.abs(v - 128) : sum, 0);
  assert.ok(deviation(0) > 4 * deviation(1));
});

test('the flight GLB embeds one shared set of rail maps', () => {
  function maps(key) {
    const material = doc.materials.find(m => m.name === key);
    const pbr = material.pbrMetallicRoughness;
    return [pbr.baseColorTexture, pbr.metallicRoughnessTexture, material.normalTexture]
      .map(texture => doc.images[doc.textures[texture.index].source].bufferView);
  }
  const rail = maps('rail-shields');
  assert.equal(new Set(rail).size, 3);
  assert.ok(rail.every(Number.isInteger));
  for (const key of shrouds) assert.deepEqual(maps(key), rail);
  assert.ok(maps('basalt').every(view => !rail.includes(view)));
});

test('aft and forward PDCs use the same grille atlas and keep the bores dark', () => {
  const {pdc} = data;
  const defence = hull.children.find(group => group.userData.key === 'defence').children;
  const {map} = defence[0].material;
  assert.ok(map.isDataTexture);
  assert.ok(defence.every(mesh => mesh.material.map === map));
  const material = doc.materials.find(m => m.name === 'gunmetal');
  const texture = doc.textures[material.pbrMetallicRoughness.baseColorTexture.index];
  assert.ok(Number.isInteger(doc.images[texture.source].bufferView));

  for (const key of ['pdc-bow', 'pdc-pink']) {
    const mesh = defence.find(m => m.userData.key === key).clone();
    mesh.position.set(0,0,0);
    mesh.rotation.set(0,0,0);
    mesh.applyMatrix4(headFrame(pdc, key === 'pdc-pink').invert());
    mesh.updateMatrixWorld();
    const hit = (x,y) => new Raycaster(new Vector3(x,y,3), new Vector3(0,0,-1)).intersectObject(mesh)[0];
    for (const sign of [-1,1]) {
      const {uv} = hit(pdc.podRiseM, sign*pdc.podOffsetM);
      assert.ok(Math.abs(uv.x-.25) < .001 && Math.abs(uv.y-.25) < .001);
    }
    const tint = x => new Color().fromBufferAttribute(mesh.geometry.attributes.color, hit(x,0).face.a);
    assert.ok(tint(pdc.pitchRadiusM).r < tint(pdc.pitchRadiusM + pdc.barrelRadiusM*.8).r / 10);
  }
});
