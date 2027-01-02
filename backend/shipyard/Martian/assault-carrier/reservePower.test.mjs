import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { airDistribution } from './airDistribution.mjs';
import { addHull } from './hull.mjs';
import layout from './layout.json' with { type:'json' };
import { reserveBanks, reservePower } from './reservePower.mjs';
import { hullScale } from './scale.mjs';
import { angle } from './section.mjs';
import { sidePlant } from './sidePlant.mjs';

const packs = new Group(), trays = new Group();
reservePower(packs);
sidePlant(trays);
const solids = packs.children.map(part => new Box3().setFromObject(part,true));
batch(packs);

test('four independent reserves alternate shoulders outside the pressure shell and service trays', () => {
  assert.deepEqual(reserveBanks.map(({deck,side,z}) => [deck,side,z+layout.deckOffsetM]), [
    ['D20',-1,116], ['D13',1,144], ['D08',-1,167], ['D01',1,196],
  ]);
  const air = new Group();
  airDistribution(air);
  const services = [...trays.children,...air.children].map(part => new Box3().setFromObject(part,true));
  for (const box of solids) {
    const bank = reserveBanks.find(({z}) => box.min.z >= z-1 && box.max.z <= z+1.1);
    assert.ok(bank, 'equipment crosses the gap between banks');
    const x = Math.min(bank.side*box.min.x,bank.side*box.max.x), y = box.min.y;
    // The top pressure wall and shoulder bevel each have a .32 m skin.
    const bevel = (x-16.2)*Math.cos(angle) + (y-14.57)*Math.sin(angle);
    assert.ok(x > 15 && Math.max(y-14.57,bevel) >= .319,bank.deck);
    const inside = box.clone().expandByScalar(-.001);
    assert.ok(!services.some(b => b.intersectsBox(inside)),bank.deck);
  }
});

test('each pair of saddles seats against armor and the two cable branches terminate flush', () => {
  const hull = new Group();
  addHull(hull);
  hull.scale.setScalar(hullScale);
  hull.position.z = -layout.deckOffsetM;
  hull.updateMatrixWorld();
  trays.updateMatrixWorld();
  for (const {deck,side,z} of reserveBanks) {
    function hit(group,x,y,dy) {
      const ray = new Raycaster(new Vector3(side*x,y,z),new Vector3(0,dy,0),0,2);
      return ray.intersectObject(group)[0]?.point.y;
    }
    for (const x of [16.05,18.95]) {
      assert.ok(Math.abs(hit(hull,x,21,1)-hit(packs,x,22,-1)) < .001,deck+' saddle');
    }
    assert.ok(Math.abs(hit(trays,21.99,12,-1)-hit(packs,21.99,11,1)) < .001,deck+' charging tap');
    assert.ok(Math.abs(hit(packs,15.78,14,1)-14.89) < .001,deck+' pressure feedthrough');
  }
});

test('the transverse cut exposes all six drawers, the finned converter and disconnect on each bank', () => {
  for (const {deck,side,z} of reserveBanks) {
    const dir = new Vector3(-.045,.065,1).normalize();
    function check(x,y,d,finish) {
      const target = new Vector3(side*x,y,z+d);
      const from = target.clone().addScaledVector(dir,(1.5-d)/dir.z);
      const [hit] = new Raycaster(from,dir.clone().negate()).intersectObject(packs);
      assert.equal(hit?.object.material.name,finish,deck);
      assert.ok(hit.point.distanceTo(target) < .001,deck);
    }
    for (const x of [16.1,17.4]) for (const y of [16.67,17.85,19.03]) check(x,y,.86,'oxide');
    check(18.85,18.5,.8,'edge');
    check(18.85,16.86,1.02,'oxide');
    check(15.78,15.01,.25,'steel');
    check(21.99,11.35,.19,'steel');
    check(18.95,21.24,.6,'steel');
    // Trace both conductors to the wall and around the flank tray shield.
    for (const [sign,finish] of [[-1,'oxide'],[1,'edge']]) {
      check(15.78+sign*.13,15.57,.08,finish);
      check(18.85+sign*.13,14.5,.08,finish);
      check(20.4,13.05+sign*.15,.08,finish);
      check(21.99+sign*.13,12.1,.08,finish);
    }
  }
  assert.ok(packs.children.length <= 8);
  const triangles = packs.children.reduce((n,m) => n+m.geometry.attributes.position.count/3,0);
  assert.ok(triangles < 6000,triangles+' triangles');
});
