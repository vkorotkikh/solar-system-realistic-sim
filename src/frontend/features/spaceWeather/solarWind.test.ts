import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { decodeStormWind, stormHistory, windPressure } from './solarWind';

const file = JSON.parse(readFileSync(new URL('../../../../public/data/solar-wind-2024-05.json', import.meta.url), 'utf8'));

it('replays the measured wind of May 2024', () => {
  const storm = decodeStormWind(file);
  expect(storm.at(Date.UTC(2024, 4, 9))).toBeUndefined();
  expect(storm.at(Date.UTC(2024, 4, 13))).toBeUndefined();
  const before = storm.at(Date.UTC(2024, 4, 10, 12))!, during = storm.at(Date.UTC(2024, 4, 11, 2, 30))!;
  expect(before.drivers.pressure).toBeLessThan(2);
  expect(during.drivers.pressure).toBeGreaterThan(20);
  expect(during.step - before.step).toBe(14.5 * 12);
  const deepest = Math.min(...file.by.map((_: number, i: number) => storm.at(Date.parse(file.start) + i * 300_000)!.drivers.dst));
  // Kyoto's hourly Dst reached -406 nT. The model's strength was set to match that, and its timing was not.
  expect(deepest).toBeGreaterThan(-450);
  expect(deepest).toBeLessThan(-380);
});

it('feeds each current until loss balances gain', () => {
  const wind = { by: 0, bz: -5, speed: 400, density: 5 };
  const steady = stormHistory(Array.from({ length: 12 * 24 * 14 }, () => wind), 1 / 12).at(-1)!;
  // At the reference wind every feed is 1.
  steady.w.forEach(value => expect(value).toBeCloseTo(1, 1));
  const later = stormHistory([...Array(48).fill(wind), ...Array(48).fill({ ...wind, bz: 5 })], 1 / 12);
  later.at(-1)!.w.forEach((value, i) => expect(value).toBeLessThan(later[47].w[i]));
  expect(windPressure(wind)).toBeCloseTo(1.55, 2);
});

it('rejects a file whose columns differ in length', () => {
  expect(() => decodeStormWind({ ...file, bz: file.bz.slice(1) })).toThrow(/does not match/);
});
