import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { J2000_JD } from '../../../constants';
import { arsia, pavonis, ascraeus } from './vehicles';
import { KITE } from './bayDynamics';
import { massProperties } from './massProperties';
import { MarsFlight, PARKING_ALTITUDE_M, ship, solarField } from './marsFlight';

const mars = { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3_389_500 };
const free = () => new MarsFlight(J2000_JD, () => [{...mars, mu: 0}]);
const impulsePerKg = 10 * ship.exhaustMps;

describe('Hyperion in the main simulation', () => {
  it.each([arsia, pavonis, ascraeus])('refills a depleted $name in place and leaves it coasting', vehicle => {
    const f = new MarsFlight(J2000_JD, () => [{ ...mars, mu: 0 }], vehicle);
    f.steer('manual');
    const fullDv = f.remainingDv;
    f.propellant = 5;
    f.demand = 1;
    f.advance(10);
    expect(f.propellant).toBe(0);
    const snapshot = () => ({
      position: f.position.clone(), velocity: f.velocity.clone(), elapsed: f.elapsed,
      spin: f.attitude.omega.clone(), orientation: f.attitude.orientation.clone(),
      spentDv: f.spentDv, temperature: f.thermal.temperature,
    });
    const before = snapshot();
    f.refillPropellant();
    expect(snapshot()).toEqual(before);
    expect(f.propellant).toBe(vehicle.propellantKg);
    expect(f.properties.mass).toBeCloseTo(f.mass, 5);
    expect(f.remainingDv).toBeCloseTo(fullDv);
    expect(f.demand).toBe(0);
    f.demand = .38;
    f.advance(1);
    expect(f.propellant).toBeLessThan(vehicle.propellantKg);
    expect(f.spentDv).toBeGreaterThan(before.spentDv);
  });

  it('opens the shoulder armor before braking and charges for off-axis exhaust', () => {
    const f = free();
    f.velocity.copy(f.bow).multiplyScalar(1000);
    const initial = f.mass;
    const { travelSeconds, axialFraction, maxG } = ship.brakes;
    f.setBrakes(true);
    expect(f.baySafe).toBe(false);
    f.advance(travelSeconds / 2);
    expect(f.brakeDoors).toBeCloseTo(.5);
    expect(f.propellantFlow).toBe(0);
    expect(f.velocity.length()).toBeCloseTo(1000);
    // A single warp step crosses full deployment.
    f.advance(travelSeconds / 2 + 10);
    const dv = maxG * ship.standardGravity * 10;
    expect(f.brakingG).toBeCloseTo(maxG);
    expect(f.gravity).toBe(0);
    expect(f.velocity.dot(f.bow)).toBeCloseTo(1000 - dv, 7);
    expect(f.spentDv).toBeCloseTo(dv);
    expect(f.mass).toBeCloseTo(initial * Math.exp(-dv / (impulsePerKg * axialFraction)), 5);
    f.setBrakes(false);
    expect(f.propellantFlow).toBe(0);
    f.advance(travelSeconds);
    expect(f.brakeDoors).toBe(0);
    expect(f.baySafe).toBe(true);
  });

  it('cuts thrust immediately when an unfolding brake is cancelled or main thrust resumes', () => {
    const f = free();
    const { travelSeconds, maxG } = ship.brakes;
    f.setBrakes(true);
    f.advance(travelSeconds / 2);
    f.setBrakes(false);
    f.advance(travelSeconds / 4);
    expect(f.brakeDoors).toBeCloseTo(.25);
    expect(f.propellant).toBe(ship.propellantKg);
    f.setBrakes(true);
    f.advance(3 * travelSeconds / 4 + 1);
    expect(f.spentDv).toBeCloseTo(maxG * ship.standardGravity, 9);
    f.demand = 1;
    expect(f.brakingG).toBe(0);
    expect(f.gravity).toBeCloseTo(1);
    f.advance(2);
    expect(f.brakeDoors).toBe(0);
  });

  it('holds the bow through a manual braking reversal and closes the armor at fuel cutoff', () => {
    const f = free();
    const { travelSeconds, maxG, axialFraction } = ship.brakes;
    const bow = f.bow.clone();
    f.velocity.copy(bow).multiplyScalar(10);
    const initialVelocity = f.velocity.clone();
    f.propellant = 45;
    f.properties = massProperties(f.propellant, KITE.massKg, 0, true);
    const dv = f.remainingDv * axialFraction;
    const burnSeconds = dv / (maxG * ship.standardGravity);

    f.setBrakes(true);
    // The last partial burn reserves all remaining fuel for equal thrust.
    // Sample separately while the canted bank still has room to trim.
    f.advance(travelSeconds + burnSeconds / 2);
    const beforeCutoff = f.velocity.clone();
    f.advance(burnSeconds / 2 + travelSeconds / 2);
    expect(f.bow.distanceTo(bow)).toBeLessThan(1e-10);
    expect(f.velocity.dot(bow)).toBeCloseTo(10 - dv, 9);
    expect(f.spentDv).toBeCloseTo(beforeCutoff.distanceTo(initialVelocity) + f.velocity.distanceTo(beforeCutoff), 9);
    expect(f.propellant).toBe(0);
    expect(f.brakesSelected).toBe(false);
    expect(f.brakeDoors).toBeCloseTo(.5, 9);

    f.refillPropellant();
    f.advance(travelSeconds);
    expect(f.brakeDoors).toBe(0);
    expect(f.propellant).toBe(ship.propellantKg);
  });

  it('carries crew and Kite in addition to the specified dry mass and propellant load', () => {
    const f = free();
    expect(ship.propellantName).toBe('CO₂');
    expect(ship.propellantEfficiency).toBe(10);
    const atBurnout = 270_000_000 + 2040 * 100 + 2_500_000;
    expect(f.mass).toBe(atBurnout + ship.propellantKg);
    expect(f.properties.mass).toBe(f.mass);
    expect(f.remainingDv).toBeCloseTo(impulsePerKg * Math.log(f.mass / atBurnout), 6);
    f.demand = .38;
    expect(f.propellantFlow).toBeCloseTo(5.0643, 4);
    f.advance(4 * 3600);
    expect(f.properties.mass).toBeCloseTo(f.mass, 6);
    expect(f.gravity).toBeCloseTo(.38, 6);
    expect(f.thermal.limited).toBe(false);
  });

  it('coasts for one circular orbit without spending propellant', () => {
    const f = new MarsFlight(J2000_JD, () => [mars]);
    f.steer('manual'); // hold an inertial heading, no RCS jets tracking the curved orbit
    const start = f.position.clone();
    const period = 2 * Math.PI * Math.sqrt(start.length() ** 3 / mars.mu);
    f.advance(period);
    expect(f.position.distanceTo(start)).toBeLessThan(200);
    expect(Math.abs(f.altitude - PARKING_ALTITUDE_M)).toBeLessThan(1);
    expect(f.propellant).toBe(ship.propellantKg);
    expect(f.spentDv).toBe(0);
    expect(f.impact).toBeNull();
  });

  it('shares the solar ephemerides and is independent of display radii', () => {
    const catalog = createSolarSystemCatalog();
    const model = new SolarSystemModel(catalog);
    const field = solarField(model, new Map(catalog.bodies.map(b => [b.id,b])));
    const f = new MarsFlight(J2000_JD, field);
    expect(f.altitude).toBeCloseTo(1e6);
    expect(f.velocity.length()).toBeCloseTo(3124, -1);
    expect(f.position.clone().normalize().dot(field(J2000_JD)[0].centre.normalize())).toBeCloseTo(1);
    f.demand = .38;
    f.advance(300);
    expect(f.spentDv).toBeCloseTo(.38 * 9.80665 * 300);
    expect(f.altitude).toBeGreaterThan(1e6);
    expect(f.impact).toBeNull();
  });

  it('burns at constant deck gravity and exactly follows the rocket equation', () => {
    const f = free();
    f.bow.set(1,0,0);
    f.steer('manual');
    f.demand = .38;
    const start = f.position.x;
    const mass = f.mass;
    const available = f.remainingDv;
    f.advance(600);
    const dv = 600 * .38 * 9.80665;
    expect(f.velocity.x).toBeCloseTo(dv, 7);
    expect(f.mass).toBeCloseTo(mass * Math.exp(-dv / impulsePerKg), 5);
    expect(f.remainingDv + f.spentDv).toBeCloseTo(available, 5);
    expect(f.position.x - start).toBeCloseTo(300 * dv, 5);
    const propellant = f.propellant;
    f.demand = 0;
    f.advance(1200);
    expect(f.velocity.x).toBeCloseTo(dv,7);
    expect(f.propellant).toBe(propellant);
    expect(f.propellantFlow).toBe(0);
  });

  it('applies the 10× CO₂ economy once to both steering and the main drive', () => {
    const f = free();
    f.driveAssist = false; // Isolate the steering jets' full flow over one control interval.
    const propellant = 5; // Enough for one powered half-second with steering, then a partial burn.
    f.propellant = propellant;
    f.properties = massProperties(propellant, KITE.massKg, 0, true);
    f.demand = 1;
    f.nudge(0, Math.PI / 2);
    const dt = .5;
    const thrust = f.requestedThrust;
    expect(f.propellantFlow).toBeCloseTo(thrust / ship.exhaustMps / 10, 8);
    f.advance(dt);
    const steering = 2 * f.vehicle.rcs.jetN * dt / impulsePerKg;
    expect(f.rcsPropellant).toBeCloseTo(steering, 8);
    const meanThrust = f.thermal.jetPower * 2 / ship.exhaustMps;
    expect(meanThrust / thrust).toBeCloseTo(1, 7);
    expect(propellant - f.propellant).toBeCloseTo(steering + meanThrust * dt / impulsePerKg, 8);
    f.advance(dt);
    expect(f.propellant).toBe(0);
    expect(f.rcsPropellant).toBeCloseTo(steering, 8);
  });

  it('turns before a retrograde burn and admits manual aim at zero thrust', () => {
    const f = free();
    f.velocity.set(1000,0,0);
    f.steer('retrograde');
    f.advance(30);
    expect(f.bow.x).toBeGreaterThan(0);
    expect(f.attitude.omega.length()).toBeGreaterThan(.01);
    const propellant = f.propellant;
    f.advance(190);
    expect(f.bow.x).toBeCloseTo(-1, 5);
    expect(f.propellant).toBeLessThan(propellant);
    expect(f.rcsPropellant).toBeCloseTo(ship.propellantKg - f.propellant, 4);
    f.demand = 1;
    f.advance(10);
    expect(f.velocity.x).toBeCloseTo(1000 - f.spentDv, 4);
    const dorsal = new Vector3(0, 1, 0).applyQuaternion(f.attitude.orientation);
    f.nudge(.1,.2);
    f.demand = 0;
    f.advance(55);
    expect(f.bow.dot(dorsal)).toBeCloseTo(Math.sin(.2));
    expect(f.heading).toBe('manual');
  });

  it('rolls with paired jets, leaving the bow and coasting trajectory unchanged', () => {
    const f = free();
    f.velocity.set(250, -10, 15);
    const position = f.position.clone().addScaledVector(f.velocity, 180);
    const start = f.attitude.orientation.clone();
    const starboard = new Vector3(1, 0, 0).applyQuaternion(start);
    const bow = f.bow.clone();
    f.nudge(0, 0, -Math.PI / 2);
    expect(f.heading).toBe('manual');
    expect(f.elapsed).toBe(0);
    expect(f.attitude.orientation.equals(start)).toBe(true);
    expect(f.turnRemaining).toBeCloseTo(Math.PI / 2);
    expect(f.rollRemaining).toBeCloseTo(-Math.PI / 2);
    expect(f.baySafe).toBe(false);
    expect(f.operateBay('vent')).toMatch(/steady/);

    f.advance(.5);
    expect(f.attitude.torque.z).toBeLessThan(-1.3e9);
    expect(f.attitude.omega.z).toBeLessThan(0);
    expect(f.turnRemaining).toBeGreaterThan(1.5);
    f.advance(179.5);
    const dorsal = new Vector3(0, 1, 0).applyQuaternion(f.attitude.orientation);
    expect(dorsal.distanceTo(starboard)).toBeLessThan(1e-6);
    expect(f.bow.distanceTo(bow)).toBeLessThan(1e-6);
    expect(f.turnRemaining).toBeLessThan(1e-6);
    expect(f.attitude.omega.length()).toBeLessThan(1e-8);
    expect(f.rcsPropellant).toBeGreaterThan(0);
    expect(f.rcsPropellant).toBeCloseTo(ship.propellantKg - f.propellant, 4);
    expect(f.position.distanceTo(position)).toBeLessThan(1e-6);
    expect(f.spentDv).toBe(0);

    expect(f.operateBay('vent')).toBeNull();
    f.nudge(1, 1, 1);
    expect(f.turnRemaining).toBeLessThan(1e-6);
    expect(f.baySafe).toBe(true);
  });

  it('accumulates commands about the rolled target axes across the pole before time advances', () => {
    const f = free();
    const start = f.attitude.orientation.clone();
    const dorsal = new Vector3(0, 1, 0).applyQuaternion(start);
    f.nudge(0, 0, Math.PI / 2);
    expect(f.rollRemaining).toBeCloseTo(Math.PI / 2);
    f.nudge(Math.PI / 2, 0);
    expect(f.aim.distanceTo(dorsal)).toBeLessThan(1e-10);
    f.nudge(Math.PI / 4, 0);
    const target = dorsal.clone().sub(f.bow).normalize();
    expect(f.aim.distanceTo(target)).toBeLessThan(1e-10);
    expect(f.attitude.orientation.equals(start)).toBe(true);
    expect(f.elapsed).toBe(0);
    f.advance(300);
    expect(f.bow.distanceTo(target)).toBeLessThan(1e-6);
    expect(f.turnRemaining).toBeLessThan(1e-6);
    expect(f.attitude.omega.length()).toBeLessThan(1e-8);
    f.steer('outward');
    expect(f.rollRemaining).toBe(0);
    f.advance(250);
    expect(f.bow.x).toBeCloseTo(1, 6);
  });

  it('takes the short rotation across a full turn and cannot turn without propellant', () => {
    const f = free();
    f.propellant = 0;
    const start = f.attitude.orientation.clone();
    f.nudge(0, 0, 2 * Math.PI - .3);
    f.advance(90);
    expect(f.rollRemaining).toBeCloseTo(-.3);
    expect(f.turnRemaining).toBeCloseTo(.3);
    expect(f.attitude.orientation.equals(start)).toBe(true);
    expect(f.attitude.torque.length()).toBe(0);
    expect(f.rcsPropellant).toBe(0);
  });

  it('splits the final powered step at depletion and continues ballistically', () => {
    const f = free();
    f.propellant = 45;
    f.bow.set(1,0,0);
    f.steer('manual');
    f.demand = 1;
    const available = f.remainingDv;
    f.advance(60);
    expect(f.propellant).toBe(0);
    expect(f.spentDv).toBeCloseTo(available, 10);
    expect(f.velocity.x).toBeCloseTo(available, 10);
    expect(f.gravity).toBe(0);
    expect(f.propellantFlow).toBe(0);
  });

  it('detects an impact even when a single step would cross the entire planet', () => {
    const f = free();
    f.velocity.set(-2e6,0,0);
    f.steer('manual');
    f.advance(6);
    expect(f.impact).toBe('Mars');
    expect(f.altitude).toBeCloseTo(0);
    expect(f.elapsed).toBeCloseTo(.5);
    f.advance(60);
    expect(f.elapsed).toBeCloseTo(.5);
  });

  it('carries crew and Kite through 24 hours of 15 g without thermal or propellant cutoff', () => {
    const f = free();
    f.steer('manual');
    f.demand = 15;
    const start = f.position.clone();
    const m0 = f.mass;
    const a = 15 * ship.standardGravity;
    expect(f.remainingDv / a / 3600).toBeCloseTo(281.995, 3);
    let hottestReactor = 0, hottestNozzle = 0;
    for (let minute = 1; minute <= 1440; minute++) {
      f.advance(60);
      hottestReactor = Math.max(hottestReactor, f.thermal.reactor.temperature);
      hottestNozzle = Math.max(hottestNozzle, f.thermal.nozzle.temperature);
      expect(f.driveLimit).toBeNull();
      expect(f.gravity).toBeCloseTo(15, 9);
      expect(f.thermal.reactorPower).toBeLessThan(ship.reactorPowerW);
    }
    expect(f.sustainedGravity).toBe(15);
    expect(f.elapsed).toBe(86400);
    expect(f.propellant).toBeCloseTo(145_235_203.367, 2);
    expect(f.mass).toBeCloseTo(m0 * Math.exp(-a * 86400 / impulsePerKg), 3);
    expect(f.spentDv).toBeCloseTo(a * 86400, 4);
    expect(f.velocity.length()).toBeCloseTo(f.spentDv, 4);
    expect(f.position.distanceTo(start)).toBeCloseTo(a * 86400 ** 2 / 2, 0);
    // Independent 1 s RK4 reference, with peaks sampled at minute resolution.
    expect(hottestReactor).toBeCloseTo(1186.93, 1);
    expect(hottestNozzle).toBeCloseTo(1197.74, 1);
    expect(f.thermal.reactor.temperature).toBeCloseTo(1175.86, 1);
    expect(f.thermal.nozzle.temperature).toBeCloseTo(1186.56, 1);
    f.demand = 0;
    f.advance(600);
    expect(f.thermal.temperature).toBeCloseTo(909.94, 1);
  });

  it('holds one g, caps higher commands and applies apparent weight toward the engines', () => {
    const f = free();
    f.steer('manual');
    f.demand = 1;
    const com = f.properties.com.z;
    const point = new Vector3(0,0,298);
    expect(f.localGravity(point).z).toBeCloseTo(-ship.standardGravity, 7);
    f.advance(3600);
    expect(f.gravity).toBeCloseTo(1, 9);
    expect(f.driveLimit).toBeNull();
    expect(f.properties.com.z).not.toBe(com);
    f.demand = 20;
    expect(f.gravity).toBeCloseTo(15);
    f.demand = 0;
    expect(f.localGravity(point).length()).toBeLessThan(1e-10);
  });

  it('holds the hull still as Kite turns on its own jets and clamps again', () => {
    const f = free();
    const start = f.position.clone();
    const initial = f.mass;
    const origin = () => f.position.clone().sub(f.properties.com.clone().applyQuaternion(f.attitude.orientation));
    const datum = origin();
    f.demand = .38;
    expect(f.operateBay('vent')).toBeTruthy();
    f.demand = 0;
    for (const action of ['vent', 'open'] as const) {
      expect(f.operateBay(action)).toBeNull();
      f.advance(400);
    }
    expect(f.operateBay('deploy')).toBeNull();
    f.advance(8);
    expect(f.mass).toBe(initial);
    f.advance(8);
    expect(f.mass).toBe(initial - KITE.massKg);
    expect(f.properties).toEqual(massProperties(f.propellant, 0, 0, true));
    expect(origin().distanceTo(datum)).toBeLessThan(1e-8);
    f.advance(10);
    const pivot = new Vector3(0, 0, KITE.centreZ);
    const bow = f.localGravity(pivot.clone().add(new Vector3(0, 0, 10)), new Vector3(), true);
    expect(f.localGravity(pivot, new Vector3(), true).length()).toBeLessThan(1e-10);
    expect(bow.y).toBeCloseTo(10 * f.bay.pitchAcceleration, 8);
    expect(bow.z).toBeCloseTo(10 * f.bay.pitchRate ** 2, 8);
    expect(f.localGravity(pivot).length()).toBeLessThan(1e-10);
    f.advance(30);
    expect(f.bay.pitch).toBe(Math.PI / 2);
    expect(f.bay.y).toBe(0);
    expect(f.kite).toBeUndefined();
    expect(f.operateBay('recover')).toBeNull();
    f.advance(40);
    expect(f.mass).toBe(initial);
    expect(f.position.distanceTo(start)).toBeLessThan(1e-8);
    expect(origin().distanceTo(datum)).toBeLessThan(1e-8);
    expect(f.properties).toEqual(massProperties(f.propellant, KITE.massKg, 0, true));
    f.advance(16);
    expect(f.bay.locked).toBe(true);
    expect(f.propellant).toBe(ship.propellantKg);
  });
});

