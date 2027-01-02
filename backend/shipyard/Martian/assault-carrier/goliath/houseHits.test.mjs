import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { traceHouse } from './houseHits.mjs';
import { panels, spawn, starts } from './houseLayout.mjs';

function drone(x,y,yaw=Math.PI/2) {
  return {position:new Vector3(x,y,1.38),health:100,yaw};
}

function cast(origin,aim,targets,length=50) {
  const direction = aim.clone().sub(origin).normalize();
  const end = origin.clone().addScaledVector(direction,length);
  const hit = traceHouse(origin,direction,targets,end);
  return {hit,end};
}

test('standing clears the starting screen, crouching hits the plywood and full panels protect the head', () => {
  const first = drone(starts[0].x,starts[0].y);
  const eye = new Vector3(spawn.x,spawn.y,2.048);
  assert.equal(cast(eye,first.position,[first]).hit,first);
  eye.z = 1.368;
  const {hit,end} = cast(eye,first.position,[first]);
  assert.equal(hit,undefined);
  assert.ok(panels.some(p => p.height===1.66 && Math.abs(end.y-p.y-p.hy)<1e-8 &&
    Math.abs(end.x-p.x)<p.hx && end.z<p.height));
  const hidden = drone(6,0);
  assert.equal(cast(new Vector3(6,6,1.82),new Vector3(6,0,1.82),[hidden]).hit,undefined);
});

test('the silhouette follows yaw and separates boots, legs, shoulder plates and the rounded helmet', () => {
  const bot = drone(0,8);
  for (const yaw of [0,Math.PI/2,-2.1]) {
    bot.yaw = yaw;
    const front = new Vector3(Math.cos(yaw),Math.sin(yaw),0);
    const left = new Vector3(-front.y,front.x,0);
    function at(offset,z) {
      const aim = bot.position.clone().setZ(z).addScaledVector(left,offset);
      return cast(aim.clone().addScaledVector(front,2),aim,[bot]).hit;
    }
    for (const side of [-1,1]) {
      for (const z of [.06,.48,.78]) assert.equal(at(.145*side,z),bot);
      assert.equal(at(.31*side,1.5),bot);
      assert.equal(at(.149*side,1.82),bot);
      assert.equal(at(.151*side,1.82),undefined);
      assert.equal(at(.14*side,1.95),undefined);
      assert.equal(at(.46*side,1.5),undefined);
    }
    assert.equal(at(0,.48),undefined);
    assert.equal(at(0,1.38),bot);
    assert.equal(at(0,2.048),undefined);
  }
});

test('the nearest live drone wins up to the endpoint, including a step that starts inside it', () => {
  const a = drone(0,8), b = drone(0,6);
  const eye = new Vector3(0,10,1.82);
  const aim = new Vector3(0,6,1.82);
  const targets = [b,a];
  const short = cast(eye,aim,targets,1);
  assert.equal(short.hit,undefined);
  assert.deepEqual(short.end,new Vector3(0,9,1.82));
  const {hit,end} = cast(eye,aim,targets);
  assert.equal(hit,a);
  assert.ok(end.distanceTo(new Vector3(0,8.15,1.82))<1e-8);
  a.health = 0;
  assert.equal(cast(eye,aim,targets).hit,b);
  a.health = 100;
  const inside = cast(a.position,aim,targets);
  assert.equal(inside.hit,a);
  assert.deepEqual(inside.end,a.position);
});

test('a stride extends the boot and a descending shot reaches the crown before the torso', () => {
  const bot = drone(0,8,0);
  const across = () => cast(new Vector3(.26,10,.05),new Vector3(.26,8,.05),[bot]).hit;
  assert.equal(across(),undefined);
  bot.speed = 1.25;
  assert.equal(across(),bot);
  const {hit,end} = cast(new Vector3(0,8,4),bot.position,[bot]);
  assert.equal(hit,bot);
  assert.ok(Math.abs(end.z-1.97)<1e-8);
});

test('practice boots stagger at rest and the legs turn across the aim line when strafing', () => {
  const bot = drone(0,8,0);
  const toe = new Vector3(.22,9,.05), heel = new Vector3(-.13,7,.05);
  assert.equal(cast(toe,new Vector3(.22,8,.05),[bot]).hit,bot);
  assert.equal(cast(heel,new Vector3(-.13,8,.05),[bot]).hit,bot);
  bot.speed = 1.5;
  bot.velocity = new Vector3(bot.speed,0,0);
  const across = z => cast(new Vector3(2,8.3,z),new Vector3(0,8.3,z),[bot]).hit;
  assert.equal(across(.06),undefined);
  assert.equal(across(.32),undefined);
  bot.velocity.set(0,bot.speed,0);
  assert.equal(across(.06),bot);
  assert.equal(across(.32),bot);
  assert.equal(across(1.5),bot);
  assert.equal(across(1.82),undefined);
});
