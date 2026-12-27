import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { jetExposure, steeringOutput } from './rcsPhysics';
import { arsia, ascraeus, kite, pavonis, scirocco, type FlightVehicle } from './vehicles';

function turning(ship: FlightVehicle) {
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 },
  ], ship);
  flight.nudge(Math.PI / 36, 0, Math.PI / 90);
  return flight;
}

// Both opposed banks consume CO₂. These are the fleet ratings at 32,000 km/s.
const fleet = [
  { ship: arsia,    forceMN: 20,          baselineKgS: .625,       powerTW: 320 },
  { ship: pavonis,  forceMN: 10.55696304, baselineKgS: .329905095, powerTW: 168.91140864 },
  { ship: ascraeus, forceMN: 10.55696304, baselineKgS: .329905095, powerTW: 168.91140864 },
  { ship: scirocco, forceMN: 2,           baselineKgS: .0625,      powerTW: 32 },
  { ship: kite,     forceMN: .125,        baselineKgS: .00390625,  powerTW: 2 },
];

it.each(fleet)('$ship.name reports full steering output separately from main thrust', ({
  ship, forceMN, baselineKgS, powerTW,
}) => {
  const flight = turning(ship);
  flight.demand = 1;
  flight.advance(.5);
  const jets = flight.steering;
  expect(flight.nozzleThrust).toBeGreaterThan(jets.forceN);
  expect(jets.forceN / 1e6).toBeCloseTo(forceMN, 8);
  expect(jets.baselineKgS).toBeCloseTo(baselineKgS, 10);
  expect(jets.tankKgS).toBeCloseTo(baselineKgS / 10, 11);
  expect(jets.powerW / 1e12).toBeCloseTo(powerTW, 8);
  expect(jets.inputW / 1e12).toBeCloseTo(powerTW / .95, 8);
  expect(jets.impulseNs / 1e6).toBeCloseTo(forceMN / 2, 8);
  expect(jets.energyJ / 1e12).toBeCloseTo(powerTW / 2, 8);
});

it.each(fleet)('$ship.name integrates the turn and braking pulses across a long frame', ({ ship }) => {
  const flight = turning(ship);
  const { pitchArmM, rollArmM } = ship.rcs;
  let impulse = 0;
  const seconds = 120;
  flight.advance(seconds, (torque, dt) => {
    const transverse = Math.hypot(torque.x, torque.y) / pitchArmM;
    const roll = Math.abs(torque.z) / rollArmM;
    impulse += 2 * (transverse + roll) * dt;
  });
  const jets = flight.steering;
  expect(impulse).toBeGreaterThan(0);
  expect(jets.impulseNs / impulse).toBeCloseTo(1, 10);
  expect(jets.forceN * seconds / impulse).toBeCloseTo(1, 10);
  expect(jets.energyJ / impulse).toBeCloseTo(ship.exhaustMps / 2, 5);
  expect(jets.tankKgS * seconds).toBeCloseTo(flight.rcsPropellant, 10);
  expect(ship.propellantKg - flight.propellant).toBeCloseTo(flight.rcsPropellant, 6);
  expect(flight.velocity.length()).toBe(0);
  expect(flight.attitude.rcsFlow).toBeLessThan(1e-12);

  const split = turning(ship);
  let energy = 0;
  for (const dt of [2, 3, 5, 10, 40, 60]) {
    split.advance(dt);
    energy += split.steering.powerW * dt;
  }
  expect(energy / jets.energyJ).toBeCloseTo(1, 9);
  expect(split.steering.impulseNs / impulse).toBeCloseTo(1, 9);
  expect(split.rcsPropellant / flight.rcsPropellant).toBeCloseTo(1, 9);
  flight.advance(0);
  expect(flight.steering).toEqual(jets);
  flight.advance(30);
  expect(flight.steering.forceN).toBeLessThan(1e-8);
  expect(flight.steering.energyJ / jets.energyJ).toBeCloseTo(1, 10);
});

it('changes only tank consumption when the simulation economy changes', () => {
  const output = steeringOutput(arsia, 5e6, 7e6);
  const baseline = steeringOutput({ ...arsia, propellantEfficiency: 1 }, 5e6, 7e6);
  expect(baseline).toEqual({ ...output, tankKgS: output.baselineKgS });
});

it.each(['impact', 'depletion'])('zeros steering rates on %s and retains the recorded impulse and energy', event => {
  const flight = turning(scirocco);
  let sampled = 0;
  flight.advanceTo(J2000_JD + 1 / DAY_SECONDS, (_, dt) => { sampled += dt; });
  expect(sampled).toBeCloseTo(1, 4);
  const { impulseNs, energyJ } = flight.steering;
  expect(energyJ).toBeGreaterThan(0);
  if (event === 'impact') flight.impact = 'Mars';
  else flight.propellant = 0;
  expect(flight.steering).toEqual({
    forceN: 0, baselineKgS: 0, tankKgS: 0, powerW: 0, inputW: 0, impulseNs, energyJ,
  });
});

it('scales exposure with gas density squared and sight line length before saturation', () => {
  const speed = scirocco.exhaustMps;
  const radius = .5;
  // At the reference density a one-metre column gives unit relative emission.
  const force = 1.2e-10 * Math.PI * radius ** 2 * speed ** 2;
  const reference = jetExposure(force, radius, speed);
  expect(reference).toBeCloseTo(.52 / Math.sqrt(2), 12);
  expect(jetExposure(0, radius, speed)).toBe(0);
  expect(jetExposure(force / 2, radius, speed)).toBeCloseTo(.52 / Math.sqrt(5), 12);
  expect(jetExposure(force * 4, radius, speed * 2)).toBeCloseTo(reference, 12);
  expect(jetExposure(force * 8, radius * 4, speed)).toBeCloseTo(reference, 12);
  expect(jetExposure(arsia.rcs.jetN, radius, speed)).toBeLessThan(.52);
});
