import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD, julianDateFromUnixMs, utcJulianDateToTdb } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { autoTurn } from './autoTurn';
import type { GuidanceInput, NavBody } from './guidance';
import { MarsFlight, solarField } from './marsFlight';

const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));

const earth: NavBody = {
  name: 'Earth', centre: new Vector3(0, 3e11, 0), velocity: new Vector3(31000, 12000, -500),
  mu: 3.986e14, radius: 6_371_000,
};

function flight(offset: Vector3, relative: Vector3): GuidanceInput {
  return {
    position: earth.centre.clone().add(offset), velocity: earth.velocity.clone().add(relative),
    target: earth, bodies: [earth], orbit: { radius: 42_164_000, normal: new Vector3(0, 0, 1), label: 'GEO' },
    bow: new Vector3(1, 0, 0), omega: 0, gravity: new Vector3(), maxAccel: 147, cruiseAccel: 9.81,
    turnSeconds: 220, elapsed: 0,
  };
}

describe('Auto turn', () => {
  it('does not mistake roundoff in a tangential burn for a descent', () => {
    const input = flight(new Vector3(1, 3, 19).setLength(6.8e6), new Vector3());
    const offset = input.position.clone().sub(earth.centre);
    input.velocity.add(input.orbit.normal.clone().cross(offset).setLength(-4000));
    const order = autoTurn(input);
    expect(order.direction.dot(offset.clone().normalize())).toBeCloseTo(0, 12);
    expect(order.warning).toBeUndefined();
  });

  it('tracks the moving planet after an overshoot and coasts until the bow settles', () => {
    const relative = new Vector3(30000, -40000, 0);
    const input = flight(new Vector3(5e9, 0, 0), relative);
    const snapshot = structuredClone(input);
    const order = autoTurn(input);
    expect(structuredClone(input)).toEqual(snapshot);
    expect(order.direction.distanceTo(relative.normalize().negate())).toBeLessThan(1e-12);
    expect(order.acceleration).toBe(0);
    input.bow.copy(order.direction);
    input.omega = .03;
    expect(autoTurn(input).acceleration).toBe(0);
    input.omega = 0;
    expect(autoTurn(input).acceleration).toBe(input.maxAccel);
    input.target = { ...earth, velocity: earth.velocity.clone().add(new Vector3(0, 10_000, 0)) };
    expect(autoTurn(input).direction.angleTo(order.direction)).toBeGreaterThan(.05);
  });

  it('tapers the last burn without reversing even at the longest guidance interval', () => {
    const input = flight(new Vector3(5e9, 0, 0), new Vector3(-500, 0, 0));
    for (let i = 0; i < 20; ++i) {
      const order = autoTurn(input);
      if (order.complete) break;
      expect(order.acceleration).toBeLessThan(input.maxAccel);
      input.velocity.addScaledVector(order.direction, 5 * order.acceleration);
      expect(input.velocity.x).toBeLessThanOrEqual(earth.velocity.x);
    }
    expect(autoTurn(input)).toMatchObject({ acceleration: 0, complete: true });
    expect(input.velocity.distanceTo(earth.velocity)).toBeLessThan(5);
    input.velocity.copy(earth.velocity);
    expect(autoTurn(input).direction.length()).toBeCloseTo(1);
  });

  it.each([earth.radius + 10, 8e6, 300e6])('leaves a circular polar orbit alone at radius %i m', range => {
    const input = flight(new Vector3(range, 0, 0), new Vector3(0, 0, -Math.sqrt(earth.mu / range)));
    const order = autoTurn(input);
    expect(order).toMatchObject({ acceleration: 0, complete: true, phase: 'Level off complete' });
    if (range === earth.radius + 10) expect(order.warning).toMatch(/clearance/i);
    else expect(order.warning).toBeUndefined();
  });

  it('warns at cutoff when a late Mars recovery still crosses the clearance margin', () => {
    const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 42828.37362e9 };
    const f = new MarsFlight(J2000_JD, () => [mars]);
    f.steer('inward');
    f.advance(180);
    f.demand = 5;
    f.advance(45);
    f.demand = 0;
    f.advance(220);
    f.startNavigation('Mars', 'brake');
    for (let i = 0; i < 600 && f.pilot?.active; i++) f.advance(.5);
    expect(f.altitude).toBeGreaterThan(.02 * mars.radius);
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(0);
    expect(f.navigation.periapsisAltitude).toBeLessThan(.02 * mars.radius);
    expect(f.pilot).toMatchObject({ complete: true, phase: 'Level off complete' });
    expect(f.pilot?.warning).toMatch(/clearance/i);
    expect(f.demand).toBe(0);
  });

  it('does not mistake a passing velocity match outside the Hill sphere for orbit', () => {
    const range = 1e11;
    const input = flight(new Vector3(range, 0, 0), new Vector3(0, Math.sqrt(earth.mu / range), 0));
    input.bodies.push({ name: 'Sun', centre: new Vector3(), velocity: new Vector3(), radius: 7e8, mu: 1.327e20 });
    expect(autoTurn(input).complete).toBeFalsy();
  });

  it('keeps orbital speed in strong gravity even beyond the usual approach radius', () => {
    const f = new MarsFlight(J2000_JD, field);
    const target = f.navBody('Jupiter')!;
    const range = 500e6;
    f.position.copy(target.centre).add(new Vector3(range, 0, 0));
    f.velocity.copy(target.velocity).add(new Vector3(0, Math.sqrt(target.mu / range), 0));
    f.startNavigation('Jupiter', 'brake');
    expect(f.pilot?.complete).toBe(true);
    f.velocity.y += 3000;
    f.startNavigation('Jupiter', 'brake');
    f.advance(600);
    expect(f.pilot?.complete).toBe(true);
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(400e6);
  });

  it('builds a safe tangential component on a radial approach, including over a pole', () => {
    const input = flight(new Vector3(0, 0, 42e6), new Vector3(0, 0, -9000));
    const order = autoTurn(input);
    expect(order.direction.length()).toBeCloseTo(1);
    expect(order.direction.z).toBeGreaterThan(.9);
    expect(order.direction.z).toBeLessThan(1);
    input.position.copy(earth.centre).add(new Vector3(0, 0, 7e6));
    input.bow.set(0, 0, -1);
    expect(autoTurn(input).warning).toBeTruthy();
  });

  it('turns and brakes after passing Earth, then cuts thrust without reversing', () => {
    const f = new MarsFlight(J2000_JD, field);
    const target = f.navBody('Earth')!;
    f.position.copy(target.centre).addScaledVector(f.bow, 1e9);
    f.velocity.copy(target.velocity).addScaledVector(f.bow, 50_000);
    f.startNavigation('Earth', 'brake');
    f.advance(30);
    expect(f.rcsPropellant).toBeGreaterThan(0);
    expect(f.spentDv).toBe(0);
    expect(f.turnRemaining).toBeGreaterThan(1);
    f.advance(240);
    expect(f.spentDv).toBeGreaterThan(0);
    for (let i = 0; i < 100 && f.pilot?.active; i++) f.advance(5);
    expect(f.pilot).toMatchObject({ active: false, complete: true });
    expect(f.demand).toBe(0);
    expect(f.navigation.speed).toBeLessThan(5);
    expect(f.navigation.radialSpeed).toBeGreaterThan(0);
  });

  it('allows Mars to clear before a burn that would otherwise head through it', () => {
    const date = utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(2026, 11, 19)));
    const f = new MarsFlight(date, field);
    f.startNavigation('Earth', 'brake');
    f.advance(300);
    expect(f.spentDv).toBe(0);
    for (let i = 0; i < 900 && f.pilot?.active; i++) {
      f.advance(5);
      expect(f.altitude).toBeGreaterThan(300_000);
    }
    expect(f.pilot?.complete).toBe(true);
    expect(f.navigation.speed).toBeLessThan(6);
  });

  it('leaves a radial arrival in a clear local orbit with no transfer to the GEO ring', () => {
    const f = new MarsFlight(J2000_JD, field);
    const target = f.navBody('Earth')!;
    f.position.copy(target.centre).add(new Vector3(30e6, 0, 0));
    f.velocity.copy(target.velocity).add(new Vector3(-9000, 0, 0));
    f.startNavigation('Earth', 'brake');
    f.advance(3600);
    expect(f.pilot?.complete).toBe(true);
    expect(f.impact).toBeNull();
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(20e6);
    expect(f.navigation.range).toBeLessThan(32e6);
  });
});
