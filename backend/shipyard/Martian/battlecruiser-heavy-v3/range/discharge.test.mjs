import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { Magazine, chargeSeconds, firingSeconds } from './cycle.mjs';
import { railDischarge } from './discharge.mjs';

const length = 75.71;
const both = [-1, 1];

function setup(side) {
  const carriage = new T.Group(), mag = new Magazine();
  const draw = railDischarge({ carriage, pivot: new T.Vector3(side, 0, 0), length });
  const wires = carriage.children.find(m => m.isLineSegments);
  const lights = carriage.children.filter(m => m.isPointLight);
  const sprites = carriage.children.filter(m => m.isMesh);
  const dark = () => {
    assert.ok(lights.every(m => m.intensity === 0));
    assert.ok(carriage.children.every(m => m.isLight || !m.visible));
  };
  return { mag, draw, wires, lights, sprites, dark };
}

test('each battery sweeps both faces together while the round stays seated', () => {
  for (const side of both) {
    const { mag, draw, wires, lights, sprites, dark } = setup(side);
    draw(mag, false);
    dark();
    mag.fire();
    let previousLight = 0, previousZ = 0;
    for (let frame = 1; frame <= 90; ++frame) {
      mag.step(chargeSeconds / 100);
      draw(mag, false);
      assert.equal(mag.phase, 'charging');
      assert.ok(mag.chambered);
      assert.equal(mag.recoil, 0);
      const [left, right] = lights;
      assert.ok(left.position.x * right.position.x < 0);
      assert.equal(left.position.z, right.position.z);
      assert.equal(left.intensity, right.intensity);
      assert.ok(left.intensity > previousLight);
      assert.ok(left.position.z > previousZ);
      previousLight = left.intensity;
      previousZ = left.position.z;

      const { position, color } = wires.geometry.attributes;
      const { count } = wires.geometry.drawRange;
      assert.ok(wires.visible && count > 0 && count <= position.count);
      const lit = new Set();
      for (let i = 0; i < count; i += 2) {
        const x = position.getX(i);
        // No segment may join the two banks through the bore.
        assert.ok(x * position.getX(i+1) > 0);
        assert.ok(position.getZ(i) <= previousZ + 1e-5);
        if (color.getW(i) > 0) lit.add(Math.sign(x));
      }
      if (frame >= 10) assert.deepEqual(lit, new Set(both));
      for (const { geometry } of sprites) {
        const { centre, tint } = geometry.attributes;
        assert.ok(geometry.instanceCount <= centre.count);
        const faces = new Set();
        for (let i = 0; i < geometry.instanceCount; i++) {
          if (tint.getW(i) > 0) faces.add(Math.sign(centre.getX(i)));
        }
        assert.deepEqual(faces, new Set(both));
      }
    }
    assert.ok(previousZ > length - 1);
    const frozen = wires.geometry.attributes.position.array.slice();
    draw(mag, true); // The section removes the rib covers.
    dark();
    draw(mag, false);
    assert.deepEqual(wires.geometry.attributes.position.array, frozen);
    mag.step(chargeSeconds * .1);
    draw(mag, false);
    assert.equal(mag.phase, 'firing');
    dark();
    mag.step(firingSeconds / 2);
    draw(mag, false);
    assert.ok(mag.recoil > 0);
    dark();
    mag.step(firingSeconds / 2);
    assert.equal(mag.phase, 'cooling');
    draw(mag, false);
    dark();
    mag.step(4);
    mag.fire();
    mag.step(.18);
    draw(mag, false);
    assert.ok(wires.visible);
    mag.reset();
    draw(mag, false);
    dark();
  }
});

test('final filaments lift off both lips and fade before the launch stroke', () => {
  for (const side of both) {
    const { mag, draw, wires, lights, sprites, dark } = setup(side);
    const { position, color } = wires.geometry.attributes;
    mag.fire();
    mag.step(chargeSeconds * .94);
    assert.ok(mag.chambered);
    draw(mag, false);
    const { count } = wires.geometry.drawRange;
    assert.ok(count <= position.count);
    const channel = new Set(), beyond = new Set();
    for (let i = 0; i < count; i++) {
      if (color.getW(i) <= .01) continue;
      const face = Math.sign(position.getX(i));
      if (position.getZ(i) > length) beyond.add(face);
      if (position.getZ(i) < length - 5) channel.add(face);
    }
    assert.deepEqual(channel, new Set(both));
    assert.deepEqual(beyond, new Set(both));
    for (const { geometry } of sprites) {
      assert.ok(geometry.instanceCount <= geometry.attributes.centre.count);
    }
    const bright = lights[0].intensity;
    mag.step(chargeSeconds * .05);
    draw(mag, false);
    assert.ok(mag.chambered && lights.every(l => l.intensity < bright * .1));
    mag.step(chargeSeconds * .01);
    draw(mag, false);
    assert.equal(mag.phase, 'firing');
    dark();
  }
});
