import assert from 'node:assert/strict';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { createField, hall } from './houseView.mjs';

function mission(kind='ship') {
  const gate = {x:0,y:0,hx:2,hy:.25,height:5.6,open:false};
  const bounds = {minX:-17,maxX:17,minY:-44,maxY:14,ceiling:kind==='ship' ? 5.6 : 12};
  return {kind,gate,bounds,panels:[gate,{x:0,y:-6,hx:2,hy:.25,height:1.6}]};
}

const eye = new Vector3(0,2,1.4);
const forward = new Vector3(0,-1,0);
const target = {position:new Vector3(0,-3,1.4),health:100};

test('a breach opens sight, fire and camera space only in its own field, including after reset', () => {
  const plan = mission(), field = createField(plan), next = createField(mission());
  assert.equal(field.plan,plan);
  assert.deepEqual(field.hall.max,new Vector3(17,14,5.6));
  assert.deepEqual(field.hall.min,new Vector3(-17,-44,0));
  assert.deepEqual(hall.max,new Vector3(12,12,10));
  const {confined,blocked,traceHouse,traceCover} = field;
  for (const open of [false,true,false]) {
    plan.gate.open = open;
    assert.equal(blocked(eye,target.position),!open);
    assert.equal(confined(eye,target.position),!open);
    assert.equal(next.blocked(eye,target.position),true);
    const end = new Vector3(0,-10,eye.z);
    assert.ok(traceCover(eye,forward,end));
    assert.ok(Math.abs(end.y-(open ? -5.75 : .25))<1e-9);
    assert.equal(blocked(end,eye),false);
    end.y = -10;
    assert.equal(traceHouse(eye,forward,[target],end),open ? target : undefined);
    assert.ok(open ? end.y < -2 : Math.abs(end.y-.25)<1e-9);
  }
});

test('chase converges on the next visible panel and rejects clipping after a breach', () => {
  const plan = mission(), {alignShot,confined,traceCover} = createField(plan);
  const camera = new Vector3(.8,3,eye.z);
  const aim = () => alignShot(eye,camera,forward,[]).direction;
  assert.deepEqual(aim(),new Vector3(.8,.25,eye.z).sub(eye).normalize());
  plan.gate.open = true;
  assert.deepEqual(aim(),new Vector3(.8,-5.75,eye.z).sub(eye).normalize());
  assert.equal(confined(eye,new Vector3(16.9,4,2)),true);
  assert.equal(confined(eye,new Vector3(15,4,2)),false);
  const end = Object.freeze(eye.clone());
  assert.equal(traceCover(eye,forward,end),false);
});

test('the Earth facade and lower interior ceiling still stop shots after the door opens', () => {
  const plan = mission('earth'), field = createField(plan);
  plan.gate.open = true;
  const up = new Vector3(0,0,1);
  function ceiling(origin) {
    const end = new Ray(origin,up).intersectBox(field.hall,new Vector3());
    field.traceCover(origin,up,end);
    return end.z;
  }
  assert.equal(ceiling(eye),12);
  assert.equal(ceiling(target.position),5.6);
  const outside = new Vector3(0,3,7), inside = new Vector3(0,-3,7);
  assert.ok(field.traceCover(outside,forward,inside));
  assert.equal(inside.y,plan.gate.hy);
});

test('a stalled or malformed ray cannot generate an impact or change a valid endpoint', () => {
  const {alignShot,traceCover,traceHouse} = createField(mission());
  const end = Object.freeze(new Vector3(0,-10,eye.z));
  const camera = new Vector3(.8,3,eye.z);
  for (const direction of [new Vector3(),new Vector3(NaN,-1,0),new Vector3(0,-Infinity,0)]) {
    assert.equal(traceCover(eye,direction,end),false);
    assert.equal(traceHouse(target.position,direction,[target],end),undefined);
    assert.equal(alignShot(eye,camera,direction,[]).direction,direction);
  }
});
