import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { spawn, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { createRouter } from './route.mjs';
import { createTeamPlan } from './teamPlan.mjs';

function setup() {
  const eye = new Vector3(spawn.x,spawn.y,2.048);
  const team = starts.map(({x,y},id) => ({
    id,health:100,position:new Vector3(x,y,1.38),
    visible:!blocked(new Vector3(x,y,1.8),eye),
  }));
  return {eye,team,plan:createTeamPlan()};
}

test('one sighting sends the squad to distinct reachable posts on both sides of the gate', () => {
  const {eye,team,plan} = setup();
  const route = createRouter();
  assert.equal(team.filter(t => t.visible).length,1);
  plan(0,team,eye);
  for (const target of team) {
    assert.deepEqual(target.contact,eye);
    assert.ok(route(target.position,target.goal).length);
    for (const other of team) {
      if (other!==target) assert.ok(other.goal.distanceTo(target.goal)>2);
    }
  }
  const observer = team.find(t => t.role==='cover');
  assert.ok(observer.visible);
  assert.ok(!blocked(observer.goal.clone().setZ(1.8),eye));
  assert.ok(team.find(t => t.role==='left').goal.x<eye.x);
  assert.ok(team.find(t => t.role==='right').goal.x>eye.x);
  const post = observer.goal;
  plan(.25,team,eye);
  assert.equal(observer.goal,post);
  plan(2.5,team,eye);
  assert.ok(observer.goal.distanceTo(post)>1);
});

test('a lost sighting stays fixed through a casualty, then expires and patrol resumes', () => {
  const {eye,team,plan} = setup();
  const last = eye.clone();
  plan(0,team,eye);
  const down = team.find(t => t.visible);
  down.health = 0;
  const survivors = team.filter(t => t.health);
  eye.set(8,-18,1.368);
  plan(1,team,eye);
  assert.equal(survivors.filter(t => t.role==='search').length,1);
  for (const t of survivors) assert.deepEqual(t.contact,last);
  const goals = survivors.map(t => t.goal);
  eye.set(-7,-30,2.048);
  plan(4,team,eye);
  assert.deepEqual(survivors.map(t => t.goal),goals);
  plan(8,team,eye);
  for (const t of survivors) {
    assert.equal(t.contact,null);
    assert.equal(t.role,'patrol');
  }
});

test('a fresh planner discards the preceding round’s shared contact on reused targets', () => {
  const {eye,team,plan} = setup();
  plan(0,team,eye);
  for (const t of team) t.visible = false;
  createTeamPlan()(0,team,eye);
  assert.ok(team.every(t => t.contact===null && t.role==='patrol'));
});
