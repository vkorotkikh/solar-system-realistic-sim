import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { KITE } from './bayDynamics';
import { MarsFlight, solarField } from './marsFlight';
import { massProperties } from './massProperties';
import { arsia, ascraeus, pavonis } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];

it('still launches Hyperion with Kite attached by default', () => {
  const f = new MarsFlight(J2000_JD, free);
  expect(f.vehicle).toBe(arsia);
  expect(f.bay.attached).toBe(true);
  expect(f.propellant).toBe(arsia.propellantKg);
});

it('turns more slowly and carries less delta-v on Acheron with six of Pavonis’s drives and the same tanks', () => {
  expect(ascraeus.lengthM).toBe(455);
  expect(pavonis.lengthM).toBe(455);
  // The refit relocates Acheron's four tanks with the corner casings.
  expect(pavonis.nozzles).toEqual([[39, 36], [-39, 36], [-39, -36], [39, -36]]);
  expect(ascraeus.nozzles).toEqual([[41, 32], [-41, 32], [-41, -32], [41, -32], [66, 0], [-66, 0]]);
  expect(ascraeus.tanks).toEqual(pavonis.tanks.map((tank, i) => ({
    ...tank, aftEndM: [...ascraeus.nozzles[i], tank.aftEndM[2]],
  })));
  expect(ascraeus.rcs).toEqual(pavonis.rcs);
  for (const rating of ['thrustN', 'reactorPowerW', 'radiatorAreaM2'] as const) {
    expect(ascraeus[rating] / ascraeus.nozzles.length).toBeCloseTo(pavonis[rating] / pavonis.nozzles.length, 3);
  }
  expect(ascraeus.propellantKg).toBe(pavonis.propellantKg);
  // The outer pair weigh about 10,800 t each, in the wing plane near the stern.
  const outerKg = ascraeus.dryMassKg - 1.2 * pavonis.dryMassKg;
  expect(outerKg / 2e6).toBeCloseTo(10.83, 1);
  expect(ascraeus.dryComM[2]).toBeLessThan(pavonis.dryComM[2]);
  const added = [0, 1, 2].map(i => ascraeus.dryInertiaKgM2[i][i] - 1.2 * pavonis.dryInertiaKgM2[i][i]);
  expect(added[1] - added[0]).toBeCloseTo(outerKg * 66 ** 2, -4);
  expect(added[2]).toBeGreaterThan(outerKg * 66 ** 2);
  const light = new MarsFlight(J2000_JD, free, pavonis);
  const heavy = new MarsFlight(J2000_JD, free, ascraeus);
  expect(heavy.remainingDv).toBeLessThan(light.remainingDv);
  for (const f of [light, heavy]) {
    f.nudge(0, Math.PI / 2);
    f.advance(.5);
  }
  expect(heavy.attitude.omega.length()).toBeLessThan(light.attitude.omega.length());
});

it('needs all six engines on Acheron to hold 13 g with full tanks', () => {
  const f = new MarsFlight(J2000_JD, free, ascraeus);
  f.steer('manual');
  f.demand = 13;
  expect(f.nozzleThrust).toBeLessThan(ascraeus.thrustN);
  expect(f.nozzleThrust).toBeGreaterThan(ascraeus.thrustN * 4 / 6);
  const fullKg = f.mass;
  f.advance(600);
  expect(f.velocity.x).toBeCloseTo(600 * 13 * ascraeus.standardGravity, 5);
  expect(f.mass).toBeLessThan(fullKg);
  expect(f.gravity).toBeCloseTo(13, 6);
  expect(f.driveLimit).toBeNull();
  expect(f.sustainedGravity).toBe(13);
});