describe('Kite launch', () => {
  function deploy(f = free()) {
    for (const action of ['vent', 'open', 'deploy'] as const) {
      expect(f.operateBay(action)).toBeNull();
      f.advance(400);
    }
    return f;
  }

  it('conserves momentum at clamp release on a slowly rotating carrier', () => {
    const f = free();
    f.propellant = 0; // Isolate the split from carrier attitude-control torques.
    f.properties = massProperties(0, KITE.massKg, 0, true);
    for (const action of ['vent', 'open'] as const) {
      expect(f.operateBay(action)).toBeNull();
      f.advance(400);
    }
    f.velocity.set(45, -123, 321);
    f.attitude.omega.set(.00005, -.00003, .00007);
    const spin = f.attitude.omega.clone().applyMatrix3(f.properties.inertia).applyQuaternion(f.attitude.orientation);
    const origin = f.position.clone().addScaledVector(f.velocity, 16);
    const velocity = f.velocity.clone();
    expect(f.operateBay('deploy')).toBeNull();
    f.advance(16);
    const arm = new Vector3(0, 0, KITE.centreZ + KITE.comOffsetZM).sub(f.properties.com);
    const q = f.attitude.orientation;
    const omega = f.attitude.omega;
    const pk = f.velocity.clone().sub(velocity)
      .add(new Vector3().crossVectors(omega, arm).applyQuaternion(q)).multiplyScalar(KITE.massKg);
    const p = f.velocity.clone().sub(velocity).multiplyScalar(f.mass);
    expect(p.clone().add(pk).length()).toBeLessThan(1e-4);
    const angular = f.position.clone().sub(origin).cross(p)
      .add(f.position.clone().sub(origin).add(arm.applyQuaternion(q)).cross(pk))
      .add(f.attitude.angularMomentum.clone().applyQuaternion(q))
      .add(omega.clone().multiply(new Vector3(...KITE.specificInertiaM2)).multiplyScalar(KITE.massKg).applyQuaternion(q));
    expect(angular.distanceTo(spin) / spin.length()).toBeLessThan(1e-10);
  });

  it('lights the maneuvering thrusters after alignment, with no impulse or carrier recoil', () => {
    const f = free();
    expect(f.operateBay('launch')).toBeTruthy();
    expect(f.kite).toBeUndefined();
    deploy(f);
    const q = f.attitude.orientation.clone();
    const outward = new Vector3(0, -1, 0).applyQuaternion(q);
    const start = f.position.clone();
    const centre = new Vector3(0, 0, KITE.centreZ).sub(f.properties.com).applyQuaternion(q).add(start);
    const com = centre.addScaledVector(outward, KITE.comOffsetZM);
    const total = f.mass;
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    expect(k.position.distanceTo(com)).toBeLessThan(1e-8);
    expect(new Vector3(0, 0, 1).applyQuaternion(k.orientation).distanceTo(outward)).toBeLessThan(1e-12);
    expect(k.velocity).toEqual(f.velocity);
    expect(f.operateBay('launch')).toBeTruthy();
    expect(f.operateBay('recover')).toBeTruthy();
    expect(f.operateBay('close')).toBeTruthy();
    expect(f.localGravity(new Vector3(), new Vector3(), true).z).toBeCloseTo(-.1, 10);
    f.advance(7.5);
    expect(k.velocity.dot(outward)).toBeCloseTo(.75, 12);
    expect(f.bay.y).toBeCloseTo(-.05 * 7.5 ** 2, 8);
    f.advance(36.5); // Cross the end of the burn inside a velocity Verlet interval.
    expect(k.velocity.distanceTo(outward.clone().multiplyScalar(3))).toBeLessThan(1e-12);
    expect(k.position.distanceTo(com.addScaledVector(outward, 87))).toBeLessThan(1e-8);
    expect(f.bay.can('close', f.baySafe)).toBe(true);
    expect(f.position).toEqual(start);
    expect(f.velocity.length()).toBe(0);
    expect(f.attitude.omega.length()).toBe(0);
    expect(f.propellant).toBe(ship.propellantKg);
    expect(f.mass).toBe(total);
    expect(f.remainingDv).toBeCloseTo(impulsePerKg * Math.log(f.mass / (f.mass - f.propellant)), 6);
  });

  it('keeps the drive locked and doors open until the actual hull clears', () => {
    const f = deploy();
    expect(f.operateBay('launch')).toBeNull();
    const outward = new Vector3(0, -1, 0).applyQuaternion(f.attitude.orientation);
    f.kite!.velocity.addScaledVector(outward, -.2);
    f.advance(44);
    expect(f.bay.y).toBeCloseTo(-78.2, 7);
    expect(f.bay.speed).toBeCloseTo(-2.8, 7);
    expect(f.operateBay('close')).toBeTruthy();
    f.steer('retrograde');
    f.nudge(.4, .2, .1);
    expect(f.heading).toBe('manual');
    expect(f.turnRemaining).toBeCloseTo(0);
    f.demand = 1;
    expect(f.gravity).toBe(0);
    f.demand = 0;
    f.advance(3);
    expect(f.operateBay('close')).toBeNull();
  });

  it('inherits the carrier velocity at the rotated COM and expresses spin in Kite axes', () => {
    const f = deploy();
    f.attitude.omega.set(.00005, -.00003, .00007);
    f.velocity.set(45, -123, 321);
    const spin = f.attitude.omega.clone().applyQuaternion(f.attitude.orientation);
    const velocity = f.velocity.clone();
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    const expected = velocity.clone().add(new Vector3().crossVectors(spin, k.position.clone().sub(f.position)));
    expect(k.velocity.distanceTo(expected)).toBeLessThan(1e-12);
    expect(f.velocity).toEqual(velocity);
    expect(k.attitude.omega.clone().applyQuaternion(k.orientation).distanceTo(spin)).toBeLessThan(1e-12);
    const orientation = k.orientation.clone();
    f.advance(5);
    expect(orientation.angleTo(k.orientation)).toBeGreaterThan(.0004);
  });

  it('coasts inertially through a carrier burn and does not advance on pause', () => {
    const f = deploy();
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    f.advance(44);
    const start = k.position.clone();
    const velocity = k.velocity.clone();
    const orientation = k.orientation.clone();
    f.advance(0);
    expect(k.position).toEqual(start);
    expect(f.operateBay('close')).toBeNull();
    f.advance(12);
    f.demand = .38;
    f.advance(108);
    expect(f.gravity).toBeCloseTo(.38);
    expect(f.properties.mass).toBeCloseTo(f.mass, 6);
    expect(k.position.distanceTo(start.addScaledVector(velocity, 120))).toBeLessThan(1e-7);
    expect(k.velocity).toEqual(velocity);
    expect(k.orientation.angleTo(orientation)).toBeLessThan(1e-7);
    expect(f.localGravity(new Vector3(), new Vector3(), true).length()).toBeLessThan(1e-10);
  });

  it('follows its own orbit over a full Kepler period at warp', () => {
    const f = deploy(new MarsFlight(J2000_JD, () => [mars]));
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    expect(k.trail[0]).toEqual(k.position);
    f.startNavigation('Mars');
    expect(f.pilot).toBeNull();
    f.advance(44);
    const start = k.position.clone();
    const a = 1 / (2 / start.length() - k.velocity.lengthSq() / mars.mu);
    const period = 2 * Math.PI * Math.sqrt(a ** 3 / mars.mu);
    f.advance(period / 4);
    expect(k.position.distanceTo(f.position)).toBeGreaterThan(4000);
    f.advance(3 * period / 4);
    expect(k.position.distanceTo(start)).toBeLessThan(200);
    expect(k.impact).toBeNull();
  });

  it('subtracts the acceleration of Mars in a third body’s gravity field', () => {
    const sun = { name: 'Sun', centre: new Vector3(1e8,0,0), mu: 1e14, radius: 1e5 };
    const f = deploy(new MarsFlight(J2000_JD, () => [{ ...mars, mu: 0 }, sun]));
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    f.advance(44);
    const d = sun.centre.clone().sub(k.position);
    const tide = d.multiplyScalar(sun.mu / d.length() ** 3)
      .addScaledVector(sun.centre, -sun.mu / sun.centre.length() ** 3);
    const expected = k.position.clone().addScaledVector(k.velocity, 5).addScaledVector(tide, 12.5);
    f.advance(5);
    expect(k.position.distanceTo(expected)).toBeLessThan(1e-8);
  });

  it('advances Kite only to the instant of a carrier impact', () => {
    const f = deploy();
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    f.advance(44);
    const start = k.position.clone();
    const time = f.elapsed;
    f.velocity.set(-2e6, 0, 0);
    f.advance(10);
    expect(f.impact).toBe('Mars');
    expect(k.impact).toBeNull();
    expect(k.position.distanceTo(start.addScaledVector(k.velocity, f.elapsed - time))).toBeLessThan(1e-8);
  });

  it('stops Kite at impact while Hyperion continues flying', () => {
    const f = free();
    f.velocity.set(10, 0, 0);
    deploy(f);
    expect(f.operateBay('launch')).toBeNull();
    const k = f.kite!;
    k.velocity.set(-2e6, 0, 0);
    f.advance(10);
    expect(k.impact).toBe('Mars');
    expect(k.position.length()).toBeCloseTo(mars.radius, 6);
    expect(f.impact).toBeNull();
    const before = f.position.clone();
    f.advance(60);
    expect(f.position.distanceTo(before)).toBeGreaterThan(1);
    expect(k.position.length()).toBeCloseTo(mars.radius, 6);
  });
});
