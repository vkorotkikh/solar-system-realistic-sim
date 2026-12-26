import { expect, it } from 'vitest';
import { traceFieldLines, traceLine, LINE_POINTS } from './fieldLines';
import { igrf14 } from './igrf14';
import { boundaryScale, magnetopauseNose } from './magnetopause';
import { stormField } from './stormField';
import { fromSolar, toSolar } from './solarFrame';
import { insideTs05, ts05, type Ts05Drivers } from './tsyganenko05';
import { FIT } from './tsyganenko05Data';
import { t89 } from './tsyganenko89';
import { tdbFromUnixMs } from '../spaceWeather/timeline';

// The test case that geopack publishes: 2001-01-01 02:03:04 UTC at GSM (-5.1, 0.3, 2.8).
// https://github.com/tsssss/geopack/blob/master/geopack/test_geopack1.md
const MS = Date.UTC(2001, 0, 1, 2, 3, 4), TILT = -0.533585131, PLACE = [-5.1, 0.3, 2.8] as const;
const QUIET: Ts05Drivers = { pressure: 2, dst: -10, by: 0, bz: 0, w: [0, 0, 0, 0, 0, 0] };
const STORM: Ts05Drivers = { pressure: 40, dst: -350, by: 0, bz: -30, w: [12, 8, 15, 40, 18, 120] };
const at = (field: (x: number, y: number, z: number, out: number[]) => void, x: number, y: number, z: number) => {
  const b = [0, 0, 0];
  field(x, y, z, b);
  return b;
};
const close = (actual: readonly number[], expected: readonly number[], within: number) =>
  actual.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThan(within));

it('matches the published test values of both storm fields', () => {
  close(at(t89(1, TILT), ...PLACE), [20.77213175686351, -0.6465547428023687, -15.071641970338984], 1e-9);
  // The compiled Fortran's answer. The case puts odd numbers in W3 to W6, which exercises them.
  const drivers = { pressure: 2, dst: -87, by: 2, bz: -5, w: [0, 0, TILT, ...PLACE] };
  close(at(ts05(drivers, TILT), ...PLACE), [12.009174, -2.634525, -11.963656], 1e-6);
  expect(boundaryScale(20)).toBeCloseTo(10 ** FIT[22], 12);
});

it('finds the solar magnetospheric axes', () => {
  const { frame } = stormField(igrf14, tdbFromUnixMs(MS), MS, { kp: 1 });
  expect(frame.tilt).toBeCloseTo(-0.533563, 5);
  close(fromSolar(frame, PLACE), [2.8011944, -2.4048914, 4.5066404], 1e-4); // Geographic, from the same page
  close(toSolar(frame, fromSolar(frame, PLACE)), PLACE, 1e-12);
});

it('gives the same field in both sets of axes', () => {
  const storm = stormField(igrf14, tdbFromUnixMs(MS), MS, { wind: STORM });
  const place = fromSolar(storm.frame, [-3, 1, 0.5]).map(v => v * 6_371.2), b = storm.field(place, [0, 0, 0]);
  close(toSolar(storm.frame, b), at(storm.solar, -3, 1, 0.5), 1e-6);
});

it('has no magnetic charge and hands over to the wind outside', () => {
  const field = t89(5, 0.3), step = 1e-3;
  for (const [x, y, z] of [[-8, 2, 1], [4, -3, 2], [-20, 5, -4]]) {
    const divergence = [0, 1, 2].reduce((sum, axis) => {
      const d = [0, 0, 0];
      d[axis] = step;
      return sum + (at(field, x + d[0], y + d[1], z + d[2])[axis] - at(field, x - d[0], y - d[1], z - d[2])[axis]) / (2 * step);
    }, 0);
    expect(Math.abs(divergence)).toBeLessThan(1e-4);
  }
  const nose = magnetopauseNose(STORM.pressure);
  expect(insideTs05(STORM.pressure, 0, nose - 0.01, 0, 0)).toBe(true);
  expect(insideTs05(STORM.pressure, 0, nose + 0.01, 0, 0)).toBe(false);
  // Outside, the external part cancels the model's dipole and leaves its share of the wind's field.
  const outside = at(ts05(STORM, 0), 10, 0, 0);
  close(outside, [0, 0, STORM.bz * FIT[19] - 30_115 / 1_000], 1e-6);
});

it('squeezes the day side and stretches the tail in a storm', () => {
  const ms = Date.UTC(2024, 4, 11, 2), jd = tdbFromUnixMs(ms);
  const measure = (drivers: Ts05Drivers) => {
    const lines = traceFieldLines(stormField(igrf14, jd, ms, { wind: drivers }));
    let day = 0;
    lines.open.forEach((open, line) => {
      for (let i = 0; !open && i < LINE_POINTS; i++) day = Math.max(day, lines.positions[3 * (line * LINE_POINTS + i)]);
    });
    return { day, open: lines.open.reduce((sum, value) => sum + value, 0), positions: lines.positions };
  };
  const quiet = measure(QUIET), storm = measure(STORM);
  expect(quiet.day).toBeGreaterThan(8);
  expect(storm.day).toBeLessThan(magnetopauseNose(STORM.pressure));
  expect(storm.open).toBeGreaterThan(quiet.open);
  expect(storm.positions.every(Number.isFinite)).toBe(true);
});

it('returns a line near Earth to the other hemisphere', () => {
  const field = stormField(igrf14, tdbFromUnixMs(MS), MS, { kp: 2 });
  const line = traceLine(field, [0.7, 0, Math.sqrt(1 - 0.49)], -1);
  expect(line.open).toBe(false);
  const end = line.points[line.points.length - 1];
  expect(Math.hypot(...end)).toBeCloseTo(1, 2);
  const magneticNorth = (p: readonly number[]) => p[0] * Math.sin(field.frame.tilt) + p[2] * Math.cos(field.frame.tilt);
  // Not exactly equal and opposite, because Earth's field is not a perfect dipole.
  expect(magneticNorth(end)).toBeCloseTo(-magneticNorth(line.points[0]), 0);
  expect(magneticNorth(end)).toBeLessThan(0);
});
