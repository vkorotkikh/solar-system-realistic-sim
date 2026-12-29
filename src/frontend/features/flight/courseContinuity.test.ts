import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import type { CourseForecast } from './courseTypes';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';
import { scirocco } from './vehicles';

// The Alpha review's head-on descent. The ship is already aligned, so a
// pending burn looks like an ordinary steady coast to the payload interlocks.
const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 };
const field = () => [mars];

function queueEscape(f: MarsFlight) {
  f.position.set(mars.radius + 200_000, 0, 0);
  f.velocity.set(-500, 0, 0);
  f.steer('manual');
  const report = predictCourse(f, field)!;
  expect(report.hazard?.time).toBeCloseTo(400);
  f.flyRoute(report);
  expect(f.route?.start).toBeGreaterThan(f.elapsed);
  expect(f.demand).toBe(0);
  return report;
}

function finishEscape(f: MarsFlight, report: CourseForecast) {
  const { path, burn } = report.alternative!;
  f.advance(report.elapsed + report.horizon - f.elapsed);
  expect(f.impact).toBeNull();
  expect(f.navigation.radialSpeed).toBeGreaterThan(0);
  expect(f.spentDv).toBeCloseTo(f.vehicle.standardGravity * burn!.gravityG * burn!.duration, 5);
  expect(f.position.distanceTo(path.at(-1)!.position)).toBeLessThan(1);
  expect(f.route).toBeUndefined();
  expect(f.demand).toBe(0);
}

it.each(['vent', 'open', 'pressurize'] as const)('blocks %s without losing the pending escape', action => {
  const f = new MarsFlight(J2000_JD, field);
  if (action !== 'vent') {
    expect(f.operateBay('vent')).toBeNull();
    f.advance(f.bay.ventSeconds);
  }
  expect(f.bay.can(action, f.baySafe)).toBe(true);
  const report = queueEscape(f);
  expect(f.baySafe).toBe(false);
  expect(f.operateBay(action)).toMatch(/cancel the route/i);
  expect(f.bay.operation).toBeNull();
  finishEscape(f, report);
  expect(f.bay.can(action, f.baySafe)).toBe(true);
});

it('keeps the dropship aboard until the carrier finishes its escape', () => {
  const f = new MarsFlight(J2000_JD, field, scirocco);
  const report = queueEscape(f);
  expect(f.dropSafe).toBe(false);
  expect(f.launchDrop(0)).toMatch(/cancel the route/i);
  expect(f.dropships[0]).toBeNull();
  finishEscape(f, report);
  expect(f.launchDrop(0)).toBeUndefined();
});

it('keeps burn timing across calendar jumps before and after ignition', () => {
  const f = new MarsFlight(J2000_JD, field);
  const report = queueEscape(f);
  const route = { ...f.route! };
  function jump(date: number) {
    const elapsed = f.elapsed;
    const demand = f.demand;
    f.reanchor(date);
    f.advanceTo(date);
    expect(f.elapsed).toBe(elapsed);
    expect(f.route).toEqual(route);
    expect(f.demand).toBe(demand);
  }
  jump(J2000_JD + 30);
  f.advance(route.start + 1);
  expect(f.gravity).toBeCloseTo(route.gravityG);
  jump(J2000_JD - 30);
  finishEscape(f, report);
});

it('requires cancellation before switching from avoidance to a velocity match', () => {
  const f = new MarsFlight(J2000_JD, field);
  queueEscape(f);
  const goal = new Vector3(300, 0, 0);
  f.startNavigation('Mars', 'vector', goal);
  expect(f.pilot).toBeNull();
  expect(f.route).toBeDefined();
  f.stopNavigation();
  f.startNavigation('Mars', 'vector', goal);
  f.advance(300);
  expect(f.pilot?.complete).toBe(true);
  expect(f.velocity.distanceTo(goal)).toBeLessThan(1);
});

it('blocks refueling during an escape and cuts thrust immediately on cancellation', () => {
  const f = new MarsFlight(J2000_JD, field);
  queueEscape(f);
  f.advance(f.route!.start + 1);
  const { propellant, spentDv } = f;
  expect(propellant).toBeLessThan(f.vehicle.propellantKg);
  f.refillPropellant();
  expect(f.propellant).toBe(propellant);
  expect(f.gravity).toBeGreaterThan(0);
  f.stopNavigation();
  expect(f.gravity).toBe(0);
  f.refillPropellant();
  expect(f.propellant).toBe(f.vehicle.propellantKg);
  f.advance(200);
  expect(f.spentDv).toBe(spentDv);
});

it('releases the hangar on explicit cancellation and never restarts the burn', () => {
  const f = new MarsFlight(J2000_JD, field);
  queueEscape(f);
  f.stopNavigation();
  expect(f.route).toBeUndefined();
  expect(f.operateBay('vent')).toBeNull();
  f.advance(600);
  expect(f.spentDv).toBe(0);
  expect(f.impact).toBe('Mars');
  expect(f.elapsed).toBeCloseTo(400);
});

it('protects Auto turn while it coasts to clear Mars before matching Earth', () => {
  const earth = { name: 'Earth', centre: new Vector3(0, 3e11, 0), velocity: new Vector3(-20_000, 0, 0),
    radius: 6_371_000, mu: 3.986e14 };
  const f = new MarsFlight(J2000_JD, () => [{ ...mars, mu: 42828.37362e9 }, earth]);
  f.startNavigation('Earth', 'brake');
  f.advance(300);
  expect(f.pilot?.active).toBe(true);
  expect(f.demand).toBe(0);
  expect(f.turnRemaining).toBeLessThan(.001);
  expect(f.operateBay('vent')).toMatch(/disengage the pilot/i);
  f.advance(2100);
  expect(f.pilot?.complete).toBe(true);
  expect(f.impact).toBeNull();
  expect(f.spentDv).toBeGreaterThan(0);
  expect(f.operateBay('vent')).toBeNull();
});
