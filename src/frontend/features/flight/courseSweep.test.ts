import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { sweepCourse } from './courseSweep';

const point = (time: number, x: number, y = 0, z = 0) => ({ time, position: new Vector3(x, y, z) });
const body = (x: number, y = 0, z = 0, radius = 10, name = 'Kite') =>
  ({ name, radius, centre: new Vector3(x, y, z), velocity: new Vector3() });

it('finds first contact with a moving sphere crossing between samples', () => {
  const path = [point(0, 0), point(4, 200), point(12, 600)];
  const frames = [[body(0, 6, -160)], [body(200, 6, -80)], [body(600, 6, 80)]];
  const { hazard, clearance } = sweepCourse(path, frames, 'Kite');
  // The cross section at 6 m offset is 8 m deep on either side of centre.
  expect(hazard).toEqual({ body: frames[0][0], kind: 'impact', time: 7.6, clearance: 0 });
  expect(clearance).toBe(0);
  expect(frames[2][0].centre).toEqual(new Vector3(600, 6, 80));
  expect(path[1].position).toEqual(new Vector3(200, 0, 0));
});

it('uses all three dimensions for near misses and tracks another target independently', () => {
  const path = [point(0, -1200), point(12, 2400)];
  const frame = [body(0, 0, 120), body(600, 0, 80, 10, 'Dropship')];
  const result = sweepCourse(path, [frame, frame], 'Kite');
  expect(result.hazard).toEqual({ body: frame[1], kind: 'proximity', time: 6, clearance: 70 });
  expect(result.clearance).toBe(110);
});

it('prioritizes the earliest contact over closer passes and later collisions in the same step', () => {
  const path = [point(0, -1000), point(10, 1000)];
  const frame = [body(-800, 11), body(100), body(0, 10)];
  const result = sweepCourse(path, [frame, frame]);
  expect(result.hazard).toEqual({ body: frame[2], kind: 'impact', time: 5, clearance: 0 });
  expect(result.clearance).toBe(Infinity);
});

it('suppresses proximity while departing, then detects a return and endpoint contact', () => {
  const kite = [body(0)];
  const path = [point(0, 20), point(1, 50), point(2, 50)];
  expect(sweepCourse(path, [kite, kite, kite], 'Kite')).toEqual({ clearance: 10, stillClosing: false });
  path.push(point(3, 10));
  expect(sweepCourse(path, [kite, kite, kite, kite]).hazard).toMatchObject({ kind: 'impact', time: 3 });
});

it('flags a return toward a moving target even if the initial gap was smaller', () => {
  const path = [point(0, 1000), point(5, 1500), point(10, 2000)];
  const frames = [[body(0)], [body(100)], [body(900)]];
  // Range opens from 1000 m to 1400 m, then falls to 1100 m at the horizon.
  expect(sweepCourse(path, frames, 'Kite')).toEqual({ clearance: 990, stillClosing: true });
});

it('reports entry when the leg ends inside and immediate contact for existing overlap', () => {
  const frame = [body(0)];
  const path = [point(0, 30), point(5, 5)];
  expect(sweepCourse(path, [frame, frame]).hazard).toMatchObject({ kind: 'impact', time: 4 });
  path[0] = point(0, 5);
  expect(sweepCourse(path, [frame, frame]).hazard).toMatchObject({ kind: 'impact', time: 0 });
});

it.each([[10, 500], [3_389_500, 67_790], [69_911_000, 100_000]])(
  'applies a separate proximity margin for radius %i m', (radius, margin) => {
    const frame = [body(0, 0, 0, radius)];
    const pass = (gap: number) => sweepCourse(
      [point(0, -1000, radius + gap), point(4, 1000, radius + gap)], [frame, frame],
    );
    expect(pass(margin + 1).hazard).toBeUndefined();
    expect(pass(margin - 1).hazard).toMatchObject({ kind: 'proximity', clearance: margin - 1, time: 2 });
  },
);
