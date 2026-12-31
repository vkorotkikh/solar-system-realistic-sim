import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { KITE } from './bayDynamics';
import { routeAligned } from './courseDynamics';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';
import { massProperties } from './massProperties';
import { arsia, driveImpulsePerKg } from './vehicles';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];
const { axialFraction, travelSeconds } = arsia.brakes!;

function reversing(g = 1, vehicle = arsia) {
  const f = new MarsFlight(J2000_JD, field, vehicle);
  f.nudge(Math.PI / 2, 0);
  f.demand = -g;
  return f;
}

describe('Hyperion main engine assist while braking', () => {
  it('settles the 90° turn at −1 g and releases the main drives without releasing the brakes', () => {
    const f = reversing();
    const aligned = () => routeAligned(f.turnRemaining, f.attitude.omega.length());
    // Reproduce the flight report at 60 Hz, including shutter travel.
    while (!aligned() && f.elapsed < 30) f.advance(1 / 60);
    expect(aligned()).toBe(true);
    expect(f.assistMainG).toBe(0);
    expect(f.axialG).toBeCloseTo(-1, 10);
  });

  it('waits for the doors and charges both banks while preserving the requested reverse impulse', () => {
    // Limit reactor power so the turn calls for an asymmetric shoulder burn.
    const f = reversing(1, { ...arsia, reactorPowerW: 150e15 });
    f.advance(travelSeconds);
    expect(f.brakeDoors).toBe(1);
    expect(f.spentDv).toBe(0);
    expect(f.assistMainG).toBe(0);
    const { mass, propellant, rcsPropellant } = f;
    const { com } = f.properties;
    const before = f.attitude.orientation.clone();
    const dt = .01;
    f.advance(dt);
    expect(f.assistMainG).toBeGreaterThan(0);
    expect(f.assistMainFractions).toHaveLength(arsia.nozzles.length);
    expect(f.assistBrakeG).toBe(0);
    expect(f.axialG).toBeCloseTo(-1, 10);
    const mainN = mass * arsia.standardGravity * f.assistMainG;
    const brakeN = mass * arsia.standardGravity * (1 + f.assistMainG) / axialFraction;
    const grossN = mainN + brakeN;
    expect(grossN / f.thermal.ceiling(dt)).toBeCloseTo(1, 10);
    expect(f.nozzleThrust / grossN).toBeCloseTo(1, 7);
    expect(f.thermal.jetPower / (grossN * arsia.exhaustMps / 2)).toBeCloseTo(1, 7);
    expect(propellant - f.propellant - (f.rcsPropellant - rcsPropellant))
      .toBeCloseTo(grossN * dt / driveImpulsePerKg(arsia), 6);

    const force = new Vector3(), torque = new Vector3();
    function add(point: Vector3, reaction: Vector3) {
      force.add(reaction);
      torque.add(point.sub(com).cross(reaction));
    }
    arsia.nozzles.forEach(([x, y], i) => {
      add(new Vector3(x, y, 0), new Vector3(0, 0, f.assistMainFractions![i] * mainN));
    });
    arsia.brakes!.mountsM.forEach(([x, y, z], i) => {
      const axis = new Vector3(-x, -y, 0).setLength(Math.sqrt(1 - axialFraction ** 2)).setZ(-axialFraction);
      add(new Vector3(x, y, z), axis.multiplyScalar(f.driveFractions![i] * brakeN));
    });
    torque.add(f.attitude.rcsTorque);
    expect(f.attitude.torque.distanceTo(torque) / torque.length()).toBeLessThan(1e-9);
    const body = force.divideScalar(mass);
    expect(Math.abs(body.x)).toBeGreaterThan(.01);
    expect(f.localGravity(f.properties.com).add(body).length()).toBeLessThan(1e-9);
    const dv = body.applyQuaternion(before.slerp(f.attitude.orientation, .5)).multiplyScalar(dt);
    expect(f.velocity.distanceTo(dv)).toBeLessThan(1e-9);
  });

  it.each([1, 1.99, 2])('uses only spare shoulder capacity at %s g and leaves steering to the jets at saturation', g => {
    const f = reversing(g);
    f.advance(travelSeconds + .01);
    expect(f.axialG).toBeCloseTo(-g, 10);
    expect(f.assistMainG).toBeCloseTo(2 - g, 8);
    expect(f.attitude.rcsTorque.length()).toBeGreaterThan(0);
  });

  it('delivers no impulse from either bank without reactor power', () => {
    const f = reversing(1, { ...arsia, reactorPowerW: 0 });
    f.advance(travelSeconds + .1);
    expect(f.nozzleThrust).toBe(0);
    expect(f.spentDv).toBe(0);
    expect(f.assistMainG).toBe(0);
  });

  it.each(['disable', 'cut', 'thermal trip'])('clears main assist immediately on %s', action => {
    const f = reversing();
    f.advance(travelSeconds + .1);
    expect(f.assistMainG).toBeGreaterThan(0);
    if (action === 'disable') f.driveAssist = false;
    if (action === 'cut') f.demand = 0;
    if (action === 'thermal trip') f.thermal.nozzle.temperature = 1600;
    expect(f.assistMainG).toBe(0);
    expect(f.assistMainFractions).toBeUndefined();
    f.advance(.1);
    expect(f.assistMainG).toBe(0);
    expect(f.nozzleThrust).toBe(action === 'disable' ? f.requestedThrust : 0);
  });

  it.each([
    { g: 1.99, fuel: arsia.propellantKg, end: 'alignment' },
    { g: 1, fuel: 60, end: 'depletion' },
  ])('forecasts a $g g turn from door travel through $end', ({ g, fuel, end }) => {
    const f = reversing(g);
    f.propellant = fuel;
    f.properties = massProperties(fuel, KITE.massKg, 0, true);
    f.advance(travelSeconds / 2);
    const course = predictCourse(f, field)!;
    expect(f.brakeDoors).toBeCloseTo(.5);
    expect(f.assistMainG).toBe(0);
    f.advance(travelSeconds / 2 + .1);
    expect(f.assistMainG).toBeGreaterThan(0);
    f.advance(course.horizon - travelSeconds / 2 - .1);
    if (end === 'depletion') expect(f.propellant).toBe(0);
    else expect(f.turnRemaining).toBeLessThan(.0001);
    expect(f.assistMainG).toBe(0);
    expect(course.path.at(-1)!.position.distanceTo(f.position)).toBeLessThan(1);
  });
});
