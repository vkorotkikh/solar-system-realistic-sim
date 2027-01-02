import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { berthSternY } from '../../../../backend/shipyard/Martian/assault-carrier/bay.mjs';
import { landingRamp } from '../../../../backend/shipyard/Martian/assault-carrier/dropshipHull.mjs';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { scirocco } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];
// Reference beam from the turnaround, independent of the flight model.
const beam = 17.6;
// The D17, D13 and D09 ramps sit 2.58 m below the docking axes.
const floors = [126, 142, 158];
const stations = floors.map(floor => floor + 2.58);

it('launches each occupied berth exactly once and preserves the nominal dry manifest', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  expect(flight.dropships).toEqual([null, null, null]);
  const initial = flight.mass;
  for (const index of [2, 0, 1]) {
    const before = flight.mass;
    expect(flight.launchDrop(index)).toBeUndefined();
    expect(flight.mass).toBeCloseTo(before - 300_000, 6);
    expect(flight.properties.mass).toBe(flight.mass);
    expect(flight.selectedDrop).toBe(index);
    flight.advance(11);
    expect(flight.launchDrop(index)).toMatch(/already/);
  }
  expect(flight.mass).toBeCloseTo(initial - 900_000, 6);
  expect(flight.vehicle.dryMassKg).toBe(88_000_000);
  expect(new MarsFlight(J2000_JD, free, scirocco).mass).toBe(initial);
});

it.each([...stations.entries()])('removes exactly the mass and moments of boat %i at %f m', (index, station) => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  const before = flight.properties;
  flight.launchDrop(index);
  const after = flight.properties;
  const diff = before.com.clone().multiplyScalar(before.mass).addScaledVector(after.com, -after.mass).divideScalar(300_000);
  expect(diff.distanceTo(new Vector3(0, -40.415, station))).toBeLessThan(1e-10);

  // Compare around the fixed stern origin, including the off-axis product yz.
  function moments({ inertia, mass, com: { y, z } }: typeof before) {
    const i = inertia.elements;
    return [i[0] + mass * (y*y + z*z), i[4] + mass * z*z, i[8] + mass * y*y, i[5] - mass * y*z];
  }
  const x2 = beam ** 2 / 12, y2 = 40.415 ** 2 + 22 ** 2 / 12, z2 = station ** 2 + 8.83 ** 2 / 12;
  const expected = [y2 + z2, x2 + z2, x2 + y2, 40.415 * station];
  const afterMoments = moments(after);
  moments(before).forEach((value, i) => expect((value - afterMoments[i]) / 300_000).toBeCloseTo(expected[i], 7));
});

it.each([...floors.entries()])('releases boat %i from the level ramp at %f m without a jump under spin', (index, floor) => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  const { omega, orientation } = flight.attitude;
  omega.set(.0005, -.0008, .0004);
  flight.velocity.set(1500, 3000, -10);
  const origin = () => flight.position.clone().sub(flight.properties.com.clone().applyQuaternion(orientation));
  const datum = origin();
  const velocity = flight.velocity.clone();
  const spin = omega.clone().applyQuaternion(orientation);
  const com = flight.position.clone();
  const at = (arm: Vector3) => velocity.clone().add(spin.clone().cross(arm.sub(com)));

  expect(flight.launchDrop(index)).toBeUndefined();
  const craft = flight.dropships[index]!;
  const bow = new Vector3(0, 0, 1).applyQuaternion(craft.orientation);
  const seal = datum.clone().add(new Vector3(0, -29.415, stations[index]).applyQuaternion(orientation));
  expect(origin().distanceTo(datum)).toBeLessThan(1e-8);
  expect(bow.distanceTo(new Vector3(0, 1, 0).applyQuaternion(orientation))).toBeLessThan(1e-12);
  expect(craft.position.distanceTo(seal.addScaledVector(bow, -11))).toBeLessThan(1e-8);
  // Transform the actual Chariot hinge from the released boat into the
  // ship frame. Its tread must still meet the carrier slab at t = 0.
  const hinge = new Vector3(0, landingRamp.y, landingRamp.z - 11).applyQuaternion(craft.orientation)
    .add(craft.position).sub(datum).applyQuaternion(orientation.clone().invert());
  expect(hinge.distanceTo(new Vector3(0, berthSternY + landingRamp.z, floor))).toBeLessThan(1e-8);
  expect(craft.velocity.distanceTo(at(craft.position.clone()))).toBeLessThan(1e-10);
  expect(flight.velocity.distanceTo(at(flight.position.clone()))).toBeLessThan(1e-10);
  expect(craft.attitude.omega.clone().applyQuaternion(craft.orientation).distanceTo(spin)).toBeLessThan(1e-12);
  // The long axis stays ventral despite the reversed launch direction.
  const moments = new Vector3(8.83 ** 2 + 22 ** 2, beam ** 2 + 22 ** 2, beam ** 2 + 8.83 ** 2)
    .multiplyScalar(300_000 / 12);
  expect(craft.attitude.angularMomentum.distanceTo(moments.multiply(craft.attitude.omega))).toBeLessThan(1e-8);
  const initial = craft.orientation.clone();
  flight.advance(11);
  expect(craft.orientation.angleTo(initial)).toBeGreaterThan(.009);
  expect(flight.rcsPropellant).toBe(0);
  expect(flight.driveLocked).toBe(false);
});

