import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { spawn, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { createSquad } from './squad.mjs';

const hz = 120;
const standing = new Vector3(spawn.x,spawn.y,2.048);
const crouched = standing.clone().setZ(1.368);

function advance(squad,seconds,eye=standing) {
  const events = [];
  for (let i=0; i<seconds*hz; i++) squad.step(1/hz,eye,events);
  return events;
}

function firstShot(squad,eye=standing) {
  const events = [];
  for (let i=0; i<3*hz; i++) {
    squad.step(1/hz,eye,events);
    if (events.length) return events[0];
  }
  assert.fail('No return fire at the exposed gate');
}

test('one sighting at the gate sends teammates out of sight to different posts', () => {
  const alerted = createSquad(), patrol = createSquad();
  assert.deepEqual(advance(alerted,.5),[]);
  assert.deepEqual(advance(patrol,.5,crouched),[]);
  assert.ok(patrol.targets.every(t => !t.visible && !t.contact));
  assert.deepEqual(alerted.targets.filter(t => t.visible).map(t => t.id),[0]);
  assert.ok(alerted.targets[0].aim>0 && alerted.targets[0].aim<1);
  const responding = alerted.targets.filter(t =>
    !t.visible && t.position.distanceTo(patrol.targets[t.id].position)>.5);
  assert.ok(responding.length>=2);
  assert.ok(responding.every(t => t.contact.equals(standing)));
  assert.ok(responding.some(t => t.goal.x<spawn.x));
  assert.ok(responding.some(t => t.goal.x>spawn.x));
});

test('ducking behind the low screen interrupts fire and conceals subsequent movement', () => {
  function duck(x) {
    const squad = createSquad(), eye = standing.clone();
    firstShot(squad,eye);
    // Mutate the same eye vector as the range does. Shared contact must
    // remain a snapshot, even if the player moves after breaking sight.
    eye.set(x,spawn.y-1,crouched.z);
    assert.deepEqual(advance(squad,1,eye),[]);
    assert.ok(squad.targets.every(t => !t.visible && t.contact.equals(standing)));
    return squad.targets;
  }
  assert.deepEqual(duck(-1),duck(.5));
});

test('crouching still leaves the operator vulnerable on the exposed side of the screen', () => {
  const eye = crouched.clone().setY(3);
  assert.ok(advance(createSquad(),4,eye).some(shot => shot.damage>0));
});

test('a practice shooter braces and lines the offset barrel up with a standing or crouched suit', () => {
  for (const eye of [standing,new Vector3(2,-2,crouched.z)]) {
    const squad = createSquad();
    const shot = firstShot(squad,eye);
    const {speed,position,yaw,pitch} = squad.targets[shot.targetId];
    assert.ok(speed<.05);
    const bore = new Vector3(Math.cos(pitch)*Math.cos(yaw),Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch));
    const shoulder = new Vector3(.06,-.12,0).applyAxisAngle(new Vector3(0,0,1),yaw)
      .add(position).setZ(1.715);
    assert.ok(shoulder.addScaledVector(bore,.5).distanceTo(shot.position)<1e-6);
    const center = eye.clone().setZ(eye.z-.24).sub(shot.position);
    assert.ok(bore.angleTo(center)<.005);
  }
});

test('the gate detail brakes through changes of post and firing stance', () => {
  const squad = createSquad();
  const last = squad.targets.map(t => t.velocity.clone());
  for (let i=0; i<8*hz; i++) {
    squad.step(1/hz,standing,[]);
    for (const {id,velocity} of squad.targets) {
      assert.ok(velocity.distanceTo(last[id])*hz<8.01);
      last[id].copy(velocity);
    }
  }
});

test('a drone gives the operator space at close range', () => {
  const squad = createSquad(), {position} = squad.targets[0];
  const eye = new Vector3(position.x,position.y-1,standing.z);
  advance(squad,.5,eye);
  assert.ok(Math.hypot(position.x-eye.x,position.y-eye.y)>1.2);
});

test('the squad gives a warning before return fire and can defeat an exposed operator', () => {
  const squad = createSquad(), shooters = new Set();
  let damage = 0;
  for (let tick=0; tick<20*hz && damage<100; tick++) {
    const events = [];
    squad.step(1/hz,standing,events);
    for (const shot of events) {
      assert.equal(shot.type,'hostile');
      assert.ok(tick>=hz/2);
      const shooter = squad.targets[shot.targetId];
      assert.ok(shooter.visible && shooter.aim>0);
      assert.equal(blocked(shot.position,shot.end),false);
      assert.ok(shot.damage>=0 && shot.damage<100);
      shooters.add(shot.targetId);
      damage += shot.damage;
    }
  }
  assert.ok(shooters.size>1);
  assert.ok(damage>=100);
});

test('the squad reaches the depot through the intervening rooms without crossing panels or teammates', () => {
  const squad = createSquad(), eye = new Vector3(-2,-33,standing.z);
  const previous = squad.targets.map(t => t.position.clone());
  for (let tick=0; tick<12*hz; tick++) {
    squad.step(1/hz,eye,[]);
    for (const {id,position} of squad.targets) {
      assert.equal(position.z,1.38);
      assert.ok(position.distanceTo(previous[id])<.05);
      assert.equal(blocked(previous[id],position,.42),false);
      previous[id].copy(position);
      for (let j=0; j<id; j++) assert.ok(position.distanceTo(previous[j])>=.84);
    }
  }
  assert.ok(squad.targets.some(t => starts[t.id].y>-15 && t.position.y<-25));
});

test('removing a shooter cancels the burst until an in-place reset replays the drill', () => {
  const squad = createSquad(), original = [...squad.targets];
  const opening = firstShot(squad);
  const down = squad.targets[opening.targetId], position = down.position.clone();
  down.health = 0;
  const rest = advance(squad,8);
  assert.ok(rest.length && rest.every(e => e.targetId!==down.id));
  assert.deepEqual(down.position,position);
  assert.equal(down.health,0);
  for (const target of squad.targets) target.health = 0;
  assert.deepEqual(advance(squad,4),[]);

  squad.reset();
  const fresh = createSquad();
  squad.targets.forEach((target,id) => assert.equal(target,original[id]));
  assert.deepEqual(squad.targets,fresh.targets);
  const replay = advance(squad,9);
  assert.deepEqual(replay[0],opening);
  assert.deepEqual(replay,advance(fresh,9));
  assert.deepEqual(squad.targets,fresh.targets);
});
