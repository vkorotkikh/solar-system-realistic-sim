import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { AU_M } from '../../../constants';
import { projectCourse, type CourseProjection } from './courseProjection';
import type { CourseForecast } from './courseTypes';

function approach(centre = new Vector3(), velocity = new Vector3()): CourseForecast {
  const reference = { name: 'Moon', centre, velocity, radius: 10_000 };
  const point = (time: number, x: number, y = 0, z = 0) => ({
    time, position: new Vector3(x, y, z).add(centre).addScaledVector(velocity, time),
  });
  return {
    elapsed: 75, horizon: 150, mode: 'coast', reference,
    path: [point(0, -40_000), point(30, -32_500, 900), point(120, -10_000)],
    hazard: { body: reference, time: 120, clearance: 0, kind: 'impact' },
    alternative: {
      action: 'Burn normal', direction: new Vector3(0, 0, 1), clearance: 5_000,
      path: [point(0, -40_000), point(30, -32_500, 900), point(150, -2_500, 0, 20_000)],
    },
  };
}

function expectInFrame(p: CourseProjection) {
  for (const point of [...p.path, ...p.alternative]) {
    expect(point.x).toBeGreaterThanOrEqual(20 - 1e-8);
    expect(point.x).toBeLessThanOrEqual((p.body.offscale ? 200 : 228) + 1e-8);
    for (const y of [point.y, point.baseY]) {
      expect(y).toBeGreaterThanOrEqual(40 - 1e-8);
      expect(y).toBeLessThanOrEqual((p.body.offscale ? 105 : 112) + 1e-8);
    }
  }
  expect([p.body.x, p.body.y, p.body.radius].every(Number.isFinite)).toBe(true);
  expect(p.body.radius).toBeGreaterThan(0);
}

it.each(['linear', 'accelerated'])('keeps both tracks in the %s body frame without mutating inputs', motion => {
  const drift = new Vector3(34_000, -6700, 1100);
  const report = approach(new Vector3(2 * AU_M, -AU_M, 0), drift);
  if (motion === 'accelerated') {
    for (const sample of [...report.path, ...report.alternative!.path]) {
      const offset = new Vector3(0, 0, sample.time ** 2);
      sample.referenceCentre = report.reference.centre.clone().addScaledVector(drift, sample.time).add(offset);
      sample.position.add(offset);
    }
  }
  const relative = new Vector3(250, 30, 0);
  const velocity = relative.clone().add(drift);
  const before = structuredClone({ report, velocity });
  const p = projectCourse(report, velocity)!;
  const local = projectCourse(approach(), relative)!;
  expect(p.path).toEqual(local.path);
  expect(p.alternative).toEqual(local.alternative);
  expect(p.body).toEqual(local.body);
  expect(p.closing).toBe(250);
  expect(p.inward).toEqual(new Vector3(1, 0, 0));
  expect(projectCourse(report, drift.clone().sub(relative))!.closing).toBe(-250);
  expect({ report, velocity }).toEqual(before);
});

it('uses one physical scale for the body, impact and out-of-plane diversion', () => {
  const p = projectCourse(approach(), new Vector3(250, 30, 0))!;
  expectInFrame(p);
  expect(p.path.map(point => point.time)).toEqual([0, 30, 120]);
  expect(p.alternative.map(point => point.time)).toEqual([0, 30, 150]);
  expect(p.alternative.slice(0, 2)).toEqual(p.path.slice(0, 2));
  const impact = p.path[2];
  const radial = p.direction(new Vector3(-1, 0, 0));
  expect(impact.x - p.body.x).toBeCloseTo(p.body.radius * radial.x);
  expect(impact.y - p.body.y).toBeCloseTo(p.body.radius * radial.y);
  expect(impact.y).toBeCloseTo(impact.baseY);
  const diversion = p.alternative[2];
  expect(Math.abs(diversion.y - diversion.baseY)).toBeGreaterThan(1);
});

it('keeps the predicted impact visible when a long burn would dominate the plot', () => {
  const report = approach();
  const velocity = new Vector3(250, 30, 0);
  const burn = report.alternative!.path[2].position;
  burn.set(-400_000, 0, 0);
  const p = projectCourse(report, velocity)!;
  expect(p.path[2].x - p.path[0].x).toBeGreaterThan(30);
  expect(p.alternative[2].x).toBeLessThan(0);
  burn.multiplyScalar(2);
  expect(projectCourse(report, velocity)!.path).toEqual(p.path);
});

