import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { courseWarning } from './courseMonitor';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 42828.37362e9 }];
function approach(seconds: number) {
  const f = new MarsFlight(J2000_JD, field);
  f.steer('inward');
  f.advance(180);
  f.demand = 5;
  f.advance(seconds);
  f.demand = 0;
  return f;
}

it('warns immediately when a coast will intersect Mars beyond the timed forecast', () => {
  const f = approach(20);
  const report = predictCourse(f, field)!;
  expect(report.hazard).toBeUndefined();
  expect(courseWarning(report, 0)?.title).toContain('Mars · Impact risk if coasting');
  f.advance(600);
  expect(f.impact).toBeNull();
  f.advance(750);
  expect(f.impact).toBe('Mars');
});

it('offers an early correction for a later crossing without inventing a contact time', () => {
  const f = approach(20);
  const report = predictCourse(f, field)!;
  expect(report.hazard).toBeUndefined();
  expect(report.coastImpact).toBe('Mars');
  expect(courseWarning(report, 0)?.action).toContain('Escape');
  expect(f.route).toBeUndefined();
  f.flyRoute(report);
  expect(f.route).toBeDefined();
  f.advance(12_600);
  expect(f.impact).toBeNull();
  expect(f.navigation.periapsisAltitude).toBeGreaterThan(67_790);
  expect(f.navigation.speed).toBeLessThan(f.navigation.escapeSpeed);
});

it('distinguishes a bound return pass from an outgoing escape', () => {
  const f = approach(0);
  f.velocity.copy(f.position).setLength(500);
  expect(predictCourse(f, field)?.coastImpact).toBe('Mars');
  f.velocity.setLength(6000);
  expect(predictCourse(f, field)?.coastImpact).toBeUndefined();
});

it.each([45, 60, 70])('flies a checked route after %i s of inward thrust, even across one fast frame', seconds => {
  const f = approach(seconds);
  const report = predictCourse(f, field)!;
  const { delay, gravityG, duration } = report.alternative!.burn!;
  const spent = f.spentDv;
  f.flyRoute(report);
  expect(f.route?.start).toBe(f.elapsed + delay);
  expect(f.demand).toBe(0);
  const route = predictCourse(f, field)!;
  expect(route.mode).toBe('route');
  expect(route.hazard).toBeUndefined();
  expect(route.alternative).toBeUndefined();
  const predicted = report.alternative!.path.at(-1)!.position;
  expect(route.path.at(-1)!.position.distanceTo(predicted)).toBeLessThan(1);
  f.advance(600);
  expect(f.route).toBeUndefined();
  expect(f.demand).toBe(0);
  expect(f.spentDv - spent).toBeCloseTo(f.vehicle.standardGravity * gravityG * duration, 5);
  expect(f.position.distanceTo(predicted)).toBeLessThan(20);
  expect(f.navigation.periapsisAltitude).toBeGreaterThan(67_790);
  expect(f.navigation.speed).toBeLessThan(f.navigation.escapeSpeed);
  f.advance(12_000);
  expect(f.impact).toBeNull();
});

it('rejects stale advice and hands control back at the actual attitude on a new command', () => {
  const f = approach(45);
  const stale = predictCourse(f, field)!;
  f.advance(1);
  f.flyRoute(stale);
  expect(f.route).toBeUndefined();
  f.flyRoute(predictCourse(f, field)!);
  f.advance(10);
  expect(f.turnRemaining).toBeGreaterThan(2);
  f.nudge(Math.PI / 180, 0);
  expect(f.turnRemaining).toBeCloseTo(Math.PI / 180, 9);
  expect(f.route).toBeUndefined();
  f.advance(260);
  expect(f.demand).toBe(0);
});

it('cancels a timed burn if the ship misses alignment', () => {
  const f = approach(45);
  const report = predictCourse(f, field)!;
  report.alternative!.burn!.delay = 1;
  const before = f.spentDv;
  f.flyRoute(report);
  f.advance(100);
  expect(f.spentDv).toBe(before);
  expect(f.route).toBeUndefined();
});

it('uses different real burns for a fixed direction and a local circular orbit', () => {
  const f = approach(45);
  f.startNavigation(f.localBody!.name, 'level');
  expect(f.pilot?.label).toBe('Level off');
  f.advance(600);
  expect(f.pilot?.complete).toBe(true);
  expect(f.navigation.periapsisAltitude).toBeGreaterThan(400_000);
  expect(f.navigation.transverseSpeed).toBeGreaterThan(3000);
  const changePlane = new MarsFlight(J2000_JD, field);
  changePlane.steer('normal');
  const goal = changePlane.aim.clone().multiplyScalar(changePlane.velocity.length());
  changePlane.startCourseMatch();
  for (let i = 0; i < 1200 && changePlane.pilot?.active; i++) changePlane.advance(.5);
  expect(changePlane.pilot?.complete).toBe(true);
  expect(changePlane.velocity.distanceTo(goal)).toBeLessThan(2);
  expect(changePlane.demand).toBe(0);
});
