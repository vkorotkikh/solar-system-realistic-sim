import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { inspectionNozzles } from '../starship/inspectionNozzles';
import { fleet } from './fleetPicker';
import { MarsFlight } from './marsFlight';
import { arsia, driveImpulsePerKg, kite, pavonis, scirocco, type FlightVehicle } from './vehicles';

// Borrow the Block 3 inspector's staggered triangles for a test stand with
// Pavonis' mass, thrust and RCS. The gallery model has no flight profile.
const six = { ...pavonis, name: 'Six-nozzle test stand', nozzles: inspectionNozzles.starship };
const clusters = fleet.map(({ ship }) => ship).filter(ship => ship.nozzles.length > 1);
const standardBurns = [...clusters, six].map(ship => ({ ship, demand: .38 }));

function start(ship: FlightVehicle, demand: number) {
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 },
  ], ship);
  flight.demand = demand;
  return flight;
}

it.each([...standardBurns, { ship: pavonis, demand: 11 }, { ship: six, demand: 11 }])(
  '$ship.name at $demand g turns from the impulse of the reported nozzles and steering jets',
  ({ ship, demand }) => {
    for (const [yaw, pitch] of [[1, 0], [0, 1]]) {
      const f = start(ship, demand);
      expect(f.driveAssist).toBe(true);
      f.nudge(yaw, pitch);
      const before = f.attitude.orientation.clone();
      const { com } = f.properties;
      const thrust = f.nozzleThrust;
      const dt = .01;
      const impulse = new Vector3();
      let jetNs = 0;
      f.advance(dt, (torque, h) => {
        const pairN = Math.hypot(torque.x, torque.y) / ship.rcs.pitchArmM + Math.abs(torque.z) / ship.rcs.rollArmM;
        expect(pairN).toBeLessThanOrEqual(ship.rcs.jetN * (1 + 1e-12));
        jetNs += 2 * pairN * h;
        impulse.addScaledVector(torque, h);
      });

      // Rebuild the main-drive torque about the actual, loaded COM.
      const fractions = f.driveFractions!;
      expect(fractions).toHaveLength(ship.nozzles.length);
      expect(fractions.reduce((a, b) => a + b)).toBeCloseTo(1, 12);
      expect(Math.max(...fractions) - Math.min(...fractions)).toBeGreaterThan(1e-4);
      const drive = new Vector3();
      ship.nozzles.forEach(([x, y], i) => {
        const force = thrust * fractions[i];
        expect(force).toBeGreaterThanOrEqual(0);
        expect(force).toBeLessThanOrEqual(ship.thrustN / fractions.length * (1 + 1e-12));
        drive.add(new Vector3(x, y, 0).sub(com).cross(new Vector3(0, 0, force)));
      });
      expect(drive.dot(new Vector3(-pitch, yaw, 0))).toBeGreaterThan(0);
      // From rest the angular momentum is the world-space midpoint impulse.
      const midpoint = before.slerp(f.attitude.orientation, .5);
      impulse.addScaledVector(drive, dt).applyQuaternion(midpoint);
      const momentum = f.attitude.angularMomentum.clone().applyQuaternion(f.attitude.orientation);
      expect(momentum.distanceTo(impulse) / impulse.length()).toBeLessThan(1e-8);
      expect(f.rcsPropellant * driveImpulsePerKg(ship)).toBeCloseTo(jetNs, 5);
      expect(ship.propellantKg - f.propellant).toBeCloseTo((thrust * dt + jetNs) / driveImpulsePerKg(ship), 6);
      expect(f.thermal.jetPower / (thrust * ship.exhaustMps / 2)).toBeCloseTo(1, 7);
      expect(f.thermal.reactorPower).toBeLessThanOrEqual(ship.reactorPowerW);
    }
  },
);

it('can give all six engines distinct shares during a small oblique correction', () => {
  const f = start(six, .38);
  f.nudge(.0002, -.0003);
  f.advance(.1);
  const fractions = f.driveFractions!;
  expect(Math.min(...fractions)).toBeGreaterThan(0);
  expect(new Set(fractions.map(share => share.toFixed(5))).size).toBe(6);
  expect(fractions.reduce((a, b) => a + b)).toBeCloseTo(1, 12);
});

