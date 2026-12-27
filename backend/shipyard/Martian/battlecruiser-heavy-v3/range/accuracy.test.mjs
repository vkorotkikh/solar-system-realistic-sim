import assert from 'node:assert/strict';
import test from 'node:test';
import { accuracy, effectiveRange, railLimits, scatter } from './accuracy.mjs';

const drone = {radius:11, uncertainty:.64};
const { speed, lifetime, minChance, maxM } = railLimits;

test('the effective distance ends where the next metre falls below the automatic threshold', () => {
  assert.equal(speed * lifetime, maxM);
  assert.ok(maxM < railLimits.trackingM);
  for (const uncertainty of [.16, .32, .64]) {
    const target = {...drone, uncertainty};
    const limit = effectiveRange(target);
    assert.ok(accuracy(limit / speed, target).chance >= minChance);
    assert.ok(accuracy((limit + 1) / speed, target).chance < minChance);
  }
  assert.equal(effectiveRange({...drone, radius:100}), maxM);
  assert.equal(effectiveRange({...drone, radius:100}, 60_000), railLimits.trackingM);
  for (const invalid of [0, -5, NaN, Infinity]) assert.equal(effectiveRange(drone, invalid), 0);
});

test('only residual motion includes the launch delay, and scatter uses the chosen flight speed', () => {
  for (const speedMps of [5000, 12000, 25000]) {
    const flight = 40_000 / speedMps;
    const {sigma} = accuracy(flight, drone, speedMps);
    const expected = Math.hypot(.35, .8, .32 * (flight + 2.05) ** 2);
    assert.ok(Math.abs(sigma - expected) < 1e-10);
  }
});

test('longer flights increase the dispersion radius and reduce confidence for the same track', () => {
  const near = accuracy(2, drone), far = accuracy(4, drone);
  assert.ok(far.spreadM > near.spreadM && far.chance < near.chance);
  assert.ok(accuracy(4, {...drone, uncertainty:.32}).chance > far.chance);
  const median = accuracy(4, {...drone, radius:far.spreadM});
  assert.ok(Math.abs(median.chance - .5) < 1e-9);
});

test('the rendered scatter pattern follows the stated chance over a sequence of shots', () => {
  const {sigma, chance, spreadM} = accuracy(3.8, drone);
  let hits = 0, inner = 0;
  const shots = 1023;
  for (let n = 0; n < shots; ++n) {
    const miss = scatter(sigma, n, 1).length();
    if (miss <= drone.radius) ++hits;
    if (miss <= spreadM) ++inner;
  }
  assert.ok(Math.abs(hits / shots - chance) <= 1 / shots);
  assert.ok(Math.abs(inner / shots - .5) <= 1 / shots);
});
