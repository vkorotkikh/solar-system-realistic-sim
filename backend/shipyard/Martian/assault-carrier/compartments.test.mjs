import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { sectorPlans } from './compartments.mjs';
import { createDamage } from './damage.mjs';
import { carrierDecks } from './deckTour.mjs';

const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-10, a+' vs '+b);
const volume = sectors => sectors.reduce((sum,s) => sum+s.volume,0);
const sector = (model,id) => model.isolation.sectors.find(s => s.id === id);
// Cross flight control outboard of the new training hall.
const flightHit = {kind:'rail',origin:[-18.5,-80,161.5],direction:[0,1,0]};

test('the pressure directory covers each level once and preserves the gross volume of every room', () => {
  const model = createDamage();
  const {zones,sectors} = model.isolation;
  assert.equal(zones.length,8);
  assert.equal(sectors.length,82);
  assert.equal(new Set(sectors.map(s => s.id)).size,82);
  assert.deepEqual(zones.flatMap(zone => zone.decks),carrierDecks.map(deck => deck.id));
  assert.deepEqual(zones[2].decks,['D08','D09','D10']);
  assert.ok(zones.every(zone => [3,4].includes(zone.decks.length)));
  for (const {id,height} of carrierDecks) {
    const deck = model.compartments.find(c => c.id === id);
    const store = ['D14','D15','D18','D19'].includes(id);
    const hall = ['D09','D13','D17'].includes(id);
    assert.equal(deck.sectors.length,store || hall ? 4 : 3);
    assert.deepEqual(deck.sectors.map(s => s.name),sectorPlans[id].names);
    assert.ok(deck.sectors.every(s => sector(model,s.id) === s && s.zone === deck.zone && s.volume > 0));
    // The main footprint loses two beveled corners. The aft cross shares
    // one central rectangle. Neither the overlap nor the annex counts twice.
    const area = id < 'D21' ? 1129.4112 : 448.002;
    const hallAir = hall ? 35.6*10.11*(id === 'D09' ? 6.56 : 3.56) +
      15.6*3.95*3.56 + 4.5*.2*2.61 + 3.6*.32*3.1 : 0;
    if (hall) close(deck.sectors[3].volume,hallAir);
    close(volume(deck.sectors),height*(area+(store ? 75.696 : 0))+hallAir);
  }
});

test('each pressure partition has identical edges on both sides of a grazing rail', () => {
  const model = createDamage(new Group());
  for (const {id,stationM,height} of carrierDecks) {
    const {axis,cuts} = sectorPlans[id], z = stationM+height/2;
    for (const [i,cut] of cuts.entries()) {
      const along = axis === 'x'
        ? {origin:[cut,-80,z],direction:[0,1,0]} : {origin:[-80,cut,z],direction:[1,0,0]};
      const deck = model.impact({kind:'rail',...along}).affected.find(c => c.id === id);
      const expected = [id+'-'+(i+1),id+'-'+(i+2)];
      if (['D09','D13','D17'].includes(id)) expected.unshift(id+'-4');
      if (['D14','D15','D18','D19'].includes(id)) expected.push(id+'-4');
      assert.deepEqual(deck.sectorIds,expected);
      model.reset();
    }
  }
});

for (const [id,half] of [['D07',1.08],['D08',1.25]]) {
  test(id+' confines damage along the passage between its two pressure walls', () => {
    const model = createDamage(new Group());
    const {stationM,height} = carrierDecks.find(d => d.id === id);
    close(sector(model,id+'-2').volume,39.36*2*half*height);
    for (const [y,room] of [[-half-.01,1],[-half+.01,2],[0,2],[half-.01,2],[half+.01,3]]) {
      const hit = model.impact({kind:'rail',origin:[-80,y,stationM+1.5],direction:[1,0,0]});
      assert.deepEqual(hit.affected.map(c => c.sectorIds),[[id+'-'+room]]);
      model.step(15);
      const venting = model.isolation.sectors.filter(s => s.pressure < 1);
      assert.deepEqual(venting.map(s => s.id),[id+'-'+room]);
      model.reset();
    }
  });
}

