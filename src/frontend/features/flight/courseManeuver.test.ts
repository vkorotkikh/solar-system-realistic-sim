import { Line3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import type { CourseForecast, CoursePoint } from './courseTypes';
import { predictCourse } from './flightCourse';
import { MarsFlight, type Source } from './marsFlight';
import { arsia } from './vehicles';

// Zero gravity isolates what the pilot's burn can change during a 400 s descent.
const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 };
const field = () => [mars];
const gravity = () => [{ ...mars, mu: 42828.37362e9 }];

function approach(vehicle = arsia) {
  const f = new MarsFlight(J2000_JD, field, vehicle);
  f.position.set(mars.radius + 200_000, 0, 0);
  f.velocity.set(-500, 0, 0);
  f.steer('manual');
  return f;
}

// Check every segment independently, including between propagated samples.
function clearance(path: CoursePoint[], body: Source) {
  let minimum = Infinity;
  for (let i = 1; i < path.length; i++) {
    const step = new Line3(path[i - 1].position, path[i].position);
    const near = step.closestPointToPoint(body.centre, true, new Vector3());
    minimum = Math.min(minimum, near.distanceTo(body.centre) - body.radius);
  }
  return minimum;
}

// Accepting a route replaces the queued orientation. The pilot still controls ignition and cutoff.
function flyBurn(f: MarsFlight, report: CourseForecast) {
  const route = report.alternative!;
  expect(route?.burn).toBeDefined();
  const { yaw, pitch, delay, gravityG, duration } = route.burn!;
  for (const angle of [yaw, pitch]) {
    const steps = angle / (Math.PI / 36);
    expect(steps).toBeCloseTo(Math.round(steps), 10);
  }
  f.demand = 0;
  f.steer('manual');
  f.nudge(yaw, pitch);
  expect(f.aim.distanceTo(route.direction!)).toBeLessThan(1e-10);
  f.advance(delay);
  expect(f.bow.angleTo(route.direction!)).toBeLessThan(.001);
  f.demand = gravityG;
  f.advance(duration);
  f.demand = 0;
  f.advance(report.horizon - delay - duration);
  expect(f.impact).toBeNull();
}

