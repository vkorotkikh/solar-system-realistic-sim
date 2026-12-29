import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { missionState, missionObstacles } from './missionState.mjs';
import { breach } from './breach.mjs';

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
    for (let step=0;step<(kind==='ship' ? 22 : 5);step++) {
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
