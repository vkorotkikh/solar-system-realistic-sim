import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { brakeCapacityG, createDriveMixer, driveBank } from './driveMixer';
import { massProperties } from './massProperties';
import { arsia, kite, pavonis, scirocco } from './vehicles';

const origin = new Vector3();
const pitch = new Vector3(1, 0, 0);
const yaw = new Vector3(0, 1, 0);
const roll = new Vector3(0, 0, 1);

it('preserves the commanded burn, trims through the COM and leaves roll for RCS', () => {
  const com = new Vector3(4, -3, 150);
  const f = createDriveMixer(pavonis, com, 1000, false, 100)!;
  const { torque, lateral, fractions } = f.allocate(new Vector3(200, -300, 700));
  // For +Z thrust the force centroid must sit 0.3 m right, 0.2 m above the COM.
  const centroid = new Vector3();
  pavonis.nozzles.forEach(([x, y], i) => centroid.addScaledVector(new Vector3(x, y), fractions[i]));
  expect(centroid.distanceTo(new Vector3(4.3, -2.8, 0))).toBeLessThan(1e-10);
  expect(torque.distanceTo(new Vector3(200, -300, 0))).toBeLessThan(1e-8);
  expect(lateral.length()).toBe(0);
  expect(f.capacity(roll)).toBe(0);
  expect(f.allocate(roll).torque.length()).toBeLessThan(1e-8);
  expect(f.capacity(pitch)).toBeCloseTo(39_000, 7);
  expect(f.capacity(pitch.clone().negate())).toBeCloseTo(33_000, 7);
});

it('meets simultaneous pitch and yaw up to each nozzle limit, even on a non-mirrored six-engine layout', () => {
  const ship = { ...pavonis, nozzles: [[2, 1], [4, -2], [0, 3], [-3, -2], [-2, 5], [-1, -5]], thrustN: 600 };
  const com = new Vector3(.1, -.2, 10);
  for (const thrust of [50, 260, 510]) {
    const f = createDriveMixer(ship, com, thrust, false, 10)!;
    for (const axis of [pitch, yaw, new Vector3(-.4, .8, 0).normalize()]) {
      const capacity = f.capacity(axis);
      expect(capacity).toBeGreaterThan(0);
      for (const fraction of [0, .3, 2]) {
        const { torque, fractions } = f.allocate(axis.clone().multiplyScalar(capacity * fraction));
        expect(fractions).toHaveLength(6);
        expect(fractions.reduce((a, b) => a + b)).toBeCloseTo(1, 12);
        expect(Math.min(...fractions)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...fractions) * thrust).toBeLessThanOrEqual(100 + 1e-10);
        const actual = new Vector3();
        ship.nozzles.forEach(([x, y], i) => {
          actual.addScaledVector(new Vector3(y - com.y, com.x - x, 0), fractions[i] * thrust);
        });
        expect(actual.distanceTo(torque)).toBeLessThan(1e-8);
        expect(torque.distanceTo(axis.clone().multiplyScalar(capacity * Math.min(1, fraction)))).toBeLessThan(1e-8);
      }
    }
  }
});

it('keeps the same thrust rating at every load unless the ship specifies a constant g limit', () => {
  const brakes = arsia.brakes!;
  const rated = brakes.ratedMassKg!;
  const half = rated - arsia.propellantKg / 2;
  const thrust = rated * arsia.standardGravity / brakes.axialFraction;
  expect(driveBank(arsia, origin, true, half)!.rating / thrust).toBeCloseTo(1, 12);
  expect(brakeCapacityG(arsia, half)).toBeCloseTo(1.22919, 4);
  const legacy = { ...arsia, brakes: { ...brakes, ratedMassKg: undefined } };
  expect(brakeCapacityG(legacy, half)).toBe(1);
  expect(brakeCapacityG(arsia, 0)).toBe(0);
  expect(driveBank(arsia, origin, true, NaN)).toBeUndefined();
});

it.each([[166, 1], [225, -1]])('reconstructs shoulder thrust and off-centre roll at COM z = %i m', (z, side) => {
  const mass = 10_000;
  const vehicle = { ...arsia, brakes: { ...arsia.brakes!, ratedMassKg: mass } };
  const { maxG, axialFraction, mountsM } = arsia.brakes!;
  const rated = mass * arsia.standardGravity * maxG / axialFraction;
  const thrust = .65 * rated;
  const com = new Vector3(1, -2, z);
  const f = createDriveMixer(vehicle, com, thrust, true, mass)!;
  const { torque, lateral, fractions } = f.allocate(new Vector3(0, 1e9, 0));
  expect(torque.y).toBeCloseTo(f.capacity(yaw), 6);
  expect(torque.y).toBeGreaterThan(0);
  expect(torque.x).toBeCloseTo(0, 6);
  expect(Math.abs(torque.z)).toBeGreaterThan(0);
  // Positive yaw switches shoulders as the COM passes the point where
  // the 18° reaction lines cross the axis.
  expect(Math.sign(lateral.x)).toBe(side);
  expect(Math.max(...fractions) * thrust).toBeCloseTo(rated / mountsM.length, 6);

  const force = new Vector3(), moment = new Vector3();
  for (const [i, [x, y, z]] of mountsM.entries()) {
    expect(Math.hypot(x, y)).toBeCloseTo(44.2);
    expect(z).toBe(283.25);
    const component = -Math.tan(18 * Math.PI / 180);
    const jet = new Vector3(Math.sign(x) * component, Math.sign(y) * component, -1).setLength(thrust * fractions[i]);
    force.add(jet);
    moment.add(new Vector3(x, y, z).sub(com).cross(jet));
  }
  expect(force.distanceTo(lateral.clone().setZ(-thrust * axialFraction))).toBeLessThan(1e-8);
  expect(moment.distanceTo(torque)).toBeLessThan(1e-7);
  expect(lateral.z).toBe(0);
  expect(createDriveMixer(vehicle, com, rated, true, mass)).toBeUndefined();
});

it('provides only the one controllable axis for an in-line pair', () => {
  const ship = { ...pavonis, nozzles: [[2, 0], [-2, 0]], thrustN: 200 };
  const f = createDriveMixer(ship, origin, 150, false, 100)!;
  expect(f.capacity(pitch)).toBe(0);
  expect(f.capacity(yaw)).toBeCloseTo(100, 10);
  expect(f.allocate(new Vector3(0, 300, 0)).fractions[1]).toBeCloseTo(2 / 3, 10);
});

it('falls back to a balanced burn if the wet carrier cannot trim at full G', () => {
  const { com, mass } = massProperties(scirocco.propellantKg, 0, 0, true, scirocco);
  const full = mass * scirocco.standardGravity * scirocco.maxGravityG;
  expect(createDriveMixer(scirocco, com, full, false, mass)).toBeUndefined();
  const f = createDriveMixer(scirocco, com, .8 * full, false, mass)!;
  const trim = f.allocate(origin);
  expect(trim.torque.length()).toBe(0);
  expect(trim.fractions[1]).toBeGreaterThan(trim.fractions[3]);
});

it('offers no differential steering with one nozzle, missing brakes, no burn or no headroom', () => {
  expect(createDriveMixer(kite, origin, 1000, false, 100)).toBeUndefined();
  expect(createDriveMixer(pavonis, origin, 1000, true, 100)).toBeUndefined();
  for (const thrust of [0, -1, NaN, Infinity, arsia.thrustN]) {
    expect(createDriveMixer(arsia, origin, thrust, false, 100)).toBeUndefined();
  }
});
