import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { massProperties } from './massProperties';
import { approachRadius, orbitTarget } from './orbitTarget';
import { kite } from './vehicles';

const mars = { name: 'Mars', centre: new Vector3(), mu: 4.283e13, radius: 3_389_500 };
const earth = {
  name: 'Earth', centre: new Vector3(150e9, 0, 0), velocity: new Vector3(), mu: 3.986e14, radius: 6_371_000,
};

function inbound(range: number, speed: number) {
  const flight = new MarsFlight(J2000_JD, () => [mars, earth], kite);
  flight.position.copy(earth.centre).addScaledVector(flight.bow, -range);
  flight.velocity.copy(flight.bow).multiplyScalar(speed);
  return flight;
}

it('uses Kite’s own flip time when scheduling a full-power transfer burn', () => {
  const speed = 100_000;
  const braking = .98 * kite.maxGravityG * kite.standardGravity;
  // Leave 120 s of coasting room in addition to the burn down to 10 km/s.
  const room = 120 * speed + (speed ** 2 - 10_000 ** 2) / (2 * braking);
  const flight = inbound(approachRadius(orbitTarget(earth)) + room, speed);
  flight.setCruiseG(kite.maxGravityG);
  flight.startNavigation('Earth');
  expect(flight.pilot?.phase).toBe('Accelerating');
  expect(flight.gravity).toBeGreaterThan(9.9);
  flight.advance(120);
  expect(flight.pilot?.phase).toBe('Braking');
  expect(flight.bow.dot(flight.velocity)).toBeLessThan(0);
  expect(flight.gravity).toBeGreaterThan(9);
});

it('distinguishes a safe auto turn from a late one on a radial approach', () => {
  const flight = inbound(15e6, 30_000);
  flight.startNavigation('Earth', 'brake');
  expect(flight.pilot?.warning).toBeUndefined();
  expect(flight.demand).toBe(0);
  flight.advance(60);
  expect(flight.gravity).toBeGreaterThan(0);
  flight.advance(600);
  expect(flight.pilot?.complete).toBe(true);
  expect(flight.navigation.periapsisAltitude).toBeGreaterThan(0);

  const late = inbound(15e6, 45_000);
  late.startNavigation('Earth', 'brake');
  expect(late.pilot?.warning).toMatch(/impact/i);
});

it('warns before the turn when building orbital speed leaves too little thrust to stop descent', () => {
  const flight = inbound(6.8e6, 5_000);
  flight.startNavigation('Earth', 'brake');
  expect(flight.pilot?.phase).toBe('Turning for orbit');
  expect(flight.pilot?.warning).toMatch(/impact/i);
  expect(flight.demand).toBe(0);
});

it('keeps the impact warning during a late orbit capture', () => {
  const flight = inbound(8e6, 16_000);
  flight.startNavigation('Earth');
  expect(flight.pilot?.phase).toBe('Orbit capture');
  expect(flight.pilot?.warning).toMatch(/impact/i);
  expect(flight.demand).toBe(0);
});

it('finishes a partial steering pulse and drops out of guidance on depletion', () => {
  const flight = inbound(15e6, 30_000);
  const fuel = .000175; // Less than one half-second guidance step at full RCS flow.
  flight.propellant = fuel;
  flight.properties = massProperties(fuel, 0, 0, true, kite);
  flight.startNavigation('Earth', 'brake');
  let pulse = 0;
  flight.advance(.5, (_, dt) => { pulse += dt; });
  expect(pulse).toBeCloseTo(fuel / flight.attitude.maxFlow, 12);
  expect(flight.rcsPropellant).toBeCloseTo(fuel, 12);
  expect(flight.propellant).toBe(0);
  expect(flight.attitude.omega.length()).toBeGreaterThan(0);
  expect(flight.pilot).toMatchObject({ active: false, complete: false });
  flight.refillPropellant();
  flight.advance(1);
  expect(flight.spentDv).toBe(0);
  expect(flight.pilot?.active).toBe(false);
});
