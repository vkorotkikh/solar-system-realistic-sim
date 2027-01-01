import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import layout from './layout.json' with { type: 'json' };
import { createDamageView } from './damageView.mjs';
import { makeScirocco } from './model.mjs';
import { powerRoutes } from './powerFeeds.mjs';
import { hullScale } from './scale.mjs';

const {stations,majorRadius,tubeRadius} = layout.reactors;
const rings = ['reactor1','reactor2'];
const loads = ['drive1','drive2','drive3','drive4','railgunP','railgunS'];
const ship = makeScirocco();
const fire = (state,id) => state.impact({...damagePresets.find(p => p.compartmentId === id),kind:'rail'});
const contacts = hit => hit.affected.map(c => c.id);
const health = (state,id) => state.compartments.find(c => c.id === id).health;
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-6,a+' vs '+b);

test('axial rails clear the bore and outer rim, while two direct hits shut down both rings', () => {
  const state = createDamage();
  const shot = {...damagePresets.find(p => p.name === 'Axial'),kind:'rail'};
  const inner = (majorRadius-tubeRadius)*hullScale, outer = (majorRadius+tubeRadius)*hullScale;
  for (const [x,expected] of [
    [0,[]],[inner-.01,[]],[inner,[]],[inner+.01,rings],
    [outer-.01,rings],[outer,[]],[outer+.01,[]],
  ]) {
    const hit = state.impact({...shot,origin:[x,0,-60]});
    assert.deepEqual(contacts(hit).filter(id => rings.includes(id)),expected);
    state.reset();
  }
  state.impact(shot);
  assert.ok(state.thrust > 0 && state.thrust < state.hull);
  state.impact(shot);
  assert.ok(state.hull > 0);
  assert.deepEqual(rings.map(id => health(state,id)),[0,0]);
  assert.equal(state.thrust,0);
});

test('a repeat shot through a torn thrust frame still crosses both exposed rings', () => {
  const hull = makeScirocco();
  const state = createDamage(hull);
  const view = createDamageView(state);
  const shot = {...damagePresets.find(p => p.name === 'Axial'), kind:'rail'};
  try {
    const first = state.impact(shot);
    view.update(state.history,.1,true);
    assert.ok(state.thrust > 0);
    // An open plate can leave no remaining frame triangles on this ray.
    hull.getObjectByName('Thrust frame').visible = false;
    const next = state.impact(shot);
    assert.ok(next.entry[2] > first.entry[2], 'first shot opened the aft plate');
    assert.deepEqual(contacts(next).filter(id => rings.includes(id)),rings);
    assert.equal(state.thrust,0);
  } finally {
    view.dispose();
  }
});

test('a small blast reaches the near rim of only the selected ring', () => {
  const state = createDamage();
  for (const [i,z] of stations.entries()) {
    const shot = {kind:'blast',origin:[80,80,z*hullScale],direction:[-1,-1,0]};
    assert.deepEqual(contacts(state.impact({...shot,energy:.015})),[]);
    const hit = state.impact({...shot,energy:.02});
    assert.deepEqual(contacts(hit),[rings[i]]);
    const [{point:[x,y,station],loss}] = hit.affected;
    near(Math.hypot(x,y),(majorRadius+tubeRadius)*hullScale);
    near(station,z*hullScale);
    assert.ok(loss > 0);
    state.reset();
  }
});

test('either ring alone supplies half power, both failures disable intact guns until repair', () => {
  const state = createDamage(ship);
  const guns = state.parts.filter(p => p.kind === 'railgun');
  assert.equal(guns.length,2);
  function check(output) {
    assert.ok(state.hull > 0);
    for (const load of loads) near(state.power(load),output);
    near(state.power('shipP'),health(state,'reactor1'));
    near(state.power('shipS'),health(state,'reactor2'));
    for (const drive of state.drives) near(drive,output);
    near(state.thrust,state.hull*output);
    for (const gun of guns) {
      assert.equal(gun.health,1);
      assert.equal(gun.disabled,output < .5);
    }
  }
  for (const [first,second] of [rings,rings.toReversed()]) {
    const hit = fire(state,first);
    assert.deepEqual(contacts(hit),[first]);
    const [{loss}] = hit.affected;
    assert.ok(loss > 0 && loss < 1);
    check(1-loss/2);
    fire(state,first);
    assert.equal(health(state,first),0);
    assert.equal(health(state,second),1);
    check(.5);
    fire(state,second);
    fire(state,second);
    assert.equal(health(state,second),0);
    check(0);
    state.reset();
    assert.equal(state.thrust,1);
    check(1);
    assert.deepEqual(fire(state,first),hit);
    state.reset();
  }
});

test('each narrow feed can be hit independently at its reactor disconnect', () => {
  const state = createDamage();
  assert.equal(powerRoutes.length,14);
  assert.equal(state.power('missing'),0);
  for (const {id,points:[a,b],target,radius} of powerRoutes) {
    // Strike across the first leg at 45° to separate the adjacent terminals.
    const middle = new Vector3(...a).lerp(new Vector3(...b),.5);
    const axis = new Vector3(...b).sub(new Vector3(...a)).normalize();
    const direction = new Vector3(-axis.y,axis.x,1);
    const origin = middle.clone().addScaledVector(direction,-100);
    const normal = axis.cross(direction).normalize();
    const strike = offset => state.impact({kind:'rail',direction:direction.toArray(),
      origin:origin.clone().addScaledVector(normal,offset).toArray()});
    const hit = strike(0);
    assert.deepEqual(contacts(hit).filter(c => c.startsWith('reactor')),[id]);
    const feed = hit.affected.find(c => c.id === id);
    assert.ok(new Vector3(...feed.point).distanceTo(middle) < 1e-5,id);
    assert.ok(feed.loss > 0,id);
    for (const load of loads) near(state.power(load),load === target ? 1-feed.loss/2 : 1);
    for (const bus of ['shipP','shipS']) near(state.power(bus),bus === target ? 1-feed.loss : 1);
    for (const [i,drive] of state.drives.entries()) near(drive,health(state,loads[i])*state.power(loads[i]));
    state.reset();
    assert.equal(health(state,id),1);
    for (const offset of [radius-.001,radius+.001]) {
      assert.equal(contacts(strike(offset)).includes(id),offset < radius,id);
      state.reset();
    }
  }
});

test('losing the other ring after a feed cut isolates only its load, even across hull binding', () => {
  for (const [route,other,target] of [
    ['reactor1-drive1','reactor2','drive1'],
    ['reactor2-railgunS','reactor1','railgunS'],
  ]) {
    // Damage to the simplified envelope must persist on the bound hardware.
    const state = createDamage();
    assert.deepEqual(contacts(fire(state,route)),[route]);
    fire(state,route);
    assert.equal(health(state,route),0);
    assert.equal(state.power(target),.5);
    fire(state,other);
    fire(state,other);
    state.setHull(ship);
    assert.equal(health(state,other),0);
    assert.ok(state.hull > 0);
    for (const load of loads) assert.equal(state.power(load),load === target ? 0 : .5);
    assert.deepEqual(state.drives,[target === 'drive1' ? 0 : .5,.5,.5,.5]);
    near(state.thrust,state.hull*(target === 'drive1' ? .375 : .5));
    const guns = state.parts.filter(p => p.kind === 'railgun');
    assert.equal(guns.length,2);
    for (const gun of guns) {
      assert.equal(gun.health,1);
      assert.equal(gun.disabled,gun.id === target);
    }
    state.reset();
    assert.equal(state.power(target),1);
    assert.ok(guns.every(gun => !gun.disabled));
  }
});
