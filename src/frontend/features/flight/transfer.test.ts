import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import type { GuidanceInput, NavBody } from './guidance';
import { MarsFlight } from './marsFlight';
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
