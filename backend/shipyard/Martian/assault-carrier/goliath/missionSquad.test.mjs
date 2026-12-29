import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { createField } from './houseView.mjs';
import { createRoutes } from './route.mjs';
import { createSquad } from './squad.mjs';
import { createTeamPlan } from './teamPlan.mjs';

const dt = 1/120;
function setup(plan) {
  const field = {...createField(plan),...createRoutes(plan)};
  const eye = new Vector3(plan.spawn.x,plan.spawn.y,2.048);
  return {field,eye,...createSquad(field)};
}

test('a sealed facade isolates the lobby from a nearby plaza firefight', () => {
  const {field,targets,step,eye} = setup(earthPlan());
  const {gate} = field.plan;
  eye.setY(gate.y+2.4);
  step(dt,eye,[]);
  const interior = targets.filter(t => t.position.y<gate.y);
  assert.ok(interior.some(t => t.position.distanceTo(eye)<15));
  assert.ok(interior.every(t => !t.visible && !t.contact && t.role==='patrol'));
  const cover = targets.find(t => t.role==='cover');
  assert.deepEqual(cover.contact,eye);
  assert.ok(field.blocked(cover.goal,eye));
  assert.ok(!field.blocked(cover.goal.clone().setZ(1.715),eye));
  for (const t of targets) assert.ok(field.route(t.position,t.goal).length);

  gate.open = true;
  field.refresh();
  step(dt,eye,[]); // New orders before the next quarter-second decision.
  assert.ok(interior.some(t => t.visible && t.contact?.equals(eye)));
  assert.ok(interior.some(t => !t.visible && t.contact?.equals(eye)));
  assert.ok(interior.at(-1).role==='patrol');
});

test('nearby wings alternate bounds despite intermittent reports from a distant guard', () => {
  const plan = earthPlan();
  plan.gate.open = true;
  const {field,targets,eye} = setup(plan);
  const orders = createTeamPlan(field);
  const [observer,left,right,distant] = targets;
  observer.visible = true;
  orders(0,targets,eye);
  const goals = [left.goal,right.goal];
  assert.deepEqual([left.role,right.role],['left','support']);
  for (let i=1;i<=12;i++) {
    distant.visible = i%2===1;
    orders(i/4,targets,eye);
    assert.deepEqual([left.goal,right.goal],goals);
  }
  orders(3.25,targets,eye);
  assert.deepEqual([left.role,right.role],['support','right']);
  const last = eye.clone();
  observer.health = 0;
  eye.set(12,-20,1.368);
  orders(4,targets,eye);
  assert.deepEqual(right.contact,last);
  assert.ok(targets.some(t => t.role==='search'));
  orders(12,targets,eye);
  assert.ok(targets.every(t => !t.health || (!t.contact && t.role==='patrol')));
});

test('the sealed boarding pod stays quiet and a reset replays the breach', () => {
  const {field,targets,eye,step,reset} = setup(shipPlan());
  const {gate} = field.plan;
  const fresh = structuredClone(targets);
  for (const bad of [0,-1,NaN,Infinity,Number.MIN_VALUE]) step(bad,eye,[]);
  step(dt,eye.clone().setY(NaN),[]);
  step(dt,null,[]);
  assert.deepEqual(structuredClone(targets),fresh);
  function run() {
    const events = [];
    for (let i=0;i<360;i++) step(dt,eye,events);
    assert.ok(targets.every(t => !t.contact && !t.visible));
    assert.ok(targets.some(t => t.speed>0));
    assert.deepEqual(events,[]);
    gate.open = true;
    field.refresh();
    for (let i=0;i<600;i++) step(dt,eye,events);
    assert.ok(events.some(e => e.type==='hostile'));
    return events;
  }
  const shots = run();
  gate.open = false;
  field.refresh();
  reset();
  assert.deepEqual(structuredClone(targets),fresh);
  assert.deepEqual(run(),shots);
});

test('pursuit across all four plans respects panel, speed and squad spacing limits', () => {
  for (const plan of [earthPlan(),shipPlan(),shipPlan(2),shipPlan(3)]) {
    if (plan.gate) plan.gate.open = true;
    const {field,targets,step,eye} = setup(plan);
    const path = field.route(eye,plan.starts.at(-1));
    const previous = targets.map(t => t.position.clone());
    const delta = new Vector3();
    for (let i=0;i<2400;i++) {
      if (path.length) {
        eye.add(delta.subVectors(path[0],eye).clampLength(0,4*dt));
        if (eye.distanceTo(path[0])<.01) path.shift();
      }
      step(dt,eye,[]);
      for (const {id,position,yaw} of targets) {
        assert.ok(Number.isFinite(yaw));
        assert.ok(position.distanceTo(previous[id])<=2.6*dt+1e-9);
        assert.ok(field.walkable(previous[id],position));
        previous[id].copy(position);
        for (let j=0;j<id;j++) assert.ok(position.distanceTo(previous[j])>=1);
      }
    }
    assert.equal(path.length,0);
  }
});
