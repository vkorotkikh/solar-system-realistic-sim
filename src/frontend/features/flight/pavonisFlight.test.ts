import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { KITE } from './bayDynamics';
import { MarsFlight, solarField } from './marsFlight';
import { massProperties } from './massProperties';
import { arsia, pavonis } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];

describe('Pavonis in the main simulation', () => {
  it('carries its own crew and tanks with no attached Kite or bay operations', () => {
    const f = new MarsFlight(J2000_JD, free, pavonis);
    const empty = pavonis.dryMassKg + pavonis.crew.complement * pavonis.crew.kgPerPerson;
    expect(f.mass).toBeCloseTo(empty + pavonis.waterKg, 5);
    expect(f.properties.mass).toBeCloseTo(f.mass, 5);
    expect(f.remainingDv).toBeCloseTo(pavonis.exhaustMps * Math.log(f.mass / empty), 6);
    expect(f.baySafe).toBe(false);
    expect(f.bay.attached).toBe(false);
    expect(f.bay.locked).toBe(false);
    expect(f.bay.can('vent', true)).toBe(false);
    expect(f.operateBay('vent')).toMatch(/no rear hangar/);
    expect(f.operateBay('launch')).toMatch(/no rear hangar/);
    expect(f.kite).toBeUndefined();
    expect(() => massProperties(f.water, KITE.massKg, 0, true, pavonis)).toThrow(RangeError);

    const other = new MarsFlight(J2000_JD, free);
    expect(other.vehicle).toBe(arsia);
    expect(other.bay.attached).toBe(true);
    expect(other.water).toBe(arsia.waterKg);
  });

  it('limits the drive to its own plant and follows the rocket equation', () => {
    const f = new MarsFlight(J2000_JD, free, pavonis);
    f.steer('manual');
    f.demand = 15;
    expect(f.gravity).toBeCloseTo(12, 6);
    expect(f.thermal.limit(1e12, 5)).toBeCloseTo(pavonis.thrustN, 2);
    const radiation = .9 * 5.670374419e-8 * pavonis.radiatorAreaM2;
    expect(radiation * (f.thermal.temperature ** 4 - 3 ** 4)).toBeCloseTo(f.thermal.heatInput, 2);
    const mass = f.mass;
    f.demand = .38;
    f.advance(600);
    const dv = 600 * .38 * pavonis.standardGravity;
    expect(f.velocity.x).toBeCloseTo(dv, 7);
    expect(f.mass).toBeCloseTo(mass * Math.exp(-dv / pavonis.exhaustMps), 5);
    expect(f.properties).toEqual(massProperties(f.water, 0, 0, true, pavonis));
  });

  it.each([
    ['pitch', 'x', pavonis.rcs.pitchArmM],
    ['roll', 'z', pavonis.rcs.rollArmM],
  ] as const)('turns in %s with the smaller jet pair and lever arm', (_, axis, arm) => {
    const f = new MarsFlight(J2000_JD, free, pavonis);
    f.nudge(0, axis === 'x' ? Math.PI / 2 : 0, axis === 'z' ? Math.PI / 2 : 0);
    f.advance(.5);
    expect(Math.abs(f.attitude.torque[axis])).toBeCloseTo(pavonis.rcs.jetN * arm, 2);
    expect(f.attitude.rcsFlow).toBeCloseTo(2 * pavonis.rcs.jetN / pavonis.exhaustMps, 8);
    f.advance(210);
    expect(f.turnRemaining).toBeLessThan(.001);
    expect(pavonis.waterKg - f.water).toBeCloseTo(f.rcsWater, 5);
  });

  it('navigates from Mars parking orbit to Earth under its own power', () => {
    const catalog = createSolarSystemCatalog();
    const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
    const f = new MarsFlight(J2000_JD, field, pavonis);
    f.startNavigation('Earth');
    for (let day = 0; day < 6 && f.pilot?.active; day++) f.advance(DAY_SECONDS);
    expect(f.impact).toBeNull();
    expect(f.pilot).toMatchObject({ active: false, complete: true });
    expect(f.navigation.name).toBe('Earth');
    expect(f.water).toBeGreaterThan(0);
    expect(f.water).toBeLessThan(pavonis.waterKg);
    expect(f.rcsWater).toBeGreaterThan(0);
  }, 30_000);
});
