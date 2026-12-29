import assert from 'node:assert/strict';
import test from 'node:test';
import { createCover } from './houseTrace.mjs';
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

test('one sentry is visible from each open arrival and crouching hides the operator', () => {
  for (const deck of [1,2,3]) {
    const plan = shipPlan(deck);
    const {blocked} = createCover(plan);
    const visible = z => plan.starts.filter(t => !blocked({...plan.spawn,z},{...t,z:1.818}));
    if (plan.gate) {
      assert.equal(visible(2.048).length,0);
      plan.gate.open = true;
    }
    assert.equal(visible(2.048).length,1);
    assert.equal(visible(1.368).length,0);
  }
});
