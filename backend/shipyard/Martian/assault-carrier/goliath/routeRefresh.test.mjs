import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createRoutes } from './route.mjs';

function corridor() {
  const gate = {x:16,y:-39,hx:1.5,hy:.1,open:false};
  const panels = [
    {x:13.25,y:-39,hx:1.25,hy:.1}, gate, {x:18.75,y:-39,hx:1.25,hy:.1},
    {x:16,y:-41,hx:1,hy:.2,height:1.1},
  ];
  return {bounds:{minX:12,maxX:20,minY:-45,maxY:-33},gate,panels};
}

test('a breach rebuilds routes around low cover and reset seals the corridor again', () => {
  const plan = corridor();
  const {walkable,route,refresh} = createRoutes(plan);
  const other = createRoutes(corridor());
  const from = new Vector3(16,-36,1.6), to = {x:16,y:-44};
  assert.deepEqual(route(from,to),[]);
  assert.equal(walkable(from,plan.gate),false);
  plan.gate.open = true;
  refresh();
  assert.equal(walkable(from,plan.gate),true);
  assert.equal(walkable(from,to),false);
  const path = route(from,to);
  assert.ok(path.length>1);
  let previous = from;
  for (const step of path) {
    assert.ok(walkable(previous,step));
    previous = step;
  }
  assert.deepEqual(previous,new Vector3(to.x,to.y,from.z));
  assert.deepEqual(other.route(from,to),[]);
  plan.gate.open = false;
  refresh();
  assert.deepEqual(route(from,to),[]);
});

test('routes reject malformed coordinates and leave suit clearance at the perimeter', () => {
  const {walkable,route} = createRoutes(corridor());
  const start = {x:12.48,y:-34};
  assert.ok(walkable(start));
  for (const invalid of [null,{}, {x:NaN,y:-35},{x:15,y:Infinity},{x:12.47,y:-34}]) {
    assert.equal(walkable(start,invalid),false);
    assert.deepEqual(route(start,invalid),[]);
    assert.deepEqual(route(invalid,start),[]);
  }
  assert.deepEqual(route({...start,z:NaN},start),[]);
});
