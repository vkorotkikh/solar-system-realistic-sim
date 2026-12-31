import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Triangle, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { coolingPlant } from './coolingPlant.mjs';
import { addInterior } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };
import { makeScirocco } from './model.mjs';

const plant = new Group();
coolingPlant(plant);
batch(plant);

test('cooling bays fit below the main tanks and retain keel standoff', () => {
  const deck = new Group();
  addInterior(deck);
  deck.updateMatrixWorld(true);
  const installed = deck.getObjectByName('Secondary cooling');
  const bounds = new Box3().setFromObject(installed,true);
  const limit = new Box3(new Vector3(-27,-25,52),new Vector3(27,-20,85));
  assert.ok(limit.containsBox(bounds));
  bounds.expandByScalar(.3);
  const box = new Box3();
  for (const section of deck.children) {
    if (section===installed) continue;
    section.traverse(mesh => {
      if (mesh.isMesh) assert.ok(!box.setFromObject(mesh).intersectsBox(bounds),section.name);
    });
  }
  const ship = makeScirocco();
  ship.position.z = -layout.deckOffsetM;
  ship.updateMatrixWorld(true);
  const face = new Triangle();
  ship.traverse(mesh => {
    if (!mesh.isMesh || !bounds.intersectsBox(new Box3().setFromObject(mesh))) return;
    const p = mesh.geometry.attributes.position;
    assert.equal(mesh.geometry.index,null);
    for (let j=0; j<p.count; j+=3) {
      face.setFromAttributeAndIndices(p,j,j+1,j+2);
      for (const v of [face.a,face.b,face.c]) v.applyMatrix4(mesh.matrixWorld);
      assert.ok(!bounds.intersectsTriangle(face),mesh.name);
    }
  });
});

test('a two-metre aisle exposes eight circulation pumps and the exchanger plates', () => {
  for (const side of [-1,1]) {
    function first(y,z) {
      const origin = new Vector3(0,y,z);
      return new Raycaster(origin,new Vector3(side,0,0)).intersectObject(plant)[0];
    }
    for (let i=0; i<4; i++) {
      const z = 56.325 + i*7.95;
      const pump = first(-22.26,z-2);
      assert.ok(pump.distance>1 && pump.distance<1.2);
      assert.equal(pump.object.material.name,'oxide');
      assert.equal(first(-22.26,z+.98).object.material.name,'edge');
      assert.equal(first(-22.26,z-3.975).object.material.name,'slate');
    }
    assert.equal(first(-25,68),undefined);
  }
  assert.ok(plant.children.length<=8);
});
