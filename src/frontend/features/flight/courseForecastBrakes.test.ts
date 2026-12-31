import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { predictCourse } from './flightCourse';
import { MarsFlight, ship } from './marsFlight';

const mars = { name: 'Mars', centre: new Vector3(), mu: 42828.37362e9, radius: 3_389_500 };
const field = () => [mars];
const free = () => [{ ...mars, mu: 0 }];

function inwardApproach() {
  const f = new MarsFlight(J2000_JD, field);
  f.steer('inward');
  f.advance(160);
  f.demand = 5;
  f.advance(45);
  f.demand = 0;
  return f;
}

describe('forecasting held drive commands', () => {
  it('projects the recovery from an inward burn as soon as brakes are selected', () => {
    const f = inwardApproach();
    expect(predictCourse(f, field)?.hazard?.kind).toBe('impact');
    f.setBrakes(true);
    const held = predictCourse(f, field)!;
    expect(f.brakeDoors).toBe(0);
    expect(held.mode).toBe('hold');
    expect(held.hazard).toBeUndefined();
    f.advance(held.horizon);
    expect(f.impact).toBeNull();
    expect(held.path.at(-1)!.position.distanceTo(f.position)).toBeLessThan(10);
  });

  it('keeps the predicted track through a low-speed prograde reversal under assisted braking', () => {
    const f = new MarsFlight(J2000_JD, field);
    f.setBrakes(true);
    f.demand = -1;
    f.steer('prograde');
    const course = predictCourse(f, field)!;
    expect(course.path.at(-1)!.time).toBe(600);
    for (const point of course.path) {
      f.advance(point.time - f.elapsed);
      expect(point.position.distanceTo(f.position)).toBeLessThan(5);
    }
  });

  it('restores the impact warning when braking is cancelled during deployment', () => {
    const f = inwardApproach();
    f.setBrakes(true);
    f.advance(ship.brakes.travelSeconds / 2);
    f.setBrakes(false);
    const cancelled = predictCourse(f, field)!;
    expect(f.brakeDoors).toBeCloseTo(.5);
    expect(cancelled.mode).toBe('coast');
    expect(cancelled.hazard).toMatchObject({ kind: 'impact', body: { name: 'Mars' } });
    f.advance(cancelled.horizon);
    expect(f.impact).toBe('Mars');
    expect(Math.abs(f.elapsed - cancelled.elapsed - cancelled.hazard!.time)).toBeLessThan(1);
  });

  it('waits for the remaining door travel, then spends full nozzle impulse before coasting dry', () => {
    const f = new MarsFlight(J2000_JD, free);
    f.propellant = 18; // Both ignition and depletion fall inside the first five-second sample.
    f.setBrakes(true);
    f.advance(ship.brakes.travelSeconds / 2);
    const available = f.remainingDv * ship.brakes.axialFraction;
    const course = predictCourse(f, free)!;
    expect(f.propellant).toBe(18);
    expect(f.brakeDoors).toBeCloseTo(.5);
    f.advance(course.horizon);
    expect(f.propellant).toBe(0);
    expect(f.spentDv).toBeCloseTo(available, 6);
    expect(course.path.at(-1)!.position.distanceTo(f.position)).toBeLessThan(.01);
  });

  it.each(['nozzle', 'reactor'] as const)('resumes thrust after the %s cools without changing live readings', circuit => {
    const f = new MarsFlight(J2000_JD, free);
    f.steer('manual');
    f.demand = 1;
    f.thermal[circuit].temperature = 1251;
    const before = structuredClone(f.thermal);
    const course = predictCourse(f, free)!;
    expect(structuredClone(f.thermal)).toEqual(before);
    f.advance(course.horizon);
    expect(f.spentDv).toBeGreaterThan(0);
    expect(course.path.at(-1)!.position.distanceTo(f.position)).toBeLessThan(.01);
  });
});