describe.each([
  { vehicle: pavonis, maxG: 12 },
  { vehicle: ascraeus, maxG: 13 },
])('$vehicle.name in the main simulation', ({ vehicle, maxG }) => {
  const impulsePerKg = 10 * vehicle.exhaustMps;

  it('carries its own crew and tanks with no attached Kite or bay operations', () => {
    const f = new MarsFlight(J2000_JD, free, vehicle);
    const empty = vehicle.dryMassKg + vehicle.crew.complement * vehicle.crew.kgPerPerson;
    expect(f.mass).toBeCloseTo(empty + vehicle.propellantKg, 5);
    expect(f.properties.mass).toBeCloseTo(f.mass, 5);
    expect(f.remainingDv).toBeCloseTo(impulsePerKg * Math.log(f.mass / empty), 6);
    expect(f.baySafe).toBe(false);
    expect(f.bay.attached).toBe(false);
    expect(f.bay.locked).toBe(false);
    expect(f.bay.can('vent', true)).toBe(false);
    expect(f.operateBay('vent')).toMatch(/no rear hangar/);
    expect(f.operateBay('launch')).toMatch(/no rear hangar/);
    expect(f.kite).toBeUndefined();
    expect(() => massProperties(f.propellant, KITE.massKg, 0, true, vehicle)).toThrow(RangeError);
  });

  it('limits the drive to its own plant and follows the rocket equation', () => {
    const f = new MarsFlight(J2000_JD, free, vehicle);
    f.steer('manual');
    f.demand = 15;
    expect(f.gravity).toBeCloseTo(maxG, 6);
    expect(f.thermal.limit(1e12, 5)).toBeCloseTo(vehicle.thrustN, 2);
    const radiation = .9 * 5.670374419e-8 * vehicle.radiatorAreaM2;
    expect(radiation * (f.thermal.temperature ** 4 - 3 ** 4)).toBeCloseTo(f.thermal.heatInput, 2);
    const mass = f.mass;
    f.demand = .38;
    expect(f.propellantFlow).toBeCloseTo(f.requestedThrust / impulsePerKg, 8);
    f.advance(600);
    const dv = 600 * .38 * vehicle.standardGravity;
    expect(f.velocity.x).toBeCloseTo(dv, 7);
    expect(f.mass).toBeCloseTo(mass * Math.exp(-dv / impulsePerKg), 5);
    expect(f.properties).toEqual(massProperties(f.propellant, 0, 0, true, vehicle));
  });

  it.each([
    ['pitch', 'x', vehicle.rcs.pitchArmM],
    ['roll', 'z', vehicle.rcs.rollArmM],
  ] as const)('turns in %s with the smaller jet pair and lever arm', (_, axis, arm) => {
    const f = new MarsFlight(J2000_JD, free, vehicle);
    f.nudge(0, axis === 'x' ? Math.PI / 2 : 0, axis === 'z' ? Math.PI / 2 : 0);
    f.advance(.5);
    expect(Math.abs(f.attitude.torque[axis])).toBeCloseTo(vehicle.rcs.jetN * arm, 2);
    expect(f.attitude.rcsFlow).toBeCloseTo(2 * vehicle.rcs.jetN / impulsePerKg, 8);
    f.advance(210);
    expect(f.turnRemaining).toBeLessThan(.001);
    expect(vehicle.propellantKg - f.propellant).toBeCloseTo(f.rcsPropellant, 5);
  });

  it('navigates from Mars parking orbit to Earth under its own power', () => {
    const catalog = createSolarSystemCatalog();
    const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
    const f = new MarsFlight(J2000_JD, field, vehicle);
    f.startNavigation('Earth');
    for (let day = 0; day < 6 && f.pilot?.active; day++) f.advance(DAY_SECONDS);
    expect(f.impact).toBeNull();
    expect(f.pilot).toMatchObject({ active: false, complete: true });
    const orbit = f.navigation;
    expect(orbit.name).toBe('Earth');
    expect(orbit.speed).toBeLessThan(orbit.escapeSpeed);
    expect(orbit.periapsisAltitude).toBeGreaterThan(0);
    expect(f.demand).toBe(0);
    expect(f.propellant).toBeGreaterThan(0);
    expect(f.propellant).toBeLessThan(vehicle.propellantKg);
    expect(f.rcsPropellant).toBeGreaterThan(0);
  }, 30_000);
});
