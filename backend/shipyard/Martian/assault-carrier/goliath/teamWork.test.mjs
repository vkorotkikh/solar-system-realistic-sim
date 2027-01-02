import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { missionState, missionObstacles } from './missionState.mjs';
import { createSquad } from './squad.mjs';
import { createTeamPlan } from './teamPlan.mjs';

const hz = 120;
function setup(deck,wait=0) {
  const {field,plan,open} = missionState(deck ? 'ship' : 'earth',deck || 1);
  const {step,targets,reset} = createSquad(field);
  const eye = new Vector3(plan.spawn.x,plan.spawn.y,2.048);
  function advance(ticks=1) {
    const events = [];
    for (let i=0;i<ticks;i++) step(1/hz,eye,events);
    return events;
  }
  if (deck===1) {
    assert.deepEqual(advance(wait),[]);
    assert.ok(targets.every(t => t.partner===null && !t.contact));
    open(missionObstacles(plan));
  }
  return {targets,field,eye,advance,reset};
}

function pair(targets) {
  const members = targets.filter(t => t.partner!=null);
  assert.equal(members.length,2);
  const cover = members.find(t => t.role==='cover');
  assert.ok(cover?.health>0);
  const mover = targets[cover.partner];
  assert.ok(mover.health>0 && ['left','right','search'].includes(mover.role));
  assert.equal(mover.partner,cover.id);
  return {cover,mover};
}

for (const deck of [0,1,2,3]) {
  const name = deck ? 'Ship '+deck : 'Earth';
  test(name+' opens with a steady watch and an actual run to a sighted side post', () => {
    const {targets,field,eye,advance} = setup(deck);
    advance();
    const {cover,mover} = pair(targets);
    const goal = mover.goal.clone(), from = mover.position.clone();
    assert.ok(cover.visible && cover.speed===0);
    assert.ok(mover.speed>0 && goal.distanceTo(from)>3);
    assert.ok(goal.x!==eye.x);
    assert.equal(mover.role,goal.x<eye.x ? 'left' : 'right');
    assert.ok(field.route(from,goal).length);
    assert.ok(!field.blocked(goal.clone().setZ(1.715),eye));
    assert.ok(targets.some(t => t.role==='patrol' && !t.contact));
    // Long crossings must keep their destination past the 3.25 s stall
    // timeout. The handoff happens when the mover reaches the post.
    let overlap = 0;
    for (let i=0;i<9*hz && mover.role!=='cover';i++) {
      assert.deepEqual(mover.goal,goal);
      if (mover.visible && mover.speed>1 && cover.visible) overlap++;
      advance();
    }
    assert.ok(overlap>hz/3);
    assert.equal(pair(targets).cover,mover);
    assert.ok(mover.position.distanceTo(goal)<.4);
    assert.ok(Math.abs(mover.position.x-from.x)>2);
  });

  test(name+' replaces either casualty between regular decision ticks', () => {
    for (const role of ['cover','mover']) {
      const {targets,advance,reset} = setup(deck);
      advance(2*hz+3);
      const lost = pair(targets)[role];
      lost.health = 0;
      advance();
      assert.equal(lost.partner,null);
      const {cover,mover} = pair(targets);
      const from = mover.position.clone();
      assert.ok(cover.visible);
      advance(hz);
      assert.ok(mover.position.distanceTo(from)>1);
      reset();
      assert.ok(targets.every(t => t.partner===null && !t.contact));
    }
  });
}

test('a long wait in the sealed pod leaves a watch at the door', () => {
  const {advance,targets} = setup(1,8*hz);
  advance();
  assert.ok(pair(targets).cover.visible);
});

test('all three plaza guards rotate in while the lobby stays staffed', () => {
  const {advance,targets} = setup(0);
  const movers = new Set();
  for (let i=0;i<32;i++) {
    advance(hz/4);
    movers.add(pair(targets).mover.id);
  }
  assert.equal(movers.size,3);
});

test('a silent casualty prompts a search at the loss, then a return to patrol', () => {
  const {field,targets,eye} = setup(0);
  const orders = createTeamPlan(field);
  const [lost] = targets;
  lost.health = 0;
  orders(0,targets,eye);
  const {mover,cover} = pair(targets);
  assert.equal(mover.role,'search');
  const goal = mover.goal.clone();
  eye.set(11,-20,1.4);
  orders(1,targets,eye);
  assert.deepEqual(cover.contact,lost.position);
  assert.deepEqual(mover.contact,lost.position);
  assert.deepEqual(mover.goal,goal);
  assert.ok(targets.slice(3).every(t => !t.contact));
  orders(9,targets,eye);
  assert.ok(targets.every(t => !t.contact && t.partner===null && t.role==='patrol'));
});
