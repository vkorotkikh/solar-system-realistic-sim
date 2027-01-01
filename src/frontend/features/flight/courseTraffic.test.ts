import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { courseFrames, propagateCourse } from './coursePropagation';
import { sweepCourse } from './courseSweep';
import { courseTraffic } from './courseTraffic';
import { predictCourse } from './flightCourse';
import { MarsFlight, solarField } from './marsFlight';
import { DROPSHIP_RADIUS_M, scirocco } from './vehicles';

const mars = () => [{ name: 'Mars', centre: new Vector3(), velocity: new Vector3(), mu: 4.282837362e13, radius: 3_389_500 }];
const free = () => [{ ...mars()[0], mu: 0 }];

it('waits for Kite to clear the bay, then predicts the independent orbit without advancing it', () => {
  const f = new MarsFlight(J2000_JD, mars);
  for (const action of ['vent', 'open', 'deploy'] as const) {
    expect(f.operateBay(action)).toBeNull();
    f.advance(400);
  }
  expect(f.operateBay('launch')).toBeNull();
  f.advance(40); // Burn cut off, but the hull is still clearing the bay.
  expect(courseTraffic(f, courseFrames(f, mars)).flat()).toEqual([]);
  f.advance(5);
  const kite = f.kite!;
  const start = kite.position.clone(), velocity = kite.velocity.clone();
  const frames = courseFrames(f, mars);
  const traffic = courseTraffic(f, frames);
  expect(traffic[0][0]).toMatchObject({ name: 'Kite', centre: start, velocity });
  expect(traffic[0][0].radius).toBeCloseTo(38.5392, 4);
  expect(kite.position).toEqual(start);
  expect(kite.velocity).toEqual(velocity);
  expect(sweepCourse(propagateCourse(f, frames, null).path, traffic).hazard).toBeUndefined();
  f.advance(frames.at(-1)!.time);
  expect(traffic.at(-1)![0].centre.distanceTo(kite.position)).toBeLessThan(.001);
  expect(traffic[0][0].centre).toEqual(start);
});

it('keeps the berth numbers, ignores docked and departing boats, and alerts on a returning dropship', () => {
  const f = new MarsFlight(J2000_JD, free, scirocco);
  const frames = courseFrames(f, free);
  expect(courseTraffic(f, frames)).toEqual(frames.map(() => []));
  expect(f.launchDrop(2)).toBeUndefined();
  f.advance(11);
  expect(f.launchDrop(0)).toBeUndefined();
  f.advance(10);
  expect(courseTraffic(f, frames)[0].map(b => b.name)).toEqual(['Dropship 3']);
  f.advance(1);
  const path = propagateCourse(f, frames, null).path;
  const traffic = courseTraffic(f, frames);
  expect(traffic.map(frame => frame.map(b => b.name))).toEqual(frames.map(() => ['Dropship 1', 'Dropship 3']));
  expect(sweepCourse(path, traffic).hazard).toBeUndefined();
  const returning = f.dropships[0]!;
  returning.position.copy(f.position).z += 2000;
  returning.velocity.copy(f.velocity).z -= 500;
  const { hazard, path: approach } = predictCourse(f, free)!;
  expect(hazard).toMatchObject({ body: { name: 'Dropship 1' }, kind: 'impact' });
  expect(hazard!.time).toBeCloseTo((2000 - DROPSHIP_RADIUS_M) / 500, 6);
  const end = approach.at(-1)!;
  expect(end.time).toBe(hazard!.time);
  expect(end.position.distanceTo(end.referenceCentre!)).toBeCloseTo(DROPSHIP_RADIUS_M, 6);
  expect(f.impact).toBeNull();
});

it('stops a trajectory at swept surface contact and omits already impacted craft', () => {
  const f = new MarsFlight(J2000_JD, free, scirocco);
  f.launchDrop(1);
  f.advance(11);
  const boat = f.dropships[1]!;
  boat.position.set(5_000_025, 0, 0);
  boat.velocity.setScalar(0);
  const frames = [0, 5, 10].map(time => ({
    time, sources: [...free(), { name: 'Moon', radius: 10, mu: 0,
      centre: new Vector3(5_000_000 + time * 10, 0, 0), velocity: new Vector3(10, 0, 0) }],
  }));
  expect(courseTraffic(f, frames).map(([b]) => b.centre.x)).toEqual([5_000_025, 5_000_060, 5_000_110]);
  expect(boat.impact).toBeNull();
  boat.impact = 'Moon';
  expect(courseTraffic(f, frames)).toEqual([[], [], []]);
});

it('warns when Scirocco turns back toward its dropship and verifies the coast alternative', () => {
  const catalog = createSolarSystemCatalog();
  const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
  const f = new MarsFlight(J2000_JD, field, scirocco);
  f.launchDrop(0);
  f.advance(12);
  f.steer('antinormal');
  f.advance(180);
  f.demand = 1;
  const report = predictCourse(f, field)!;
  expect(report.hazard).toMatchObject({ kind: 'proximity', body: { name: 'Dropship 1' } });
  expect(report.hazard!.time).toBeCloseTo(16, 0);
  expect(report.alternative?.direction).toBeNull();
  expect(report.alternative!.clearance).toBeGreaterThan(1000);
  expect(f.demand).toBe(1);

  f.demand = 0;
  expect(predictCourse(f, field)!.hazard).toBeUndefined();
  const boat = f.dropships[0]!;
  let previous = 0;
  for (const point of report.alternative!.path) {
    f.advance(point.time - previous);
    previous = point.time;
    expect(point.referenceCentre!.distanceTo(boat.position)).toBeLessThan(1);
    expect(f.position.distanceTo(boat.position) - DROPSHIP_RADIUS_M).toBeGreaterThan(1000);
  }
});
