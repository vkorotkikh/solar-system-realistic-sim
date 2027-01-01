import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import type { CourseForecast } from './courseTypes';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';

// Zero gravity isolates the time available for an engine restart before a +400 s impact.
const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 };
const field = () => [mars];

function descent() {
  const f = new MarsFlight(J2000_JD, field);
  f.position.set(mars.radius + 200_000, 0, 0);
  f.velocity.set(-500, 0, 0);
  f.steer('manual');
  return f;
}

function queueBurn() {
  const f = descent();
  f.flyRoute(predictCourse(f, field)!);
  expect(f.route).toBeDefined();
  return f;
}

function expectImpact(f: MarsFlight, report: CourseForecast, deltaV = 0) {
  f.advance(report.elapsed + report.horizon - f.elapsed);
  expect(f.impact).toBe('Mars');
  expect(f.spentDv).toBeCloseTo(deltaV, 5);
  expect(report.hazard?.kind).toBe('impact');
  expect(report.hazard!.time).toBeCloseTo(f.elapsed - report.elapsed, 3);
}

it.each([
  { condition: 'a cooling nozzle', temperature: 1251 },
  { condition: 'an overheated nozzle', temperature: 1600 },
  { condition: 'low fuel', propellant: 500 },
])('only offers burns the ship can deliver with $condition', ({ temperature, propellant }) => {
  const f = descent();
  if (temperature) f.thermal.nozzle.temperature = temperature;
  if (propellant) f.propellant = propellant;
  const before = structuredClone(f.thermal);
  const report = predictCourse(f, field)!;
  expect(report.hazard).toMatchObject({ kind: 'impact', time: 400 });
  expect(structuredClone(f.thermal)).toEqual(before);
  expect(f.route).toBeUndefined();
  f.flyRoute(report);
  if (!report.alternative) {
    expect(temperature).toBe(1600);
    expect(report.unavailable).toMatch(/hot/i);
    expect(f.route).toBeUndefined();
    return expectImpact(f, report);
  }

  const { burn, path } = report.alternative;
  expect(f.route).toBeDefined();
  const { gravityG, duration, delay } = burn!;
  f.advance(delay - .125);
  expect(f.spentDv).toBe(0);
  f.advance(report.horizon - f.elapsed);
  expect(f.impact).toBeNull();
  expect(Math.min(...f.trail.map(p => p.length())) - mars.radius).toBeGreaterThan(.02 * mars.radius);
  expect(f.propellant).toBeGreaterThan(0);
  expect(f.spentDv).toBeCloseTo(gravityG * f.vehicle.standardGravity * duration, 5);
  expect(f.position.distanceTo(path.at(-1)!.position)).toBeLessThan(5);
});

it.each(['velocity', 'temperature', 'propellant', 'duration'])('rejects stale advice when %s changes while paused', change => {
  const f = descent();
  f.nudge(Math.PI / 36, 0);
  f.demand = .01;
  const aim = f.aim.clone();
  const report = predictCourse(f, field)!;
  expect(report.alternative?.burn).toBeDefined();
  if (change === 'velocity') f.velocity.x = -5000;
  if (change === 'temperature') f.thermal.nozzle.temperature = 1600;
  if (change === 'propellant') f.propellant = 1;
  if (change === 'duration') report.alternative!.burn!.duration = 1;
  f.flyRoute(report);
  expect(f.route).toBeUndefined();
  expect(f.demand).toBe(.01);
  expect(f.aim).toEqual(aim);
});

it('predicts impact when an interrupted burn restarts between forecast samples', () => {
  const gravity = () => [{ ...mars, mu: 42828.37362e9 }];
  const f = new MarsFlight(J2000_JD, gravity);
  f.steer('inward');
  f.advance(180);
  f.demand = 5;
  f.advance(68);
  f.demand = 0;
  f.flyRoute(predictCourse(f, gravity)!);
  // The first sample after ignition is only 2 s later. A fast frame retries at 5 s.
  f.advance(f.route!.start - f.elapsed - 8);
  f.thermal.nozzle.temperature = 1259;
  const report = predictCourse(f, gravity)!;
  const before = f.spentDv;
  f.advance(report.horizon);
  expect(f.spentDv).toBeGreaterThan(before);
  expect(f.impact).toBe('Mars');
  expect(report.hazard?.kind).toBe('impact');
  expect(Math.abs(report.hazard!.time - (f.elapsed - report.elapsed))).toBeLessThan(.1);
});

it.each(['nozzle cutoff', 'fuel exhaustion'])('restores the impact warning after %s at ignition', fault => {
  const f = queueBurn();
  f.advance(f.route!.start);
  if (fault === 'nozzle cutoff') f.thermal.nozzle.temperature = 1600;
  else f.propellant = 1;
  const available = fault === 'nozzle cutoff' ? 0 : f.remainingDv;
  expectImpact(f, predictCourse(f, field)!, available);
});

it('cuts a scheduled burn if a last-second spin prevents alignment', () => {
  const f = queueBurn();
  f.advance(f.route!.start - .125);
  f.attitude.omega.y = .1;
  f.attitude.angularMomentum.copy(f.attitude.omega).applyMatrix3(f.properties.inertia);
  const report = predictCourse(f, field)!;
  f.advance(.125);
  expect(f.turnRemaining).toBeGreaterThan(.002);
  expect(f.route).toBeUndefined();
  expectImpact(f, report);
});
