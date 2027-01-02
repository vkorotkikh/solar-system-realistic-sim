import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { createDamage } from './damage.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-7, a+' vs '+b);
const samePoint = (a,b) => near(new Vector3(...a).distanceTo(new Vector3(...b)),0);
const ids = hit => hit.affected.map(c => c.id);
// With the exterior stripped away, the first and last contacts must be on
// the pressure shell. This also tests the fallback after armor is destroyed.
const shellShot = (origin,direction,energy = 1) =>
  createDamage(new Group()).impact({kind:'rail',origin,direction,energy});

test('the aft pressure shell follows each arm and stops at the independent D21 roof', () => {
  for (const [i,{z}] of layout.aftDecks.entries()) {
    const station = z+layout.deckOffsetM+2;
    const hit = shellShot([-80,0,station],[1,0,0]);
    assert.deepEqual(ids(hit),['D'+(21+i)]);
    samePoint(hit.entry,[-19.68,0,station]);
    samePoint(hit.exit,[19.68,0,station]);
    near(hit.remainingEnergy,1-2*.045-.005-39.36*.0033);
    const narrow = shellShot([-80,13.499,station],[1,0,0]);
    samePoint(narrow.entry,[-5.25,13.499,station]);
    samePoint(narrow.exit,[5.25,13.499,station]);
    assert.equal(shellShot([-80,13.501,station],[1,0,0]),null);
  }
  // The machinery gap separates the two slabs even on the centerline.
  for (const y of [0,2.7]) {
    const cross = z => shellShot([-80,y,z],[1,0,0]);
    assert.deepEqual(ids(cross(110.759)),['D21']);
    for (const z of [110.761,112,113.999]) assert.equal(cross(z),null);
    assert.deepEqual(ids(cross(114.001)),['D20']);
  }
});

test('the four tank axes bypass all five aft pressure rooms', () => {
  for (const [i,[x,y]] of layout.tankAxes.entries()) {
    const origin = [x*hullScale,y*hullScale,70], direction = [0,0,1];
    const hit = createDamage().impact({kind:'rail',origin,direction});
    assert.ok(ids(hit).includes('tank'+(i+1)));
    const decks = ids(hit).filter(id => id.startsWith('D'));
    assert.equal(decks.length,20);
    assert.equal(decks[0],'D20');
    near(shellShot(origin,direction).entry[2],114);
  }
  const hit = createDamage().impact({kind:'rail',origin:[-80,-7,93],direction:[1,0,0]});
  assert.deepEqual(ids(hit),['tank3','D25','tank4']);
});

test('a diagonal charges both arm crossings and leaves the corner gap clear in either direction', () => {
  // x+y = 10. The vertical arm ends at x=5.25 and the horizontal starts at 7.15.
  const inside = (8.75+5.7)*Math.SQRT2, gap = 1.9*Math.SQRT2;
  for (const sign of [-1,1]) {
    const hit = shellShot([5-sign*45,5+sign*45,93],[sign,-sign,0]);
    assert.deepEqual(ids(hit),['D25']);
    samePoint(hit.entryNormal,[0,sign,0]);
    samePoint(hit.exitNormal,[0,-sign,0]);
    samePoint(hit.affected[0].point,sign > 0 ? [.875,9.125,93] : [10,0,93]);
    assert.deepEqual(hit.affected[0].sectorIds,sign > 0 ? ['D25-3','D25-2'] : ['D25-2','D25-3']);
    near(hit.remainingEnergy,1-2*.045-2*.005-inside*.0033-gap*.0013);
  }
  const stop = shellShot([-40,50,93],[1,-1,0],.045+.005+8.75*Math.SQRT2*.0033+gap/2*.0013);
  assert.equal(stop.exit,null);
  samePoint(stop.end,[6.2,3.8,93]);
  assert.deepEqual(stop.affected[0].sectorIds,['D25-3']);
  // When the arms overlap or meet exactly, there is only one crossing.
  for (const sum of [7,8.1]) {
    const hit = shellShot([-40,40+sum,93],[1,-1,0]);
    samePoint(hit.entryNormal,[-1,0,0]);
    samePoint(hit.exitNormal,[0,-1,0]);
    near(hit.remainingEnergy,1-2*.045-.005-(sum+8.1)*Math.SQRT2*.0033);
  }
});

