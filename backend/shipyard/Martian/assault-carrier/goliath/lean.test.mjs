import assert from 'node:assert/strict';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { createLean, hitOperator } from './lean.mjs';
import { createField } from './houseView.mjs';

const right = new Vector3(-1,0,0);
function setup(panels=[]) {
  const field = createField({bounds:{minX:-5,maxX:5,minY:-5,maxY:5,ceiling:5},panels});
  const stance = createLean(field);
  function settle(base,input) {
    const tip = base.clone();
    for (let i=0;i<60;i++) stance.update(tip.copy(base),right,input,1/60);
    return tip;
  }
  return {field,stance,settle};
}

test('both leans reach around a corner and return exactly to the planted stance',()=>{
  for (const side of [-1,1]) for (const height of [2.048,1.368]) {
    const {field,stance,settle} = setup([{x:side*1,y:0,hx:1,hy:.2,height:3}]);
    const base = new Vector3(side*.18,1,height);
    const ahead = new Vector3(-side*.12,-2,height);
    assert.ok(field.blocked(base,ahead));
    const tip = settle(base,side);
    assert.deepEqual(stance.base,base);
    assert.equal(stance.amount,side);
    assert.ok(tip.z<height && tip.z>height-.1);
    assert.ok(!field.blocked(tip,ahead));
    assert.deepEqual(settle(base,0),base);
  }
});

test('the visor and shoulder stay inside the hall and on the near side of solid panels',()=>{
  const wall = {x:-.58,y:0,hx:.1,hy:2,height:2.8};
  const {field,stance,settle} = setup([wall]);
  const base = new Vector3(0,0,2);
  const tip = settle(base,1);
  assert.ok(tip.x<-.1 && tip.x>-.36);
  assert.ok(!field.confined(base,tip));
  assert.ok(settle(base.set(-4.52,4,2),1).x>=-4.88);
  assert.ok(settle(base.set(4.52,4,2),-1).x<=4.88);
  assert.deepEqual(settle(base,NaN),base);
  assert.equal(stance.amount,0);
});

test('an exposed helmet is hittable but leaning does not move the legs into the open',()=>{
  const {stance,settle} = setup();
  const eye = settle(new Vector3(0,0,2),1);
  const ray = new Ray(new Vector3(),new Vector3(0,1,0));
  const hit = (x,z) => {
    ray.origin.set(x,-3,z);
    return hitOperator(ray,eye,stance,new Vector3());
  };
  assert.ok(hit(eye.x,eye.z));
  assert.ok(!hit(eye.x,.5));
  assert.ok(hit(0,.5));
  assert.ok(hit(eye.x/2,1.5));
});

test('frame rate does not alter the settling distance and a turn rechecks clearance',()=>{
  const {stance} = setup([{x:.58,y:0,hx:.1,hy:3,height:3}]);
  const base = new Vector3(0,0,2), eye = base.clone();
  for (let i=0;i<6;i++) stance.update(eye.copy(base),right,1,1/60);
  const distance = eye.x;
  for (let i=0;i<6;i++) stance.update(eye.copy(base),right,0,.1);
  stance.update(eye.copy(base),right,1,.1);
  assert.ok(Math.abs(distance-eye.x)<1e-7);
  stance.update(eye.copy(base),right.clone().negate(),1,1/60);
  assert.ok(eye.x>0 && eye.x<.36);
});
