import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Texture, Uint8BufferAttribute,
} from 'three';
import { dressCabin } from './chariotFinish.mjs';

test('close cabin finish is headless-safe and leaves shared exterior and light materials intact', () => {
  const coating = new Texture();
  const paint = new MeshStandardMaterial({map:coating,metalnessMap:coating,vertexColors:true});
  const steel = new MeshStandardMaterial({map:coating,metalness:.7,vertexColors:true});
  const fabric = new MeshStandardMaterial({vertexColors:true});
  const lamp = new MeshBasicMaterial();
  const cabin = new Group();
  for (const material of [paint,steel,fabric,lamp]) {
    const face = new PlaneGeometry(.6,.6).toNonIndexed().translate(2.87,-.906,5.665);
    const colors = new Uint8BufferAttribute(new Uint8Array(18).fill(40),3,true);
    face.setAttribute('color',colors);
    face.deleteAttribute('uv');
    cabin.add(new Mesh(face,material));
  }
  dressCabin(cabin);
  const [panel,rail,seat,lens] = cabin.children;
  assert.equal(cabin.children.length,4);
  assert.equal(paint.map,coating);
  assert.equal(fabric.map,null);
  assert.equal(lens.material,lamp);
  assert.equal(lens.geometry.attributes.uv,undefined);
  assert.notEqual(panel.material.map,coating);
  assert.equal(panel.material.map,rail.material.map);
  assert.equal(rail.material.metalnessMap,null);
  assert.equal(rail.material.metalness,.7);
  assert.notEqual(panel.material.map,seat.material.map);
  for (const mesh of [panel,rail,seat]) {
    const {uv,color} = mesh.geometry.attributes;
    assert.ok(mesh.material.normalMap && mesh.material.roughnessMap);
    assert.ok(uv.array.every(Number.isFinite));
    assert.ok(color.getX(0)>color.getX(1),'localized red spill at the seat indicator');
  }
});
