import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../physics/vec';
import {
  angleBetween, multiplyQuaternions, quaternionFromAxes, quaternionFromAxisAngle, rotateByInverse, rotateByQuaternion,
  rotationVectorBetween, slerp, type Quaternion
} from './quaternion';
import {
  applyTensor, bodyRate, createAttitudeState, gravityGradientTorque, inertialMomentum, inertiaTensor, invertTensor,
  rotationalEnergyJ, setBodyRate, stepAttitude, type InertiaTensor
} from './rigidBody';

const NONE: Vec3 = [0, 0, 0];
const diagonal = (x: number, y: number, z: number): InertiaTensor => [x, 0, 0, 0, y, 0, 0, 0, z];

describe('quaternions', () => {
  it('turn a vector the right-handed way and back', () => {
    const q = quaternionFromAxisAngle([1, 0, 0, 0], [0, 0, 1], Math.PI / 2);
    const turned = rotateByQuaternion([0, 0, 0], q, [1, 0, 0]);
    expect(turned[0]).toBeCloseTo(0, 12);
    expect(turned[1]).toBeCloseTo(1, 12);
    const back = rotateByInverse([0, 0, 0], q, turned);
    expect(back[0]).toBeCloseTo(1, 12);
    expect(back[1]).toBeCloseTo(0, 12);
  });

  it('are found from body axes, compose, and give back the turn between two attitudes', () => {
    // A frame whose x points along inertial y, y along inertial z, z along inertial x.
    const q = quaternionFromAxes([1, 0, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0]);
    expect(rotateByQuaternion([0, 0, 0], q, [1, 0, 0])[1]).toBeCloseTo(1, 12);
    expect(rotateByQuaternion([0, 0, 0], q, [0, 0, 1])[0]).toBeCloseTo(1, 12);
    // Every branch of the conversion: frames turned half a turn about each axis.
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.6, 0.48, 0.64]] as const) {
      for (const angle of [0.3, 2.0, Math.PI - 1e-3, 3.5]) {
        const turn = quaternionFromAxisAngle([1, 0, 0, 0], axis, angle);
        const x = rotateByQuaternion([0, 0, 0], turn, [1, 0, 0]);
        const y = rotateByQuaternion([0, 0, 0], turn, [0, 1, 0]);
        const z = rotateByQuaternion([0, 0, 0], turn, [0, 0, 1]);
        expect(angleBetween(quaternionFromAxes([1, 0, 0, 0], x, y, z), turn)).toBeLessThan(1e-7);
      }
    }
    const a = quaternionFromAxisAngle([1, 0, 0, 0], [0, 0, 1], 0.4);
    const step = quaternionFromAxisAngle([1, 0, 0, 0], [0.6, 0, 0.8], 0.7);
    const b = multiplyQuaternions([1, 0, 0, 0], a, step);
    const vector = rotationVectorBetween([0, 0, 0], a, b);
    expect(vector[0]).toBeCloseTo(0.6 * 0.7, 12);
    expect(vector[1]).toBeCloseTo(0, 12);
    expect(vector[2]).toBeCloseTo(0.8 * 0.7, 12);
    expect(angleBetween(a, b)).toBeCloseTo(0.7, 12);
    expect(angleBetween(slerp([1, 0, 0, 0], a, b, 0.25), a)).toBeCloseTo(0.175, 9);
    // q and -q are one attitude.
    expect(angleBetween(a, [-a[0], -a[1], -a[2], -a[3]] as Quaternion)).toBeCloseTo(0, 7);
  });
});

