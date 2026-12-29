import { Line3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import type { CoursePoint } from './courseTypes';
import { predictCourse } from './flightCourse';
import { MarsFlight, type Source } from './marsFlight';
import { arsia } from './vehicles';

// Zero gravity isolates what the pilot's burn can change during a 400 s descent.
const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 };
const field = () => [mars];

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

describe('collision avoidance maneuvers', () => {
  it('clears Mars when the displayed steering steps and timed burn are flown under gravity', () => {
    const gravity = () => [{ ...mars, mu: 42828.37362e9 }];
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

    // Replay A then W in the controller's 5° increments about the ship's local axes.
    const command = route.action.match(/Manual A×5 W×3 · \+(\d+)s ([\d.]+)g × (\d+)s/);
    expect(command).not.toBeNull();
    const [, delay, gravityG, duration] = command!.map(Number);
    f.steer('manual');
    for (let i = 0; i < 5; i++) f.nudge(Math.PI / 36, 0);
    for (let i = 0; i < 3; i++) f.nudge(0, Math.PI / 36);
    expect(f.aim.distanceTo(route.direction!)).toBeLessThan(1e-10);
    f.advance(delay);
    expect(f.bow.angleTo(route.direction!)).toBeLessThan(.001);
    f.demand = gravityG;
    f.advance(duration);
    f.demand = 0;
    f.advance(report.horizon - f.elapsed);
    expect(f.impact).toBeNull();
    const flownClearance = Math.min(...f.trail.map(p => p.length())) - f.marsRadius;
    expect(flownClearance).toBeGreaterThan(.02 * mars.radius);
    expect(f.position.distanceTo(route.path.at(-1)!.position)).toBeLessThan(5);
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

  it('withholds steering instructions when queued turns would change the commanded axes', () => {
    const f = approach();
    f.nudge(Math.PI, 0);
    const report = predictCourse(f, field)!;
    expect(report.hazard?.kind).toBe('impact');
    expect(report.alternative).toBeUndefined();
  });

  it('keeps a coast when a still-closing orbit turns safely beyond the horizon', () => {
    const gravity = () => [{ ...mars, mu: 42828.37362e9 }];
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
