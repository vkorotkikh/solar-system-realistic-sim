import assert from 'node:assert/strict';
import test from 'node:test';
import { createCover } from './houseTrace.mjs';
import { createRoutes } from './route.mjs';
import { shipPlan } from './shipPlan.mjs';

test('a new boarding run restores the sealed pod and original positions', () => {
  const run = shipPlan();
  assert.ok(run.panels.includes(run.gate));
  run.gate.open = true;
  run.starts[0].x += 8;
  run.spawn.y -= 2;
  const fresh = shipPlan(1);
  assert.equal(fresh.gate.open,false);
  assert.notDeepEqual(fresh.starts,run.starts);
  assert.notDeepEqual(fresh.spawn,run.spawn);
  for (const deck of [0,4,NaN,null]) assert.deepEqual(shipPlan(deck),fresh);
});

test('fixed ship panels meet flush or leave at least two metres between them', () => {
  for (const deck of [1,2,3]) {
    const fixed = shipPlan(deck).panels.filter(p => p.kind!=='gate');
    for (const [i,a] of fixed.entries()) {
      for (const b of fixed.slice(0,i)) {
        const dx = Math.abs(a.x-b.x)-a.hx-b.hx;
        const dy = Math.abs(a.y-b.y)-a.hy-b.hy;
        const gap = Math.hypot(Math.max(dx,0),Math.max(dy,0));
        assert.ok(Math.max(dx,dy)>=-1e-8 && (gap<1e-8 || gap>=2-1e-8),
          `deck ${deck}, panels at (${a.x},${a.y}) and (${b.x},${b.y})`);
      }
    }
  }
});

test('the breach leads into a covered passage with a crossway at the freight doors', () => {
  const plan = shipPlan();
  const {corridor,gate,spawn} = plan;
  const {halfWidth,minY,maxY,ceiling} = corridor;
  assert.equal(maxY,gate.y-gate.hy);
  gate.open = true;
  const {walkable} = createRoutes(plan);
  const {blocked} = createCover(plan);
  assert.ok(walkable(spawn,{x:0,y:3.6}));
  for (const y of [maxY-.5,4,0,-4,minY+.5]) {
    const center = {x:0,y,z:2.048};
    assert.ok(walkable(center));
    for (const side of [-1,1]) {
      const outside = {...center,x:side*(halfWidth+.2)};
      assert.equal(walkable(outside),false);
      assert.ok(blocked(center,outside));
    }
    assert.equal(blocked(center,{...center,z:ceiling-.01}),false);
    assert.ok(blocked(center,{...center,z:ceiling+.01}));
  }
  const crossway = {x:0,y:minY-2,z:2.048};
  assert.ok(walkable({...crossway,x:-6},{...crossway,x:6}));
  assert.equal(blocked(crossway,{...crossway,z:ceiling+1}),false);
});

test('four defenders cover the breach while three hold the freight aisles and lift', () => {
  const {starts,corridor} = shipPlan();
  const responders = starts.filter(t => t.y>=corridor.minY);
  assert.equal(starts.length,7);
  assert.equal(responders.length,4);
  assert.ok(responders.every(t => t.y<corridor.maxY && Math.abs(t.x)<corridor.halfWidth));
  assert.ok(starts.some(t => t.y<-29));
});

test('the breach exposes three sentries and each lift one, with cover for a crouched operator', () => {
  for (const deck of [1,2,3]) {
    const plan = shipPlan(deck);
    const {blocked} = createCover(plan);
    const visible = z => plan.starts.filter(t => !blocked({...plan.spawn,z},{...t,z:1.818}));
    if (plan.gate) {
      assert.equal(visible(2.048).length,0);
      plan.gate.open = true;
    }
    assert.equal(visible(2.048).length,deck===1 ? 3 : 1);
    assert.equal(visible(1.368).length,0);
  }
});
