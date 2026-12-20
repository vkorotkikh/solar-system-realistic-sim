import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { chargeSeconds, firingSeconds, exitSeconds } from './cycle.mjs';
import { Exercise } from './exercise.mjs';
import { shotDisplay } from './rounds.mjs';

const spec = JSON.parse(readFileSync(new URL('../flight.json', import.meta.url), 'utf8'));

test('a fitted jacket travels with each dart until contact across selection, pause and reset', () => {
  const scene = new T.Scene(), visuals = shotDisplay(scene);
  const sim = new Exercise(spec, [1, -1].map(side => ({
    pivot: new T.Vector3(55.125 * side, 0, 374.5), length: 75.70987,
  })));
  const step = dt => {
    sim.step(dt);
    visuals.sync(sim);
  };
  assert.ok(sim.fire());
  sim.selected = 1;
  assert.ok(sim.fire());
  step(chargeSeconds);
  assert.equal(scene.children.length, 0);
  step(firingSeconds);
  assert.equal(scene.children.length, 2);
  const poses = scene.children.map(root => root.quaternion.clone());
  sim.target = 2;
  step(.24);
  for (const [i, root] of scene.children.entries()) {
    assert.ok(root.position.equals(sim.projectiles[i].position));
    assert.ok(root.quaternion.equals(poses[i]));
    assert.equal(root.scale.x, i ? -1 : 1);
    const dart = root.getObjectByName('Practice dart');
    const jacket = root.getObjectByName('Fitted jacket');
    assert.ok(dart.visible && jacket.visible && root.visible);
    assert.ok(dart.position.equals(jacket.position));
  }
  sim.paused = true;
  const held = scene.children[0].position.clone();
  step(1);
  assert.ok(scene.children[0].position.equals(held));
  sim.paused = false;
  step(2.5);
  assert.equal(sim.hits, 2);
  assert.equal(sim.shots, 2);
  assert.ok(scene.children.every(root => !root.visible));
  sim.reset();
  assert.ok(sim.fire());
  step(exitSeconds);
  assert.equal(scene.children.length, 2);
  assert.equal(scene.children.filter(root => root.visible).length, 1);
  sim.reset();
  visuals.sync(sim);
  assert.ok(scene.children.every(root => !root.visible));
});
