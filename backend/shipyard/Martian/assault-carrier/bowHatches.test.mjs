import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { addBow } from './bow.mjs';

const bow = new Group();
addBow(bow);
bow.updateMatrixWorld(true);
const bank = bow.getObjectByName('Recessed bow launchers');

test('the recessed bulkhead stops at the tube mouths and seals the gaps between housings', () => {
  const bounds = new Box3().setFromObject(bank, true);
  assert.ok(Math.abs(bounds.min.z - 180.8) < 1e-5);
  for (const x of [-3.25, 3.25]) {
    const [seat] = new Raycaster(new Vector3(x, 8.9, 179), new Vector3(0, 0, 1)).intersectObject(bank);
    assert.ok(Math.abs(seat.point.z - 180.8) < 1e-5);
  }
});

test('five four-leaf covers and five singles are visible on their original bow axes', () => {
  function face(x, y, finish) {
    const [hit] = new Raycaster(new Vector3(x, y, 200), new Vector3(0, 0, -1)).intersectObject(bow);
    assert.equal(hit?.object.material.name, finish, 'bow at ' + [x, y]);
    return hit;
  }
  const leaves = new Set();
  for (let i = -2; i <= 2; i++) {
    const x = i * 6.5, y = 8.9;
    face(i * 5.26, 13.48, 'edge');
    for (const sx of [-1, 1]) {
      face(x + sx, y, 'black');
      face(x, y + sx, 'black');
      for (const sy of [-1, 1]) {
        const latch = face(x + sx, y + sy, 'oxide');
        const recess = face(x + sx * 1.52, y + sy, 'black');
        const leaf = face(x + sx * 1.76, y + sy, 'edge');
        assert.ok(recess.point.z < latch.point.z && recess.point.z < leaf.point.z);
        leaves.add(leaf.object);
      }
    }
  }
  assert.equal(leaves.size, 20);
});
