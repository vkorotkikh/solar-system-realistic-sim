import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addInterior } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { angle, chine, keel, podSlot } from './section.mjs';

const ship = new Group();
addInterior(ship);
ship.updateMatrixWorld(true);
const gallery = ship.getObjectByName('Flank service galleries');
const bounds = gallery.children.map(part => new Box3().setFromObject(part, true));
const pods = layout.podStations.map(z => z*hullScale - layout.deckOffsetM);

test('the galleries clear the pod locks, framing, pressure vessel and beveled armor', () => {
  for (const name of ['Hull framing and service lines', 'Boarding locks']) {
    const section = ship.getObjectByName(name);
    for (const part of section.children) {
      const box = new Box3().setFromObject(part, true).expandByScalar(.05);
      assert.ok(!bounds.some(b => b.intersectsBox(box)), name + ' at ' + part.position.toArray());
    }
  }
  // Check the sloped shields at their actual corners. Reserve the full
  // depth of the recessed pod bank, even between the sockets.
  const lower = Math.atan2(keel.x-chine.x, chine.y-keel.y);
  const p = new Vector3();
  for (const part of gallery.children) {
    const vertices = part.geometry.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      p.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
      assert.ok(Math.abs(p.x) > 20.5 && p.y > -13.5 && p.z > 86 && p.z < 172);
      const dx = Math.abs(p.x)/hullScale - chine.x, dy = p.y/hullScale - chine.y;
      assert.ok(dx*Math.cos(lower) + dy*Math.sin(lower) < -.9);
      assert.ok(dx*Math.cos(angle) + dy*Math.sin(angle) < -podSlot.depth-.18);
    }
  }
});

test('both flanks retain through access and spaced protection beside every pod', () => {
  for (const side of [-1, 1]) {
    const aisle = new Box3().setFromCenterAndSize(new Vector3(side*23.1, .5, 129), new Vector3(1.6, 1.9, 86));
    assert.ok(!bounds.some(box => box.intersectsBox(aisle)));
    for (const z of pods) {
      const across = y => new Raycaster(new Vector3(side*38, y, z), new Vector3(-side, 0, 0), 0, 18)
        .intersectObject(gallery);
      assert.deepEqual(across(-5), []);
      for (const y of [-9, 10]) {
        const [outer, ...hits] = across(y);
        const inner = hits.find(hit => hit.object !== outer.object);
        const spacing = inner.distance - outer.distance;
        assert.ok(spacing > .4 && spacing < 1.2, 'spaced liners at ' + [side,y,z]);
      }
    }
    for (let i = 1; i < pods.length; i++) {
      const z = (pods[i-1] + pods[i])/2;
      const ray = new Raycaster(new Vector3(side*23, -5, z-2), new Vector3(0,0,1), 0, 4);
      assert.ok(ray.intersectObject(gallery).length, 'partition between pods at ' + z);
    }
  }
});

test('service details stay within the cutaway budget', () => {
  const assembly = gallery.clone();
  batch(assembly);
  const triangles = assembly.children.reduce((n, part) => n + part.geometry.attributes.position.count/3, 0);
  assert.ok(assembly.children.length <= 10);
  assert.ok(triangles < 16000, triangles + ' triangles');
});