describe('a free rigid body', () => {
  const inertia = diagonal(120, 200, 310);
  const inverse = invertTensor(inertia);

  it('keeps its angular momentum in space and its energy, to ten digits over ten minutes of tumbling', () => {
    const state = createAttitudeState();
    setBodyRate(state, inertia, [0.11, -0.07, 0.05], NONE);
    const before = inertialMomentum([0, 0, 0], state);
    const energyBefore = rotationalEnergyJ(inertia, bodyRate([0, 0, 0], inverse, state.momentumBody, NONE));
    for (let i = 0; i < 12_000; i += 1) stepAttitude(state, inverse, NONE, NONE, NONE, 0.05);
    const after = inertialMomentum([0, 0, 0], state);
    const size = Math.hypot(...before);
    for (let k = 0; k < 3; k += 1) expect(Math.abs(after[k] - before[k]) / size).toBeLessThan(1e-10);
    const energyAfter = rotationalEnergyJ(inertia, bodyRate([0, 0, 0], inverse, state.momentumBody, NONE));
    expect(Math.abs(energyAfter / energyBefore - 1)).toBeLessThan(1e-10);
  });

  it('nutates at the textbook rate when two of its moments are equal', () => {
    // I1 = I2 = 100, I3 = 160: the body-frame rate turns about axis 3 at (I3 - I1) / I1 · w3.
    const symmetric = diagonal(100, 100, 160);
    const symmetricInverse = invertTensor(symmetric);
    const state = createAttitudeState();
    setBodyRate(state, symmetric, [0.02, 0, 0.5], NONE);
    const turnRate = ((160 - 100) / 100) * 0.5;
    const seconds = 7;
    for (let i = 0; i < seconds * 200; i += 1) stepAttitude(state, symmetricInverse, NONE, NONE, NONE, 0.005);
    const rate = bodyRate([0, 0, 0], symmetricInverse, state.momentumBody, NONE);
    expect(rate[0]).toBeCloseTo(0.02 * Math.cos(turnRate * seconds), 9);
    expect(rate[1]).toBeCloseTo(0.02 * Math.sin(turnRate * seconds), 9);
    expect(rate[2]).toBeCloseTo(0.5, 12);
  });

  it('spins steadily about its largest and smallest axes and flips about the middle one', () => {
    const swing = (rateStart: Vec3, axis: 0 | 1 | 2): number => {
      const state = createAttitudeState();
      setBodyRate(state, inertia, rateStart, NONE);
      let least = Infinity;
      for (let i = 0; i < 40_000; i += 1) {
        stepAttitude(state, inverse, NONE, NONE, NONE, 0.01);
        least = Math.min(least, bodyRate([0, 0, 0], inverse, state.momentumBody, NONE)[axis]);
      }
      return least;
    };
    expect(swing([0.5, 1e-4, 1e-4], 0)).toBeGreaterThan(0.499);
    expect(swing([1e-4, 1e-4, 0.5], 2)).toBeGreaterThan(0.499);
    // About the middle axis the spin reverses: the tennis-racket effect.
    expect(swing([1e-4, 0.5, 1e-4], 1)).toBeLessThan(-0.49);
  });
});

describe('momentum stored inside the body', () => {
  const inertia = diagonal(900, 1_100, 700);
  const inverse = invertTensor(inertia);

  it('is paid for by the body turning the other way, and returned when the wheel stops', () => {
    const state = createAttitudeState();
    const wheel: Vec3 = [0, 0, 0];
    // The wheel pushes the body with -0.2 N m about z for 50 s, so the wheel gains +10 N m s.
    const push: Vec3 = [0, 0, -0.2];
    for (let i = 0; i < 500; i += 1) {
      stepAttitude(state, inverse, wheel, push, NONE, 0.1);
      wheel[2] -= push[2] * 0.1;
    }
    expect(wheel[2]).toBeCloseTo(10, 9);
    const rate = bodyRate([0, 0, 0], inverse, state.momentumBody, wheel);
    expect(rate[2]).toBeCloseTo(-10 / 700, 12);
    // Nothing came from outside: the whole momentum is still zero.
    expect(Math.hypot(...inertialMomentum([0, 0, 0], state))).toBeLessThan(1e-12);
    // The body turned by half of rate times time while the wheel spun up: -½ · (10/700) · 50 rad.
    expect(2 * Math.atan2(state.q[3], state.q[0])).toBeCloseTo(-0.5 * (10 / 700) * 50, 9);

    const brake: Vec3 = [0, 0, 0.2];
    for (let i = 0; i < 500; i += 1) {
      stepAttitude(state, inverse, wheel, brake, NONE, 0.1);
      wheel[2] -= brake[2] * 0.1;
    }
    expect(Math.abs(wheel[2])).toBeLessThan(1e-9);
    expect(Math.hypot(...bodyRate([0, 0, 0], inverse, state.momentumBody, wheel))).toBeLessThan(1e-12);
    expect(2 * Math.atan2(state.q[3], state.q[0])).toBeCloseTo(-(10 / 700) * 50, 9);
  });

  it('stiffens the body like a gyroscope: a torque across the wheel axis makes it precess', () => {
    // A wheel holding 50 N m s along z and a steady 0.01 N m about x: the body turns about y at T / h.
    const state = createAttitudeState();
    const wheel: Vec3 = [0, 0, 50];
    setBodyRate(state, inertia, [0, 0.01 / 50, 0], wheel);
    for (let i = 0; i < 2_000; i += 1) {
      // Held about body x, the torque turns with the body: steady precession.
      stepAttitude(state, inverse, wheel, NONE, [0.01, 0, 0], 0.05);
    }
    const rate = bodyRate([0, 0, 0], inverse, state.momentumBody, wheel);
    expect(rate[1]).toBeCloseTo(0.01 / 50, 6);
    expect(Math.abs(rate[0])).toBeLessThan(1e-6);
  });
});

describe('a body whose inertia changes', () => {
  it('slows its spin as its arrays go out, keeping its angular momentum', () => {
    const stowed = diagonal(400, 400, 500);
    const deployed = diagonal(900, 1_700, 2_000);
    const state = createAttitudeState();
    setBodyRate(state, stowed, [0, 0, 0.2], NONE);
    const before = inertialMomentum([0, 0, 0], state);
    // The inertia moves from one to the other over 100 s.
    for (let i = 0; i < 1_000; i += 1) {
      const share = (i + 0.5) / 1_000;
      const now = stowed.map((value, k) => value + (deployed[k] - value) * share) as InertiaTensor;
      stepAttitude(state, invertTensor(now), NONE, NONE, NONE, 0.1);
    }
    const rate = bodyRate([0, 0, 0], invertTensor(deployed), state.momentumBody, NONE);
    expect(rate[2]).toBeCloseTo((0.2 * 500) / 2_000, 12);
    const after = inertialMomentum([0, 0, 0], state);
    for (let k = 0; k < 3; k += 1) expect(after[k]).toBeCloseTo(before[k], 9);
  });
});

