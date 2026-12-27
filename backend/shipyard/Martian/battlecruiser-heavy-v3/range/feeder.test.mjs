import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { fitFeed, makePracticeRound } from './feeder.mjs';

const size = part => new T.Box3().setFromObject(part, true).getSize(new T.Vector3());

test('the fitted jacket exposes the dart from outboard and covers the inboard face', () => {
  const {root, core} = makePracticeRound();
  assert.ok(size(root).distanceTo(new T.Vector3(.56, .56, 6.73)) < .001);
  assert.ok(Math.abs(size(core).x - .4064) < .001);
  const face = side => new T.Raycaster(new T.Vector3(2 * side, 0, 0), new T.Vector3(-side, 0, 0))
    .intersectObject(root)[0].object;
  assert.equal(face(1), core);
  assert.equal(face(-1).name, 'Fitted jacket');
});

test('the empty cassette withdraws inboard, then a full one seats before feeding', () => {
  for (const side of [-1, 1]) {
    const carriage = new T.Group();
    const update = fitFeed(carriage, side);
    const rack = carriage.getObjectByName('Rack cassette');
    const inlet = carriage.getObjectByName('Reserve inlet');
    const cells = carriage.getObjectsByProperty('name', 'Pulse cartridge');
    const positions = () => cells.map(cell => cell.getWorldPosition(new T.Vector3()));
    const replenish = progress => update({phase:'replenishing', progress, remaining:0, loaded:false}, true);
    // The inboard wall hides the reserve even after its meshes become active.
    function exposed() {
      carriage.updateMatrixWorld();
      return positions().filter((point, i) => {
        const ray = new T.Raycaster(point.setX(6 * side), new T.Vector3(-side, 0, 0));
        return ray.intersectObject(carriage)[0]?.object.parent === cells[i];
      }).length;
    }
    replenish(0);
    const seated = rack.getWorldPosition(new T.Vector3());
    assert.equal(cells.length, 12);
    assert.ok(cells.every(cell => !cell.visible));
    replenish(.33);
    assert.ok(side * rack.getWorldPosition(new T.Vector3()).x < side * inlet.getWorldPosition(new T.Vector3()).x);
    replenish(.44);
    assert.equal(exposed(), 0);
    replenish(.7);
    assert.ok(cells.every(cell => cell.visible));
    const partial = exposed();
    assert.ok(partial > 0 && partial < cells.length);
    assert.ok(side * rack.getWorldPosition(new T.Vector3()).x < side * seated.x);
    const arriving = positions();
    replenish(1);
    assert.ok(rack.getWorldPosition(new T.Vector3()).equals(seated));
    const full = positions();
    assert.equal(exposed(), cells.length);
    assert.equal(new Set(full.map(v => v.y)).size, 12);
    for (const [i, point] of full.entries()) {
      assert.ok(point.distanceTo(arriving[i]) > .1);
      assert.ok(point.distanceTo(seated) < 6);
      assert.ok(full.every(other => point === other || point.distanceTo(other) > .56));
    }
    update({phase:'feeding', progress:0, remaining:12, loaded:false}, true);
    assert.deepEqual(positions(), full);
    replenish(.7);
    assert.deepEqual(positions(), arriving);
  }
});
