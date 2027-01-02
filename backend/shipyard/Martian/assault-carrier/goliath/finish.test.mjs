import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  CylinderGeometry, Group, Mesh, NoColorSpace, PlaneGeometry, Raycaster, RepeatWrapping,
  SRGBColorSpace, Vector3,
} from 'three';
import { finishArmor } from './finish.mjs';
import { material } from './kit.mjs';
import { addPatina } from './patina.mjs';
import { createGoliath } from './rig.mjs';

const hero = createGoliath({field:true});
const meshes = hero.root.getObjectsByProperty('isMesh',true);
const positions = meshes.map(mesh => mesh.geometry.attributes.position);
const find = name => meshes.find(mesh => mesh.material.name==='Goliath '+name);
const slots = ['map','normalMap','roughnessMap','metalnessMap'];

// Save one uncoated batch for each texture set, before finishing the full rig.
const sample = new Group();
for (const name of ['plate','weave','visor']) {
  const part = find(name);
  sample.add(new Mesh(part.geometry.clone(),part.material.clone()));
}
const release = finishArmor(hero.root);
after(() => {
  release();
  hero.dispose();
  for (const part of sample.children) {
    part.geometry.dispose();
    part.material.dispose();
  }
});

test('finishing preserves the baked batches and maps each moving part sharing a material', () => {
  const maps = new Set();
  assert.equal(hero.root.getObjectsByProperty('isMesh',true).length,meshes.length);
  for (const [i,{geometry,material:m}] of meshes.entries()) {
    const {position,uv,color} = geometry.attributes;
    assert.ok(position===positions[i],m.name);
    if (m.name==='Goliath light' || m.name==='Goliath gold') assert.equal(m.map,null);
    if (!/^Goliath (plate|shadow|edge|steel|copper|oxide|orange|rubber|weave|visor)$/.test(m.name)) continue;
    for (const key of slots) {
      assert.ok(m[key]?.isDataTexture,m.name+' '+key);
      maps.add(m[key]);
    }
    assert.equal(uv.count,position.count,m.name);
    assert.ok(uv.array.every(Number.isFinite),m.name);
    assert.equal(m.vertexColors,Boolean(color),m.name);
    if (color) {
      assert.equal(color.count,position.count,m.name);
      assert.ok(color.array.every(Number.isFinite),m.name);
    }
  }
  assert.equal(maps.size,7);
  assert.equal(material('plate').map,null,'rack palette must stay untextured');
  assert.equal(material('plate').vertexColors,false);
});

test('wear follows the metal, with separate woven and glass responses', () => {
  const plate = find('plate'), cloth = find('weave').material, glass = find('visor').material;
  assert.ok(plate.material.vertexColors);
  const tint = plate.geometry.attributes.color.array;
  assert.ok(tint.some(v => v<1) && tint.some(v => v>1),'recesses and rubbed edges');
  assert.equal(plate.material.map.colorSpace,SRGBColorSpace);
  assert.ok(plate.material.roughnessMap===plate.material.metalnessMap);
  assert.ok(cloth.normalMap!==plate.material.normalMap);
  assert.ok(glass.map===glass.roughnessMap);
  assert.equal(glass.map.colorSpace,NoColorSpace);
  assert.ok(glass.normalScale.x < plate.material.normalScale.x);
});

test('opposite knee caps do not repeat the same scratch cluster', () => {
  hero.root.updateMatrixWorld(true);
  // These two points were exactly one repeat apart on the rotated coating.
  function sampleKnee(name,x,z) {
    const ray = new Raycaster(new Vector3(x,-.45,z),new Vector3(0,1,0));
    const [hit] = ray.intersectObject(hero.root.getObjectByName(name));
    const map = hit.object.material.map;
    map.updateMatrix();
    return map.transformUv(hit.uv);
  }
  const delta = sampleKnee('Left knee',.2077,.625).sub(sampleKnee('Right knee',-.2077,.705));
  assert.ok(delta.sub(delta.clone().round()).length() > .1,'repeated scratches');
});

test('a rolled lip wears bright, a bore traps grime and the flat panel stays neutral', () => {
  const lip = new CylinderGeometry(.006,.006,.05,12,1,true).toNonIndexed();
  const bore = lip.clone(), panel = new PlaneGeometry(.12,.18).toNonIndexed();
  // The same surface viewed from inside has the opposite normal field.
  const normals = bore.attributes.normal.array;
  for (let i=0; i<normals.length; i++) normals[i] *= -1;
  for (const geometry of [lip,bore,panel]) addPatina(geometry,'Goliath plate');
  assert.ok(lip.attributes.color.array.every(v => v>1));
  assert.ok(bore.attributes.color.array.every(v => v<1));
  assert.ok(panel.attributes.color.array.every(v => v===1));
});

test('the same suit gets repeatable wear and releases its shared maps exactly once', () => {
  const dispose = finishArmor(sample);
  const maps = new Set();
  for (const part of sample.children) {
    const original = meshes.find(mesh => mesh.material.name===part.material.name);
    for (const key of slots) {
      const texture = part.material[key];
      if (maps.has(texture)) continue;
      assert.ok(texture.generateMipmaps && texture.wrapS===RepeatWrapping && texture.wrapT===RepeatWrapping);
      const data = original.material[key].image.data;
      assert.ok(Buffer.from(data.buffer).equals(Buffer.from(texture.image.data.buffer)),key);
      maps.add(texture);
    }
    assert.deepEqual(part.geometry.attributes.color?.array,original.geometry.attributes.color?.array);
  }
  assert.equal(maps.size,7);
  const released = [];
  for (const map of maps) map.addEventListener('dispose',() => released.push(map));
  dispose();
  dispose();
  assert.equal(released.length,maps.size);
  assert.equal(new Set(released).size,maps.size);
});
