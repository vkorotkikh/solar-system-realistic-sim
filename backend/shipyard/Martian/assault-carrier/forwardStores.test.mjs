import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { forwardStores } from './forwardStores.mjs';
import { rake } from './section.mjs';
import { hullScale } from './scale.mjs';

const stores = new Group();
forwardStores(stores);
stores.updateMatrixWorld(true);

test('replenishment fits below the magazines, inside the bow and between the keel braces', () => {
  const bounds = new Box3().setFromObject(stores,true);
  assert.ok(bounds.min.y > -19.1 && bounds.max.y < -10.7);
  assert.ok(bounds.min.x > -17.27 && bounds.max.x < 17.27); // inner edge of paired service lines
  // Include the raked plate and 0.15 drawing units of standoff on each axis.
  assert.ok(bounds.max.z+.15 < rake(bounds.min.y-.15) - 1.016);
  const trunk = new Box3(new Vector3(-3.3,-17,152),new Vector3(3.3,-13,177));
  const box = new Box3();
  stores.traverse(mesh => {
    if (!mesh.isMesh) return;
    box.setFromObject(mesh,true);
    assert.ok(!box.intersectsBox(trunk), 'central clearance to the shutter');
    if (box.min.z < 152) {
      assert.ok(box.min.z*hullScale > 189 && box.max.z*hullScale < 198);
      assert.ok(box.min.y*hullScale > -25 && box.max.y*hullScale < -15.4);
      assert.ok(box.max.x < -1.5 || box.min.x > 1.5, 'damage-control aisle');
      assert.ok(Math.max(-box.min.x,box.max.x)*hullScale < 22);
    }
    for (const z of [142,150,152,166,171]) {
      if (box.min.z > z+.44 || box.max.z < z-.44) continue;
      assert.ok(box.min.x > -4.65 && box.max.x < 4.65, 'brace at '+z);
    }
  });
});

function probe(x,y,z,dx,dy,dz) {
  const ray = new Raycaster(new Vector3(x,y,z),new Vector3(dx,dy,dz));
  return ray.intersectObject(stores)[0];
}

test('the two damage-control tiers carry patch sets and shores on either side of a clear aisle', () => {
  for (const side of [-1,1]) for (const z of [144,147]) {
    assert.ok(probe(0,-13.2,z,side,0,0).distance < 3);
    assert.ok(probe(0,-17,z,side,0,0).distance < 4);
    assert.equal(probe(0,-15,z,side,0,0),undefined);
  }
});

test('both racks and workshops have a cross aisle to the clear shutter trunk', () => {
  for (const side of [-1,1]) {
    for (const z of [154,157.5,161,164,168]) {
      assert.ok(probe(0,-15,z,side,0,0).distance > 16);
      for (const y of [-12.9,-17.1]) assert.ok(probe(0,y,z,side,0,0).distance < 7);
    }
  }
});

test('the ammunition and tube slices expose pallet lids and drone optics', () => {
  for (const side of [-1,1]) {
    for (const z of [155.55,158.9,215/hullScale,165.5]) {
      for (const x of [6.3,10.45,14.6]) for (const y of [-12.7,-17.3]) {
        const lid = probe(side*x,y,z,0,0,-1);
        assert.equal(lid.object.material.name,'edge');
        assert.ok(lid.distance < .3);
      }
    }
    const eye = probe(side*6,-15.5,236.5/hullScale,0,0,-1);
    assert.equal(eye.object.material.name,'ion');
    assert.ok(eye.point.z > 175 && eye.point.z < 177);
  }
});

test('the cutaway batches all stores into at most ten draws', () => {
  const copy = stores.clone();
  batch(copy);
  assert.ok(copy.children.length <= 10);
});
