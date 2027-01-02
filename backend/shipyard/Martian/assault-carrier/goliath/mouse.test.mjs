import test from 'node:test';
import assert from 'node:assert/strict';
import { createMouseSettings, maxSensitivity, minSensitivity } from './mouse.mjs';

test('mouse uses the same linear angular scale at any sensitivity and starts at half the legacy gain', () => {
  const settings = createMouseSettings();
  assert.ok(Math.abs(settings.gain - .0015) < .000002);
  settings.setSensitivity(1);
  assert.ok(Math.abs(settings.gain * 1000 * 180 / Math.PI - 22) < 1e-8);
  settings.setSensitivity(2);
  assert.ok(Math.abs(settings.gain * 1000 * 180 / Math.PI - 44) < 1e-8);
  settings.setSensitivity(NaN);
  assert.equal(settings.sensitivity, 2);
  settings.setSensitivity(10);
  assert.equal(settings.sensitivity, maxSensitivity);
  settings.setSensitivity(-1);
  assert.equal(settings.sensitivity, minSensitivity);
});
