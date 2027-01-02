import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { calculateBurn, maxRcsFlow } from '../../../../backend/shipyard/Martian/assault-carrier/physicsBurn';
import { J2000_JD } from '../../../constants';
import { massProperties } from './massProperties';
import { MarsFlight } from './marsFlight';
import { scirocco } from './vehicles';

const baseline = { gravity: 8, hours: 1, fuelPercent: 100, released: [false, false, false] };

it('shares a full departure burn equally between the two rings and tracks their combined cooling load', () => {
  const departure = calculateBurn({ ...baseline, hours: 0 });
  const day = calculateBurn({ ...baseline, hours: 24 });
  expect(departure.start.com.z).toBeCloseTo(104.936936535, 8);
  expect(departure.load * 82.5).toBeCloseTo(79.297141, 6);
  expect(day.load * 82.5).toBeCloseTo(77.635105, 6);
  expect(day.peak).toBeCloseTo(1133.115, 3);
  expect(day.end.com.z).toBeCloseTo(105.158509672, 8);
});

it.each([
  baseline,
  { ...baseline, gravity: .38, fuelPercent: 50, released: [false, true, false] },
  { ...baseline, gravity: 20, hours: 24, released: [true, false, true] },
  { ...baseline, fuelPercent: .1, hours: 2, released: [true, true, true] },
  { ...baseline, gravity: 0 },
  { ...baseline, fuelPercent: 0 },
  { ...baseline, hours: 0 },
])('predicts straight flight in an empty field for %o', plan => {
  const result = calculateBurn(plan);
  const field = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  flight.steer('manual');
  flight.propellant = scirocco.propellantKg * plan.fuelPercent / 100;
  flight.properties = massProperties(flight.propellant, 0, 0, true, scirocco);
  plan.released.forEach((released, index) => {
    if (!released) return;
    expect(flight.launchDrop(index)).toBeUndefined();
    flight.advance(11);
    // The straight-burn calculator starts with the released load at rest.
    // Remove the guide recoil before the flight controller corrects it.
    flight.velocity.set(0, 0, 0);
    flight.attitude.omega.set(0, 0, 0);
    flight.steer('manual');
  });
  const hullKg = 88_000_000 - plan.released.filter(Boolean).length * 300_000;
  expect(result.start.mass - result.initialFuel).toBeCloseTo(hullKg + 550 * 100, 5);
  expect(result.start.mass).toBeCloseTo(flight.mass, 5);
  result.start.inertia.elements.forEach((moment, i) =>
    expect(moment).toBeCloseTo(flight.properties.inertia.elements[i], 2));
  expect(maxRcsFlow).toBe(flight.attitude.maxFlow);
  flight.demand = plan.gravity;
  flight.advance(3600 * plan.hours);
  expect(result.fuel).toBeCloseTo(flight.propellant, 5);
  expect(result.dv).toBeCloseTo(flight.spentDv, 4);
  expect(result.thrust).toBeCloseTo(flight.nozzleThrust, 2);
  expect(result.flow).toBeCloseTo(flight.propellantFlow, 8);
  expect(result.trace.at(-1)!.nozzle).toBeCloseTo(flight.thermal.nozzle.temperature, 5);
  expect(result.trace.at(-1)!.reactor).toBeCloseTo(flight.thermal.reactor.temperature, 5);
  expect(result.end.com.distanceTo(flight.properties.com)).toBeLessThan(1e-8);
  expect(result.load * scirocco.reactorPowerW).toBeCloseTo(flight.thermal.instruments(flight.nozzleThrust).generation, -5);
  expect(result.peak).toBeLessThan(1250);
});

it('keeps the cooling trace after the last partial burn', () => {
  const { powered, trace, remainingHours, peak } = calculateBurn({ ...baseline, fuelPercent: .1 });
  expect(remainingHours).toBe(0);
  expect(trace.find(p => p.t === powered)?.nozzle).toBe(peak);
  expect(trace.filter(p => p.t > powered).length).toBeGreaterThan(1);
  expect(trace.at(-1)!.nozzle).toBeLessThan(peak);
});

it('rejects invalid settings before evaluating a burn', () => {
  for (const invalid of [
    { gravity: NaN }, { hours: Infinity }, { hours: -1 }, { fuelPercent: 101 }, { released: [] },
    { released: [false, false, false, true] },
  ]) {
    expect(() => calculateBurn({ ...baseline, ...invalid })).toThrow(RangeError);
  }
});
