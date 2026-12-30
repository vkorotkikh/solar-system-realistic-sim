import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { KITE } from './bayDynamics';
import { predictCourse } from './flightCourse';
import { MarsFlight, ship } from './marsFlight';
import { massProperties } from './massProperties';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];
const { axialFraction, travelSeconds } = ship.brakes;
const emptyKg = ship.dryMassKg + ship.crew.complement * ship.crew.kgPerPerson + KITE.massKg;
const fullKg = emptyKg + ship.propellantKg;
const ratedN = fullKg * ship.standardGravity / axialFraction;

function loaded(fuel: number) {
  const f = new MarsFlight(J2000_JD, field);
  f.position.set(10_000_000, 0, 0);
  f.propellant = fuel;
  f.properties = massProperties(fuel, KITE.massKg, 0, true);
  f.setBrakes(true);
  return f;
}

function replayMinute(f: MarsFlight) {
  const course = predictCourse(f, field)!;
  expect(course.mode).toBe('hold');
  const point = course.path.find(p => p.time === 60)!;
  f.advance(60);
  expect(f.position.distanceTo(point.position)).toBeLessThan(.01);
}

describe('Hyperion shoulder thrust at changing mass', () => {
  it('keeps the default at 1 g, permits an explicit increase and clamps again on refill', () => {
    const f = loaded(ship.propellantKg / 2);
    expect(f.brakeCapacityG).toBeCloseTo(fullKg / f.mass, 12);
    expect(f.brakeMaxG).toBe(1.22);
    f.advance(travelSeconds);
    expect(f.brakingG).toBeCloseTo(1, 10);

    f.demand = -9;
    expect(f.demand).toBe(-1.22);
    expect(f.nozzleThrust).toBeCloseTo(f.mass * 1.22 * ship.standardGravity / axialFraction, 5);
    expect(f.nozzleThrust).toBeLessThan(ratedN);
    replayMinute(f);
    expect(f.brakingG).toBeCloseTo(1.22, 10);
    expect(f.driveFractions).toHaveLength(4);
    expect(Math.max(...f.driveFractions!) * f.nozzleThrust).toBeLessThanOrEqual(ratedN / 4);

    f.refillPropellant();
    expect(f.demand).toBe(-1);
    expect(f.brakeMaxG).toBe(1);
    expect(f.driveFractions).toBeUndefined();
    expect(f.nozzleThrust).toBeCloseTo(ratedN, 5);
    replayMinute(f);
    expect(f.brakingG).toBeCloseTo(1, 10);
  });

  it('does not raise a held command as the next hundredth of a g becomes available', () => {
    // Start just 200 kg above the mass at which the bank can deliver 1.23 g.
    const f = loaded(fullKg / 1.23 + 200 - emptyKg);
    f.demand = -f.brakeMaxG;
    expect(f.demand).toBe(-1.22);
    f.advance(travelSeconds + 30);
    expect(f.brakeMaxG).toBe(1.23);
    expect(f.brakingG).toBeCloseTo(1.22, 10);
  });

  it('forecasts the final partial burn through shutter opening, depletion and coast', () => {
    const f = loaded(45);
    expect(f.brakeMaxG).toBe(1.59);
    f.demand = -f.brakeMaxG;
    expect(f.nozzleThrust).toBe(0);
    const dv = f.remainingDv * axialFraction;
    const burnSeconds = dv / (1.59 * ship.standardGravity);
    const start = f.position.clone();
    replayMinute(f);
    expect(f.spentDv).toBeCloseTo(dv, 8);
    // From rest, speed averages half the final speed during the powered interval.
    expect(f.position.distanceTo(start)).toBeCloseTo(dv * (60 - travelSeconds - burnSeconds / 2), 5);
    expect(f.propellant).toBe(0);
    expect(f.brakeDoors).toBe(0);
    f.refillPropellant();
    expect(f.demand).toBe(0);
    expect(f.nozzleThrust).toBe(0);
  });
});
