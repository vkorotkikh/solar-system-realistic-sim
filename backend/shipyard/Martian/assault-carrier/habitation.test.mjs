import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { quarters } from './habitation.mjs';
import { marinePrep } from './marinePrep.mjs';
import layout from './layout.json' with { type: 'json' };

test('every twin and triple cabin has a four-point restraint on each mattress', () => {
  const rooms = new Group();
  quarters(rooms);
  rooms.updateMatrixWorld();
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
