import test from 'node:test';
import assert from 'node:assert/strict';
import { Magazine, chargeSeconds, firingSeconds, cycleSeconds, exitSeconds } from './cycle.mjs';

test('charge holds the chambered round and locks the trigger until reloaded', () => {
  const gun = new Magazine();
  assert.equal(gun.capacity, 12);
  assert.equal(gun.loaded, true);
  assert.equal(gun.fire(), true);
  assert.equal(gun.flash, 0);
  assert.equal(gun.recoil, 0);

  for (const [phase, duration] of [
    ['charging', 2], ['firing', .05], ['cooling', 1], ['feeding', 1.5], ['chambering', .75],
  ]) {
    assert.equal(gun.phase, phase);
    assert.equal(gun.progress, 0);
    assert.equal(gun.loaded, false);
    assert.equal(gun.chambered, phase === 'charging');
    if (phase === 'firing') assert.equal(gun.flash, 1);
    if (phase === 'cooling') assert.equal(gun.recoil, 1.5);
    gun.step(duration / 2);
    assert.equal(gun.fire(), false);
    assert.equal(gun.progress, .5);
    assert.equal(gun.fired, phase === 'charging' ? 0 : 1);
    assert.equal(gun.remaining, phase === 'charging' ? 12 : 11);
    if (phase === 'firing') assert.ok(gun.flash > 0 && gun.flash < 1);
    else assert.equal(gun.flash, 0);
    if (phase === 'firing' || phase === 'cooling') assert.ok(gun.recoil > 0 && gun.recoil < 1.5);
    else assert.equal(gun.recoil, 0);
    gun.step(duration / 2);
  }

  assert.equal(gun.phase, 'ready');
  assert.equal(gun.progress, 1);
  assert.equal(gun.loaded, true);
  assert.equal(gun.remaining, 11);
  assert.equal(gun.fire(), true);
});

test('a large step and individual frames agree through phase boundaries', () => {
  const frames = new Magazine();
  frames.fire();
  for (let i = 1; i <= cycleSeconds * 60; i++) {
    frames.step(1 / 60);
    const single = new Magazine();
    single.fire();
    single.step(i / 60);
    assert.equal(frames.phase, single.phase);
    for (const key of ['progress', 'flash', 'recoil']) {
      assert.ok(Math.abs(frames[key] - single[key]) < 1e-9, key);
    }
  }
  assert.equal(frames.loaded, true);
});

test('the last pulse cools down without feeding and stays empty until reset', () => {
  const gun = new Magazine();
  const total = gun.reserve + gun.remaining;
  for (let i = 1; i <= total; i++) {
    assert.equal(gun.fire(), true);
    gun.step(chargeSeconds);
    assert.equal(gun.remaining + gun.reserve, total - i);
    if (i < total) gun.step(10);
  }
  assert.equal(gun.phase, 'firing');
  gun.step(firingSeconds);
  assert.equal(gun.phase, 'cooling');
  gun.step(1);
  assert.equal(gun.phase, 'empty');
  gun.step(10);
  assert.equal(gun.loaded, false);
  assert.equal(gun.fire(), false);
  assert.equal(gun.remaining, 0);
  assert.equal(gun.fired, total);
  assert.equal(gun.recoil, 0);
  gun.reset();
  assert.equal(gun.remaining, 12);
  assert.equal(gun.fire(), true);
});

test('reset cancels a pulse and restores the full magazine without affecting the other side', () => {
  const port = new Magazine(), starboard = new Magazine();
  port.fire();
  starboard.fire();
  port.step(.1);
  port.reset();
  assert.equal(port.loaded, true);
  assert.equal(port.fired, 0);
  assert.equal(port.flash, 0);
  assert.equal(port.recoil, 0);
  assert.equal(port.fire(), true);
  assert.equal(port.progress, 0);
  assert.equal(starboard.phase, 'charging');
  assert.equal(starboard.remaining, 12);
  starboard.step(chargeSeconds);
  assert.equal(starboard.flash, 1);
  assert.equal(starboard.remaining, 11);
});

test('empty turret exchanges exactly one cassette before feeding the first new round', () => {
  const gun = new Magazine();
  for (let i = 0; i < 12; i++) {
    assert.ok(gun.fire());
    gun.step(i === 11 ? exitSeconds + 1 : cycleSeconds);
  }
  assert.equal(gun.phase, 'replenishing');
  gun.step(2);
  assert.equal(gun.progress, .5);
  assert.equal(gun.fire(), false);
  assert.equal(gun.remaining, 0);
  assert.equal(gun.reserve, 960);
  gun.step(2);
  assert.equal(gun.phase, 'feeding');
  assert.equal(gun.remaining, 12);
  assert.equal(gun.reserve, 948);
  assert.equal(gun.fire(), false);
  gun.step(2.25);
  assert.ok(gun.fire());
  gun.step(chargeSeconds);
  assert.equal(gun.fired, 13);
});
