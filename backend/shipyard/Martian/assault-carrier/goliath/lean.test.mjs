import assert from 'node:assert/strict';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { createLean, createObstacleLean, hitOperator } from './lean.mjs';
import { houseObstacles } from './houseFloor.mjs';
import { createField } from './houseView.mjs';

const right = new Vector3(-1,0,0);
function settle(stance,base,input,axis=right) {
  const tip = base.clone();
  for (let i=0;i<60;i++) stance.update(tip.copy(base),axis,input,1/60);
  return tip;
}

function setup(panels=[]) {
  const field = createField({bounds:{minX:-5,maxX:5,minY:-5,maxY:5,ceiling:5},panels});
  const stance = createLean(field);
  return {field,stance};
}

test('both leans reach around a corner and return exactly to the planted stance',()=>{
  for (const side of [-1,1]) for (const height of [2.048,1.368]) {
    const {field,stance} = setup([{x:side*1,y:0,hx:1,hy:.2,height:3}]);
    const base = new Vector3(side*.18,1,height);
    const ahead = new Vector3(-side*.12,-2,height);
    assert.ok(field.blocked(base,ahead));
    const tip = settle(stance,base,side);
    assert.deepEqual(stance.base,base);
    assert.equal(stance.amount,side);
    assert.ok(tip.z<height && tip.z>height-.1);
    assert.ok(!field.blocked(tip,ahead));
    assert.deepEqual(settle(stance,base,0),base);
  }
});

test('the visor and shoulder stay inside the hall and on the near side of solid panels',()=>{
  const wall = {x:-.58,y:0,hx:.1,hy:2,height:2.8};
  const {field,stance} = setup([wall]);
  const base = new Vector3(0,0,2);
  const tip = settle(stance,base,1);
  assert.ok(tip.x<-.1 && tip.x>-.36);
  assert.ok(!field.confined(base,tip));
  assert.ok(settle(stance,base.set(-4.52,4,2),1).x>=-4.88);
  assert.ok(settle(stance,base.set(4.52,4,2),-1).x<=4.88);
  assert.deepEqual(settle(stance,base,NaN),base);
  assert.equal(stance.amount,0);
});

test('an exposed helmet is hittable but leaning does not move the legs into the open',()=>{
  const ray = new Ray(new Vector3(),new Vector3(0,1,0));
  for (const stance of [setup().stance,createObstacleLean([])]) {
    const eye = settle(stance,new Vector3(0,0,2),1);
    const hit = (x,z) => {
      ray.origin.set(x,-3,z);
      return hitOperator(ray,eye,stance,new Vector3());
    };
    assert.ok(hit(eye.x,eye.z));
    assert.ok(!hit(eye.x,.5));
    assert.ok(hit(0,.5));
    assert.ok(hit(eye.x/2,1.5));
  }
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

test('the CQB gate screen stops a crouched visor but clears a standing one',()=>{
  const stance = createObstacleLean(houseObstacles);
  const base = new Vector3(1.325,4.5,2.048);
  const high = settle(stance,base,1);
  assert.equal(stance.amount,1);
  assert.ok(high.x<.85+.12);
  const low = settle(stance,base.setZ(1.368),1);
  assert.ok(low.x>=.85+.12 && low.x<1);
  assert.deepEqual(stance.base,base);
  assert.ok(settle(stance,base,-1).x>base.x);
});

test('a rotated bulkhead limits the shoulder and a changing stair height clears it',()=>{
  const angle = Math.PI/5, c = Math.cos(angle), s = Math.sin(angle);
  const wall = {x:.43*c,y:.43*s,hx:.1,hy:1,angle,minZ:0,maxZ:2};
  const base = new Vector3(0,0,1.65), axis = new Vector3(c,s,0);
  const stance = createObstacleLean([wall]);
  const eye = settle(stance,base,1,axis);
  const reach = eye.dot(axis);
  assert.ok(reach>.13 && reach<.16);
  assert.ok(reach*.62+.24<=.33);
  wall.maxZ = .8;
  assert.ok(settle(stance,base,1,axis).dot(axis)>.37);
  wall.maxZ = 2;
  stance.update(eye.copy(base),axis,1,0);
  assert.ok(eye.dot(axis)*.62+.24<=.33);
  assert.deepEqual(base,new Vector3(0,0,1.65));
});

test('a narrow overhead bracket blocks a sweep even when both endpoints are clear',()=>{
  const bracket = {x:-.19,y:.055,hx:.015,hy:.015,minZ:1.6,maxZ:1.8};
  const stance = createObstacleLean([bracket]);
  const base = new Vector3(0,0,1.65);
  const tip = settle(stance,base,1);
  assert.ok(tip.x>-.095 && tip.x<-.05);
  assert.ok(settle(stance,base.setZ(1.22),1).x<-.37);
});

test('walking into range of a lane wall retracts a held lean on the same frame',()=>{
  const walls = [{x:-4,y:0,hx:.1,hy:1,angle:0}];
  const stance = createObstacleLean(walls);
  const base = new Vector3(0,0,2), eye = settle(stance,base,1);
  assert.equal(stance.amount,1);
  base.x = -3.425;
  stance.update(eye.copy(base),right,1,1/60);
  assert.ok(eye.x>=-3.9+.12 && eye.x<base.x);
  assert.deepEqual(stance.base,base);
  walls.pop();
  assert.ok(settle(stance,base,1).x<base.x-.37);
});

test('a 25 cm crew contact can lean away from a corner without sliding the stance',()=>{
  const corner = .25/Math.SQRT2+.1;
  const stance = createObstacleLean([{x:corner,y:corner,hx:.1,hy:.1,c:1,s:0}]);
  const base = new Vector3(0,0,1.65), axis = new Vector3(-1,-1,0);
  const eye = settle(stance,base,1,axis);
  assert.equal(stance.amount,1);
  assert.ok(Math.hypot(eye.x,eye.y)<.38);
  assert.deepEqual(stance.base,base);
  assert.deepEqual(axis,new Vector3(-1,-1,0));
  assert.ok(settle(stance,base,-1,axis).x<.02);
});

test('a seat, deck or drill reset clears lean without waiting for an animation frame',()=>{
  for (const stance of [setup().stance,createObstacleLean([])]) {
    const base = new Vector3(1,0,2), eye = settle(stance,base,2);
    assert.equal(stance.amount,1);
    stance.reset();
    assert.equal(stance.amount,0);
    for (const dt of [0,NaN,Infinity,-.1]) {
      stance.update(eye.copy(base),right,-1,dt);
      assert.deepEqual(eye,base);
    }
    for (const bad of [new Vector3(),new Vector3(NaN,1,0)]) {
      stance.update(eye.copy(base),bad,1,.1);
      assert.equal(stance.amount,0);
      assert.deepEqual(eye,base);
    }
  }
});
