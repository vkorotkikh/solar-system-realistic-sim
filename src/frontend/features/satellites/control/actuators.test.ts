import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../physics/vec';
import {
  GyroCluster, ReactionWheels, STANDARD_GRAVITY_M_S2, WHEEL_LAYOUT, allocateThrusters, magneticTorque, propellantUsedKg,
  thrusterEffects, thrusterOutput, unloadingDipole, type Thruster
} from './actuators';

const size = (v: readonly number[]) => Math.hypot(v[0], v[1], v[2]);

describe('reaction wheels', () => {
  it('give the torque asked for and lose exactly that much momentum', () => {
    const wheels = new ReactionWheels(WHEEL_LAYOUT.orthogonal(), 50, 0.2);
    const achieved = wheels.plan([0, 0, 0], [0.1, -0.05, 0.02], 10);
    expect(achieved).toEqual([0.1, -0.05, 0.02]);
    // A plan changes nothing until it is committed.
    expect(wheels.stored([0, 0, 0])).toEqual([0, 0, 0]);
    wheels.commit(10);
    const stored = wheels.stored([0, 0, 0]);
    expect(stored[0]).toBeCloseTo(-1, 12);
    expect(stored[1]).toBeCloseTo(0.5, 12);
    expect(stored[2]).toBeCloseTo(-0.2, 12);
    expect(wheels.fill()).toBeCloseTo(1 / 50, 12);
  });

  it('shrink a command that is too large without turning it', () => {
    const wheels = new ReactionWheels(WHEEL_LAYOUT.orthogonal(), 50, 0.2);
    const achieved = wheels.plan([0, 0, 0], [1, 0.5, 0], 1);
    expect(achieved[0]).toBeCloseTo(0.2, 12);
    expect(achieved[1]).toBeCloseTo(0.1, 12);
  });

  it('stop giving torque one way once a wheel is full, and still give it the other way', () => {
    const wheels = new ReactionWheels(WHEEL_LAYOUT.orthogonal(), 50, 0.2);
    for (let i = 0; i < 300; i += 1) {
      wheels.plan([0, 0, 0], [0, 0, -0.2], 1);
      wheels.commit(1);
    }
    expect(wheels.momenta[2]).toBeCloseTo(50, 9);
    expect(wheels.fill()).toBeCloseTo(1, 9);
    expect(size(wheels.plan([0, 0, 0], [0, 0, -0.2], 1))).toBeLessThan(1e-12);
    expect(wheels.plan([0, 0, 0], [0, 0, 0.2], 1)[2]).toBeCloseTo(0.2, 12);
    expect(wheels.plan([0, 0, 0], [0.1, 0, 0], 1)[0]).toBeCloseTo(0.1, 12);
  });

  it('cover every direction with four in a pyramid, and still with one of them stopped', () => {
    const wheels = new ReactionWheels(WHEEL_LAYOUT.pyramid(), 60, 0.3);
    for (const wanted of [[0.05, 0, 0], [0, 0.05, 0], [0, 0, 0.05], [0.03, -0.02, 0.04]] as Vec3[]) {
      const achieved = wheels.plan([0, 0, 0], wanted, 1);
      for (let k = 0; k < 3; k += 1) expect(achieved[k]).toBeCloseTo(wanted[k], 9);
    }
    // Each wheel leans 54.74° from +Z. Along Z all four add up; across it the set holds least.
    const along = 4 * Math.cos((54.7356 * Math.PI) / 180) * 60;
    expect(wheels.capacityNms).toBeLessThan(along);
    expect(wheels.capacityNms).toBeGreaterThan(60);
    const three = new ReactionWheels(WHEEL_LAYOUT.pyramid().slice(0, 3), 60, 0.3);
    const achieved = three.plan([0, 0, 0], [0.01, 0.02, -0.015], 1);
    expect(achieved[0]).toBeCloseTo(0.01, 6);
    expect(achieved[1]).toBeCloseTo(0.02, 6);
    expect(achieved[2]).toBeCloseTo(-0.015, 6);
  });
});

describe('a cluster of control moment gyros', () => {
  it('gives torque up to its limit in any direction and stops at its momentum envelope', () => {
    // The International Space Station's four: 4,760 N m s and 258 N m each.
    const gyros = new GyroCluster(4 * 4_760, 4 * 258);
    const achieved = gyros.plan([0, 0, 0], [3_000, 0, 4_000], 1);
    expect(size(achieved)).toBeCloseTo(4 * 258, 9);
    expect(achieved[0] / achieved[2]).toBeCloseTo(0.75, 12);
    for (let i = 0; i < 100; i += 1) {
      gyros.plan([0, 0, 0], [0, -500, 0], 1);
      gyros.commit(1);
    }
    expect(size(gyros.stored([0, 0, 0]))).toBeCloseTo(4 * 4_760, 6);
    expect(gyros.fill()).toBeCloseTo(1, 9);
    expect(size(gyros.plan([0, 0, 0], [0, -500, 0], 1))).toBeLessThan(1e-9);
    // Along the envelope it can still move.
    expect(gyros.plan([0, 0, 0], [0, 400, 0], 1)[1]).toBeCloseTo(400, 9);
  });
});

/** Twelve 10 N thrusters on a 2 m cube: at each end of each axis, a pair firing either way along the next axis. */
function cubeThrusters(): Thruster[] {
  const thrusters: Thruster[] = [];
  for (let axis = 0; axis < 3; axis += 1) {
    for (const end of [1, -1]) {
      for (const way of [1, -1]) {
        const positionM: Vec3 = [0, 0, 0];
        const direction: Vec3 = [0, 0, 0];
        positionM[axis] = end;
        direction[(axis + 1) % 3] = way;
        thrusters.push({ label: `jet ${thrusters.length}`, positionM, direction, thrustN: 10, ispS: 220, role: 'attitude' });
      }
    }
  }
  return thrusters;
}