describe('collision avoidance maneuvers', () => {
  it('clears Mars when the suggested turn and timed burn are flown under gravity', () => {
    const f = new MarsFlight(J2000_JD, gravity);
    const outward = new Vector3(-3, 6, 2).normalize();
    f.position.copy(outward).multiplyScalar(mars.radius + 420_000);
    f.velocity.copy(outward).multiplyScalar(-200);
    const report = predictCourse(f, gravity)!;
    expect(report.hazard?.kind).toBe('impact');
    const route = report.alternative!;
    expect(route.path[0]).toMatchObject({ time: 0, position: f.position, referenceCentre: mars.centre });
    expect(route.path.at(-1)?.time).toBe(report.horizon);
    expect(route.clearance).toBeCloseTo(clearance(route.path, mars));
    expect(route.clearance).toBeGreaterThan(.02 * mars.radius);
    expect(f.demand).toBe(0);

    flyBurn(f, report);
    const flownClearance = Math.min(...f.trail.map(p => p.length())) - f.marsRadius;
    expect(flownClearance).toBeGreaterThan(.02 * mars.radius);
    expect(f.position.distanceTo(route.path.at(-1)!.position)).toBeLessThan(5);
  });

  it.each([
    { seconds: 45, demand: 0 },
    { seconds: 45, demand: 5 },
    { seconds: 70, demand: 0 },
  ])('recovers a bound orbit after $seconds s inward with $demand g selected', ({ seconds, demand }) => {
    const f = new MarsFlight(J2000_JD, gravity);
    f.steer('inward');
    f.advance(160);
    f.demand = 5;
    f.advance(seconds);
    f.demand = demand;
    const report = predictCourse(f, gravity)!;
    expect(report.hazard).toMatchObject({ body: { name: 'Mars' }, kind: 'impact' });
    expect(f.demand).toBe(demand);
    flyBurn(f, report);

    // An outward burn alone can stay clear for 600 s but return to strike Mars later.
    const { speed, escapeSpeed, periapsisAltitude } = f.navigation;
    expect(speed).toBeLessThan(escapeSpeed);
    expect(periapsisAltitude).toBeGreaterThan(.02 * mars.radius);
    expect(clearance(report.alternative!.path, mars)).toBeGreaterThan(.02 * mars.radius);
  });

  it('improves a close flyby that misses the surface but enters the guard', () => {
    const f = approach();
    f.position.set(mars.radius + 30_000, 0, -1_000_000);
    f.velocity.set(0, 0, 2_500);
    const report = predictCourse(f, field)!;
    expect(report.hazard).toMatchObject({ kind: 'proximity', clearance: 30_000, time: 400 });
    expect(clearance(report.alternative!.path, mars)).toBeGreaterThan(.02 * mars.radius);
  });

  it('offers a coast when continued braking would reverse into Mars, unless that coast is obstructed', () => {
    const f = approach();
    f.velocity.negate();
    f.setBrakes(true);
    f.advance(arsia.brakes!.travelSeconds);
    const report = predictCourse(f, field)!;
    expect(report.mode).toBe('hold');
    expect(report.hazard?.body.name).toBe('Mars');
    expect(report.alternative?.direction).toBeNull();
    expect(report.alternative?.burn).toBeUndefined();
    expect(report.alternative?.action).toMatch(/coast/i);
    const coast = f.position.clone().addScaledVector(f.velocity, report.horizon);
    expect(report.alternative!.path.at(-1)!.position.distanceTo(coast)).toBeLessThan(1e-6);
    expect(f.brakesSelected).toBe(true);

    // A second body grazes the coast's guard without a physical collision.
    const centre = f.position.clone().addScaledVector(f.velocity, 200);
    centre.z += 1_250;
    const blocker = { name: 'Obstacle', centre, radius: 1_000, mu: 0 };
    const revised = predictCourse(f, () => [mars, blocker])!;
    expect(revised.hazard?.body.name).toBe('Mars');
    const detour = revised.alternative!;
    expect(detour.direction).not.toBeNull();
    expect(detour.path.at(-1)?.time).toBe(revised.horizon);
    expect(clearance(detour.path, blocker)).toBeGreaterThan(500);
    expect(clearance(detour.path, mars)).toBeGreaterThan(.02 * mars.radius);
  });

  it('can replace a queued manual turn with a flyable route while the hull is turning', () => {
    const f = approach();
    f.nudge(Math.PI, 0);
    f.advance(20);
    const queued = f.manualAttitude;
    const report = predictCourse(f, field)!;
    expect(report.hazard?.kind).toBe('impact');
    expect(f.manualAttitude).toEqual(queued);
    expect(f.turnRemaining).toBeGreaterThan(0);
    flyBurn(f, report);
    expect(f.altitude).toBeGreaterThan(.02 * mars.radius);
  });

  it('keeps a coast when a still-closing orbit turns safely beyond the horizon', () => {
    const f = new MarsFlight(J2000_JD, gravity);
    f.steer('inward');
    f.advance(150);
    f.demand = 5;
    f.advance(10);
    const report = predictCourse(f, gravity)!;
    expect(report.hazard?.kind).toBe('impact');
    expect(report.alternative?.direction).toBeNull();
    f.demand = 0;
    f.advance(report.horizon);
    expect(f.navigation.radialSpeed).toBeLessThan(0);
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(400_000);
  });

  it('rejects a burn that just postpones the impact beyond the forecast horizon', () => {
    const f = approach({ ...arsia, maxGravityG: 2 });
    f.position.x = mars.radius + 29_000_000;
    f.velocity.x = -50_000;
    const report = predictCourse(f, field)!;
    expect(report.hazard).toMatchObject({ kind: 'impact', time: 580 });
    expect(report.alternative).toBeUndefined();
  });

  it.each([
    { reason: 'insufficient rated thrust', thrustN: 10e6 },
    { reason: 'nearly empty tanks', propellant: 1 },
    { reason: 'imminent contact', speed: 50_000 },
  ])('keeps the warning without a route for $reason', ({ thrustN, propellant, speed }) => {
    const f = approach({ ...arsia, thrustN: thrustN ?? arsia.thrustN });
    if (propellant) f.propellant = propellant;
    if (speed) f.velocity.x = -speed;
    const report = predictCourse(f, field)!;
    expect(report.hazard?.kind).toBe('impact');
    expect(report.alternative).toBeUndefined();
  });
});
