import { Matrix3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { Attitude, MAX_RCS_FLOW } from './attitude';
import { massProperties } from './massProperties';

const z = new Vector3(0, 0, 1);
const bow = (ship: Attitude) => z.clone().applyQuaternion(ship.orientation);
const impulsePerKg = 10 * ship.exhaustMps;
const wet = massProperties(ship.propellantKg).inertia;

describe('Hyperion rigid-body attitude', () => {
  it('starts dorsal side north and holds a fixed heading without spending propellant', () => {
    const heading = new Vector3(-1, 3, 5).normalize();
    const a = new Attitude(heading);
    const dorsal = new Vector3(0, 1, 0).applyQuaternion(a.orientation);
    expect(dorsal.distanceTo(z.clone().projectOnPlane(heading).normalize())).toBeLessThan(1e-12);
    a.step(3600, heading, wet);
    expect(bow(a).distanceTo(heading)).toBeLessThan(1e-12);
    expect(a.rcsFlow).toBe(0);
    expect(a.omega.length()).toBe(0);
  });

  it('starts a turn with finite torque and accelerates according to the full tensor', () => {
    const a = new Attitude(z);
    const target = new Vector3(1, 0, 0);
    a.step(.25, target, wet);
    const expected = a.torque.clone().applyMatrix3(wet.clone().invert());
    expect(a.torque.y).toBeGreaterThan(.975 * 10e6 * ship.rcs.pitchArmM);
    expect(a.torque.z).toBeLessThan(-1e6);
    expect(a.alpha.distanceTo(expected)).toBeLessThan(1e-9);
    expect(a.omega.y).toBeCloseTo(.25 * expected.y, 8);
    expect(bow(a).x).toBeCloseTo(.5 * expected.y * .25 ** 2, 8);
    expect(a.rcsFlow).toBeCloseTo(20e6 / impulsePerKg);
    const light = new Attitude(z);
    light.step(.25, target, massProperties(ship.propellantKg * .1).inertia);
    expect(light.omega.y).toBeGreaterThan(a.omega.y);
  });

  it('brakes and settles after an exact half-turn without snapping or oscillating', () => {
    const start = new Vector3(-1, 3, 5).normalize();
    const target = start.clone().negate();
    const a = new Attitude(start);
    let propellant = 0;
    let peak = 0;
    let last = Math.PI;
    for (let t = .5; t <= 215; t += .5) {
      a.step(.5, target, wet);
      peak = Math.max(peak, a.omega.length());
      propellant += a.rcsFlow * .5;
      const angle = bow(a).angleTo(target);
      expect(angle).toBeLessThanOrEqual(last + 1e-7);
      expect(a.rcsFlow).toBeLessThanOrEqual(MAX_RCS_FLOW);
      if (t === 75) expect(angle).toBeGreaterThan(.2);
      last = angle;
    }
    // The reversal is about body X. Accelerating to peak rate and braking
    // with opposed jets costs 4 Ixx ω / (arm × exhaust speed).
    // At the scheduled braking point, π ≈ ω²/α + 4ω (four-second margin).
    const alpha = 10e6 * ship.rcs.pitchArmM / wet.elements[0];
    const expectedPeak = Math.sqrt(4 * alpha ** 2 + Math.PI * alpha) - 2 * alpha;
    expect(peak).toBeCloseTo(expectedPeak, 4);
    const impulsePropellant = 4 * wet.elements[0] * peak / (ship.rcs.pitchArmM * impulsePerKg);
    expect(propellant).toBeCloseTo(impulsePropellant, 1);
    expect(propellant).toBeCloseTo(4 * wet.elements[0] * expectedPeak / (ship.rcs.pitchArmM * impulsePerKg), 2);
    expect(last).toBeLessThan(1e-6);
    expect(a.omega.length()).toBeLessThan(1e-8);
    expect(a.rcsFlow).toBeLessThan(1e-5);
  });

  it('damps roll with a shorter lever arm and holds an aligned bow at high warp', () => {
    const a = new Attitude(z);
    a.omega.z = .03;
    a.step(.5, z, wet);
    expect(a.torque.z).toBeCloseTo(-1.35e9, -7);
    expect(a.omega.z).toBeGreaterThan(.029);
    for (let i = 0; i < 200; i++) a.step(5, z, wet);
    expect(a.omega.length()).toBeLessThan(1e-10);
    expect(bow(a).distanceTo(z)).toBeLessThan(1e-10);
    expect(a.rcsFlow).toBeLessThan(1e-10);
  });

  it('coasts at constant rate around a principal axis without tracking a command', () => {
    const a = new Attitude(z);
    a.omega.y = Math.PI / 60;
    const diagonal = new Matrix3(3e12, 0, 0, 0, 3e12, 0, 0, 0, 8e11);
    a.step(30, z, diagonal, false);
    expect(bow(a).distanceTo(new Vector3(1, 0, 0))).toBeLessThan(1e-12);
    expect(a.angularMomentum.y).toBeCloseTo(3e12 * Math.PI / 60, 2);
    expect(a.alpha.length()).toBe(0);
  });

  it('conserves world angular momentum and energy in torque-free tumbling', () => {
    const a = new Attitude(new Vector3(0, 1, 0));
    a.omega.set(.015, .025, -.012);
    const momentum = () => a.omega.clone().applyMatrix3(wet).applyQuaternion(a.orientation);
    const energy = () => a.omega.dot(a.omega.clone().applyMatrix3(wet)) / 2;
    const initial = momentum();
    const initialEnergy = energy();
    for (let i = 0; i < 1000; i++) a.step(5, z, wet, false);
    expect(a.torque.length()).toBe(0);
    expect(a.rcsFlow).toBe(0);
    expect(a.alpha.length()).toBeGreaterThan(1e-5);
    const gyro = a.omega.clone().cross(a.angularMomentum);
    // Euler's two terms are billions of N m. Bound inversion and multiply
    // roundoff in proportion to their scale as the fitted inertia changes.
    const residual = a.alpha.clone().applyMatrix3(wet).add(gyro).length();
    expect(residual / gyro.length()).toBeLessThan(4 * Number.EPSILON);
    expect(a.orientation.length()).toBeCloseTo(1, 12);
    expect(momentum().distanceTo(initial) / initial.length()).toBeLessThan(1e-10);
    expect(energy() / initialEnergy).toBeCloseTo(1, 9);
  });

  it('tracks a rotating prograde vector without repeatedly starting and stopping at warp', () => {
    const a = new Attitude(z);
    const rate = .00071;
    const target = (t: number) => new Vector3(Math.sin(t * rate), 0, Math.cos(t * rate));
    let propellant = 0;
    for (let t = 0; t < 9000; t += 5) {
      a.step(5, target(t), wet);
      propellant += 5 * a.rcsFlow;
    }
    expect(a.omega.y).toBeCloseTo(rate, 8);
    expect(bow(a).distanceTo(target(9000))).toBeLessThan(1e-7);
    expect(propellant).toBeLessThan(3);
  });
});
