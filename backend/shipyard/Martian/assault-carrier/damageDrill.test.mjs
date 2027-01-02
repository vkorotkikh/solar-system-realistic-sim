import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { carrierDecks, isAftDeck } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };
import { marineHall } from './marineHallLayout.mjs';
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
  // This line passes through tank 4, clear of every cross-shaped aft room.
  ['axial', [12,-6,310], [12,-6,-40], ['magazine', ...carrierDecks.slice(0,20).map(d => d.id), 'tank4']],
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
  const sealed = state.compartments.filter(c => c.pressure !== null);
  assert.equal(sealed.length,25);
  assert.deepEqual(sealed.map(c => c.id),carrierDecks.map(d => d.id));
});

test('the aft tank faces extend toward the drives and the former forward reach stays dry', () => {
  for (const model of [null,ship]) {
    const state = createDamage(model);
    assert.deepEqual(transverse(state,0,53.1),[]);
    assert.deepEqual(transverse(state,8,54.9),[]);
    assert.deepEqual(transverse(state,8,79.1),['D22']);
    assert.deepEqual(transverse(state,0,84.5),[]);
    assert.equal(state.tankLeak,0);
    assert.deepEqual(transverse(state,8,55.1),['tank1','tank2']);
    assert.ok(state.tankLeak > 0);
    assert.deepEqual(transverse(state,-8,78.9),['tank4','D22','tank3']);
    const pump = state.impact({kind:'rail',origin:[80,8*hullScale,97],direction:[-1,0,0]});
    assert.deepEqual(ids(pump),['tank1','D24','tank2']);
    assert.deepEqual(pump.affected[1].sectorIds,['D24-3']);
  }
});

