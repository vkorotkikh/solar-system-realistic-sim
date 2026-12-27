import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { pdcBurst } from '../pdcBurst.mjs';

const spec = { barrels: 6, pitchRadiusM: .119, muzzleM: 2.04, ventZM: -.83 };

function setup() {
  const head = new T.Group(), rotor = new T.Group();
  head.add(rotor);
  const pose = pdcBurst(head, rotor, spec);
  const [muzzle, exhaust] = head.children.filter(m => m.isPointLight);
  const glow = head.children.find(m => m.isMesh);
  return { pose, rotor, muzzle, exhaust, glow };
}

test('both ports pulse together and stay fixed as successive barrels rotate past', () => {
  const { pose, rotor, muzzle, exhaust, glow } = setup();
  const dark = () => {
    assert.equal(muzzle.intensity + exhaust.intensity, 0);
    assert.equal(glow.visible, false);
  };
  dark();
  assert.equal(pose(.1), true);
  assert.ok(rotor.rotation.z > 0);
  dark();
  for (const t of [.225, .3, .75, 1.05, 1.575]) {
    pose(t);
    const turns = rotor.rotation.z * spec.barrels / (2 * Math.PI);
    assert.ok(Math.abs(turns - Math.round(turns)) < 1e-9);
    pose(t + .015);
    assert.ok(muzzle.intensity > exhaust.intensity && exhaust.intensity > 0);
    assert.equal(muzzle.position.x, spec.pitchRadiusM);
    assert.ok(muzzle.position.z > spec.muzzleM && exhaust.position.z < 0);
    assert.ok(glow.visible);
    if (t === .75) {
      pose(1);  // Pause between salvos.
      dark();
    }
  }
  assert.equal(pose(2.1), false);
  assert.ok(Math.abs(rotor.quaternion.w - 1) < 1e-9);
  dark();
  pose(.39);
  pose(0);
  assert.equal(rotor.rotation.z, 0);
  dark();
});

test('a close-up can be sampled at any frame without resampling or accumulating sparks', () => {
  const { pose, glow } = setup();
  const { centre, tint } = glow.geometry.attributes;
  const sample = () => {
    pose(.54);
    const end = 4 * glow.geometry.instanceCount;
    return [centre.array.slice(0, end), tint.array.slice(0, end)];
  };
  const snapshot = sample();
  const positions = snapshot[0].filter((_, i) => i % 4 === 2);
  assert.ok(Math.max(...positions) > spec.muzzleM + .8); // White tracer.
  assert.ok(Math.min(...positions) < spec.ventZM);
  for (let ms = 0; ms < 2100; ms += 4) {
    pose(ms / 1000);
    assert.ok(glow.geometry.instanceCount <= centre.count);
  }
  assert.deepEqual(sample(), snapshot);
});
