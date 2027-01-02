import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { marines, quarters } from './habitation.mjs';
import { marinePrep } from './marinePrep.mjs';
import layout from './layout.json' with { type: 'json' };

const rooms = new Group();
quarters(rooms);
rooms.updateMatrixWorld();

test('every twin and triple cabin has a four-point restraint on each mattress', () => {
  const mattresses = rooms.children.filter(m => m.scale.equals(new Vector3(2.12,.96,.14)));
  assert.equal(mattresses.length,456);
  const straps = rooms.children.filter(m => m.material.name === 'Woven webbing');
  const releases = rooms.children.filter(m => m.scale.equals(new Vector3(.085,.09,.022)));
  const probe = new Raycaster(new Vector3(), new Vector3(0,0,-1),0,.3);

  for (const {position: bed} of mattresses) {
    // Opposing rows mirror the head of the bed across the 8.1 m aisle.
    const head = Math.sign(bed.y) * Math.sign(Math.abs(bed.y) - 8.1);
    const local = m => m.position.distanceToSquared(bed) < .6 ** 2;
    const belts = straps.filter(local);
    assert.equal(releases.filter(local).length,1,'release at ' + bed.toArray());
    for (const side of [-1,1]) {
      for (const [along,across] of [[.08,.05],[.38,.23],[-.036,.3]]) {
        probe.ray.origin.set(bed.x+side*across, bed.y+head*along, bed.z+.45);
        assert.ok(probe.intersectObjects(belts).length, 'belt at ' + probe.ray.origin.toArray());
      }
    }
  }
});

function deckPlan(group,z) {
  const solids = group.children.filter(m => m.position.z>=z && m.position.z<z+4)
    .map(m => new Box3().setFromObject(m,true));
  function clear(x,y,width,depth) {
    // At least 2.3 m overhead, ignoring low thresholds as in Walk.
    const lane = new Box3(new Vector3(x-width/2,y-depth/2,z+.2),
      new Vector3(x+width/2,y+depth/2,z+2.3));
    assert.ok(!solids.some(box => lane.intersectsBox(box)), 'blocked at ' + [x,y,z]);
  }
  function fitted(x,y,h) {
    const p = new Vector3(x,y,z+h);
    assert.ok(solids.some(box => box.containsPoint(p)), 'empty recess at ' + p.toArray());
  }
  return {clear,fitted};
}

test('the pantry and reading desks flank a direct crossing to both lifts and every cabin passage', () => {
  for (const z of [...layout.crewDecks,...layout.watchDecks]) {
    const {clear,fitted} = deckPlan(rooms,z);
    clear(0,0,3.6,28.4); // includes the D17 approach to Chariot 01
    clear(0,0,39.32,3.34);
    for (const face of [-1,1]) clear(0,face*8.1,34.8,2.1);
    for (const side of [-1,1]) {
      fitted(side*2.34,3.74,1.435); // ration tray
      fitted(side*2.09,-3.315,.51); // belted stool
      clear(side*17.38,0,1.9,18.38);
      for (const face of [-1,1]) {
        for (const x of [5.25,9.65,14.05]) {
          clear(side*(x-.38),face*8.1,1.2,6.2);
          // A bare corridor would also pass the clearance checks. At
          // knee height both banks now end just outside the through lane.
          for (const s of [-1,1]) fitted(side*(x+1.55),face*(8.1+s*1.15),.5);
        }
      }
    }
  }
});

test('each squad has two rescue packs off the crossing between lifts and cabins', () => {
  const group = new Group();
  marines(group);
  group.updateMatrixWorld();
  for (const z of layout.troopDecks) {
    const {clear,fitted} = deckPlan(group,z);
    clear(0,0,3.6,19.4);
    clear(0,0,39.32,3.6);
    for (const side of [-1,1]) for (const face of [-1,1]) {
      // D13 has one squad room, the armor shop and two prep lanes.
      if (z===layout.troopDecks[0] && (side>0 || face<0)) continue;
      for (const h of [.783,1.949]) fitted(side*2.45,face*2.57,h);
      clear(side*7.5,face*3.95,15,1.4);
      clear(side*9.105,face*5.96,1.4,5.36);
    }
  }
});

test('the Chariot 02 passage has grab rails on both walls outside the stair rails', () => {
  const room = new Group();
  marinePrep(room);
  room.updateMatrixWorld();
  const z = layout.troopDecks[0];
  const probe = new Raycaster(new Vector3(),new Vector3(),0,2.15);
  for (const side of [-1,1]) {
    probe.ray.direction.set(side,0,0);
    for (const y of [-10.37,-11.47,-12.57]) {
      for (const height of [1.183,2.913]) {
        probe.ray.origin.set(0,y,z+height);
        const [rail] = probe.intersectObjects(room.children);
        assert.ok(rail?.distance>1.68 && rail.distance<1.90,'rail missing or obstructing stair');
      }
    }
  }
});
