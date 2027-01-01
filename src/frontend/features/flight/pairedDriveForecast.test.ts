import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';
import { arsia } from './vehicles';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];

function snapshot(f: MarsFlight) {
  return structuredClone({
    elapsed: f.elapsed, position: f.position, velocity: f.velocity, aim: f.aim, target: f.manualAttitude,
    orientation: f.attitude.orientation, spin: f.attitude.omega, lateral: f.attitude.driveLateral,
    demand: f.demand, doors: f.brakeDoors, main: f.driveFractions,
    brakeG: f.assistBrakeG, brakes: f.assistBrakeFractions,
    thermal: f.thermal, propellant: f.propellant, rcs: f.rcsPropellant, spentDv: f.spentDv,
  });
}

describe('projecting a 5 g assisted yaw', () => {
  it.each([
    { phase: 'while the shoulders open', opening: true },
    { phase: 'with both banks firing' },
    { phase: 'with asymmetric shoulder thrust', limited: true },
    { phase: 'through depletion with both banks firing', fuel: 120 },
  ])('replays the held burn $phase without changing the live ship', ({ opening, limited, fuel }) => {
    // About 5.6 g gross at departure leaves room for a partial brake burn.
    const vehicle = limited ? { ...arsia, reactorPowerW: 400e15 } : arsia;
    const f = new MarsFlight(J2000_JD, field, vehicle);
    if (fuel !== undefined) f.propellant = fuel;
    f.nudge(2, 0);
    f.demand = 5;
    const travel = arsia.brakes!.travelSeconds;
    f.advance(opening ? travel / 2 : travel + .1);
    if (opening) {
      expect(f.brakeDoors).toBeCloseTo(.5);
      expect(f.assistBrakeG).toBe(0);
    } else {
      expect(f.brakeDoors).toBe(1);
      expect(f.assistBrakeG).toBeGreaterThan(0);
      if (limited) expect(f.attitude.driveLateral.length()).toBeGreaterThan(0);
    }

    const before = snapshot(f);
    const course = predictCourse(f, field)!;
    expect(snapshot(f)).toEqual(before);
    expect(course.mode).toBe('hold');
    expect(course.path.at(-1)!.time).toBe(course.horizon);

    // The first sample spans the rest of deployment, or the last impulse
    // on the nearly dry ship. Continue checking the accumulated error after it.
    let previous = 0;
    for (const { time, position } of course.path.slice(1)) {
      f.advance(time - previous);
      expect(position.distanceTo(f.position), `at ${time} s`).toBeLessThan(previous === 0 ? .01 : 10);
      previous = time;
    }
    if (fuel !== undefined) expect(f.propellant).toBe(0);
  });
});