test('magazines stay separate from the light round hoist, launchers and forward stores', () => {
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

test('vacating each Chariot berth exposes its hall seal and the adjoining deck in order', () => {
  const state = createDamage(ship);
  for (const [i,id] of ['D17','D13','D09'].entries()) {
    const floor = carrierDecks.find(d => d.id === id).stationM;
    const z = floor+1.5;
    assert.ok(Math.abs(layout.dropshipStations[i]*hullScale-floor-2.58)<1e-6);
    const shot = {kind:'rail',origin:[0,-85,z],direction:[0,1,0]};
    assert.equal(state.impact(shot).entryPartId,'dropship'+(i+1));
    state.reset();
    state.setLaunched(i,true);
    const hit = state.impact(shot);
    assert.ok(!hit.parts.some(part => part.kind === 'dropship'));
    assert.deepEqual(ids(hit),[id,'dorsal']);
    assert.deepEqual(hit.affected[0].sectorIds,[id+'-4',id+'-2']);
    samePlace(hit.entry,[0,marineHall.dockY,z]);
    const reverse = state.impact({kind:'rail',origin:[0,85,z],direction:[0,-1,0]});
    samePlace(reverse.exit,hit.entry);
    assert.deepEqual(ids(reverse),['dorsal',id]);
    assert.deepEqual(reverse.affected[1].sectorIds,[id+'-2',id+'-4']);
    state.reset();
  }
});

test('a rail confined to the Marine hall vents only its own pressure sector', () => {
  const preset = damagePresets.find(p => p.name === 'Marine hall');
  assert.equal(preset.compartmentId,'D13');
  for (const model of [null,ship]) {
    const state = createDamage(model);
    for (const [id,z] of [['D17',127.5],['D13',143.5],['D09',164]]) {
      const shot = id === 'D13' ? preset : {origin:[-80,-20,z],direction:[1,0,0]};
      const hit = state.impact({...shot,kind:'rail'});
      assert.deepEqual(ids(hit),[id]);
      assert.deepEqual(hit.affected[0].sectorIds,[id+'-4']);
      samePlace(hit.affected[0].point,[0,shot.origin[1],z]);
      state.step(20);
      const breached = state.isolation.sectors.filter(s => s.pressure < 1);
      assert.deepEqual(breached.map(s => s.id),[id+'-4']);
      assert.ok(breached[0].sealed);
      state.isolation.setSealed(id+'-4',false);
      state.step(5);
      for (const room of state.isolation.sectors) {
        assert.equal(room.pressure < 1,room.zone === breached[0].zone,room.id);
      }
      state.reset();
    }
  }
});

test('a centerline rail breaches the middle sector of each pressure deck in order', () => {
  const state = createDamage(ship);
  const hit = state.impact({kind:'rail',origin:[0,0,-60],direction:[0,0,1]});
  const breaches = hit.affected.flatMap(part => part.sectorIds ?? []);
  assert.deepEqual(breaches,carrierDecks.toReversed().map(deck => deck.id+'-2'));
  state.step(15);
  for (const room of state.isolation.sectors) {
    assert.equal(room.sealed,breaches.includes(room.id),room.id);
    assert.equal(room.pressure < 1,room.sealed,room.id);
  }
});

test('independent drills can share one hull, breach each deck in isolation and repair', () => {
  const a = createDamage(ship), b = createDamage(ship);
  const initial = structuredClone(b.compartments);
  // Leave the second vessel damaged while the first cycles through repairs.
  const other = b.impact({ kind:'rail', origin:[12,-6,310], direction:[0,0,-1] });
  b.step(15);
  assert.ok(b.tankLeak > 0 && b.pressure < 1);
  const untouched = structuredClone(b.compartments);
  const ventral = new Set(['D01','D02','D06','D07','D08','D10']);
  for (const level of carrierDecks) {
    const {id,stationM,height} = level;
    // Keep the aft trace within the transverse arm between the tanks.
    const y = isAftDeck(level) ? -2.5 : -7;
    const shot = { kind:'rail', origin:[-100,y,stationM+height/2], direction:[1,0,0] };
    const hit = a.impact(shot);
    assert.deepEqual(ids(hit),[id]);
    const deck = a.compartments.find(part => part.id === id);
    // A transverse ray crosses all three sectors when the cuts divide port
    // from starboard. The dorsal annexes are clear of this line.
    const numbers = isAftDeck(level) ? [2] : ventral.has(id) ? [1] : [1,2,3];
    const expected = numbers.map(n => id+'-'+n);
    assert.deepEqual(hit.affected[0].sectorIds,expected);
    const health = deck.health;
    a.impact(shot);
    a.step(15);
    assert.ok(deck.health < health && deck.pressure < 1, id);
    assert.ok(Math.abs(a.pressure - (24+deck.pressure)/25) < 1e-12, id);
    for (const sector of deck.sectors) {
      const breached = expected.includes(sector.id);
      assert.equal(sector.sealed,breached,sector.id);
      assert.equal(sector.health < 1,breached,sector.id);
      assert.equal(sector.pressure < 1,breached,sector.id);
    }
    assert.equal(a.tankLeak,0);
    assert.deepEqual(a.compartments.filter(c => c.health < 1 || (c.pressure ?? 1) < 1),[deck]);
    a.reset();
    assert.deepEqual(a.compartments,initial);
    assert.equal(a.history.length,0);
    assert.equal(a.pressure,1);
    assert.deepEqual(b.compartments,untouched);
    assert.deepEqual(b.history,[other]);
  }
});

test('a stopped rail vents one D23 sector and reopening it shares the loss only with D24 and D25', () => {
  const state = createDamage();
  const deck = id => state.compartments.find(c => c.id === id);
  const shot = {kind:'rail',origin:[0,-80,101],direction:[0,1,0],energy:.09};
  const hit = state.impact(shot);
  assert.equal(hit.exit,null);
  assert.deepEqual(ids(hit),['D23']);
  assert.deepEqual(hit.affected[0].sectorIds,['D23-1']);
  const [damaged,passage,breakers] = deck('D23').sectors;
  state.step(20);
  assert.ok(damaged.sealed && damaged.pressure < 1);
  for (const safe of [passage,breakers,deck('D24'),deck('D25')]) assert.equal(safe.pressure,1);

  state.isolation.setSealed(damaged.id,false);
  state.step(20);
  const remaining = deck('D24').pressure;
  assert.ok(remaining < 1 && remaining > 0);
  for (const shared of [passage,breakers,deck('D24'),deck('D25')]) {
    assert.equal(shared.health,1);
    assert.ok(Math.abs(shared.pressure-remaining) < 1e-12);
  }
  state.isolation.setSealed(damaged.id,true);
  state.step(20);
  assert.ok(damaged.pressure < remaining);
  assert.equal(deck('D24').pressure,remaining);
  assert.equal(deck('D22').pressure,1);
  state.reset();
  assert.equal(damaged.pressure,1);
  assert.equal(damaged.sealed,false);
});
