import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDroneFire } from './droneFire.mjs';
import { panels, spawn, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';

function setup() {
  const fire = createDroneFire();
  const eye = new Vector3(spawn.x,spawn.y,2.048);
  const target = {id:0,position:new Vector3(starts[0].x,starts[0].y,1.38),
    yaw:Math.PI/2,speed:0,visible:true,health:100,aim:0,flash:0};
  const targets = [target];
  function advance(seconds) {
    const events = [];
    for (let i=0; i<Math.round(seconds*120); i++) fire(1/120,target,eye,targets,events);
    return events;
  }
  return {target,targets,eye,advance};
}

test('a visible warning precedes a spaced burst, with a pause before the next one', () => {
  const {target,advance} = setup();
  assert.deepEqual(advance(.7),[]);
  assert.ok(target.aim>.5 && target.aim<1);
  const first = advance(.12);
  assert.equal(first.length,1);
  assert.equal(target.aim,1);
  assert.ok(target.flash>0);
  const burst = [...first,...advance(.38)];
  assert.equal(burst.length,3);
  assert.ok(burst.some(e=>e.damage===0) && burst.some(e=>e.damage>0));
  for (const event of burst) {
    assert.equal(event.type,'hostile');
    assert.equal(event.targetId,target.id);
    assert.ok(event.damage<=6);
    assert.equal(blocked(event.position,event.end),false);
  }
  assert.ok(burst.some(({damage,end}) => !damage && panels.some(p => p.height===1.66
    && end.z<p.height && Math.abs(end.x-p.x)<p.hx && Math.abs(end.y-p.y+p.hy)<1e-6)));
  assert.deepEqual(advance(1.5),[]);
  assert.ok(advance(.6).length>0);
  target.position.x = 10;
  assert.deepEqual(burst,setup().advance(1.2));
});

test('a drone needs its own sighting and time to turn before aiming', () => {
  const {target,advance} = setup();
  target.visible = false;
  assert.deepEqual(advance(1.5),[]);
  target.visible = true;
  target.yaw = -Math.PI/2;
  assert.deepEqual(advance(1.5),[]);
  assert.equal(target.aim,0);
  target.yaw = Math.PI/2;
  assert.deepEqual(advance(.7),[]);
  assert.equal(advance(.2).length,1);
});

test('ducking mid-burst blocks further fire and standing restarts the warning', () => {
  const {eye,advance} = setup();
  assert.equal(advance(.85).length,1);
  // Even if the last sensor report still said visible, the barrel checks cover.
  eye.z = 1.368;
  assert.deepEqual(advance(3),[]);
  eye.z = 2.048;
  assert.deepEqual(advance(.7),[]);
  assert.equal(advance(.2).length,1);
});

test('a hit interrupts a practice burst and the shooter must re-acquire before returning fire', () => {
  const {target,advance} = setup();
  assert.equal(advance(.85).length,1);
  target.health -= 20;
  assert.deepEqual(advance(.2),[]);
  assert.equal(target.aim,0);
  assert.deepEqual(advance(.7),[]);
  assert.ok(target.aim>.5 && target.aim<1);
  assert.equal(advance(.15).length,1);
});

test('a clear sensor cannot fire a marker intersecting the side of a doorway', () => {
  const {eye,target,advance} = setup();
  target.position.set(2.13,.45,1.38);
  eye.x = target.position.x;
  assert.equal(blocked(target.position,eye),false);
  assert.deepEqual(advance(3),[]);
  target.position.x = eye.x = 1.8;
  assert.equal(advance(.9).length,1);
});

test('shots are withheld for a teammate between the shooter and player or behind a miss', () => {
  const {targets,advance} = setup();
  const ally = {health:100,position:new Vector3(0,-1,1.38)};
  targets.push(ally);
  assert.deepEqual(advance(2),[]);
  const [miss] = setup().advance(.9);
  assert.equal(miss.damage,0);
  assert.ok(miss.end.y>spawn.y);
  ally.position.lerpVectors(miss.position,miss.end,.9);
  assert.deepEqual(advance(.9),[]);
  ally.health = 0;
  assert.ok(advance(.9).length>0);
});
