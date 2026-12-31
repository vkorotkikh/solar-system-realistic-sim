import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { KITE } from './bayDynamics';
import { createDriveMixer, type DriveMixer } from './driveMixer';
import { massProperties } from './massProperties';
import { createPairedDriveMixer, prepareDrivePair } from './pairedDriveMixer';
import { arsia, pavonis } from './vehicles';

const { mass, com } = massProperties(arsia.propellantKg, KITE.massKg, 0, true);
const g = mass * arsia.standardGravity;
const { axialFraction, mountsM } = arsia.brakes!;
const yaw = new Vector3(0, 1, 0);
const roll = new Vector3(0, 0, 1);
const primaryN = (netG: number) => netG < 0 ? -netG * g / axialFraction : netG * g;
const make = (netG: number, gross = 15, centre = com) =>
  createPairedDriveMixer(prepareDrivePair(arsia, centre, mass, netG < 0), primaryN(netG), gross * g)!;
const ordinary = (netG: number, centre = com) => createDriveMixer(arsia, centre, primaryN(netG), netG < 0, mass)!;

// Rebuild the actual force and moment about the loaded COM from nozzle
// output, using the 10° projected cant of the shoulder exits.
function verify(mixer: DriveMixer, request: Vector3, netG: number, grossG = 15, centre = com) {
  const result = mixer.allocate(request);
  const braking = netG < 0;
  expect(mixer.netN).toBe(primaryN(netG));
  expect(mixer.compensation).toBe(braking ? 1 / axialFraction : axialFraction);
  const counterN = result.counterThrustN ?? 0;
  const totalPrimaryN = mixer.netN! + mixer.compensation! * counterN;
  const brakeN = braking ? totalPrimaryN : counterN;
  const mainN = braking ? counterN : totalPrimaryN;
  expect(counterN).toBeGreaterThanOrEqual(0);
  expect((mainN + brakeN) / g).toBeLessThanOrEqual(grossG + 1e-12);
  const force = new Vector3(), moment = new Vector3();
  function add(point: Vector3, reaction: Vector3, cap: number) {
    expect(reaction.length() / cap).toBeLessThanOrEqual(1 + 1e-12);
    force.add(reaction);
    moment.add(point.sub(centre).cross(reaction));
  }
  for (const split of [result.fractions, result.counterFractions]) {
    if (!split) continue;
    expect(split.reduce((a, b) => a + b)).toBeCloseTo(1, 12);
    expect(Math.min(...split)).toBeGreaterThanOrEqual(0);
  }
  if (mainN) {
    const split = braking ? result.counterFractions! : result.fractions;
    arsia.nozzles.forEach(([x, y], i) => {
      add(new Vector3(x, y, 0), new Vector3(0, 0, split[i] * mainN), arsia.thrustN / arsia.nozzles.length);
    });
  }
  if (brakeN) {
    const split = braking ? result.fractions : result.counterFractions!;
    const cant = -Math.tan(10 * Math.PI / 180);
    mountsM.forEach(([x, y, z], i) => {
      const jet = new Vector3(Math.sign(x) * cant, Math.sign(y) * cant, -1).setLength(split[i] * brakeN);
      add(new Vector3(x, y, z), jet, 2 * g / axialFraction / mountsM.length);
    });
  }
  expect(force.distanceTo(result.lateral.clone().setZ(netG * g)) / g).toBeLessThan(1e-11);
  expect(moment.distanceTo(result.torque) / g).toBeLessThan(1e-9);
  return result;
}

it.each([5, -.5])('keeps trim and small corrections at %s g on the primary bank, leaving roll to the jets', net => {
  const mixer = make(net);
  expect(mixer.capacity(roll)).toBe(0);
  for (const request of [new Vector3(), roll, new Vector3(g, -2 * g, g)]) {
    expect(mixer.allocate(request)).toEqual(ordinary(net).allocate(request));
  }
});

it('improves saturated 5 g yaw with 7 g main and 2 g symmetric braking, preserving 5 g net', () => {
  const mixer = make(5), normal = ordinary(5).capacity(yaw);
  expect((mixer.capacity(yaw) - normal) / g).toBeCloseTo(2 * 49.5, 10);
  const burn = verify(mixer, yaw.clone().multiplyScalar(2 * normal), 5);
  expect(burn.torque.y / g).toBeCloseTo(mixer.capacity(yaw) / g, 10);
  expect(burn.counterThrustN! * axialFraction / g).toBeCloseTo(2, 12);
  expect(burn.lateral.length() / g).toBeLessThan(1e-12);
});