describe('thrusters', () => {
  const thrusters = cubeThrusters();
  const effects = thrusterEffects(thrusters, [0, 0, 0]);

  it('push along their direction and turn about the centre of mass by r × F', () => {
    // At (+1, 0, 0) pushing along +y: 10 N m about +z.
    expect(effects.force[0]).toEqual([0, 10, 0]);
    expect(effects.torque[0]).toEqual([0, 0, 10]);
    // Move the centre of mass and the lever arm changes with it.
    expect(thrusterEffects(thrusters, [0.25, 0, 0]).torque[0]).toEqual([0, 0, 7.5]);
  });

  it('are fired in couples to give a pure torque', () => {
    for (const torque of [[5, 0, 0], [0, -8, 0], [3, 4, -6]] as Vec3[]) {
      const levels = allocateThrusters([], effects, { force: null, torque });
      const force: Vec3 = [0, 0, 0];
      const got: Vec3 = [0, 0, 0];
      thrusterOutput(force, got, effects, levels);
      // Within the two thousandths that the cost on propellant leaves it short.
      for (let k = 0; k < 3; k += 1) expect(Math.abs(got[k] - torque[k])).toBeLessThan(0.002 * size(torque) + 1e-6);
      expect(size(force)).toBeLessThan(1e-6);
      // No two opposed thrusters burn against each other.
      for (let i = 0; i < levels.length; i += 2) expect(Math.min(levels[i], levels[i + 1])).toBe(0);
      for (const level of levels) {
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(1);
      }
    }
  });

  it('give a pure push with no turning, and saturate rather than turn when asked for too much', () => {
    const levels = allocateThrusters([], effects, { force: [0, 15, 0], torque: [0, 0, 0] });
    const force: Vec3 = [0, 0, 0];
    const torque: Vec3 = [0, 0, 0];
    thrusterOutput(force, torque, effects, levels);
    expect(Math.abs(force[1] - 15)).toBeLessThan(0.03);
    expect(size(torque)).toBeLessThan(1e-6);
    // Only two thrusters push along +y: 20 N is all there is.
    thrusterOutput(force, torque, effects, allocateThrusters([], effects, { force: [0, 100, 0], torque: [0, 0, 0] }));
    expect(force[1]).toBeCloseTo(20, 2);
    expect(size(torque)).toBeLessThan(0.01);
  });

  it('fire only the thrusters they are allowed', () => {
    const levels = allocateThrusters([], effects, { force: null, torque: [0, 0, 5], allowed: (index) => index >= 4 });
    expect(levels.slice(0, 4)).toEqual([0, 0, 0, 0]);
  });

  it('burn thrust / (g0 · Isp) of propellant', () => {
    const levels = thrusters.map((_, i) => (i === 0 ? 1 : i === 1 ? 0.5 : 0));
    expect(propellantUsedKg(thrusters, levels, 100)).toBeCloseTo((15 / (STANDARD_GRAVITY_M_S2 * 220)) * 100, 12);
    // A 3,070 N engine at 293.7 s, Zvezda's: 1.066 kg a second.
    const engine: Thruster = { label: 'main', positionM: [0, 0, 0], direction: [1, 0, 0], thrustN: 3_070, ispS: 293.7, role: 'main' };
    expect(propellantUsedKg([engine], [1], 1)).toBeCloseTo(1.066, 3);
  });
});

describe('magnetic torquers', () => {
  // 30,000 nT, a usual field strength in low orbit.
  const field: Vec3 = [1.2e-5, -2.0e-5, 1.9e-5];

  it('take off the momentum that lies across the field and cannot touch the rest', () => {
    const stored: Vec3 = [4, 1, -3];
    const dipole = unloadingDipole([0, 0, 0], stored, field, 0.01, 1e9);
    const torque = magneticTorque([0, 0, 0], dipole, field);
    // m × B is always square to the field.
    expect(Math.abs(torque[0] * field[0] + torque[1] * field[1] + torque[2] * field[2])).toBeLessThan(1e-18);
    // T = -k · (the part of h across B).
    const b2 = field[0] ** 2 + field[1] ** 2 + field[2] ** 2;
    const along = (stored[0] * field[0] + stored[1] * field[1] + stored[2] * field[2]) / b2;
    for (let k = 0; k < 3; k += 1) expect(torque[k]).toBeCloseTo(-0.01 * (stored[k] - along * field[k]), 12);
    expect(size(unloadingDipole([0, 0, 0], field, field, 0.01, 1e9))).toBeLessThan(1e-9);
  });

  it('are limited by the size of their coils', () => {
    const dipole = unloadingDipole([0, 0, 0], [40, 10, -30], field, 0.01, 315);
    for (const component of dipole) expect(Math.abs(component)).toBeLessThanOrEqual(315);
    expect(Math.max(...dipole.map(Math.abs))).toBe(315);
    // 315 A m² across 30,000 nT gives about 0.01 N m: small beside a wheel, but it never runs out.
    expect(size(magneticTorque([0, 0, 0], [315, 0, 0], field))).toBeCloseTo(315 * Math.hypot(field[1], field[2]), 12);
    expect(unloadingDipole([0, 0, 0], [1, 2, 3], [0, 0, 0], 0.01, 315)).toEqual([0, 0, 0]);
  });
});
