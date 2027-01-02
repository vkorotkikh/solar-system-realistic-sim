import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { panels, spawn, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { createRouter, walkable } from './route.mjs';

test('every drone can reach the gate and both rear corners without clipping cover', () => {
  const route = createRouter();
  for (const start of starts) {
    for (const goal of [spawn,{x:-10,y:-36},{x:10,y:-36}]) {
      let previous = new Vector3(start.x,start.y,1.38);
      const path = route(previous,goal);
      assert.ok(path.length);
      for (const waypoint of path) {
        assert.ok(waypoint.distanceTo(previous)>0);
        assert.equal(waypoint.z,1.38);
        assert.equal(blocked(previous,waypoint,.42),false);
        previous = waypoint;
      }
      assert.deepEqual(previous,new Vector3(goal.x,goal.y,1.38));
    }
  }
});

test('a drone needs shoulder clearance even at a low screen', () => {
  const {x,y,hx} = panels.find(panel => panel.height===1.66);
  const from = new Vector3(x+hx+.41,y+1,1.38);
  const to = new Vector3(from.x,y-1,3);
  const route = createRouter();
  assert.equal(walkable(from,to),false);
  assert.ok(route(from,to).length>1);
  from.x += .02;
  to.x += .02;
  assert.equal(walkable(from,to),true);
  assert.deepEqual(route(from,to),[new Vector3(to.x,to.y,from.z)]);
});

test('routes survive caller mutation, invalid goals and router recreation', () => {
  const route = createRouter();
  const expected = createRouter()(starts[0],spawn);
  const path = route(starts[0],spawn);
  path[0].set(0,0,0);
  for (const goal of [panels[0],{x:0,y:12}]) {
    assert.deepEqual(route(spawn,goal),[]);
    assert.deepEqual(route(goal,spawn),[]);
  }
  assert.deepEqual(route(starts[0],spawn),expected);
});
