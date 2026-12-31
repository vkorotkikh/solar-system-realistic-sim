import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { quarters } from './habitation.mjs';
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

test('seats and lockers frame a 2.1 m through passage with access to every cabin and lift', () => {
  for (const z of [...layout.crewDecks,...layout.watchDecks]) {
    const solids = rooms.children.filter(m => m.position.z>=z && m.position.z<z+4)
      .map(m => new Box3().setFromObject(m,true));
    function clear(x,y,width,depth) {
      // At least 2.3 m overhead, ignoring low thresholds as in Walk.
      const lane = new Box3(new Vector3(x-width/2,y-depth/2,z+.2),
        new Vector3(x+width/2,y+depth/2,z+2.3));
      assert.ok(!solids.some(box => lane.intersectsBox(box)), 'blocked at ' + [x,y,z]);
    }
    clear(0,0,3.6,28.4); // D17 Chariot stairs and central lift
    clear(0,0,39.32,3.2); // transverse freight lane
    for (const side of [-1,1]) {
      clear(side*2.53,0,1,7.86);
      clear(side*17.38,0,1.9,18.38);
      for (const face of [-1,1]) {
        clear(side*1.265,face*3.43,3.53,1);
        clear(side*9.65,face*8.1,15.5,2.1);
        for (const x of [5.25,9.65,14.05]) {
          clear(side*(x-.38),face*8.1,1.2,6.2);
          // A bare corridor would also pass the clearance checks. At
          // knee height both banks now end just outside the through lane.
          for (const s of [-1,1]) {
            const p = new Vector3(side*(x+1.55),face*(8.1+s*1.15),z+.5);
            assert.ok(solids.some(box => box.containsPoint(p)), 'empty recess at ' + p.toArray());
          }
        }
      }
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
