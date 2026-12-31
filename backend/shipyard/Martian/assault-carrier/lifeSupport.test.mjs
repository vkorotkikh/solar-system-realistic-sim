import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { lifeSupport } from './lifeSupport.mjs';
import layout from './layout.json' with { type:'json' };

const plant = new Group();
lifeSupport(plant);
plant.updateMatrixWorld(true);
const point = (x,y,z) => new Vector3(x,y,layout.lifeSupportDeck+z);
const boxes = plant.children.map(mesh=>new Box3().setFromObject(mesh,true));
batch(plant);

test('D08 lift approaches, service aisles and pull spaces have 2.4 m of headroom', () => {
  for (const s of [-1,1]) {
    for (const [left,right,start,end] of [
      [0,1.7,-14.55,14.55], [2,19.68,-1.8,1.8], [2,3.21,-4,4],
      [0,17.1,7.04,8.51], [0,17.1,-8.51,-6.33], [15.98,17.56,-11,9.39],
      [5.76,9.72,1.88,7.55], [8.67,13.1,-7.55,-1.88], [17.11,18.06,-13.94,-11],
    ]) {
      const lane = new Box3().setFromPoints([point(s*left,start,.201),point(s*right,end,2.4)]);
      assert.ok(!boxes.some(box=>box.intersectsBox(lane)), 'obstruction at '+[s*left,s*right,start,end]);
    }
  }
});

test('all four D08 Walk stations can see the corresponding process panels', () => {
  for (const [x,y,u,v,h] of [
    [6.21,2.56,8.68,9.105,3.04], [11.68,-2.51,8.68,-9.105,3.04],
    [4.37,4.12,4.14,6.102,1.61], [7.1,-.24,12.85,2.055,2.91],
  ]) {
    const eye = point(x,y,1.65), panel = point(u,v,h);
    const ray = new Raycaster(eye,panel.clone().sub(eye).normalize());
    const hit = ray.intersectObject(plant)[0];
    assert.ok(hit && hit.point.distanceTo(panel)<.03,'obscured panel at '+[u,v]);
  }
});

test('each side has two backup fans, greywater receivers, delivery pumps and local breakers', () => {
  for (const s of [-1,1]) {
    function first(x,y,z,dx,dy,dz) {
      const ray = new Raycaster(point(s*x,y,z),new Vector3(s*dx,dy,dz));
      return ray.intersectObject(plant)[0]?.object.material.name;
    }
    for (const x of [11.49,14.21]) assert.equal(first(x+.204,0,1.52,0,1,0),'ECLSS air');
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

test('D08 fits one deck and keeps the existing paint batches', () => {
  const bounds = new Box3().setFromObject(plant,true);
  const room = new Box3(point(-19.68,-14.57,-.001),point(19.68,14.57,3.761));
  assert.ok(room.containsBox(bounds));
  const triangles = plant.children.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
  assert.ok(triangles<150000,triangles+' triangles');
  assert.ok(plant.children.length<=14);
});
