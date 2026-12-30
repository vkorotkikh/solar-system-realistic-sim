import { expect, it } from 'vitest';
import { ships } from './shipCatalog';
import { inspectionNozzles } from './inspectionNozzles';
import { benchReadings } from './thrustBench';

it('uses the staggered engine rings and upright Drover triangle from the shipyard meshes', () => {
  const { starship, drover } = inspectionNozzles;
  expect(starship).toHaveLength(6);
  expect(starship[0]).toEqual([.95, 0]);
  expect(starship[3][0]).toBeCloseTo(1.6);
  expect(starship[3][1]).toBeCloseTo(Math.sqrt(3) * 1.6);
  expect(drover).toHaveLength(3);
  expect(drover[0][0]).toBeCloseTo(0);
  expect(drover[0][1]).toBeCloseTo(1.5);
});

it.each(ships)('redistributes a fixed main burn on $name only when there is steering authority', ship => {
  const neutral = benchReadings(ship, .5, 'Hold');
  const up = benchReadings(ship, .5, 'Pitch up');
  const right = benchReadings(ship, .5, 'Yaw right');
  const full = benchReadings(ship, 1, 'Pitch up');
  const dry = benchReadings(ship, 0, 'Pitch up');
  expect(neutral.length).toBe(ship.flight?.nozzles.length ?? (ship.id === 'drover' ? 3 : 6));
  for (const bank of [neutral, up, right]) {
    expect(bank.reduce((sum, nozzle) => sum + nozzle.load, 0)).toBeCloseTo(.5 * bank.length);
    expect(bank.every(n => n.load >= 0 && n.load <= 1)).toBe(true);
  }
  expect(neutral.every(n => Math.abs(n.load - .5) < 1e-6)).toBe(true);
  expect(full.every(n => n.load === 1)).toBe(true);
  expect(dry.every(n => n.load === 0)).toBe(true);
  if (neutral.length === 1) {
    expect(up).toEqual(neutral);
    expect(right).toEqual(neutral);
  } else {
    expect(up.reduce((sum, n) => sum + n.y * n.load, 0)).toBeLessThan(0);
    expect(right.reduce((sum, n) => sum + n.x * n.load, 0)).toBeGreaterThan(0);
  }
});
