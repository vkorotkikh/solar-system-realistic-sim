import assert from 'node:assert/strict';
import test from 'node:test';
import { readOfflineShip } from './offlineShip.mjs';

test('the offline range and parts inspector carry the same ship as the exterior viewer', () => {
  const exterior = readOfflineShip();
  assert.ok(exterior.parts.length > 0);
  assert.deepEqual(readOfflineShip('range.html'), exterior);
  // Python preserves negative zero in mesh coordinates, while JS serializes it as 0.
  const inspector = readOfflineShip('views/shipyard.html');
  assert.deepEqual(JSON.parse(JSON.stringify(inspector)), exterior);
});