const field = (jd: number) => [
  { ...free()[0], mu: 4.282837362e13 },
  { name: 'Earth', radius: 6_371_000, mu: 3.986e14, centre: new Vector3(2e11, (jd - J2000_JD) * 1e9, 0),
    velocity: new Vector3(jd - J2000_JD, 15000, 0) },
];

it('rejects absent, invalid, moving, burning, guided and impacted launches without mutating the manifest', () => {
  const hyperion = new MarsFlight(J2000_JD, free);
  expect(hyperion.dropships).toEqual([]);
  expect(hyperion.dropSafe).toBe(false);
  expect(hyperion.launchDrop(0)).toMatch(/no dropships/);
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  const initial = flight.mass;
  for (const i of [-1, .5, 3, NaN, Infinity]) expect(flight.launchDrop(i)).toMatch(/Invalid/);
  flight.demand = 2;
  expect(flight.launchDrop(1)).toMatch(/steady/);
  flight.demand = 0;
  flight.steer('retrograde');
  expect(flight.launchDrop(1)).toMatch(/steady/);
  flight.steer('manual');
  flight.attitude.omega.x = .002;
  expect(flight.launchDrop(1)).toMatch(/steady/);
  flight.attitude.omega.x = 0;
  flight.startNavigation('Earth');
  flight.demand = 0;
  expect(flight.dropSafe).toBe(false);
  expect(flight.launchDrop(1)).toMatch(/pilot/);
  flight.stopNavigation();
  flight.impact = 'Mars';
  expect(flight.launchDrop(1)).toBeTruthy();
  expect(flight.mass).toBe(initial);
  expect(flight.dropships).toEqual([null, null, null]);
});

it('blocks steering, autopilot and new burns until the departure window closes', () => {
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  expect(flight.launchDrop(1)).toBeUndefined();
  expect(flight.departingDrop).toBe(1);
  expect(flight.driveLocked).toBe(true);
  expect(flight.launchDrop(0)).toMatch(/clear/);
  flight.steer('retrograde');
  flight.nudge(1, 1, 1);
  flight.demand = 8;
  flight.startNavigation('Earth');
  expect(flight.pilot).toBeNull();
  expect(flight.heading).toBe('manual');
  expect(flight.turnRemaining).toBeLessThan(1e-7);
  expect(flight.requestedThrust).toBe(0);
  flight.advance(10.99);
  expect(flight.driveLocked).toBe(true);
  flight.advance(5);
  expect(flight.demand).toBe(0);
  expect(flight.departingDrop).toBeNull();
  expect(flight.propellant + flight.rcsPropellant).toBeCloseTo(scirocco.propellantKg, 6);
  expect(flight.dropships[1]!.velocity.x).toBeLessThan(-20); // Mars gravity acts on both craft.
  flight.startNavigation('Earth');
  expect(flight.pilot?.active).toBe(true);
});

