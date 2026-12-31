import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { KITE } from './bayDynamics';
import { MarsFlight } from './marsFlight';
import { massProperties } from './massProperties';
import { arsia, driveImpulsePerKg, pavonis } from './vehicles';

const { travelSeconds, axialFraction, maxG, mountsM } = arsia.brakes!;
const free = (vehicle = arsia) => new MarsFlight(J2000_JD, () => [
  { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 },
], vehicle);

function yaw(demand = 5, vehicle = arsia) {
  const f = free(vehicle);
  f.nudge(2.7, 0); // Still asking for full yaw torque after the doors open.
  f.demand = demand;
  return f;
}

function expectNoAssistBraking(f: MarsFlight) {
  expect(f.assistBrakeG).toBe(0);
  expect(f.assistBrakeFractions).toBeUndefined();
}

describe('Hyperion shoulder assist during a manual burn', () => {
  it('waits for full travel to fire and retracts once the turn settles', () => {
    const f = yaw();
    const initialMass = f.mass;
    expect(f.driveAssist).toBe(true);
    const frames = Math.round(60 * travelSeconds);
    for (let frame = 1; frame <= frames; frame++) {
      f.advance(travelSeconds / frames);
      expect(f.brakeDoors).toBeCloseTo(frame / frames, 10);
      expectNoAssistBraking(f);
    }
    expect(f.brakeDoors).toBe(1);
    expect(f.spentDv).toBeCloseTo(5 * arsia.standardGravity * travelSeconds, 9);
    const mainFuel = -initialMass * Math.expm1(-f.spentDv / driveImpulsePerKg(arsia));
    expect(arsia.propellantKg - f.propellant - f.rcsPropellant).toBeCloseTo(mainFuel, 6);
    f.advance(.01);
    expect(f.assistBrakeG).toBeGreaterThan(0);
    f.advance(60);
    expect(f.turnRemaining).toBeLessThan(.0001);
    expectNoAssistBraking(f);
    expect(f.brakeDoors).toBe(0);
    expect(f.axialG).toBeCloseTo(5);
  });

  it.each(['rated', 'limited'])('delivers extra yaw torque and charges both banks at 5 g with %s power', power => {
    // Give the limited reactor only another half g for both canted exhaust and main compensation.
    const grossLimitN = 5.5 * free().mass * arsia.standardGravity;
    const reactorPowerW = power === 'limited'
      ? grossLimitN * arsia.exhaustMps / (2 * arsia.jetEfficiency) : arsia.reactorPowerW;
    const f = yaw(5, { ...arsia, reactorPowerW });
    f.advance(travelSeconds);
    const { mass, propellant, rcsPropellant } = f;
    const { com } = f.properties;
    const before = f.attitude.orientation.clone();
    const velocity = f.velocity.clone();
    const dt = .01;
    f.advance(dt);
    const capacityG = maxG * arsia.brakes!.ratedMassKg! / mass;
    if (power === 'rated') expect(f.assistBrakeG).toBeCloseTo(capacityG, 10);
    else expect(f.assistBrakeG).toBeLessThan(.25);
    expect(f.brakesSelected).toBe(false);
    expect(f.axialG).toBeCloseTo(5, 10);

    // Rebuild the impulse independently from the reported nozzle shares.
    const weight = mass * arsia.standardGravity;
    const mainN = weight * (5 + f.assistBrakeG);
    const brakeN = weight * f.assistBrakeG / axialFraction;
    const force = new Vector3(), torque = new Vector3();
    expect(f.driveFractions).toHaveLength(arsia.nozzles.length);
    expect(f.assistBrakeFractions).toHaveLength(mountsM.length);
    arsia.nozzles.forEach(([x, y], i) => {
      const thrust = mainN * f.driveFractions![i];
      expect(thrust).toBeGreaterThanOrEqual(0);
      expect(thrust).toBeLessThanOrEqual(arsia.thrustN / arsia.nozzles.length * (1 + 1e-10));
      const main = new Vector3(0, 0, thrust);
      force.add(main);
      torque.add(new Vector3(x, y, 0).sub(com).cross(main));
    });
    mountsM.forEach(([x, y, z], i) => {
      const thrust = brakeN * f.assistBrakeFractions![i];
      expect(thrust).toBeGreaterThanOrEqual(0);
      expect(thrust).toBeLessThanOrEqual(weight * capacityG / axialFraction / mountsM.length * (1 + 1e-10));
      const brake = new Vector3(-x, -y, 0).setLength(Math.sqrt(1 - axialFraction ** 2))
        .setZ(-axialFraction).multiplyScalar(thrust);
      force.add(brake);
      torque.add(new Vector3(x, y, z).sub(com).cross(brake));
    });
    const mainArm = Math.max(...arsia.nozzles.map(([x]) => com.x - x));
    expect(torque.y).toBeGreaterThan(5 * weight * mainArm);
    torque.add(f.attitude.rcsTorque);
    expect(f.attitude.torque.distanceTo(torque) / torque.length()).toBeLessThan(1e-9);
    const body = force.divideScalar(mass);
    expect(body.z).toBeCloseTo(5 * arsia.standardGravity, 9);
    if (power === 'limited') expect(Math.abs(body.x)).toBeGreaterThan(.01);
    expect(f.localGravity(f.properties.com).add(body).length()).toBeLessThan(1e-8);
    const dv = body.applyQuaternion(before.slerp(f.attitude.orientation, .5)).multiplyScalar(dt);
    expect(f.velocity.clone().sub(velocity).distanceTo(dv)).toBeLessThan(1e-9);

    const grossN = mainN + brakeN;
    const impulse = driveImpulsePerKg(arsia);
    expect(f.thermal.reactorPower).toBeLessThanOrEqual(reactorPowerW);
    expect(f.thermal.jetPower / (grossN * arsia.exhaustMps / 2)).toBeCloseTo(1, 7);
    expect(f.propellantFlow * impulse / grossN).toBeCloseTo(1, 7);
    expect(propellant - f.propellant).toBeCloseTo(grossN * dt / impulse + f.rcsPropellant - rcsPropellant, 6);
  });

  it('reserves fuel for main thrust and steering jets before adding shoulder assistance', () => {
    const f = yaw();
    f.propellant = 55; // Enough for deployment and 0.1 s of only partial counterthrust.
    f.properties = massProperties(f.propellant, KITE.massKg, 0, true);
    f.advance(travelSeconds);
    const { propellant, rcsPropellant } = f;
    f.advance(.1);
    expect(f.assistBrakeG).toBeGreaterThan(0);
    expect(f.assistBrakeG).toBeLessThan(maxG);
    expect(f.axialG).toBeCloseTo(5);
    const mainAndBrake = 2 * f.thermal.jetPower * .1 / arsia.exhaustMps / driveImpulsePerKg(arsia);
    expect(mainAndBrake + f.rcsPropellant - rcsPropellant).toBeCloseTo(propellant - f.propellant, 9);
    f.advance(.1);
    expect(f.propellant).toBe(0);
    expect(f.demand).toBe(0);
    expectNoAssistBraking(f);
  });

  it('holds 9 g in a turn with full tanks without exceeding the main nozzle ratings', () => {
    const f = yaw(9);
    const jets = yaw(9);
    jets.driveAssist = false;
    jets.advance(travelSeconds + .1);
    f.advance(travelSeconds + .1);
    expect(f.turnRemaining).toBeLessThan(jets.turnRemaining);
    expect(f.axialG).toBeCloseTo(9, 10);
    expectNoAssistBraking(f);
    expect(f.brakeDoors).toBe(0);
    expect(f.spentDv).toBeCloseTo(f.elapsed * 9 * arsia.standardGravity, 8);
    const mainN = 9 * f.mass * arsia.standardGravity;
    expect(Math.max(...f.driveFractions!) * mainN).toBeLessThanOrEqual(arsia.thrustN / arsia.nozzles.length);
    expect(f.thermal.reactorPower).toBeLessThanOrEqual(arsia.reactorPowerW);
  });

  it('can still use the shoulders at 9 g when a diagonal turn leaves room on the main bank', () => {
    const f = free();
    f.demand = 9;
    // Tilt the commanded turn axis by 45° with no net twist about the bow.
    f.nudge(0, 0, Math.PI / 4);
    f.nudge(150 * Math.PI / 180, 0);
    f.nudge(0, 0, -Math.PI / 4);
    for (let i = 0; i < 77; i++) f.advance(1 / 60);
    const perBrakeG = maxG * arsia.brakes!.ratedMassKg! / (f.mass * mountsM.length);
    f.advance(1 / 60);
    expect(f.assistBrakeG).toBeCloseTo(perBrakeG, 10);
    expect(f.axialG).toBeCloseTo(9, 10);
    expect(f.attitude.driveLateral.length()).toBeGreaterThan(0);
    expect(f.thermal.reactorPower).toBeLessThanOrEqual(arsia.reactorPowerW);
  });

  it.each(['cut', 'disable', 'thermal trip', 'Match course'])('clears both assist allocations on %s', action => {
    const f = yaw();
    f.advance(travelSeconds + .1);
    expect(f.assistBrakeG).toBeGreaterThan(0);
    if (action === 'cut') f.demand = 0;
    if (action === 'disable') f.driveAssist = false;
    if (action === 'thermal trip') f.thermal.nozzle.temperature = 1600;
    if (action === 'Match course') f.startCourseMatch(850);
    expectNoAssistBraking(f);
    expect(f.driveFractions).toBeUndefined();
    const velocity = f.velocity.clone();
    f.advance(travelSeconds + .1);
    expectNoAssistBraking(f);
    expect(f.brakeDoors).toBe(0);
    if (action === 'cut' || action === 'thermal trip') expect(f.velocity).toEqual(velocity);
    if (action === 'disable') expect(f.axialG).toBeCloseTo(5);
    if (action === 'Match course') expect(f.pilot?.active).toBe(true);
  });

  it('leaves the shoulders stowed on coast, in steady flight, under bay lock and on other hulls', () => {
    const coast = yaw(0), straight = free(), locked = free(), other = yaw(5, pavonis);
    straight.steer('manual');
    straight.demand = 5;
    expect(locked.operateBay('vent')).toBeNull();
    expect(locked.driveLocked).toBe(true);
    locked.nudge(2.7, 0);
    locked.demand = 5;
    for (const f of [coast, straight, locked, other]) {
      f.advance(travelSeconds + .1);
      expectNoAssistBraking(f);
      expect(f.brakeDoors).toBe(0);
    }
    expect(coast.spentDv).toBe(0);
    expect(locked.spentDv).toBe(0);
    expect(straight.axialG).toBeCloseTo(5);
    expect(other.axialG).toBeCloseTo(5);
  });
});
