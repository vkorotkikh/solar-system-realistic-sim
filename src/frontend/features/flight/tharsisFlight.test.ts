import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { MarsFlight, solarField } from './marsFlight';
import { massProperties } from './massProperties';
import { driveImpulsePerKg, tharsis } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];

it('loads Tharsis with thirty CO₂ tanks and 800 crew without an attached Kite', () => {
  const flight = new MarsFlight(J2000_JD, free, tharsis);
  expect(tharsis.crew.complement).toBe(800);
  expect(tharsis.quartersM).toHaveLength(10);
  expect(tharsis.tanks).toHaveLength(30);
  expect(tharsis.propellantName).toBe('CO₂');
  expect(tharsis.propellantKg).toBe(150_000_000);
  expect(flight.mass).toBe(300_000_000);
  expect(flight.bay.attached).toBe(false);
  expect(flight.operateBay('launch')).toMatch(/no rear hangar/);
  expect(flight.brakeMaxG).toBe(0);
  const empty = massProperties(0, 0, 0, true, tharsis);
  const fuelMoment = flight.mass * flight.properties.com.z - empty.mass * empty.com.z;
  // The first of the five 35 m columns starts just inside the tank wall at 78 m.
  const start = tharsis.tanks[0].aftEndM[2];
  expect(start).toBeCloseTo(78, 1);
  expect(fuelMoment / flight.propellant).toBeCloseTo(start + 2 * 36.5 + 35 / 2, 8);
  expect(flight.properties.inertia.determinant()).toBeGreaterThan(empty.inertia.determinant());
});

it('uses the prototype exhaust speed and 3 g command limit with fleet impulse accounting', () => {
  const flight = new MarsFlight(J2000_JD, free, tharsis);
  expect(tharsis.exhaustMps).toBe(3_000_000);
  expect(driveImpulsePerKg(tharsis)).toBe(30_000_000);
  expect(flight.remainingDv).toBeCloseTo(30_000_000 * Math.log(2));
  flight.steer('manual');
  flight.demand = 15;
  expect(flight.sustainedGravity).toBeCloseTo(3);
  flight.advance(600);
  const dv = 600 * 3 * tharsis.standardGravity;
  expect(flight.velocity.x).toBeCloseTo(dv, 6);
  expect(flight.mass).toBeCloseTo(300_000_000 * Math.exp(-dv / 30_000_000), 5);
});

it('rolls around the keel with the two thruster banks 70 metres apart', () => {
  const flight = new MarsFlight(J2000_JD, free, tharsis);
  flight.nudge(0, 0, Math.PI / 2);
  flight.advance(.5);
  expect(Math.abs(flight.attitude.torque.z)).toBeCloseTo(tharsis.rcs.jetN * 70);
  flight.advance(120);
  expect(flight.turnRemaining).toBeLessThan(.001);
  expect(flight.velocity.length()).toBe(0);
  expect(tharsis.propellantKg - flight.propellant).toBeCloseTo(flight.rcsPropellant, 5);
});

it('turns the battleship and parks it in Earth orbit with propellant to spare', () => {
  const catalog = createSolarSystemCatalog();
  const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
  const flight = new MarsFlight(J2000_JD, field, tharsis);
  expect(flight.vehicle.id).toBe('tharsis');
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
