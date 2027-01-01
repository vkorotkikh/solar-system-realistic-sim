import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { capture } from './capture';
import type { GuidanceInput, NavBody } from './guidance';
import { MarsFlight } from './marsFlight';
import { orbitTarget } from './orbitTarget';

const mars = { name: 'Mars', centre: new Vector3(), velocity: new Vector3(), radius: 3_389_500, mu: 4.282837362e13 };
const earth = { name: 'Earth', centre: new Vector3(), velocity: new Vector3(), radius: 6_371_000, mu: 3.986e14 };

function expectOrbit(f: MarsFlight, body: NavBody) {
  const { radius, normal } = orbitTarget(body);
  const velocity = normal.clone().cross(f.position).setLength(Math.sqrt(body.mu / radius));
  expect(f.impact).toBeNull();
  expect(f.pilot).toMatchObject({ active: false, complete: true });
  expect(f.demand).toBe(0);
  expect(f.spentDv).toBeGreaterThan(0);
  expect(Math.abs(f.position.length() - radius)).toBeLessThan(.001 * radius);
  expect(Math.abs(f.position.dot(normal))).toBeLessThan(.001 * radius);
  expect(f.velocity.distanceTo(velocity)).toBeLessThan(1);
}

describe('Equatorial orbit capture', () => {
  it.each([.05, 5])('keeps a flyby open through the final %s g descent to low Earth orbit', g => {
    const f = new MarsFlight(J2000_JD, () => [earth]);
    const { normal } = orbitTarget(earth, true);
    const radial = normal.clone().cross(new Vector3(1, 0, 0)).normalize();
    const tangent = normal.clone().cross(radial);
    // Start just inside handoff on a free pass 500 km above Earth. Solve
    // for transverse velocity from the energy and angular momentum at periapsis.
    const range = 119e6, miss = earth.radius + 500_000;
    const inward = g < 1 ? 2_000 : 10_000;
    const across = miss * Math.sqrt((inward ** 2 + 2 * earth.mu * (1 / miss - 1 / range)) / (range ** 2 - miss ** 2));
    f.position.copy(radial).multiplyScalar(range);
    f.velocity.copy(tangent).multiplyScalar(across).addScaledVector(radial, -inward);
    f.setCruiseG(g);
    f.startNavigation('Earth', 'orbit', undefined, true);
    let minimum = Infinity;
    while (f.pilot?.active && !f.impact && f.elapsed < 40_000) {
      f.advance(10);
      minimum = Math.min(minimum, f.navigation.periapsisAltitude!);
    }
    expect(minimum).toBeGreaterThan(100_000);
    expect(f.impact).toBeNull();
    expect(f.pilot?.complete).toBe(true);
    expect(Math.abs(f.altitude - 400_000)).toBeLessThan(1_000);
  });

  it('preserves a safe coasting pass if thrust is lost while the bow is still turning', () => {
    const f = new MarsFlight(J2000_JD, () => [earth]);
    f.position.set(120e6, 0, 0);
    f.velocity.set(-10_000, -830, 0);
    f.setCruiseG(15);
    f.startNavigation('Earth', 'orbit', undefined, true);
    f.advance(127);
    expect(f.spentDv).toBeGreaterThan(0);
    f.stopNavigation();
    f.advance(15_000);
    expect(f.impact).toBeNull();
    expect(f.navigation.radialSpeed).toBeGreaterThan(0);
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(100_000);
  });

  it.each([150_000, 500_000])('retains a safe coast when reversing a retrograde orbit at %i m', altitude => {
    const f = new MarsFlight(J2000_JD, () => [earth]);
    const normal = orbitTarget(earth).normal;
    const radius = earth.radius + altitude;
    f.position.set(1, 0, 0).projectOnPlane(normal).setLength(radius);
    f.velocity.crossVectors(f.position, normal).setLength(Math.sqrt(earth.mu / radius));
    f.startNavigation('Earth', 'orbit', undefined, true);
    let minimum = Infinity;
    while (f.pilot?.active && !f.impact && f.elapsed < 18_000) {
      f.advance(10);
      minimum = Math.min(minimum, f.navigation.periapsisAltitude!);
    }
    expect(minimum).toBeGreaterThan(100_000);
    expect(f.pilot?.complete).toBe(true);
    expect(f.position.clone().cross(f.velocity).normalize().dot(normal)).toBeCloseTo(1, 5);
  });

  it('requires the full prograde velocity relative to the moving planet', () => {
    const target = { ...earth, centre: new Vector3(2e11, 1e11, -4e9), velocity: new Vector3(-21e3, 8e3, 300) };
    const orbit = orbitTarget(target);
    const offset = orbit.normal.clone().cross(new Vector3(1, 0, 0)).setLength(orbit.radius);
    const prograde = orbit.normal.clone().cross(offset).setLength(Math.sqrt(target.mu / orbit.radius));
    const state: GuidanceInput = {
      target, orbit, bodies: [target], elapsed: 0, position: target.centre.clone().add(offset),
      velocity: target.velocity.clone().add(prograde), bow: prograde.clone().normalize(), omega: 0,
      gravity: offset.clone().setLength(-target.mu / orbit.radius ** 2),
      maxAccel: 147, cruiseAccel: 9.81, turnSeconds: 220,
    };
    expect(capture(state)).toMatchObject({ complete: true, acceleration: 0 });
    const retrograde = target.velocity.clone().sub(prograde);
    expect(capture({ ...state, velocity: retrograde }).complete).toBeFalsy();
    const tilted = target.velocity.clone().add(prograde.clone().applyAxisAngle(offset.normalize(), .1));
    expect(capture({ ...state, velocity: tilted }).complete).toBeFalsy();
  });

  it('raises the initial Mars orbit and coasts in the equatorial plane', () => {
    const f = new MarsFlight(J2000_JD, () => [mars]);
    f.startNavigation('Mars');
    f.advance(7200);
    expectOrbit(f, mars);
    const spent = f.spentDv;
    f.advance(7200);
    expect(f.spentDv).toBe(spent);
    expectOrbit(f, mars);
  });

  it('brakes an inbound polar trajectory before turning into the equatorial orbit', () => {
    const f = new MarsFlight(J2000_JD, () => [earth]);
    const { normal } = orbitTarget(earth);
    f.position.copy(normal).setLength(earth.radius + 25e6);
    f.velocity.copy(normal).setLength(-20_000);
    f.startNavigation('Earth');
    f.advance(12_000);
    expectOrbit(f, earth);
  });
});
