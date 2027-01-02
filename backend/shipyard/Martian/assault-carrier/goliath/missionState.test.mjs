import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { missionState, missionObstacles } from './missionState.mjs';
import { deployments } from './deployment.mjs';
import { breach } from './breach.mjs';
import { createSquad } from './squad.mjs';

for (const kind of ['earth','ship']) {
  test(kind+' breach blocks passage and shots until the entrance clears, then requires crossing', () => {
    const {plan,field,action,visit,breach:start,open} = missionState(kind);
    const obstacles = missionObstacles(plan);
    const {gate,exit} = plan;
    const model = breach(new Group(),plan);
    const near = new Vector3(0,gate.y+1.5,1.6);
    const inside = new Vector3(0,gate.y-1.5,1.6);
    assert.equal(action({x:0,y:gate.y+6},false),null);
    if (kind==='ship') {
      assert.equal(gate.opening,true);
      assert.equal(action(near,false),null);
    } else {
      assert.equal(action(near,false),'breach');
      start();
    }
    assert.equal(action(near,false),null);
    assert.equal(model.update(.1),false);
    assert.ok(field.blocked(near,inside));
    assert.deepEqual(field.route(near,inside),[]);
    assert.ok(obstacles.includes(gate));
    visit(inside);
    assert.equal(plan.entered,false);
    for (let step=0;step<(kind==='ship' ? 41 : 5);step++) {
      if (model.update(.1)) open(obstacles);
    }
    assert.equal(obstacles.includes(gate),false);
    assert.equal(field.blocked(near,inside),false);
    assert.ok(field.route(near,inside).length);
    if (exit) assert.equal(action(exit,true),null);
    visit(near);
    assert.equal(plan.entered,false);
    visit(inside);
    assert.equal(plan.entered,true);
    if (exit) {
      assert.equal(action(inside,true),null);
      assert.equal(action(exit,false),null);
      assert.equal(action(exit,true),'lift');
    }
  });
}

test('the watch hears the blast but cannot track or shoot any Marine through the lock',()=>{
  const {plan,field,open} = missionState('ship');
  const obstacles = missionObstacles(plan);
  const hatch = breach(new Group(),plan);
  const squad = createSquad(field), events = [];
  const eye = new Vector3(plan.spawn.x,plan.spawn.y,2.048);
  const wings = [plan.wing,...deployments].map(({x,y})=>new Vector3(x,y,2.048));
  const guards = squad.targets.filter(t => t.position.y>=plan.corridor.minY);
  let active = false;
  for (let i=0;i<5*120 && !plan.gate.open;i++) {
    const clear = hatch.update(1/120);
    if (clear) {
      open(obstacles);
      break;
    }
    active ||= hatch.bang;
    if (!active) continue;
    squad.step(1/120,eye,events,wings);
    assert.ok(squad.targets.every(t => !t.visible));
    assert.ok(guards.every(t => t.role==='cover' && t.contact.y<plan.gate.y));
    const visor = guards[0].position.clone().setZ(1.8);
    for (const marine of [eye,...wings]) assert.ok(field.blocked(marine,visor));
  }
  assert.ok(active && plan.gate.open);
  assert.equal(events.length,0);
  for (let i=0;i<240;i++) squad.step(1/120,eye,events,wings);
  const shooters = new Set(events.filter(e => e.type==='hostile').map(e=>e.targetId));
  assert.ok(guards.filter(t => shooters.has(t.id)).length>=2);
});
