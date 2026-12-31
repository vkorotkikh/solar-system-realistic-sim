import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { damagePresets } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { scirocco } from './vehicles';

// Start aligned with a distant target so a turn cannot mask a throttle change.
const field = () => [
  { name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 },
  { name: 'Earth', centre: new Vector3(1e11, 0, 0), mu: 3.986e14, radius: 6_371_000 },
];
const carrier = () => new MarsFlight(J2000_JD, field, scirocco);
const [driveHit, tankHit, , axialHit] = damagePresets.map(preset => ({ ...preset, kind: 'rail' as const }));

it('compensates for a damaged drive up to the reduced cruise ceiling', () => {
  const f = carrier();
  f.startNavigation('Earth');
  // Pass forward of the nacelle buffer to isolate drive authority from fuel loss.
  f.simulateHit({ ...driveHit, origin: [62, 70, 32] });
  expect(f.leakKgS).toBe(0);
  expect(f.demand).toBeGreaterThan(f.cruiseG);
  expect(f.gravity).toBeCloseTo(f.cruiseG, 6);

  f.setCruiseG(scirocco.maxGravityG);
  f.advance(10);
  expect(f.sustainedGravity).toBeLessThan(f.cruiseG);
  expect(f.gravity).toBeCloseTo(f.sustainedGravity, 6);
  expect(f.spentDv).toBeCloseTo(10 * f.sustainedGravity * scirocco.standardGravity, 5);

  // A paused repair must remove the extra throttle immediately.
  f.setCruiseG(1);
  expect(f.demand).toBeGreaterThan(f.cruiseG);
  f.repairDamage();
  expect(f.demand).toBeCloseTo(f.cruiseG, 6);
  expect(f.gravity).toBeCloseTo(f.cruiseG, 6);
});

it('reserves braking fuel when the Drive 1 hit also punctures its nacelle buffer', () => {
  const f = carrier();
  f.startNavigation('Earth');
  f.setCruiseG(scirocco.maxGravityG);
  const hit = f.simulateHit(driveHit)!;
  const leak = hit.affected.find(part => part.id === 'tank5')!.loss;
  expect(f.leakKgS).toBeCloseTo(leak * scirocco.tanks[4].capacityKg / 1800, 8);
  expect(f.gravity).toBeGreaterThan(0);
  expect(f.gravity).toBeLessThan(f.sustainedGravity);
  f.repairDamage();
  expect(f.leakKgS).toBe(0);
  expect(f.gravity).toBeCloseTo(f.cruiseG, 6);
});

it.each(['orbit', 'brake'] as const)('disengages %s guidance on drive loss and stays on coast after repair', mode => {
  const f = carrier();
  f.velocity.x = -40;
  f.startNavigation('Earth', mode);
  expect(f.gravity).toBeGreaterThan(0);
  f.simulateHit(axialHit);
  f.simulateHit(axialHit);
  expect(f.driveOffline).toBe(true);
  expect(f.remainingDv).toBe(0);
  expect(f.pilot?.active).toBe(false);

  f.startNavigation('Earth', mode);
  f.demand = 1;
  f.advance(30);
  expect(f.pilot?.active).toBe(false);
  expect(f.demand).toBe(0);
  expect(f.damage!.pressure).toBeLessThan(1);
  f.repairDamage();
  f.advance(5);
  expect(f.spentDv).toBe(0);
  f.startNavigation('Earth', mode);
  expect(f.pilot?.active).toBe(true);
});

it('ends guidance when a tank breach drains the last fuel inside a fast-forward step', () => {
  const f = carrier();
  f.steer('manual');
  f.simulateHit(tankHit);
  f.advance(f.endurance - 2.5);
  f.startNavigation('Earth');
  expect(f.pilot?.active).toBe(true);
  const powered = f.endurance;
  const acceleration = f.gravity * scirocco.standardGravity;
  expect(acceleration).toBeGreaterThan(0);
  expect(powered).toBeGreaterThan(0);
  expect(powered).toBeLessThan(2.5);
  f.advance(90);
  expect(f.propellant).toBe(0);
  expect(f.pilot?.active).toBe(false);
  expect(f.spentDv).toBeCloseTo(powered * acceleration, 6);
  f.refillPropellant();
  expect(f.gravity).toBe(0);
  expect(f.pilot?.active).toBe(false);
});

it('keeps venting but rejects new hits until the dropship clears the bay', () => {
  const f = carrier();
  f.steer('manual');
  f.simulateHit(tankHit);
  f.advance(60);
  const { propellant, leakKgS } = f;
  expect(leakKgS).toBeGreaterThan(0);
  expect(f.launchDrop(1)).toBeUndefined();
  expect(f.simulateHit(driveHit)).toBeNull();
  f.advance(5);
  expect(f.simulateHit(driveHit)).toBeNull();
  f.advance(6);
  expect(f.propellant).toBeCloseTo(propellant - 11 * leakKgS, 5);
  expect(f.damage!.history).toHaveLength(1);
  const boat = f.dropships[1]!;
  const velocity = boat.velocity.clone();
  expect(f.simulateHit(driveHit)).toBeTruthy();
  expect(boat.velocity).toEqual(velocity);
});