describe('gravity-gradient torque', () => {
  const MU = 398_600.4418;

  it('vanishes on a principal axis and is 3 mu / r³ · ½ (I_max - I_min) at 45 degrees', () => {
    const inertia = diagonal(1.0e6, 2.5e6, 4.0e6);
    const r = 6_778;
    expect(Math.hypot(...gravityGradientTorque([0, 0, 0], inertia, [0, 0, -1], r, MU))).toBe(0);
    const torque = gravityGradientTorque([0, 0, 0], inertia, [Math.SQRT1_2, 0, Math.SQRT1_2], r, MU);
    expect(Math.abs(torque[1])).toBeCloseTo(((3 * MU) / r ** 3) * 0.5 * (4.0e6 - 1.0e6), 6);
    expect(torque[0]).toBeCloseTo(0, 9);
    expect(torque[2]).toBeCloseTo(0, 9);
  });

  it('reads the products of inertia with the right sign', () => {
    // Two point masses of 100 kg at (1, 0, 1) and (-1, 0, -1) m: a dumb-bell leaning 45 degrees in the x-z plane.
    const tensor = inertiaTensor({ massKg: 200, centreOfMassM: [0, 0, 0], inertiaKgM2: [200, 400, 200, 0, 200, 0] });
    // Along the dumb-bell it has no inertia; across it, 400 kg m².
    const along = applyTensor([0, 0, 0], tensor, [Math.SQRT1_2, 0, Math.SQRT1_2]);
    expect(Math.hypot(...along)).toBeLessThan(1e-9);
    // With the Earth along -z the dumb-bell is pulled upright: a torque about -y swings its end at (+x, +z) toward +z.
    const torque = gravityGradientTorque([0, 0, 0], tensor, [0, 0, 1], 6_778, MU);
    expect(torque[1]).toBeLessThan(0);
    expect(Math.abs(torque[1])).toBeCloseTo(((3 * MU) / 6_778 ** 3) * 200, 9);
  });

  it('swings an Earth-pointing body in pitch at n · sqrt(3 (I_roll - I_yaw) / I_pitch)', () => {
    // Body x along the flight direction (roll), z to the Earth (yaw), y across the orbit (pitch).
    const inertia = diagonal(6.0e6, 7.0e6, 2.0e6);
    const inverse = invertTensor(inertia);
    const r = 6_778;
    const n = Math.sqrt(MU / r ** 3);
    const expectedPeriod = (2 * Math.PI) / (n * Math.sqrt((3 * (6.0e6 - 2.0e6)) / 7.0e6));
    // Orbit in the inertial x-y plane. At angle u the craft is at (cos u, sin u, 0): nadir is -that,
    // the flight direction is (-sin u, cos u, 0) and body y is -z_inertial.
    const frame = (u: number, pitch: number): Quaternion => {
      const x: Vec3 = [-Math.sin(u), Math.cos(u), 0];
      const z: Vec3 = [-Math.cos(u), -Math.sin(u), 0];
      const y: Vec3 = [0, 0, -1];
      const level = quaternionFromAxes([1, 0, 0, 0], x, y, z);
      return multiplyQuaternions(level, level, quaternionFromAxisAngle([1, 0, 0, 0], [0, 1, 0], pitch));
    };
    const state = createAttitudeState();
    const start = (0.5 * Math.PI) / 180;
    state.q = frame(0, start);
    // Turning with the orbit: once a revolution about inertial z, which is body -y.
    setBodyRate(state, inertia, [0, -n, 0], NONE);
    const dt = 0.5;
    let time = 0;
    let previous = start;
    const crossings: number[] = [];
    const toCraft: Vec3 = [0, 0, 0];
    const torque: Vec3 = [0, 0, 0];
    while (crossings.length < 3 && time < 3 * expectedPeriod) {
      const u = n * time;
      rotateByInverse(toCraft, state.q, [Math.cos(u), Math.sin(u), 0]);
      gravityGradientTorque(torque, inertia, toCraft, r, MU);
      stepAttitude(state, inverse, NONE, NONE, torque, dt);
      time += dt;
      // Pitch: the turn about body y that the level frame lacks.
      const pitch = rotationVectorBetween([0, 0, 0], frame(n * time, 0), state.q)[1];
      if (previous > 0 && pitch <= 0) crossings.push(time - dt * (pitch / (pitch - previous)));
      if (previous < 0 && pitch >= 0) crossings.push(time - dt * (pitch / (pitch - previous)));
      previous = pitch;
    }
    expect(crossings).toHaveLength(3);
    // Zero crossings are half a period apart.
    expect((crossings[2] - crossings[0]) / expectedPeriod).toBeCloseTo(1, 3);
  });
});