it('keeps a visible arc of prograde motion in the initial Mars orbit', () => {
  const reference = { name: 'Mars', centre: new Vector3(), velocity: new Vector3(), radius: 3_389_500 };
  const radius = reference.radius + 1_000_000;
  const speed = 3124;
  const path = [0, 300, 600].map(time => {
    const angle = speed * time / radius;
    return { time, position: new Vector3(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(radius) };
  });
  const p = projectCourse({ reference, path, mode: 'coast', horizon: 600, elapsed: 0 }, new Vector3(0, speed, 0))!;
  expectInFrame(p);
  const [start, , end] = p.path;
  // Look toward the near limb with prograde travel to the right, just
  // as in the low-altitude impact view and the full orbit map.
  expect(p.body.x).toBeLessThan(start.x);
  expect(start.depth).toBeGreaterThan(0);
  expect(end.x - start.x).toBeGreaterThan(50);
  expect(start.y - end.y).toBeGreaterThan(20);
});

it('reverses only the projected bow during a braking flip', () => {
  const p = projectCourse(approach(), new Vector3(250, 30, 0))!;
  const before = structuredClone(p.path);
  const bow = new Vector3(1, 0, 0);
  const forward = p.direction(bow);
  expect(bow.toArray()).toEqual([1, 0, 0]);
  const aft = p.direction(bow.negate());
  expect(Math.hypot(forward.x, forward.y)).toBeGreaterThan(.1);
  expect(Math.hypot(forward.x, forward.y)).toBeLessThanOrEqual(1 + 1e-10);
  expect(aft.x).toBeCloseTo(-forward.x);
  expect(aft.y).toBeCloseTo(-forward.y);
  expect(p.path).toEqual(before);
});

it.each([
  [40_000, 0], [40_000, 1e-12], [40_000, 150], [5 * AU_M, 0],
])('frames a radial course at %i m and %f m/s without inventing an alternate', (range, speed) => {
  const { reference, elapsed, horizon, mode } = approach();
  const path = [0, horizon].map(time => ({ time, position: new Vector3(-range + time * speed, 0, 0) }));
  const p = projectCourse({ reference, elapsed, horizon, mode, path }, new Vector3(speed, 0, 0))!;
  expectInFrame(p);
  expect(p.alternative).toEqual([]);
  expect(p.body.offscale).toBe(false);
});

it('magnifies local travel at 5 AU and preserves the off-screen bearing', () => {
  const { reference, elapsed, horizon, mode } = approach();
  const velocity = new Vector3(30_000, 0, 0);
  const path = [0, horizon].map(time => ({ time, position: new Vector3(-5 * AU_M, 0, 0).addScaledVector(velocity, time) }));
  const p = projectCourse({ reference, elapsed, horizon, mode, path }, velocity)!;
  expectInFrame(p);
  expect(p.body.offscale).toBe(true);
  expect(p.body.x).toBeGreaterThan(248);
  const [start, end] = p.path;
  expect(end.x - start.x).toBeGreaterThan(100);
  expect((end.y - start.y) / (end.x - start.x)).toBeCloseTo((p.body.y - start.y) / (p.body.x - start.x));
});

it('keeps a small, slowly closing hazard in frame even when the track spans only a few pixels', () => {
  const reference = { name: 'Kite', centre: new Vector3(), velocity: new Vector3(), radius: 5 };
  const path = [0, 150].map(time => ({ time, position: new Vector3(-450 + time * .1, 0, 0) }));
  const p = projectCourse({
    reference, path, elapsed: 0, horizon: 150, mode: 'coast',
    hazard: { body: reference, time: 150, kind: 'proximity', clearance: 430 },
  }, new Vector3(.1, 0, 0))!;
  expectInFrame(p);
  expect(p.body.offscale).toBe(false);
  expect(p.body.x).toBeLessThan(248);
});

it('rejects incomplete tracks and undefined geometry', () => {
  const v = new Vector3(250, 30, 0);
  const report = approach();
  expect(projectCourse({ ...report, path: report.path.slice(0, 1) }, v)).toBeNull();
  expect(projectCourse(report, new Vector3(NaN, 0, 0))).toBeNull();
  for (const radius of [0, -1, Infinity]) {
    expect(projectCourse({ ...report, reference: { ...report.reference, radius } }, v)).toBeNull();
  }
  const coincident = approach();
  coincident.path[0].position.copy(coincident.reference.centre);
  expect(projectCourse(coincident, v)).toBeNull();
  const unordered = approach();
  unordered.path[2].time = unordered.path[1].time;
  expect(projectCourse(unordered, v)).toBeNull();
  report.path[1].position.z = Infinity;
  expect(projectCourse(report, v)).toBeNull();
  const invalid = approach();
  invalid.alternative!.path[2].time = NaN;
  expect(projectCourse(invalid, v)).toBeNull();
});
