import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { KITE } from './bayDynamics';
import { MarsFlight, solarField } from './marsFlight';
import { massProperties } from './massProperties';
import { kite } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];
const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));

it('gives a fully loaded Kite the same mass distribution in flight as in the berth', () => {
  const flight = new MarsFlight(J2000_JD, free, kite);
  expect(flight.mass).toBe(KITE.massKg);
  expect(flight.properties.mass).toBe(KITE.massKg);
  const { com, inertia } = flight.properties;
  expect(com.x).toBeCloseTo(0, 12);
  expect(com.y).toBeCloseTo(0, 12);
  expect(com.z - KITE.lengthM / 2).toBeCloseTo(KITE.comOffsetZM, 12);
  for (const [i, value] of inertia.elements.entries()) {
    const expected = i % 4 === 0 ? KITE.specificInertiaM2[i / 4] : 0;
    expect(value / KITE.massKg).toBeCloseTo(expected, 10);
  }
  expect(flight.bay.attached).toBe(false);
  expect(flight.operateBay('launch')).toMatch(/no rear hangar/);
  expect(flight.brakeMaxG).toBe(0);
});

it('keeps six aboard after draining the four stores and charges one drive for the burn', () => {
  const empty = massProperties(0, 0, 0, true, kite);
  expect(kite.crew.complement).toBe(6);
  expect(kite.crew.berthsPerDeck).toEqual([2, 4]);
  expect(empty.mass).toBe(kite.dryMassKg + 600);
  expect(empty.mass).toBe(KITE.massKg - 200_000);
  expect(empty.inertia.determinant()).toBeGreaterThan(0);
  expect(kite.nozzles).toEqual([[0, 0]]);
  const flight = new MarsFlight(J2000_JD, free, kite);
  flight.steer('manual');
  flight.demand = 15;
  expect(flight.sustainedGravity).toBeCloseTo(10);
  flight.advance(600);
  const dv = 600 * 10 * kite.standardGravity;
  expect(flight.velocity.x).toBeCloseTo(dv, 6);
  expect(flight.mass).toBeCloseTo(KITE.massKg * Math.exp(-dv / (10 * kite.exhaustMps)), 5);
  expect(flight.properties.com.z).not.toBeCloseTo(empty.com.z, 2);
});

it('turns with opposed jets without firing the main drive', () => {
  const flight = new MarsFlight(J2000_JD, free, kite);
  flight.nudge(0, Math.PI / 2);
  flight.advance(.5);
  expect(Math.abs(flight.attitude.torque.x)).toBeCloseTo(kite.rcs.jetN * 45.96);
  flight.advance(120);
  expect(flight.turnRemaining).toBeLessThan(.001);
  expect(flight.velocity.length()).toBe(0);
  expect(kite.propellantKg - flight.propellant).toBeCloseTo(flight.rcsPropellant, 6);
});

it('uses Auto turn to recover a bound orbit after a manual Mars escape burn', () => {
  const flight = new MarsFlight(J2000_JD, field, kite);
  flight.demand = 5;
  flight.advance(50);
  expect(flight.navigation.speed).toBeGreaterThan(flight.navigation.escapeSpeed);
  const { spentDv, rcsPropellant } = flight;

  // Kite has no shoulder brakes. It must coast through the flip, then fire the main drive.
  flight.startNavigation('Mars', 'brake');
  flight.advance(20);
  expect(flight.spentDv).toBe(spentDv);
  expect(flight.rcsPropellant).toBeGreaterThan(rcsPropellant);
  for (let i = 0; i < 120 && !flight.gravity; i++) flight.advance(1);
  expect(flight.gravity).toBeGreaterThan(0);
  expect(flight.bow.dot(flight.velocity.clone().normalize())).toBeLessThan(-.95);

  flight.advance(120);
  expect(flight.impact).toBeNull();
  expect(flight.pilot).toMatchObject({ active: false, complete: true });
  expect(flight.demand).toBe(0);
  const orbit = flight.navigation;
  expect(orbit.periapsisAltitude).toBeGreaterThan(0);
  expect(Math.abs(orbit.speed / orbit.circularSpeed - 1)).toBeLessThan(.02);
});

it('resumes a full-power transfer after manual steering and tracks Earth after capture', () => {
  const flight = new MarsFlight(J2000_JD, field, kite);
  flight.startNavigation('Earth');
  flight.advance(6000);
  flight.setCruiseG(kite.maxGravityG);
  flight.advance(6000);
  expect(flight.gravity).toBeCloseTo(kite.maxGravityG, 2);

  const { spentDv, rcsPropellant } = flight;
  const step = Math.PI / 36;
  flight.nudge(0, 0, step);
  flight.nudge(step, 0);
  flight.nudge(0, -step);
  expect(flight.pilot).toMatchObject({ active: false, complete: false });
  expect(flight.turnRemaining).toBeGreaterThan(step);
  flight.advance(90);
  expect(flight.turnRemaining).toBeLessThan(.001);
  expect(flight.spentDv).toBe(spentDv);
  expect(flight.rcsPropellant).toBeGreaterThan(rcsPropellant);

  flight.startNavigation('Earth');
  expect(flight.demand).toBe(0); // Realign before restarting the drive.
  flight.advance(120);
  expect(flight.gravity).toBeCloseTo(kite.maxGravityG, 2);
  for (let hour = 0; hour < 48 && flight.pilot?.active; hour++) flight.advance(3600);
  expect(flight.impact).toBeNull();
  expect(flight.pilot).toMatchObject({ active: false, complete: true });
  expect(flight.demand).toBe(0);
  expect(flight.navigation.name).toBe('Earth');
  expect(Math.abs(flight.navigation.range - 42_164_000)).toBeLessThan(5_000);

  // A manual heading still follows the moving target in its own frame.
  flight.steer('retrograde');
  flight.advance(120);
  const earth = flight.navBody('Earth')!;
  const relative = flight.velocity.clone().sub(earth.velocity);
  expect(flight.bow.angleTo(relative.negate())).toBeLessThan(.001);
}, 30_000);

it('flies independently from Mars into a bound Earth orbit', () => {
  const flight = new MarsFlight(J2000_JD, field, kite);
  expect(flight.vehicle.id).toBe('kite');
  flight.startNavigation('Earth');
  for (let day = 0; day < 6 && flight.pilot?.active; day++) flight.advance(DAY_SECONDS);
  expect(flight.impact).toBeNull();
  expect(flight.pilot).toMatchObject({ active: false, complete: true });
  expect(flight.navigation.name).toBe('Earth');
  expect(flight.navigation.speed).toBeLessThan(flight.navigation.escapeSpeed);
  expect(flight.navigation.periapsisAltitude).toBeGreaterThan(0);
  expect(flight.rcsPropellant).toBeGreaterThan(0);
  expect(flight.propellant).toBeGreaterThan(0);
}, 30_000);