test('opening flight control mixes the remaining air with only the unsealed rooms of Z3', () => {
  const model = createDamage(new Group());
  const {zones,sectors,setSealed} = model.isolation;
  const flight = sector(model,'D09-1'), cic = sector(model,'D09-2');
  const group = sectors.filter(s => s.zone === 'Z3');
  const hit = model.impact(flightHit);
  assert.deepEqual(hit.affected[0].sectorIds,[flight.id]);
  model.step(20);
  assert.ok(flight.sealed && flight.pressure < .05);
  assert.deepEqual(sectors.filter(s => s.pressure < 1),[flight]);
  assert.ok(setSealed(cic.id,true));
  assert.ok(setSealed(flight.id,false));
  const open = group.filter(s => s !== cic);
  const air = volume(open)-flight.volume*(1-flight.pressure);
  const leak = .24*(1-flight.health)*flight.volume;
  const expected = air/volume(open)*Math.exp(-leak*4/volume(open));
  model.step(4);
  for (const room of open) close(room.pressure,expected);
  close(zones[2].pressure,(expected*volume(open)+cic.volume)/volume(group));
  assert.equal(cic.pressure,1);
  assert.ok(setSealed(flight.id,true));
  model.step(1000);
  assert.ok(flight.pressure < 1e-9);
  for (const room of open) if (room !== flight) close(room.pressure,expected);
  assert.ok(sectors.filter(s => s.zone !== 'Z3').every(s => s.pressure === 1));
});

test('manual isolation and automatic closure survive time warp and respect the repair boundary', () => {
  const a = createDamage(new Group()), b = createDamage(new Group());
  for (const model of [a,b]) {
    model.isolation.setAutoSeal(false);
    model.impact(flightHit);
    assert.ok(!sector(model,'D09-1').sealed);
  }
  a.step(60);
  for (let i=0; i<600; i++) b.step(.1);
  for (const room of a.isolation.sectors) close(room.pressure,sector(b,room.id).pressure);
  const flight = sector(a,'D09-1'), ward = sector(a,'D07-3');
  // The unsealed hall increases Z3's volume and slows decompression.
  const zone = a.isolation.sectors.filter(room => room.zone === flight.zone);
  close(flight.pressure,Math.exp(-.24*(1-flight.health)*60*flight.volume/volume(zone)));
  assert.equal(ward.pressure,1);
  a.isolation.setAutoSeal(true);
  assert.ok(flight.sealed && !ward.sealed);
  a.isolation.setAutoSeal(false);
  assert.ok(!flight.sealed);
  assert.equal(a.isolation.setSealed('Z3',true),false);
  assert.equal(a.isolation.setSealed(flight.id,1),false);
  assert.ok(a.isolation.setSealed(ward.id,true));
  a.reset();
  assert.ok(a.isolation.autoSeal && !flight.sealed && !ward.sealed);
  assert.equal(flight.health,1);
  assert.equal(flight.pressure,1);
  assert.ok(a.isolation.zones.every(zone => zone.pressure === 1));
  assert.ok(!b.isolation.autoSeal && b.pressure < 1);
});

test('pre-closing the CIC attenuates secondary blast damage without shielding the impact room', () => {
  // A two-metre burst .36 m inside flight control reaches the CIC through
  // the short collar. Damage control lies beyond its radius.
  const energy = (2/29)**2;
  const burst = {kind:'blast',origin:[-5.5,6.2,161.5-6*energy],direction:[0,0,1],energy};
  const open = createDamage(), closed = createDamage();
  closed.isolation.setSealed('D09-2',true);
  for (const model of [open,closed]) {
    const hit = model.impact(burst);
    assert.deepEqual(hit.affected.map(c => c.sectorIds),[['D09-1','D09-2']]);
    model.step(60);
    assert.equal(sector(model,'D09-3').pressure,1);
  }
  close(sector(open,'D09-1').health,sector(closed,'D09-1').health);
  assert.ok(sector(closed,'D09-2').health > sector(open,'D09-2').health);
  assert.ok(sector(closed,'D09-2').pressure > sector(open,'D09-2').pressure);
});
