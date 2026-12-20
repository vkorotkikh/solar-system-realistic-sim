import assert from 'node:assert/strict';
import test from 'node:test';
import { projections } from './projections.mjs';

test('2126 scenarios compare kinetic energy and free flight after exit for the same 2400 kg round', () => {
  const echo = Object.freeze({radius: 11, uncertainty: .16});
  assert.deepEqual(projections(echo), [
    {speedKmS: 5, energyGJ: 30, flight100s: 20, effectiveKm: 33.355},
    {speedKmS: 12, energyGJ: 172.8, flight100s: 100 / 12, effectiveKm: 78.591},
    {speedKmS: 25, energyGJ: 750, flight100s: 4, effectiveKm: 152.395},
  ]);
});

test('the selected drone changes each estimate and each speed has its own ten-second limit', () => {
  const ranges = drone => projections(drone).map(row => row.effectiveKm);
  assert.deepEqual(ranges({radius: 11, uncertainty: .32}), [20.64, 49.139, 99.153]);
  assert.deepEqual(ranges({radius: 11, uncertainty: .64}), [11.61, 27.775, 57.125]);
  assert.deepEqual(ranges({radius: 100, uncertainty: 0}), [50, 120, 250]);
});

test('sensitivity slider changes only the illustrative dispersion, leaving the exercise intact', () => {
  const echo = {radius:11, uncertainty:.16};
  const nominal = projections(echo);
  for (const [i, row] of projections(echo, 100).entries()) {
    assert.equal(row.flight100s, nominal[i].flight100s);
    assert.equal(row.energyGJ, nominal[i].energyGJ);
    assert.ok(row.effectiveKm < nominal[i].effectiveKm);
  }
  assert.deepEqual(projections(echo), nominal);
});