it('adds 1.25 g of main thrust for saturated yaw at 0.75 g braking without overdriving the shoulders', () => {
  const mixer = make(-.75);
  const burn = verify(mixer, yaw.clone().multiplyScalar(1e14), -.75);
  expect(burn.counterThrustN! / g).toBeCloseTo(1.25, 12);
  expect(burn.torque.y / g).toBeCloseTo(1.25 * 49.5 - .75 * com.x, 10);
  expect(burn.lateral.length() / g).toBeLessThan(1e-12);
});

it.each([5, -.5])('uses only the required increment at %s g, including cant and off-centre roll', net => {
  const centre = new Vector3(1, -2, 166);
  const mixer = make(net, 15, centre);
  const arm = 44 / Math.SQRT2 - (283.25 - centre.z) * Math.tan(10 * Math.PI / 180);
  const target = ordinary(net, centre).capacity(yaw) + .2 * g * (49.5 + arm);
  const burn = verify(mixer, new Vector3(0, target, -g), net, 15, centre);
  expect(burn.torque.y).toBe(target);
  expect(burn.counterThrustN! / g).toBeCloseTo(net < 0 ? .2 : .2 / axialFraction, 12);
  expect(burn.lateral.x / g).toBeCloseTo(-(net < 0 ? .7 : .2) * Math.tan(10 * Math.PI / 180), 12);
  expect(Math.abs(burn.torque.z)).toBeGreaterThan(0);
});

it.each([5, -.5])('stops at the gross nozzle force limit before the shoulder rating at %s g', net => {
  const gross = primaryN(net) / g + .5;
  const mixer = make(net, gross);
  const burn = verify(mixer, yaw.clone().multiplyScalar(1e14), net, gross);
  expect(burn.counterThrustN! / g).toBeCloseTo(.5 / (1 + mixer.compensation!), 12);
  expect(burn.lateral.x).toBeLessThan(0);
});

it('keeps 9 g wet yaw on the saturated mains while allowing a useful oblique correction', () => {
  const mixer = make(9), baseline = ordinary(9);
  const request = yaw.clone().multiplyScalar(1e14);
  expect(mixer.capacity(yaw) / g).toBeCloseTo(baseline.capacity(yaw) / g, 10);
  expect(mixer.allocate(request)).toEqual(baseline.allocate(request));
  const diagonal = new Vector3(-1, 1, 0).normalize();
  expect(mixer.capacity(diagonal)).toBeGreaterThan(baseline.capacity(diagonal));
  const burn = verify(mixer, diagonal.multiplyScalar(1e14), 9);
  expect(burn.counterThrustN! * axialFraction / g).toBeCloseTo(.5, 12);
});

it('honours the same directional limits in the controller and the nozzle allocation across the throttle range', () => {
  for (const net of [-1.99, -1.25, -1, -.5, -.38, .38, 5, 7.25, 9, 12, 14.9]) {
    const mixer = make(net), baseline = ordinary(net);
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const axis = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const max = mixer.capacity(axis), min = baseline.capacity(axis);
      expect(max / g).toBeGreaterThanOrEqual(min / g - 1e-10);
      for (const amount of [(max + min) / 2, max * 2]) {
        const burn = verify(mixer, axis.clone().multiplyScalar(amount), net);
        expect(burn.torque.setZ(0).distanceTo(axis.clone().multiplyScalar(Math.min(max, amount))) / g).toBeLessThan(1e-9);
      }
    }
  }
});

it.each([false, true])('requires two banks, a trimmable burn and gross force headroom (braking = %s)', braking => {
  expect(prepareDrivePair(pavonis, com, mass, braking)).toBeUndefined();
  const pair = prepareDrivePair(arsia, com, mass, braking);
  const rating = braking ? 2 * g / axialFraction : arsia.thrustN;
  for (const netN of [0, -g, NaN, Infinity, rating]) {
    expect(createPairedDriveMixer(pair, netN, 16 * g)).toBeUndefined();
  }
  expect(createPairedDriveMixer(pair, g, g)).toBeUndefined();
  const unbalanced = prepareDrivePair(arsia, new Vector3(60, 0, 170), mass, braking);
  expect(createPairedDriveMixer(unbalanced, g, 6 * g)).toBeUndefined();
});