it('ends the mechanical launch stroke at 4 seconds and keeps the boat independent through refuel', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  const before = flight.remainingDv;
  flight.launchDrop(0);
  const after = flight.properties;
  expect(flight.remainingDv).toBeGreaterThan(before);
  const craft = flight.dropships[0]!;
  const origin = craft.position.clone();
  for (let i = 0; i < 39; i++) flight.advance(.1);
  expect(craft.onLauncher).toBe(true);
  flight.advance(.1);
  expect(craft.onLauncher).toBe(false);
  expect(craft.position.distanceTo(origin)).toBeCloseTo(12, 6);
  const stern = new Vector3(0, 0, -1).applyQuaternion(craft.orientation);
  expect(craft.velocity.distanceTo(stern.multiplyScalar(6))).toBeLessThan(1e-9);
  const reaction = flight.velocity.clone().multiplyScalar(flight.mass);
  expect(reaction.addScaledVector(craft.velocity, 300_000).length()).toBeLessThan(1e-7);
  const orbital = craft.position.clone().sub(flight.position).cross(craft.velocity).multiplyScalar(300_000);
  const spin = flight.attitude.angularMomentum.clone().applyQuaternion(flight.attitude.orientation);
  expect(spin.length()).toBeGreaterThan(1e6);
  expect(spin.add(orbital).length()).toBeLessThan(.01);
  flight.advance(6);
  expect(craft.position.distanceTo(origin)).toBeCloseTo(48, 6);
  expect(flight.driveLocked).toBe(true); // The longer Chariot is still inside the turning clearance.
  flight.advance(1);
  expect(craft.position.distanceTo(origin)).toBeCloseTo(54, 6);
  expect(flight.driveLocked).toBe(false);
  expect(craft.velocity.length()).toBeCloseTo(6, 9);
  expect(flight.velocity.length()).toBeCloseTo(1_800_000 / flight.mass, 10);
  expect(flight.rcsPropellant).toBe(0);
  flight.demand = 8;
  flight.advance(30);
  expect(flight.spentDv).toBeCloseTo(8 * scirocco.standardGravity * 30, 6);
  expect(craft.position.distanceTo(origin)).toBeCloseTo(234, 6);
  expect(craft.trail.length).toBeGreaterThan(1);
  flight.refillPropellant();
  expect(flight.properties).toEqual(after);
  expect(flight.mass).toBe(after.mass);
});

it('feels the launcher reaction and its off-centre torque only during the guide stroke', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  flight.launchDrop(2);
  const { com, inertia } = flight.properties;
  const forward = com.clone().add(new Vector3(0, 0, 50));
  // The forward guide at D09 pushes the hull dorsally, pitching the bow up.
  // The off-axis freshwater stores couple a small roll into that pitch.
  const torque = new Vector3(-(stations[2] - com.z) * 450_000, 0, 0);
  const alpha = torque.applyMatrix3(inertia.clone().invert());
  const starboard = com.clone().add(new Vector3(10, 0, 0));
  const centre = flight.localGravity(com);
  expect(centre.y).toBeCloseTo(-450_000 / flight.mass, 12);
  expect(flight.localGravity(forward).y - centre.y).toBeCloseTo(50 * alpha.x, 12);
  expect(alpha.z).toBeGreaterThan(0);
  expect(flight.localGravity(starboard).y - centre.y).toBeCloseTo(-10 * alpha.z, 12);
  flight.advance(2);
  // The carrier turns under the force. The free boat's unspun axis stays inertial.
  const inertial = flight.localGravity(com).applyQuaternion(flight.attitude.orientation);
  expect(inertial.multiplyScalar(2).add(flight.velocity).length()).toBeLessThan(1e-12);
  flight.advance(2);
  expect(flight.driveLocked).toBe(true);
  expect(flight.localGravity(com).length()).toBeLessThan(1e-12);
  expect(flight.localGravity(forward).y).toBeCloseTo(0, 12);
});

it('keeps the boat a full length clear of the guide tips in any attitude after eleven seconds', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  flight.launchDrop(0);
  const craft = flight.dropships[0]!;
  flight.advance(11 - .01);
  // Place the centre just short of clearance in the recoiling carrier frame.
  const required = 52.735 + 22 + Math.hypot(beam / 2, 11, 5.05);
  const out = new Vector3(0, -1, 0).applyQuaternion(flight.attitude.orientation);
  craft.position.copy(flight.position).addScaledVector(out, required + flight.properties.com.y - .01);
  craft.velocity.copy(flight.velocity).addScaledVector(out, .1);
  flight.advance(.01);
  expect(flight.driveLocked).toBe(true);
  // Even 1 cm beyond that threshold, a returning craft cannot release the interlock.
  craft.position.addScaledVector(out, .02);
  craft.velocity.copy(flight.velocity).addScaledVector(out, -.1);
  flight.advance(.01);
  expect(flight.driveLocked).toBe(true);
  craft.velocity.copy(flight.velocity).addScaledVector(out, .1);
  flight.advance(.001);
  expect(flight.driveLocked).toBe(false);
});

it('cuts the launch impulse short if the boat contacts the surface mid-stroke', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  flight.launchDrop(0);
  const craft = flight.dropships[0]!;
  // A quarter-second step travels 0.046875 m. The swept path hits halfway.
  const location = new Vector3(0, 0, flight.marsRadius + .046875 / 2);
  flight.position.add(location.clone().sub(craft.position));
  craft.position.copy(location);
  flight.advance(.25);
  expect(craft.impact).toBe('Mars');
  expect(flight.velocity.length() * flight.mass).toBeCloseTo(450_000 * .125, 3);
  expect(flight.localGravity(flight.properties.com).length()).toBeLessThan(1e-12);
});

