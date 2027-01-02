import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { carrierDecks } from './deckTour.mjs';
import { avionicsPanels, operations } from './operations.mjs';

// Work in the Walk camera's D01 coordinates before batching by finish.
const deck = carrierDecks[0];
const rooms = new Group();
operations(rooms);
rooms.position.z = -deck.z;
rooms.updateMatrixWorld(true);
const parts = rooms.children.filter(p => new Box3().setFromObject(p, true).max.z > 0);
const boxes = parts.map(p => new Box3().setFromObject(p, true));

test('D01 keeps both signal paths separate from the central aisle and each other', () => {
  for (const { min, max } of boxes) {
    assert.ok(min.z >= -.0001 && max.z <= deck.height - .24 + .0001);
    assert.ok(min.x >= 2 || max.x <= -2, 'equipment crossing the centreline');
  }
  for (const side of [-1, 1]) {
    // Every fitting on this side must touch the equipment or its supports.
    const remaining = new Set(boxes.filter(b => side * b.min.x > 0));
    const attached = [remaining.values().next().value];
    for (const item of attached) {
      for (const next of remaining) if (item.intersectsBox(next)) {
        remaining.delete(next);
        if (item !== next) attached.push(next);
      }
    }
    assert.equal(remaining.size, 0, 'detached fittings');
    // Follow each cable tray above the cross aisle, between the two banks.
    for (const y of [-4, 0, 4]) {
      const ray = new Raycaster(new Vector3(side * avionicsPanels.receiver.x, y, 0), new Vector3(0, 0, 1));
      const [tray] = ray.intersectObjects(parts);
      assert.ok(tray?.distance > 2.4 && tray.distance < 5, 'missing overhead run at ' + y);
    }
  }
});

test('D01 has continuous cross aisles and rear service access on both sides', () => {
  for (const y of [-7.8, 0, 7.8]) {
    const aisle = new Box3(new Vector3(-19, y - .8, .1), new Vector3(19, y + .8, 2.25));
    assert.ok(!boxes.some(b => b.intersectsBox(aisle)), 'blocked aisle at ' + y);
  }
});

test('each D01 sign and diagnostic display has a clear view and solid backing to its corners', () => {
  for (const side of [-1, 1]) {
    for (const [name, { x, y, z, w, h }] of Object.entries(avionicsPanels)) {
      const eye = name === 'receiver' ? new Vector3(side * 2.7, 0, 1.65)
        : new Vector3(side * x, name === 'tracking' ? -2 : 2.6, 1.65);
      for (const dx of [-w/2, 0, w/2]) for (const dz of [-h/2, 0, h/2]) {
        const point = new Vector3(side * x + dx, y, z + dz);
        const direction = point.clone().sub(eye);
        const sight = new Raycaster(eye, direction.clone().normalize(), 0, direction.length());
        assert.equal(sight.intersectObjects(parts).length, 0, name + ' obstructed');
        const back = new Raycaster(point, new Vector3(0, Math.sign(y), 0));
        const [mount] = back.intersectObjects(parts);
        assert.ok(mount?.distance > .001 && mount.distance < .01, name + ' off panel');
      }
    }
  }
});
