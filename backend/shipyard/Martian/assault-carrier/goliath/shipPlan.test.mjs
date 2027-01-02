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

test('the breach opens sideways along the hull with a solid bulkhead opposite', () => {
  const plan = shipPlan();
  const {corridor,gate,spawn} = plan;
  const {halfWidth,minY,maxY,ceiling} = corridor;
  assert.equal(plan.title,'Command Support');
  assert.deepEqual(corridor,{halfWidth:16.8,minY:.4,maxY:gate.y-gate.hy,ceiling:3.45});
  gate.open = true;
  const {walkable} = createRoutes(plan);
  const {blocked} = createCover(plan);
  const landing = {x:0,y:maxY-1,z:2.048};
  assert.ok(walkable(spawn,landing));
  for (const y of [landing.y,minY+1]) {
    const center = {...landing,y};
    for (const side of [-1,1]) {
      const end = {...center,x:side*(halfWidth-.5)};
      const outside = {...center,x:side*(halfWidth+.1)};
      assert.ok(walkable(center,end));
      assert.equal(walkable(outside),false);
      assert.ok(blocked(end,outside));
      for (const point of [center,end]) {
        assert.equal(blocked(point,{...point,z:ceiling-.01}),false);
        assert.ok(blocked(point,{...point,z:ceiling+.01}));
      }
    }
  }
  // Even above the watch's low screen the route straight ahead is sealed.
  for (const x of [-7,0,7]) {
    const a = {x,y:minY+1,z:2.048}, b = {...a,y:-1};
    assert.equal(walkable(a,b),false);
    assert.ok(blocked(a,b));
  }
});

test('the two doors have full suit clearance under their lintels and the rooms connect laterally', () => {
  const plan = shipPlan();
  const {walkable} = createRoutes(plan);
  const {blocked} = createCover(plan);
  const {ceiling} = plan.corridor;
  for (const side of [-1,1]) {
    for (const offset of [-1.9,0,1.9]) {
      const a = {x:side*(10.4+offset),y:1.5,z:ceiling-.01}, b = {...a,y:-1};
      assert.ok(walkable(a,b));
      assert.equal(blocked(a,b),false);
      assert.ok(blocked(b,{...b,y:.1,z:ceiling+.01}));
      assert.equal(blocked(b,{...b,z:ceiling+1}),false);
    }
  }
  for (const y of [-10,-27]) assert.ok(walkable({x:-5,y},{x:5,y}));
});

test('four defenders cover the breach while three hold systems, signals and the lift', () => {
  const {starts,corridor} = shipPlan();
  const responders = starts.filter(t => t.y>=corridor.minY);
  assert.equal(starts.length,7);
  assert.equal(responders.length,4);
  assert.ok(responders.every(t => t.y<corridor.maxY && Math.abs(t.x)<corridor.halfWidth));
  assert.ok(starts.some(t => t.y<-29));
});

test('the breach exposes two sentries and each lift one, with cover for a crouched operator', () => {
  for (const deck of [1,2,3]) {
    const plan = shipPlan(deck);
    const {blocked} = createCover(plan);
    const visible = z => plan.starts.filter(t => !blocked({...plan.spawn,z},{...t,z:1.818}));
    if (plan.gate) {
      assert.equal(visible(2.048).length,0);
      plan.gate.open = true;
    }
    assert.equal(visible(2.048).length,deck===1 ? 2 : 1);
    assert.equal(visible(1.368).length,0);
  }
});
