import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDrill } from './drill.mjs';

const eye = new Vector3(0,8,2.048), pod = new Vector3(.25,8,2.2);
const center = new Vector3(0,-1,0), away = new Vector3(0,0,1);
function setup() {
  const sim = createDrill();
  sim.select('missile');
  return sim;
}

test('lock needs sustained sight on the same drone and releases on manual mode, switch or reset', () => {
  const sim = setup();
  const tick = direction => sim.step(.2,false,eye,direction,pod);
  tick(center);
  assert.ok(sim.seeker.progress>0 && sim.seeker.progress<1);
  tick(away);
  assert.equal(sim.seeker.target,undefined);
  tick(center);
  tick(center);
  assert.equal(sim.seeker.target.id,0);
  assert.equal(sim.seeker.progress,1);
  sim.toggleLock();
  tick(center);
  tick(center);
  assert.equal(sim.seeker.enabled,false);
  assert.equal(sim.seeker.target,undefined);
  sim.toggleLock();
  tick(center);
  tick(center);
  sim.select('wrist');
  assert.equal(sim.seeker.target,undefined);
  sim.reset();
  assert.equal(sim.seeker.enabled,true);
  assert.equal(sim.seeker.target,undefined);
});

test('ejected round accelerates after leaving the backpack and sweeps the entire path', () => {
  const sim = setup();
  const speeds = [];
  for (let i=0;i<80;i++) {
    sim.step(1/120,i===0,eye,center,pod);
    const m = sim.missiles[0];
    if (m) speeds.push(m.position.distanceTo(m.previous)*120);
  }
  assert.ok(speeds[0]<20);
  assert.ok(speeds[60]>2*speeds[26]);
  for (let i=27;i<60;i++) assert.ok(speeds[i]>=speeds[i-1]-1e-8);
  sim.step(1,false,eye,away,pod);
  assert.equal(sim.kills,1);
});

test('a locked missile follows its own moving contact after switching away at different frame rates', () => {
  for (const fps of [20,60,120,240]) {
    const sim = setup();
    const target = sim.targets[3];
    const aim = target.position.clone().sub(eye).normalize();
    for (let i=0;i<fps/2;i++) sim.step(1/fps,false,eye,aim,pod);
    assert.equal(sim.seeker.target,target);
    assert.equal(sim.seeker.progress,1);
    sim.step(1/fps,true,eye,center,pod,true);
    // A fresh sight on another drone must not launch at the stale one.
    assert.notEqual(sim.missiles[0].target,target);
    sim.reset();
    sim.select('missile');
    sim.step(.5,false,eye,aim,pod);
    sim.step(1/fps,true,eye,aim,pod,true);
    sim.select('rifle');
    assert.equal(sim.missiles[0].target,target);
    for (let i=0;i<fps*2;i++) sim.step(1/fps,false,eye,away,pod);
    assert.equal(target.health,0);
    assert.equal(sim.kills,1);
    assert.equal(sim.missiles.length,0);
  }
});

test('destroyed contacts immediately drop their locks and in-flight rounds never seek a respawn', () => {
  const sim = setup();
  sim.step(.5,false,eye,center,pod);
  sim.step(.05,true,eye,center,pod,true);
  const target = sim.targets[0];
  target.health = 0;
  sim.step(.02,false,eye,center,pod);
  assert.equal(sim.seeker.target,undefined);
  assert.equal(sim.missiles[0].target,undefined);
  target.health = 100;
  sim.step(.01,false,eye,center,pod);
  assert.equal(sim.missiles[0].target,undefined);
});
