import assert from 'node:assert/strict';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { traceHouse } from './houseHits.mjs';
import { spawn, starts } from './houseLayout.mjs';
import { alignShot, confined, hall } from './houseView.mjs';

const target = {position:new Vector3(starts[0].x,starts[0].y,1.38),health:100,yaw:Math.PI/2};

function trace({origin,direction}) {
  const end = new Ray(origin,direction).intersectBox(hall,new Vector3());
  return {hit:traceHouse(origin,direction,[target],end),end};
}

test('chase clears the deck and ceiling but cannot pass through a panel or clip a jamb', () => {
  const eye = new Vector3(spawn.x,spawn.y,2.048);
  assert.equal(confined(eye,new Vector3(-1.97,11.23,.14)),false);
  assert.equal(confined(eye,new Vector3(0,12,2)),true);
  assert.equal(confined(eye,new Vector3(0,3,1.368)),true);
  assert.equal(confined(eye,new Vector3(0,3,2.048)),false);
  eye.set(3,3,2.048);
  assert.equal(confined(eye,new Vector3(3,0,2)),true);
  assert.equal(confined(eye,new Vector3(2.13,1,2)),true);
  assert.equal(confined(eye.setZ(9.4),new Vector3(3,0,9.8)),false);
});

test('visor keeps the pointer ray and chase converges on the visible surface', () => {
  const eye = new Vector3(spawn.x,spawn.y,2.048);
  const camera = new Vector3(-1.97,11.23,2.298);
  for (const point of [target.position,new Vector3(-3,1.09,1.95),new Vector3(1,6,0)]) {
    const pointer = point.clone().sub(camera).normalize();
    const visor = alignShot(camera,camera.clone(),pointer,[target]);
    assert.deepEqual(visor,{origin:camera,direction:pointer});
    const shot = alignShot(eye,camera,pointer,[target]);
    assert.deepEqual(shot.origin,eye);
    assert.ok(Math.abs(shot.direction.length()-1)<1e-12);
    assert.deepEqual(pointer,point.clone().sub(camera).normalize());
    const contact = trace(visor), result = trace(shot);
    assert.equal(result.hit,point===target.position ? target : undefined);
    assert.ok(result.end.distanceTo(contact.end)<1e-9);
  }
});

test('a chase glimpse over the screen or around the gate does not bypass cover', () => {
  for (const [eye,camera,y] of [
    [new Vector3(0,8,1.368),new Vector3(-1.97,11.23,2.298),4.59],
    [new Vector3(-3,2,2.048),new Vector3(-1.1,5.23,2.298),1.09],
  ]) {
    assert.equal(confined(eye,camera),false);
    const direction = target.position.clone().sub(camera).normalize();
    assert.equal(trace({origin:camera,direction}).hit,target);
    const result = trace(alignShot(eye,camera,direction,[target]));
    assert.equal(result.hit,undefined);
    assert.ok(Math.abs(result.end.y-y)<1e-9);
  }
});

test('chase recomputes the aim point after a drone drops and after a reset', () => {
  const eye = new Vector3(spawn.x,spawn.y,2.048);
  const camera = new Vector3(-1.97,11.23,2.298);
  const pointer = target.position.clone().sub(camera).normalize();
  const drone = {...target};
  const aim = () => alignShot(eye,camera,pointer,[drone]).direction;
  const first = aim();
  drone.health = 0;
  assert.ok(first.angleTo(aim())>.01);
  drone.health = 100;
  assert.deepEqual(aim(),first);
});
