import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { KITE } from './bayDynamics';
import { predictCourse } from './flightCourse';
import { MarsFlight, solarField } from './marsFlight';
import { driveImpulsePerKg, kite } from './vehicles';

const mars = { name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 };

function deploy(carrier: MarsFlight) {
  for (const command of ['vent', 'open', 'deploy'] as const) {
    expect(carrier.operateBay(command)).toBeNull();
    carrier.advance(400);
  }
}

it('waits for actual separation and rejects either impact', () => {
  const carrier = new MarsFlight(J2000_JD, () => [mars]);
  expect(carrier.takeKiteHelm()).toBeNull();
  deploy(carrier);
  expect(carrier.canPilotKite).toBe(false);
  expect(carrier.operateBay('launch')).toBeNull();
  const craft = carrier.kite!;
  craft.velocity.addScaledVector(new Vector3(0, 0, 1).applyQuaternion(craft.orientation), -.2);
  carrier.advance(44);
  expect(carrier.takeKiteHelm()).toBeNull();
  carrier.advance(3);
  expect(carrier.canPilotKite).toBe(true);
  craft.impact = 'Mars';
  expect(carrier.takeKiteHelm()).toBeNull();
  craft.impact = null;
  carrier.impact = 'Mars';
  expect(carrier.takeKiteHelm()).toBeNull();
});

it('keeps Hyperion in control until a pending avoidance burn is cancelled', () => {
  const field = () => [mars];
  const carrier = new MarsFlight(J2000_JD, field);
  deploy(carrier);
  expect(carrier.operateBay('launch')).toBeNull();
  carrier.advance(44);
  expect(carrier.operateBay('close')).toBeNull();
  carrier.advance(12);
  carrier.position.set(carrier.marsRadius + 200_000, 0, 0);
  carrier.velocity.set(-500, 0, 0);
  carrier.steer('manual');
  carrier.flyRoute(predictCourse(carrier, field)!);
  expect(carrier.route).toBeDefined();
  expect(carrier.takeKiteHelm()).toBeNull();
  carrier.stopNavigation();
  expect(carrier.canPilotKite).toBe(true);
});

it('hands off the live orbit, roll, spin, clock and track to manual Kite controls', () => {
  const field = (jd: number) => [mars, {
    name: 'Earth', centre: new Vector3(1e11, (jd - J2000_JD) * 1e8, 0), mu: 0, radius: 6_371_000,
  }];
  const carrier = new MarsFlight(J2000_JD, field);
  carrier.nudge(0, 0, .7);
  carrier.advance(300);
  deploy(carrier);
  carrier.attitude.omega.set(.00005, -.00003, .00007);
  expect(carrier.operateBay('launch')).toBeNull();
  carrier.advance(44);
  carrier.reanchor(J2000_JD + 20);
  const now = J2000_JD + 20 + 12 / DAY_SECONDS;
  carrier.advanceTo(now);
  const craft = carrier.kite!;
  const flight = carrier.takeKiteHelm()!;
  expect(flight.vehicle).toBe(kite);
  expect(flight.canPilotKite).toBe(false);
  expect(flight.elapsed).toBe(carrier.elapsed);
  expect(flight.navBody('Earth')!.centre).toEqual(field(now)[1].centre);
  flight.advanceTo(now);
  expect(flight.position).toEqual(craft.position);
  expect(flight.velocity).toEqual(craft.velocity);
  expect(flight.attitude.orientation).toEqual(craft.orientation);
  expect(flight.attitude.omega).toEqual(craft.attitude.omega);
  expect(flight.attitude.angularMomentum).toEqual(craft.attitude.angularMomentum);
  expect(flight.trail).toEqual(craft.trail);
  expect(flight.trail[0]).not.toBe(craft.trail[0]);
  expect(flight.heading).toBe('manual');
  expect(flight.turnRemaining).toBeLessThan(1e-6);
  expect(flight.demand).toBe(0);
  expect(flight.mass).toBe(KITE.massKg);
  expect(flight.propellant).toBe(kite.propellantKg);
  expect(flight.rcsPropellant).toBe(0);
  expect(craft.attitude.maxFlow).toBe(flight.attitude.maxFlow);
  expect(flight.attitude.maxFlow).toBe(2 * kite.rcs.jetN / driveImpulsePerKg(kite));
  const original = craft.position.clone();
  flight.nudge(.15, -.1, .2);
  flight.demand = 1;
  flight.advanceTo(now + 60 / DAY_SECONDS);
  expect(flight.elapsed - carrier.elapsed).toBeCloseTo(60, 4);
  expect(flight.turnRemaining).toBeLessThan(.001);
  expect(flight.rcsPropellant).toBeGreaterThan(0);
  expect(flight.spentDv).toBeCloseTo(60 * kite.standardGravity, 2);
  expect(craft.position).toEqual(original);
});

