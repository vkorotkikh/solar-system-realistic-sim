import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { courseMonitor } from './courseMonitor';
import { predictCourse } from './flightCourse';
import { MarsFlight, ship } from './marsFlight';
import { arsia, driveImpulsePerKg } from './vehicles';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];
const free = () => new MarsFlight(J2000_JD, field);

describe('steering under thrust', () => {
  it('clears the previous allocation immediately on cut, bank change, disable and a thermal trip', () => {
    const f = free();
    expect(f.driveAssist).toBe(true);
    f.nudge(.7, 0);
    f.demand = .38;
    f.advance(.5);
    expect(f.driveFractions).toHaveLength(ship.nozzles.length);
    f.demand = 0;
    f.demand = .38;
    expect(f.driveFractions).toBeUndefined();
    f.advance(.5);
    expect(f.driveFractions).toBeDefined();
    f.driveAssist = false;
    expect(f.driveFractions).toBeUndefined();
    f.driveAssist = true;
    expect(f.driveFractions).toBeUndefined();
    f.advance(.5);
    expect(f.driveFractions).toBeDefined();
    f.thermal.nozzle.temperature = 1600;
    expect(f.driveFractions).toBeUndefined();
    f.advance(.5);
    expect(f.nozzleThrust).toBe(0);
    f.thermal.nozzle.temperature = 300;
    expect(f.driveFractions).toBeUndefined();
    f.advance(.5);
    expect(f.driveFractions).toBeDefined();
    f.demand = -.3;
    expect(f.driveFractions).toBeUndefined();
    // A powered turn may have opened the shoulder doors already.
    f.advance((1 - f.brakeDoors) * ship.brakes.travelSeconds);
    expect(f.driveFractions).toBeUndefined();
    f.advance(.5);
    expect(f.driveFractions).toBeDefined();
    f.demand = .38;
    expect(f.driveFractions).toBeUndefined();
    expect(f.localGravity(f.properties.com).x).toBe(0);
  });

  it('applies the full brake force vector to orbit, radial speed and apparent weight, charging every nozzle', () => {
    // Spend the entire reactor budget on the shoulders to isolate their lateral impulse.
    const f = new MarsFlight(J2000_JD, field, { ...arsia, reactorPowerW: 20e15 });
    f.steer('manual');
    f.demand = -f.thermal.ceiling(0) * ship.brakes.axialFraction / (f.mass * ship.standardGravity);
    f.advance(ship.brakes.travelSeconds);
    expect(f.velocity.length()).toBe(0);
    const start = f.attitude.orientation.clone();
    f.position.set(f.position.length(), 0, 0).applyQuaternion(start);
    const initial = f.propellant, thrust = f.nozzleThrust, a = thrust / f.mass;
    const dt = .1;
    f.nudge(.6, 0);
    f.advance(dt);

    // The shoulder bank can still steer with no power to spare for the mains.
    expect(f.assistMainG).toBe(0);
    expect(f.assistMainFractions).toBeUndefined();
    expect(f.assistBrakeG).toBe(0);
    expect(f.assistBrakeFractions).toBeUndefined();

    // Independent force sum from Hyperion's diagonal exhaust directions.
    const { axialFraction } = ship.brakes;
    const body = new Vector3();
    const fractions = f.driveFractions!;
    ship.nozzles.forEach(([x, y], i) => {
      const force = new Vector3(-x, -y, 0).setLength(Math.sqrt(1 - axialFraction ** 2)).setZ(-axialFraction);
      body.addScaledVector(force, fractions[i] * a);
    });
    expect(Math.abs(body.x)).toBeGreaterThan(.01);
    expect(body.z).toBeCloseTo(f.axialG * ship.standardGravity, 10);
    const impulse = body.clone().applyQuaternion(start.slerp(f.attitude.orientation, .5)).multiplyScalar(dt);
    expect(f.velocity.distanceTo(impulse)).toBeLessThan(1e-10);
    expect(f.spentDv).toBeCloseTo(impulse.length(), 10);
    expect(f.localGravity(f.properties.com).add(body).length()).toBeLessThan(1e-10);
    const radial = body.applyQuaternion(f.attitude.orientation).dot(f.position.clone().normalize());
    const { radialAcceleration, transverseSpeed, range } = f.navigation;
    expect(radialAcceleration).toBeCloseTo(radial + transverseSpeed ** 2 / range, 10);
    const meanThrust = f.thermal.jetPower * 2 / ship.exhaustMps;
    expect(meanThrust / thrust).toBeCloseTo(1, 7);
    expect(initial - f.propellant).toBeCloseTo(meanThrust * dt / driveImpulsePerKg(f.vehicle) + f.rcsPropellant, 6);
  });

  it('cannot queue a burn through a locked hangar or relight on refill', () => {
    const f = free();
    expect(f.operateBay('vent')).toBeNull();
    f.demand = 1;
    f.advance(400);
    expect(f.driveLocked).toBe(false);
    expect(f.demand).toBe(0);
    expect(f.spentDv).toBe(0);
    f.propellant = 1;
    f.demand = .38;
    f.nudge(.5, 0);
    f.advance(5);
    expect(f.propellant).toBe(0);
    f.refillPropellant();
    expect(f.demand).toBe(0);
    expect(f.driveFractions).toBeUndefined();
  });

  it.each([.8, -.3, 14.9])('recomputes the paused %s g forecast and follows it through a powered turn', demand => {
    const f = free();
    f.driveAssist = false;
    f.nudge(.9, -.2);
    f.demand = demand;
    const monitor = courseMonitor(flight => predictCourse(flight, field));
    const legacy = monitor.read(f, 0)!;
    f.driveAssist = true;
    const held = monitor.read(f, 0)!;
    expect(held).not.toBe(legacy);
    const end = held.path.at(-1)!.position;
    expect(end.distanceTo(legacy.path.at(-1)!.position)).toBeGreaterThan(1000);
    expect(f.driveFractions).toBeUndefined();
    expect(f.rcsPropellant).toBe(0);
    f.advance(held.horizon);
    expect(f.position.distanceTo(end)).toBeLessThan(10);
  });

  it('uses the short turning step from ignition during fast forward', () => {
    const run = (frames: number) => {
      const f = free();
      f.demand = 7.5;
      f.nudge(Math.PI / 2, 0);
      for (let i = 0; i < frames; i++) f.advance(.5 / frames);
      return f.velocity;
    };
    expect(run(1).distanceTo(run(5))).toBeLessThan(1e-8);
  });

  it.each(['director', 'route'])('keeps the %s on its original burn and steering schedule', mode => {
    const run = (enabled: boolean) => {
      const f = free();
      f.driveAssist = enabled;
      if (mode === 'director') {
        f.nudge(.7, -.1);
        f.startCourseMatch(850);
        f.advance(180);
        expect(f.pilot?.active).toBe(true);
      } else {
        f.position.set(f.marsRadius + 200_000, 0, 0);
        f.velocity.set(-500, 0, 0);
        f.steer('manual');
        f.flyRoute(predictCourse(f, field)!);
        f.advance(f.route!.start + .5);
        expect(f.route).toBeDefined();
      }
      expect(f.nozzleThrust).toBeGreaterThan(0);
      expect(f.driveFractions).toBeUndefined();
      return [f.position, f.velocity, f.attitude.orientation, f.rcsPropellant, f.propellant];
    };
    expect(run(true)).toEqual(run(false));
  });
});