it('stops a lander at swept contact without grounding the carrier', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  flight.position.set(0, 0, flight.marsRadius + 50);
  flight.launchDrop(0);
  const craft = flight.dropships[0]!;
  flight.advance(10);
  expect(craft.impact).toBe('Mars');
  expect(craft.onLauncher).toBe(false);
  expect(craft.position.length()).toBeCloseTo(flight.marsRadius, 6);
  expect(flight.impact).toBeNull();
  expect(flight.driveLocked).toBe(false);
  const landed = craft.position.clone();
  flight.advance(60);
  expect(craft.position).toEqual(landed);
});

it('keeps the contact point on a moving body through impact, coast and a date jump', () => {
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  const earth = flight.navBody('Earth')!;
  const radius = earth.radius + 60;
  flight.position.copy(earth.centre).add(new Vector3(0, 0, radius));
  // Match the test field's linear ephemeris, plus circular orbital speed.
  flight.velocity.subVectors(field(J2000_JD + 1)[1].centre, earth.centre).divideScalar(DAY_SECONDS);
  flight.velocity.y += Math.sqrt(earth.mu / radius);
  expect(flight.launchDrop(0)).toBeUndefined();
  const craft = flight.dropships[0]!;
  const contact = () => craft.position.clone().sub(flight.navBody('Earth')!.centre);

  // The lander strikes Earth during the first five seconds of its coast.
  flight.advance(11);
  expect(craft.impact).toBe('Earth');
  expect(flight.driveLocked).toBe(false);
  const offset = contact();
  expect(offset.length()).toBeCloseTo(earth.radius, 4);
  flight.advance(40);
  expect(flight.impact).toBeNull();
  expect(contact().distanceTo(offset)).toBeLessThan(.001);
  flight.reanchor(J2000_JD + 1);
  expect(craft.velocity).toEqual(flight.navBody('Earth')!.velocity);
  expect(contact().distanceTo(offset)).toBeLessThan(.001);
});

it('preserves the paused launch and each local orbit across a date jump', () => {
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  flight.startNavigation('Earth');
  flight.stopNavigation();
  flight.launchDrop(0);
  flight.advance(16);
  const atMars = flight.dropships[0]!;
  const marsPosition = atMars.position.clone();
  const earth = flight.navBody('Earth')!;
  flight.position.copy(earth.centre).add(new Vector3(42_164_000, 0, 0));
  flight.velocity.copy(earth.velocity).add(new Vector3(0, 3075, 0));
  expect(flight.launchDrop(2)).toBeUndefined();
  const local = flight.dropships[2]!;
  const offset = local.position.clone().sub(earth.centre);
  const speed = local.velocity.clone().sub(earth.velocity);
  flight.reanchor(J2000_JD + 1);
  flight.advanceTo(J2000_JD + 1);
  const moved = flight.navBody('Earth')!;
  expect(local.position.clone().sub(moved.centre).distanceTo(offset)).toBeLessThan(1e-5);
  expect(local.velocity.clone().sub(moved.velocity).distanceTo(speed)).toBeLessThan(1e-10);
  expect(flight.pilot!.dropTrails[2]).toEqual([offset]);
  expect(flight.pilot!.dropTrails[0]).toEqual([]);
  expect(atMars.position).toEqual(marsPosition);
  expect(flight.elapsed).toBe(16);
  expect(local.onLauncher).toBe(true);
  flight.advance(11);
  expect(flight.driveLocked).toBe(false);
});

it('agrees at frame rate and fast forward during a rotating departure', () => {
  function departure(steps: number) {
    const flight = new MarsFlight(J2000_JD, free, scirocco);
    flight.attitude.omega.set(.0012, -.0005, .0006);
    flight.launchDrop(1);
    for (let i = 0; i < steps; i++) flight.advance(12 / steps);
    expect(flight.driveLocked).toBe(false);
    return flight.dropships[1]!;
  }
  const fast = departure(1);
  const frames = departure(720);
  expect(fast.position.distanceTo(frames.position)).toBeLessThan(.0001);
  expect(fast.velocity.distanceTo(frames.velocity)).toBeLessThan(1e-6);
  expect(fast.orientation.angleTo(frames.orientation)).toBeLessThan(1e-6);
});
