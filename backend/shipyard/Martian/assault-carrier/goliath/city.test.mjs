import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, Raycaster, Vector3 } from 'three';
import { forecourtGeometry } from './city.mjs';
import { earthPlan, hingeY, sternY, toeY } from './earthPlan.mjs';
import { embassy } from './embassy.mjs';

test('landing pad meets the approach with one continuous ground surface', () => {
  const {bounds} = earthPlan();
  const pad = new Mesh(forecourtGeometry(bounds,false));
  const lane = new Mesh(forecourtGeometry(bounds,true));
  const ray = new Raycaster(new Vector3(),new Vector3(0,0,-1));
  const rows = [.01,toeY-.01,toeY+.01,hingeY,sternY,bounds.maxY-.01];
  for (const y of rows) {
    for (const x of [bounds.minX+.01,-2.01,-1.99,0,1.99,2.01,bounds.maxX-.01]) {
      ray.ray.origin.set(x,y,1);
      const hits = ray.intersectObjects([pad,lane]);
      const surface = Math.abs(x)<2 && y<toeY ? lane : pad;
      assert.ok(hits.length && hits.every(hit => hit.object===surface),`gap or overlap at ${x}, ${y}`);
      const {point,uv1} = hits[0];
      assert.equal(point.z,0);
      assert.ok(Math.abs(uv1.x-(.5-x/40))<1e-6);
      assert.ok(Math.abs(uv1.y-(1-y/bounds.maxY))<1e-6);
    }
  }
});

test('the Directorate facade leaves the full gate aperture clear for the operator', () => {
  const plan = earthPlan(), root = new Group();
  embassy(root,plan);
  root.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0),0,toeY+1);
  for (const x of [-plan.gate.hx+.01,0,plan.gate.hx-.01]) {
    for (const z of [.1,2.05,4.65]) {
      ray.ray.origin.set(x,toeY,z);
      assert.equal(ray.intersectObject(root).length,0);
    }
  }
  ray.ray.origin.set(0,toeY,6.15);
  assert.equal(ray.intersectObject(root)[0].object.name,'Canopy');
});
