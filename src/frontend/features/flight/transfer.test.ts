import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { courseMargin } from './courseSweep';
import { FlightDirector, type GuidanceInput, type NavBody } from './guidance';
import { MarsFlight, solarField } from './marsFlight';
import { approachRadius, orbitTarget } from './orbitTarget';
import { transfer } from './transfer';

const mars: NavBody = {
  name: 'Mars', centre: new Vector3(), velocity: new Vector3(), mu: 4.283e13, radius: 3_389_500,
};
const earth: NavBody = {
  name: 'Earth', centre: new Vector3(150e9, 0, 0), velocity: new Vector3(), mu: 3.986e14, radius: 6_371_000,
};

function flight(): GuidanceInput {
  const target = { ...earth, velocity: new Vector3(12_000, -35_000, 500) };
  return {
    target, orbit: orbitTarget(target), bodies: [target], position: new Vector3(), velocity: target.velocity.clone(),
    gravity: new Vector3(), bow: new Vector3(1, 0, 0), omega: 0, maxAccel: 147, cruiseAccel: 10,
    turnSeconds: 220, elapsed: 0,
  };
}

describe('Transfer guidance', () => {
  it('steers toward a prograde flyby on both sides of the braking flip', () => {
    const input = flight();
    input.velocity.x += 1e6;
    const prograde = input.bow.clone().cross(input.orbit.normal).normalize();
    const outward = transfer(input);
    const flip = transfer(input, true);
    expect(outward.phase).toBe('Accelerating');
    expect(flip.phase).toBe('Flip to brake');
    expect(outward.direction.dot(prograde)).toBeGreaterThan(0);
    expect(flip.direction.dot(prograde)).toBeGreaterThan(0);
  });

  it('chooses a consistent side for a direct polar approach', () => {
    const input = flight();
    input.bow.copy(input.orbit.normal);
    input.position.copy(input.target.centre).addScaledVector(input.bow, -150e9);
    input.velocity.addScaledVector(input.bow, 1e6);
    const side = transfer(input).direction.projectOnPlane(input.bow);
    expect(side.length()).toBeGreaterThan(1e-5);
    expect(transfer(input, true).direction.dot(side)).toBeGreaterThan(0);
  });

  it('can coast past moving Earth during the flip after a retrograde departure', () => {
    const catalog = createSolarSystemCatalog();
    const solar = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
    const f = new MarsFlight(2461436.5, solar);
    f.setCruiseG(5);
    f.startNavigation('Earth', 'orbit', undefined, true);
    // On this launch date a straight change from retrograde to prograde
    // used to cross the planet as the ship turned for its braking burn.
    f.advance(46_800);
    expect(f.pilot?.phase).toBe('Flip to brake');
    const { range, speed } = f.navigation;
    f.stopNavigation();
    f.advance(range / speed + 600);
    expect(f.impact).toBeNull();
    expect(f.navigation.radialSpeed).toBeGreaterThan(0);
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(courseMargin(earth.radius));
  }, 15_000);

  it('reserves the coast during a flip, using closing speed in the moving target frame', () => {
    const input = flight();
    // The remaining powered braking distance is 495 Mm with 110 s of coast to spare.
    input.position.x = input.target.centre.x - approachRadius(input.orbit) - 506e6;
    input.velocity.x += 100_000;
    const snapshot = structuredClone(input);
    expect(transfer(input).direction.x).toBeCloseTo(-1);
    expect(structuredClone(input)).toEqual(snapshot);
    input.turnSeconds = 80;
    expect(transfer(input).direction.x).toBeCloseTo(1);
    input.velocity.y += 1_000;
    expect(transfer(input).direction.y).toBeLessThan(0);
  });

  it('uses sustained thrust to plan a full-power flip and counts only the remaining turn for impact risk', () => {
    const input = flight();
    input.cruiseAccel = 147;
    input.maxAccel = 50;
    const closing = 4e6;
    input.velocity.x += closing;
    // More than a flip remains before a full-power stop, but less than
    // the planned margin for steering and gravity at the sustained limit.
    const stop = closing ** 2 / (2 * input.maxAccel);
    input.position.x = input.target.centre.x - stop - closing * 300;
    expect(transfer(input)).toMatchObject({ phase: 'Flip to brake', warning: undefined });
    input.position.x += closing * 200;
    input.bow.negate();
    const order = transfer(input);
    expect(order).toMatchObject({ phase: 'Braking', warning: undefined });
    expect(order.acceleration).toBeGreaterThan(.95 * input.maxAccel);
    expect(order.acceleration).toBeLessThanOrEqual(input.maxAccel);
  });

  it('keeps enough braking for capture when cruise is reduced late in the burn', () => {
    const input = flight();
    const distance = 34e6;
    const closing = 100e3;
    input.position.x = input.target.centre.x - approachRadius(input.orbit) - distance;
    input.velocity.x += closing;
    input.bow.negate();
    input.cruiseAccel = 1;
    const order = transfer(input);
    expect(order.phase).toBe('Braking');
    expect(order.direction.x).toBeCloseTo(-1);
    expect(order.acceleration).toBeLessThanOrEqual(input.maxAccel);
    const arrivalSq = closing ** 2 - 2 * order.acceleration * distance;
    expect(arrivalSq).toBeGreaterThan(0);
    expect(arrivalSq).toBeLessThanOrEqual(10_000 ** 2);
  });

  it('holds the braking leg as mass falls, but replans when the pilot requests a faster cruise', () => {
    const input = flight();
    const director = new FlightDirector(input.target, 'orbit');
    input.position.x = input.target.centre.x - approachRadius(input.orbit) - 165e9;
    input.velocity.x += 4e6;
    input.bow.negate();
    input.cruiseAccel = 50;
    input.maxAccel = 49;
    expect(director.update(input)?.phase).toBe('Braking');
    input.maxAccel = 55;
    expect(director.update(input)?.phase).toBe('Braking');
    input.cruiseAccel = 55;
    const order = director.update(input);
    expect(order?.direction.x).toBeCloseTo(1);
    expect(order?.acceleration).toBe(0);
    expect(director.phase).toBe('Aligning');
  });

  it('budgets both powered legs on distant routes', () => {
    const input = flight();
    input.remainingDv = 14e6;
    input.position.x = input.target.centre.x - 7e12;
    const order = transfer(input);
    const peak = Math.sqrt(order.acceleration * 7e12);
    expect(2 * peak).toBeLessThan(input.remainingDv);
    expect(2 * peak).toBeGreaterThan(.9 * input.remainingDv);
  });

  it('diverts from a head-on solar pass, even along the pole', () => {
    const input = flight();
    input.target = { ...earth, centre: new Vector3(0, 0, 200e9) };
    input.bodies = [input.target, {
      name: 'Sun', centre: new Vector3(0, 0, 80e9), velocity: new Vector3(), mu: 1.327e20, radius: 696e6,
    }];
    input.velocity.set(0, 0, 1e6);
    const order = transfer(input);
    expect(order.phase).toContain('Sun');
    expect(order.direction.length()).toBeCloseTo(1);
    expect(Math.abs(order.direction.y)).toBeGreaterThan(.1);
  });

  it('clears Mars when the destination is directly behind it', () => {
    const behind = { ...earth, centre: earth.centre.clone().negate() };
    const f = new MarsFlight(J2000_JD, () => [mars, behind]);
    f.startNavigation('Earth');
    f.advance(7500);
    expect(f.impact).toBeNull();
    expect(f.altitude).toBeGreaterThan(100e6);
    expect(f.velocity.x).toBeLessThan(0);
  });

  it('brakes transverse motion inside the approach radius when too fast to capture', () => {
    const input = flight();
    input.position.x = input.target.centre.x - 100e6;
    input.velocity.y += 50_000;
    const order = transfer(input);
    expect(order.direction.y).toBeCloseTo(-1);
    expect(order.acceleration).toBe(input.maxAccel);
  });

  it('damps a fast sideways pass just outside handoff without repeatedly reversing thrust', () => {
    const f = new MarsFlight(J2000_JD, () => [mars, earth]);
    f.position.copy(earth.centre).add(new Vector3(-129e6, 0, 0));
    f.velocity.set(10_000, 100_000, 0);
    f.setCruiseG(15);
    f.startNavigation('Earth');
    let flips = 0;
    for (let t = 0; t < 7200 && f.pilot?.active; t += 10) {
      const previous = f.pilot.phase;
      f.advance(10);
      if (f.pilot.phase === 'Flip to brake' && f.pilot.phase !== previous) flips++;
    }
    expect(flips).toBeLessThanOrEqual(1);
    expect(f.impact).toBeNull();
    expect(f.pilot?.complete).toBe(true);
  });

  it('warns and steers around Earth when there is too little room for a head-on stop', () => {
    const f = new MarsFlight(J2000_JD, () => [mars, earth]);
    f.position.copy(earth.centre).add(new Vector3(125e6, 0, 0));
    f.velocity.set(-180_000, 0, 0);
    f.startNavigation('Earth');
    expect(f.pilot?.warning).toMatch(/impact/i);
    f.advance(36_000);
    expect(f.impact).toBeNull();
    expect(f.pilot?.complete).toBe(true);
  });
});
