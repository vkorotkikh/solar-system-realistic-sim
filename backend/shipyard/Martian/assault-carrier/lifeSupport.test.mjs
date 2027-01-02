import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { pressureRoom } from './interior.mjs';
import { lifeSupport } from './lifeSupport.mjs';
import { pressureSeals } from './seals.mjs';
import layout from './layout.json' with { type:'json' };

const plant = new Group(), shutters = new Group();
lifeSupport(plant);
pressureSeals(shutters,pressureRoom);
const point = (x,y,z) => new Vector3(x,y,layout.lifeSupportDeck+z);
// Include the open shutters and even the trim ignored by Walk in the
// clearance sweeps. Only the machinery and room fittings share a budget.
const parts = [...plant.children,...shutters.children].map(mesh => ({
  box:new Box3().setFromObject(mesh,true), material:mesh.material, solid:!mesh.userData.walkSurface,
}));
batch(plant);

test('D08 lift approaches, service aisles and pull spaces have 2.4 m of headroom', () => {
  for (const s of [-1,1]) {
    for (const [left,right,start,end] of [
      // Lift crossing, through passage and the four off-centre pressure doors.
      [0,19.68,-1.12,1.12], [0,1.15,-14.2,14.55], // Ends at the spill kit.
      [6.77,8.93,0,2.56], [9.82,11.98,-2.51,0], [15.98,17.7,-1.8,1.8],
      // Cross aisles, the receiver pull space and the rear air duct doors.
      [0,17.1,7.04,8.51], [0,17.1,-8.51,-6.51], [1.51,17.1,-6.51,-6.33],
      [0,3.21,-4.93,-3.18], [2,3.29,-7.51,-2.23],
      [0,3.21,12.27,13.98], [1.51,5.59,13.23,14.48],
      // Both watch stations, service skids, reserve gas and motor breakers.
      [3.04,7.85,3.56,5.57], [5.76,9.72,1.88,7.55], [8.67,13.1,-7.55,-1.88],
      [15.98,17.56,-11,9.39], [17.11,18.06,-13.94,-11],
    ]) {
      const lane = new Box3().setFromPoints([point(s*left,start,.08),point(s*right,end,2.4)]);
      const hit = parts.find(part=>part.box.intersectsBox(lane));
      if (hit) assert.fail('lane '+[s*left,s*right,start,end]+' obstructed by '+hit.material.name+
        ' at '+hit.box.getCenter(new Vector3()).toArray());
    }
  }
});

test('D08 has glazed pressure walls, enclosed watch stations and machinery on both sides of the spine', () => {
  for (const s of [-1,1]) {
    for (const [x,y] of [
      [1.41,4.35],[1.41,10.2],[1.41,-10.2],[4.1,1.25],[5.6,-1.25],
      [2.33,4.35],[5.66,2.9],[5.66,6.14],
    ]) {
      const eye = point(s*x,y,1.65);
      assert.ok(parts.some(p=>p.solid && p.material.transparent && p.box.containsPoint(eye)),
        'missing safety glass at '+[s*x,y]);
    }
    for (const [x,y] of [[1.41,-2.68],[1.41,-5.52],[1.41,6.2],[5.66,2.9],[5.66,6.14]]) {
      const base = point(s*x,y,.65);
      assert.ok(parts.some(p=>p.solid && p.box.containsPoint(base)),
        'missing partition at '+[s*x,y]);
    }
  }
});

test('D08 Walk stations have sight lines to the process panels, samples, spares and filters', () => {
  // From each Walk eye position to a surface on the corresponding unit.
  // Look for every vial cap, since one can hide another from the doorway.
  for (const s of [-1,1]) for (const [x,y,u,v,h] of [
    [7.85,2.56,8.68,9.116,3.04], [10.9,-2.51,8.68,-9.116,3.04],
    [4.37,4.12,4.14,6.102,1.613], [16.68,2.4,17.953,4.804,2.15],
    [4.17,4.66,4.048,2.842,1.431], [5.02,7.79,5.39,9.302,1.677],
    [-7.85,0,12.85,1.19,2.518], [0,-1.68,1.345,-4.055,2.915],
    [0,-1.68,0,-14.24,2.49], [0,-13.6,.885,-14.297,1.654],
    ...[-5.443,-5.344,-5.245].map(y=>[2.63,-4.9,1.777,y,1.304]),
  ]) {
    const eye = point(s*x,y,1.65), target = point(s*u,v,h);
    const ray = new Raycaster(eye,target.clone().sub(eye).normalize());
    const hit = ray.intersectObject(plant)[0];
    assert.ok(hit && hit.point.distanceTo(target)<.03,'obscured target at '+[s*u,v,h]);
  }
});

test('each side has accessible fire posts, backup fans, greywater receivers, delivery pumps and local breakers', () => {
  for (const s of [-1,1]) {
    function first(x,y,z,dx,dy,dz) {
      const ray = new Raycaster(point(s*x,y,z),new Vector3(s*dx,dy,dz));
      return ray.intersectObject(plant)[0]?.object.material.name;
    }
    for (const end of [-1,1]) for (const offset of [-.151,.151]) {
      assert.equal(first(0,end*1.797+offset,.891,1,0,0),'oxide','extinguisher');
    }
    for (const x of [11.49,14.21]) {
      const ray = new Raycaster(point(s*(x+.204),0,1.52),new Vector3(0,1,0));
      const hits = ray.intersectObject(plant);
      assert.ok(hits[0]?.object.material.transparent,'fan inspection window');
      assert.equal(hits.find(hit=>!hit.object.material.transparent)?.object.material.name,'ECLSS air');
    }
    assert.equal(first(2.63,-2.821,1.702,-1,0,0),'black','respirator visor');
    for (const y of [-3.16,-5.09]) {
      assert.equal(first(5.87,y,3.75,0,0,-1),'ECLSS reject');
      assert.equal(first(11.68,y,2.432,1,0,0),'ECLSS water');
    }
    assert.equal(first(12.28,7,2.4,0,0,1),'ECLSS air','bypass duct');
    assert.equal(first(7.26,0,2.4,0,0,1),'ECLSS water','potable header');
    assert.equal(first(4.6,14.7,3.11,0,-1,0),'ECLSS air','high supply');
    assert.equal(first(6.2,14.7,.55,0,-1,0),'steel','low return');
    assert.equal(first(17.55,-12.026,1.547,1,0,0),'oxide','motor isolator');
  }
});

test('D08 fits one deck and adds only one shared glass batch to the existing paint', () => {
  const bounds = new Box3().setFromObject(plant,true);
  const room = new Box3(point(-19.68,-14.57,-.001),point(19.68,14.57,3.761));
  assert.ok(room.containsBox(bounds));
  const triangles = plant.children.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
  assert.ok(triangles<150000,triangles+' triangles');
  assert.ok(plant.children.filter(m=>!m.material.transparent).length<=14);
  assert.equal(plant.children.filter(m=>m.material.transparent).length,1);
});