it('keeps Kite’s Earth orbit and local track across takeover and a calendar jump', () => {
  const catalog = createSolarSystemCatalog();
  const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
  const carrier = new MarsFlight(J2000_JD, field);
  const earth = carrier.navBody('Earth')!;
  carrier.position.copy(earth.centre).add(new Vector3(7e6, 0, 0));
  carrier.velocity.copy(earth.velocity).add(new Vector3(0, Math.sqrt(earth.mu / 7e6), 0));
  carrier.startNavigation('Earth');
  carrier.stopNavigation();
  deploy(carrier);
  expect(carrier.operateBay('launch')).toBeNull();
  carrier.advance(44);
  const track = carrier.pilot!.kiteTrail;
  expect(track.length).toBeGreaterThan(0);

  const flight = carrier.takeKiteHelm()!;
  expect(flight.navigation.name).toBe('Earth');
  expect(flight.pilot?.active).toBe(false);
  expect(flight.pilot?.trail).toEqual(track);
  expect(flight.pilot!.trail[0]).not.toBe(track[0]);
  const before = flight.navBody('Earth')!;
  const offset = flight.position.clone().sub(before.centre);
  const velocity = flight.velocity.clone().sub(before.velocity);
  flight.reanchor(J2000_JD + 30);
  const after = flight.navBody('Earth')!;
  expect(flight.position.clone().sub(after.centre).distanceTo(offset)).toBeLessThan(.001);
  expect(flight.velocity.clone().sub(after.velocity).distanceTo(velocity)).toBeLessThan(1e-8);
  expect(flight.pilot?.trail).toEqual(track);
  expect(flight.heading).toBe('manual');
  expect(flight.demand).toBe(0);
  flight.steer('prograde');
  expect(flight.aim.distanceTo(velocity.normalize())).toBeLessThan(1e-8);
});

it('requires carrier autopilot disengagement and flies a fresh transfer from separation', () => {
  const catalog = createSolarSystemCatalog();
  const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
  const carrier = new MarsFlight(J2000_JD, field);
  deploy(carrier);
  expect(carrier.operateBay('launch')).toBeNull();
  carrier.advance(44);
  expect(carrier.operateBay('close')).toBeNull();
  carrier.advance(12);
  // A distant carrier destination must not replace Kite's local Mars frame.
  carrier.startNavigation('Earth');
  expect(carrier.pilot?.active).toBe(true);
  expect(carrier.takeKiteHelm()).toBeNull();
  carrier.stopNavigation();
  const flight = carrier.takeKiteHelm()!;
  expect(flight.pilot).toBeNull();
  expect(flight.navigation.name).toBe('Mars');
  flight.setCruiseG(10);
  flight.startNavigation('Earth');
  expect(flight.position).toEqual(carrier.kite!.position);
  flight.advance(2 * DAY_SECONDS);
  expect(flight.impact).toBeNull();
  expect(flight.pilot?.complete).toBe(true);
  expect(flight.navigation.name).toBe('Earth');
  expect(flight.navigation.periapsisAltitude).toBeGreaterThan(0);
}, 30_000);