test('the pressure shell follows the two hall gates, lower apron and high D09 training ceiling', () => {
  for (const [id,floor] of [['D17',126],['D13',142],['D09',158]]) {
    for (const [y,half,head] of [
      [-29.05,2.25,2.61],[-27,7.8,3.56],[-20,17.8,id === 'D09' ? 6.56 : 3.56],[-14.73,1.8,3.1],
    ]) {
      const z = floor+head-.001;
      const hit = shellShot([-80,y,z],[1,0,0]);
      samePoint(hit.entry,[-half,y,z]);
      samePoint(hit.exit,[half,y,z]);
      assert.deepEqual(hit.affected.map(c => c.sectorIds),[[id+'-4']]);
      assert.equal(shellShot([-80,y,z+.002],[1,0,0]),null);
    }
  }
});

const dorsalStations = [['D19',120],['D18',124],['D15',136],['D14',140]];

test('the four dorsal stores have a narrow pressure passage and a wider bay', () => {
  for (const [id,z] of dorsalStations) {
    for (const [y,half] of [[16,1.5],[26.249,1.5],[26.251,3.36],[32.299,3.36]]) {
      const hit = shellShot([-80,y,z],[1,0,0]);
      samePoint(hit.entry,[-half,y,z]);
      samePoint(hit.exit,[half,y,z]);
      assert.deepEqual(ids(hit).filter(name => name.startsWith('D')),[id]);
    }
    assert.equal(shellShot([-80,32.301,z],[1,0,0]),null);
  }
  const axial = shellShot([2,30,50],[0,0,1]);
  samePoint(axial.entry,[2,30,118]);
  samePoint(axial.exit,[2,30,142]);
  assert.deepEqual(ids(axial).filter(id => id.startsWith('D')),dorsalStations.map(([id]) => id));
  for (const z of [117.999,126.001,130,133.999,142.001]) {
    assert.equal(shellShot([-80,30,z],[1,0,0]),null);
  }
  // Outside the narrow passage, the shot leaves the bay before re-entering the cabin.
  const across = shellShot([2,60,120],[0,-1,0]).affected.filter(c => c.id === 'D19');
  assert.equal(across.length,1);
  samePoint(across[0].point,[2,29.275,120]);
  assert.deepEqual(across[0].sectorIds,['D19-4','D19-2']);
});

test('a breach of a dorsal store or its passage vents only the annex sector', () => {
  for (const [id,z] of dorsalStations) {
    // The passage at y=23 crosses the gap between the simplified hull and spine.
    for (const y of [23,30]) {
      const state = createDamage();
      const hit = state.impact({kind:'rail',origin:[80,y,z],direction:[-1,0,0]});
      assert.deepEqual(hit.affected.find(c => c.id === id).sectorIds,[id+'-4']);
      state.step(15);
      assert.deepEqual(state.isolation.sectors.filter(c => c.pressure < 1).map(c => c.id),[id+'-4']);
      assert.ok(state.compartments.find(c => c.id === id).pressure < 1);
    }
  }
});

test('a blast reaches each room once at its nearest arm or cap', () => {
  // Start inside the hull with the burst centre at the requested coordinates.
  function burst(x,y,z,radius) {
    const energy = (radius/29)**2;
    const hit = createDamage().impact({kind:'blast',origin:[x,y,z-6*energy],direction:[0,0,1],energy});
    samePoint(hit.end,[x,y,z]);
    return hit.affected.filter(c => c.id.startsWith('D'));
  }
  for (const [x,y,z,id,point,distance] of [
    [8,10,93,'D25',[5.25,10,93],2.75],
    [-12,-6,93,'D25',[-12,-2.85,93],3.15],
    [4,0,111.8,'D21',[4,0,110.76],1.04],
    [2.75,20,120,'D19',[1.5,20,120],1.25],
    [3,25.5,136,'D15',[3,26.25,136],.75],
    [0,30,128,'D18',[0,30,126],2],
  ]) {
    assert.deepEqual(burst(x,y,z,distance-.1),[]);
    const hits = burst(x,y,z,distance+.1);
    assert.deepEqual(hits.map(c => c.id),[id]);
    samePoint(hits[0].point,point);
  }
});
