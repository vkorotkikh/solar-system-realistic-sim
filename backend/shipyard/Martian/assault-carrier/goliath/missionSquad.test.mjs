import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { createField } from './houseView.mjs';
import { createRoutes } from './route.mjs';
import { createSquad } from './squad.mjs';
import { createTeamPlan } from './teamPlan.mjs';
import { shieldsVest } from './firingPosts.mjs';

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

test('losing the breach watch sends the rear detail to separate lift posts without a sighting', () => {
  const plan = shipPlan();
  plan.gate.open = true;
  const {field,targets,step,eye,reset} = setup(plan);
  const watch = targets.slice(0,4), rear = targets.slice(4);
  const events = [];
  for (let i=0;i<3/dt;i++) step(dt,eye,events);
  assert.ok(events.some(e => watch.includes(targets[e.targetId])));
  assert.ok(rear.every(t => !t.contact && t.role==='patrol'));
  for (const t of watch) t.health = 0;
  step(dt,eye,[]);
  const cover = rear.find(t => t.role==='cover');
  const runner = targets[cover.partner];
  assert.equal(runner.role,'fallback');
  assert.equal(runner.partner,cover.id);
  const runnerGoal = runner.goal.clone();
  const previous = rear.map(t => t.position.clone());
  const quiet = [];
  for (let i=0;i<12/dt;i++) {
    if (i===120) runner.impact = {id:1};
    step(dt,eye,quiet);
    rear.forEach((t,j) => {
      assert.ok(!t.visible && !t.contact && !t.refuge);
      assert.ok(field.walkable(previous[j],t.position));
      assert.ok(t.position.distanceTo(previous[j])<=2.6*dt+1e-9);
      previous[j].copy(t.position);
    });
  }
  assert.deepEqual(quiet,[]);
  assert.ok(rear.every(t => t.role==='hold' && t.partner===null));
  for (const {position,goal} of rear) {
    assert.ok(position.distanceTo(goal)<.1);
    assert.ok(Math.hypot(position.x-plan.exit.x,position.y-plan.exit.y)<9);
    for (const other of rear) if (other.position!==position) assert.ok(position.distanceTo(other.position)>2);
    assert.ok(shieldsVest(position,position.clone().setY(position.y+4).setZ(2.048),field.blocked));
  }
  assert.deepEqual(runner.goal,runnerGoal);
  // A fresh sighting on either approach results in fire from these posts.
  for (const side of [-1,1]) {
    const shots = [];
    eye.set(side*6.8,-28,2.048);
    for (let i=0;i<3/dt;i++) step(dt,eye,shots);
    assert.ok(shots.some(e => e.damage && side*targets[e.targetId].position.x>0));
    assert.ok(rear.every(t => t.role==='hold' && t.position.distanceTo(t.goal)<.1));
  }
  reset();
  step(dt,eye.set(plan.spawn.x,plan.spawn.y,2.048),[]);
  assert.ok(rear.every(t => !t.contact && t.role==='patrol'));
});

test('a bypassed watch leaves the rear guard to cover a withdrawal that survives its loss', () => {
  const plan = shipPlan();
  plan.gate.open = true;
  const {targets,step,eye} = setup(plan);
  const rear = targets.slice(4);
  eye.set(-6.8,-16.5,2.048);
  const opening = [], covering = [];
  for (let i=0;i<3/dt;i++) step(dt,eye,opening);
  assert.ok(opening.some(e => e.targetId===rear[0].id));
  assert.ok(rear.every(t => t.role!=='fallback'));
  step(dt,eye,[]);
  const guard = rear.find(t => t.role==='cover');
  const runner = targets[guard.partner];
  const post = runner.goal.clone();
  for (let i=0;i<1.5/dt;i++) step(dt,eye,covering);
  assert.ok(covering.some(e => e.targetId===guard.id));
  assert.ok(!covering.some(e => e.targetId===runner.id));
  assert.ok(runner.speed>2);
  guard.health = 0;
  step(dt,eye,[]);
  assert.equal(guard.partner,null);
  assert.notEqual(runner.partner,guard.id);
  assert.deepEqual(runner.goal,post);
  const last = eye.clone();
  eye.set(0,plan.spawn.y,2.048);
  for (let i=0;i<6/dt;i++) step(dt,eye,[]);
  for (const t of rear.filter(t => t.health)) {
    assert.equal(t.role,'hold');
    assert.deepEqual(t.contact,last);
  }
  for (let i=0;i<3/dt;i++) step(dt,eye,[]);
  assert.ok(rear.every(t => !t.health || (t.role==='hold' && !t.contact)));
});

test('a lone survivor fights a boarder blocking its lift post and resumes the route once clear', () => {
  const plan = shipPlan();
  plan.gate.open = true;
  const {field,targets,step,eye} = setup(plan);
  const runner = targets[5];
  for (const t of targets) if (t!==runner) t.health = 0;
  eye.set(6.8,-35.5,2.048);
  assert.ok(field.walkable(eye));
  step(dt,eye,[]);
  const post = runner.goal.clone();
  assert.equal(runner.role,'fallback');
  const shots = [];
  for (let i=0;i<8/dt;i++) step(dt,eye,shots);
  assert.ok(shots.some(e => e.targetId===runner.id && e.damage));
  assert.equal(runner.role,'hold');
  assert.ok(runner.position.distanceTo(post)>1);
  eye.set(0,plan.spawn.y,2.048);
  for (let i=0;i<4/dt;i++) step(dt,eye,[]);
  assert.equal(runner.role,'hold');
  assert.ok(runner.position.distanceTo(post)<.1);
});

test('a pair of suits pinning a retreat at the doorway draws fire until the lane clears', () => {
  const plan = shipPlan();
  plan.gate.open = true;
  const {field,targets,step,eye} = setup(plan);
  const runner = targets[5];
  for (const t of targets) if (t!==runner) t.health = 0;
  const wings = [new Vector3(5.94,-28.13,2.048),new Vector3(4.9,-30.95,2.048)];
  assert.ok(wings.every(p => field.walkable(p)));
  const shots = [];
  for (let i=0;i<10/dt;i++) step(dt,eye,shots,wings);
  assert.equal(runner.role,'cover');
  assert.ok(shots.some(e => e.wing && e.damage && e.wingIndex===1));
  for (let i=0;i<6/dt;i++) step(dt,eye,[]);
  assert.equal(runner.role,'hold');
  assert.ok(runner.position.distanceTo(runner.goal)<.1);
});

test('four sentries split comparable visible threats and disregard obstructed or absent allies', () => {
  const plan = {
    kind:'ship',bounds:{minX:-12,maxX:12,minY:-12,maxY:12,ceiling:5.6},
    starts:[-3,-1,1,3].map(x => ({x,y:-5})),spawn:{x:-2,y:7},
    panels:[{x:5.5,y:5,hx:1.7,hy:.1,height:5.6}],
  };
  const {targets,step,eye} = setup(plan);
  const wings = [0,1.5,3].map(x => new Vector3(x,7,2.048));
  step(dt,eye,[],wings);
  assert.deepEqual(targets.map(t => t.wingIndex),[-1,0,1,2]);
  wings[2].setX(6.5);
  wings[1] = null;
  wings[0].setX(NaN);
  step(dt,eye,[],wings);
  assert.ok(targets.every(t => t.visible && !t.wing && t.wingIndex===-1));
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