function settle(ship: FlightVehicle, demand: number, assist: boolean) {
  const f = start(ship, demand);
  if (!assist) f.driveAssist = false;
  f.nudge(Math.PI / 2, 0);
  while (f.elapsed < 240 && !f.impact && (f.turnRemaining > .001 || f.attitude.omega.length() > .0001)) {
    f.advance(.5);
  }
  expect(f.impact).toBeNull();
  expect(f.elapsed).toBeLessThan(240);
  const seconds = f.elapsed;
  f.advance(30);
  expect(f.turnRemaining).toBeLessThan(1e-5);
  expect(f.attitude.omega.length()).toBeLessThan(1e-6);
  return seconds;
}

it.each([...standardBurns, { ship: arsia, demand: -.5 }])(
  '$ship.name settles a 90° yaw sooner with assist during a $demand g burn',
  ({ ship, demand }) => {
    expect(settle(ship, demand, true)).toBeLessThan(settle(ship, demand, false));
  },
);

it('keeps spin on a mid-turn cut, slows on the jets and settles after relighting', () => {
  const f = start(arsia, .38);
  f.nudge(Math.PI / 2, 0);
  f.advance(8);
  const rate = f.attitude.omega.length();
  const velocity = f.velocity.clone();
  const jets = f.rcsPropellant;
  f.demand = 0;
  f.advance(1);
  expect(f.velocity).toEqual(velocity);
  expect(f.driveFractions).toBeUndefined();
  expect(f.rcsPropellant).toBeGreaterThan(jets);
  expect(f.attitude.omega.length()).toBeLessThan(rate);
  expect(f.attitude.omega.length()).toBeGreaterThan(.9 * rate);
  f.demand = .38;
  f.advance(90);
  expect(f.turnRemaining).toBeLessThan(1e-5);
  expect(f.attitude.omega.length()).toBeLessThan(1e-6);
});

it('tracks a combined yaw, pitch and roll through one minute of warp as at 60 Hz', () => {
  const warp = start(arsia, 5);
  const realtime = start(arsia, 5);
  for (const f of [warp, realtime]) f.nudge(.7, .5, .8);
  warp.advance(60);
  for (let i = 0; i < 60 * 60; i++) realtime.advance(1 / 60);
  expect(warp.position.distanceTo(realtime.position)).toBeLessThan(1);
  expect(warp.velocity.distanceTo(realtime.velocity)).toBeLessThan(.02);
  expect(warp.attitude.orientation.angleTo(realtime.attitude.orientation)).toBeLessThan(1e-6);
  expect(warp.rcsPropellant).toBeCloseTo(realtime.rcsPropellant, 4);
});

it.each([{ ship: kite, demand: .38 }, { ship: arsia, demand: 0 }, { ship: scirocco, demand: 8 }])(
  '$ship.name at $demand g retains jet-only control when no balanced thrust split is available',
  ({ ship, demand }) => {
    const classic = start(ship, demand);
    classic.driveAssist = false;
    const assisted = start(ship, demand);
    if (ship === kite) {
      expect(assisted.driveAssist).toBe(false);
      assisted.driveAssist = true;
      expect(assisted.driveAssist).toBe(false);
    }
    for (const f of [classic, assisted]) {
      f.nudge(.5, -.7, .3);
      f.advance(10);
      expect(f.driveFractions).toBeUndefined();
      expect(f.assistBrakeG).toBe(0);
      expect(f.assistBrakeFractions).toBeUndefined();
      expect(f.rcsPropellant).toBeGreaterThan(0);
    }
    expect(assisted.attitude.orientation).toEqual(classic.attitude.orientation);
    expect(assisted.attitude.omega).toEqual(classic.attitude.omega);
    expect(assisted.propellant).toBe(classic.propellant);
    expect(assisted.velocity).toEqual(classic.velocity);
  },
);
