import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { aftDoor, marineCell } from './dropshipHull.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';

test('the overhead duct leaves the flight deck sign visible from the Marine aisle', () => {
  const cabin = new Group();
  dropshipInterior(cabin,true,false);
  cabin.updateMatrixWorld(true);
  const sign = cabin.getObjectByName('Flight deck direction');
  // Trace the corners of the printed field from the entry to the seat rows.
  // A centre-only probe misses a duct obscuring the top of the lettering.
  for (const z of [aftDoor-.3,11.9,9.65]) {
    const eye = new Vector3(0,marineCell.floor+1.94,z);
    for (const x of [-.318,.318]) for (const y of [-.097,.097]) {
      const target = sign.localToWorld(new Vector3(x,y,0));
      const ray = new Raycaster(eye,target.clone().sub(eye).normalize());
      const [first] = ray.intersectObject(cabin);
      assert.ok(first?.point.distanceTo(target)<.001,'corner '+[x,y]+' from '+z);
    }
  }
});
