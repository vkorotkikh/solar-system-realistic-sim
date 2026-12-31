import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { createDamage } from './damage.mjs';
import { carrierDecks } from './deckTour.mjs';
import { makeScirocco } from './model.mjs';
import { hullScale } from './scale.mjs';

const ship = makeScirocco();
ship.updateMatrixWorld(true);
const ids = hit => hit.affected.map(part => part.id);
const point = xyz => new Vector3(...xyz);
const samePlace = (a,b) => assert.ok(point(a).distanceTo(point(b)) < 1e-5, a+' vs '+b);
const transverse = (state,y,z) => ids(state.impact({
  kind:'rail',origin:[80,y*hullScale,z*hullScale],direction:[-1,0,0],
}));

// Reversing the line swaps the exterior holes and the order of bulkheads.
// The first room in either direction takes the higher incident energy.
for (const [name,from,to,rooms] of [
  ['oblique', [90,-1,208], [-90,.8,88], ['D09','D10','D11','D12','D13','D14','D15']],
  ['axial', [12,-6,310], [12,-6,-40], ['magazine', ...carrierDecks.map(d => d.id), 'tank4']],
]) {
  test(name+' penetration reverses across the same bulkheads and armor', () => {
    const a = createDamage(ship), b = createDamage(ship);
    const direction = point(to).sub(point(from)).normalize();
    const forward = a.impact({ kind:'rail', origin:from, direction:direction.toArray() });
    const reverse = b.impact({ kind:'rail', origin:to, direction:direction.clone().negate().toArray() });
    assert.deepEqual(ids(forward),rooms);
    assert.deepEqual(ids(reverse),rooms.toReversed());
    samePlace(forward.entry,reverse.exit);
    samePlace(forward.exit,reverse.entry);
    assert.ok(forward.affected[0].loss > reverse.affected.at(-1).loss);
    assert.ok(reverse.affected[0].loss > forward.affected.at(-1).loss);
    for (const [i,part] of forward.affected.entries()) {
      samePlace(part.point,reverse.affected.at(-1-i).point);
    }
  });
}

test('a hit high in the dorsal truss finds the actual spine without venting a deck', () => {
  const state = createDamage(ship);
  // This line is above the pressure hull and aft of the light magazines.
  const shot = { kind:'rail', origin:[90,34,165], direction:[-1,0,0] };
  const spine = ship.getObjectByName('Dorsal command spine');
  const hit = state.impact(shot);
  assert.deepEqual(ids(hit),['dorsal']);
  const face = side => new Raycaster(new Vector3(side*90,34,165),new Vector3(-side,0,0))
    .intersectObject(spine)[0].point.toArray();
  samePlace(hit.entry,face(1));
  samePlace(hit.exit,face(-1));
  state.step(60);
  assert.equal(state.pressure,1);
});

test('the boarding trainer spans the pit and three target decks with independent integrity', () => {
  const state = createDamage(ship);
  const cross = z => state.impact({kind:'rail',origin:[80,-20.09875,z],direction:[-1,0,0]});
  for (const station of [165.1,171,175,180.9]) {
    const hit = cross(station);
    assert.deepEqual(ids(hit),['trainer']);
    samePlace(hit.affected[0].point,[0,-20.09875,station]);
  }
  for (const station of [164.7,181.3,213]) assert.ok(!ids(cross(station)).includes('trainer'));
  state.step(60);
  assert.equal(state.pressure,1);
  assert.equal(state.compartments.filter(c => c.pressure !== null).length,20);
});

test('the power trunk reaches the thrust frame across the space aft of the shorter tanks', () => {
  const state = createDamage(ship);
  assert.deepEqual(transverse(state,0,53.1),['trunk']);
  assert.deepEqual(transverse(state,8,59.9),[]);
  assert.equal(state.tankLeak,0);
  assert.deepEqual(transverse(state,8,60.1),['tank1','tank2']);
  assert.ok(state.tankLeak > 0);
});

test('magazines stay separate from the lift, launchers and forward stores', () => {
  for (const model of [null,ship]) {
    const state = createDamage(model);
    const cross = (y,z) => transverse(state,y,z);
    assert.deepEqual(cross(22.4,139),['dorsal','magazineAft']);
    assert.deepEqual(cross(22.4,153.5),['dorsal','hoist']);
    assert.deepEqual(cross(22.4,162.2),['dorsal','magazineFore']);
    assert.deepEqual(cross(25,162.2),['dorsal']);
    assert.deepEqual(cross(-3,152.5),['magazine']);
    assert.deepEqual(cross(-3,178.5),['magazine']);
    assert.deepEqual(cross(-8.75,162.2),['trench']);
    assert.deepEqual(cross(-12,162.2),[]);
    assert.deepEqual(cross(7.9,162.2),['loaders']);
    assert.deepEqual(cross(7.9,178.3),['tubes']);
    assert.deepEqual(cross(13.48,159.1),['lightFeed']);
    assert.deepEqual(cross(13.48,178.3),['sensorS','lightTubes','sensorP']);
    state.step(60);
    assert.equal(state.pressure,1);
  }
});

test('a shot through an open Chariot berth reaches the sealed D17 transfer landing', () => {
  const state = createDamage(ship);
  const shot = { kind:'rail', origin:[0,-85,127], direction:[0,1,0] };
  const docked = state.impact(shot);
  assert.equal(docked.entryPartId,'dropship1');
  state.reset();
  // After the boat leaves, only the pressure shell seals the passage.
  state.setLaunched(0,true);
  const hit = state.impact(shot);
  assert.ok(!hit.parts.some(part => part.kind === 'dropship'));
  assert.deepEqual(ids(hit),['D17','dorsal']);
  assert.ok(hit.entry[1] < -14.5 && hit.entry[1] > -15);
  const reverse = state.impact({ kind:'rail', origin:[0,85,127], direction:[0,-1,0] });
  samePlace(reverse.exit,hit.entry);
  assert.deepEqual(ids(reverse),['dorsal','D17']);
});

test('independent drills can share one hull, breach each deck in isolation and repair', () => {
  const a = createDamage(ship), b = createDamage(ship);
  const initial = structuredClone(b.compartments);
  // Leave the second vessel damaged while the first cycles through repairs.
  const other = b.impact({ kind:'rail', origin:[12,-6,310], direction:[0,0,-1] });
  b.step(15);
  assert.ok(b.tankLeak > 0 && b.pressure < 1);
  const untouched = structuredClone(b.compartments);
  for (const {id,stationM,height} of carrierDecks) {
    const shot = { kind:'rail', origin:[-100,-7,stationM+height/2], direction:[1,0,0] };
    const hit = a.impact(shot);
    assert.deepEqual(ids(hit),[id]);
    const deck = a.compartments.find(part => part.id === id);
    const health = deck.health;
    a.impact(shot);
    a.step(15);
    assert.ok(deck.health < health && deck.pressure < 1, id);
    assert.deepEqual(a.compartments.filter(c => c.health < 1 || (c.pressure ?? 1) < 1),[deck]);
    a.reset();
    assert.deepEqual(a.compartments,initial);
    assert.equal(a.history.length,0);
    assert.equal(a.pressure,1);
    assert.deepEqual(b.compartments,untouched);
    assert.deepEqual(b.history,[other]);
  }
});
