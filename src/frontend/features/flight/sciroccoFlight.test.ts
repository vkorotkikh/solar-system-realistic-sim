import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { MarsFlight, solarField } from './marsFlight';
import { crewMassKg, massProperties } from './massProperties';
import { scirocco } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];

it('loads the carrier with crew and marines on their own decks and no additional corvette', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  expect(scirocco.lengthM).toBe(265);
  expect(scirocco.crew.complement).toBe(430);
  expect(scirocco.marines).toBe(120);
  expect(scirocco.forceRecon).toBe(12);
  expect(scirocco.quartersM).toEqual([185, 181, 150, 146, 142, 138, 134, 130, 126, 122]);
  expect(scirocco.crew.berthsPerDeck).toEqual([48, 48, 48, 48, 24, 67, 67, 67, 67, 66]);
  expect(crewMassKg(scirocco)).toBe(55_000);
  expect(scirocco.dryMassKg).toBe(88_000_000);
  expect(flight.mass).toBeCloseTo(88_055_000 + scirocco.propellantKg, 6);
  expect(flight.properties.mass).toBe(flight.mass);
  expect(flight.bay.attached).toBe(false);
  expect(flight.operateBay('launch')).toMatch(/no rear hangar/);
  expect(flight.brakeMaxG).toBe(0);

  const empty = massProperties(0, 0, 0, false, scirocco);
  const boarded = massProperties(0, 0, 0, true, scirocco);
  const firstMoment = boarded.mass * boarded.com.z - empty.mass * empty.com.z;
  // Occupants are one metre above the floor. Only the final watch and
  // assault decks have fewer people than the preceding decks in their block.
  const crewMoment = 96 * 183 + 67 * (138 + 134 + 130 + 126) + 66 * 122;
  const marineMoment = 48 * (150 + 146) + 24 * 142;
  expect(firstMoment / 55_000).toBeCloseTo((crewMoment + marineMoment) / 550 + 1, 7);
  const rollMoment = boarded.inertia.elements[8] - empty.inertia.elements[8];
  // Boarding moves the roll axis from the dry centre toward the centreline.
  const offset = empty.mass / boarded.mass * (empty.com.x ** 2 + empty.com.y ** 2);
  expect(rollMoment / 55_000).toBeCloseTo((40 ** 2 + 29 ** 2) / 12 + offset, 7);
});

it('balances the dry carrier with outboard railguns and six pairs of recessed pods', () => {
  // Independent two-point Gauss quadrature per box axis. Each battery
  // sits at (±43.3050, 29.2482, 95.4) m. The pods extend 13.25 m inward.
  // The three 22 × 17.6 m dropships extend down from seals at y = −29.415 m.
  const { dryComM: [x, y, z], dryInertiaKgM2: tensor } = scirocco;
  expect(x).toBe(0);
  expect(y).toBeCloseTo(1.080089767, 8);
  expect(z).toBeCloseTo(114.588788211, 8);
  const expected = [
    [514_094_521_093, 0, 0],
    [0, 523_674_108_697, 1_439_369_205],
    [0, 1_439_369_205, 59_210_999_146],
  ];
  tensor.forEach((row, i) => row.forEach((value, j) => expect(value).toBeCloseTo(expected[i][j], 0)));
});

it('preserves the CO₂ load across four shorter main tanks and four nacelle buffers', () => {
  const original = 4 * 1_000 * Math.PI * 8.28125 ** 2 * 37.1;
  expect(scirocco.propellantKg).toBeCloseTo(original, 6);
  const aftEnds = [
    [11.925, 10.6, 79.5], [-11.925, 10.6, 79.5], [-11.925, -10.6, 79.5], [11.925, -10.6, 79.5],
    [24.5125, 0, 21.2], [0, 24.5125, 21.2], [-24.5125, 0, 21.2], [0, -24.5125, 21.2],
  ];
  expect(scirocco.tanks).toHaveLength(8);
  scirocco.tanks.forEach(({ aftEndM, radiusM, lengthM, capacityKg }, i) => {
    expect(new Vector3(...aftEndM).distanceTo(new Vector3(...aftEnds[i]))).toBeLessThan(1e-10);
    expect(radiusM).toBeCloseTo(i < 4 ? 8.28125 : 4.140625, 10);
    expect(lengthM).toBeCloseTo(i < 4 ? 31.8 : 21.2, 10);
    expect(capacityKg).toBeCloseTo(original * (i < 4 ? 6 : 1) / 28, 6);
  });
  expect(() => massProperties(original + 1, 0, 0, true, scirocco)).toThrow(RangeError);
});

it('balances the settling CO₂ columns at half and full load', () => {
  const empty = massProperties(0, 0, 0, true, scirocco);
  // Specific moments about the stern origin, weighted 6:1 by main and buffer capacity.
  function moments({ mass, com: { x, y, z }, inertia: { elements: i } }: typeof empty) {
    return [i[0] + mass * (y*y + z*z), i[4] + mass * (x*x + z*z), i[8] + mass * (x*x + y*y)];
  }
  const dryMoments = moments(empty);
  for (const [fill, tankCentre, xx, yy] of [
    [.5, 78.742857143, 6829.25421538, 6854.83617966],
    [1, 86.314285714, 8177.57421538, 8203.15617966],
  ]) {
    const fuel = fill * scirocco.propellantKg;
    const state = massProperties(fuel, 0, 0, true, scirocco);
    const fuelMoment = state.mass * state.com.z - empty.mass * empty.com.z;
    expect(fuelMoment / fuel).toBeCloseTo(tankCentre, 8);
    for (const axis of ['x', 'y'] as const) {
      expect(state.com[axis] * state.mass).toBeCloseTo(empty.com[axis] * empty.mass, 6);
    }
    expect(state.inertia.determinant()).toBeGreaterThan(0);
    const expected = [xx, yy, 334.652299805];
    moments(state).forEach((moment, i) => expect((moment - dryMoments[i]) / fuel).toBeCloseTo(expected[i], 7));
  }
});

it('sustains the carrier’s 8 g limit on full tanks and charges the shared CO₂ budget', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  flight.steer('manual');
  flight.demand = 15;
  const initialMass = flight.mass;
  const dv = 8 * scirocco.standardGravity * 600;
  expect(initialMass).toBeCloseTo(120_027_424.086, 3);
  expect(scirocco.thrustN).toBe(9.6e9);
  expect(scirocco.reactorPowerW).toBe(165e15);
  expect(scirocco.radiatorAreaM2).toBeCloseTo(4494.4);
  expect(flight.thermal.sustainableN).toBeGreaterThan(initialMass * 8 * scirocco.standardGravity);
  expect(flight.sustainedGravity).toBeCloseTo(8);
  flight.advance(600);
  expect(flight.velocity.x).toBeCloseTo(dv, 6);
  expect(flight.mass).toBeCloseTo(initialMass * Math.exp(-dv / (10 * scirocco.exhaustMps)), 5);
  flight.refillPropellant();
  expect(flight.properties.mass).toBe(initialMass);
});

it('turns under jet power and coasts with the main engines off', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  expect(scirocco.rcs).toEqual({ pitchArmM: 209.35, rollArmM: 49.025, jetN: 1e6 });
  flight.nudge(0, Math.PI / 2, Math.PI / 4);
  flight.advance(200);
  expect(flight.turnRemaining).toBeLessThan(.001);
  expect(flight.velocity.length()).toBe(0);
  expect(flight.rcsPropellant).toBeGreaterThan(0);
  expect(scirocco.propellantKg - flight.propellant).toBeCloseTo(flight.rcsPropellant, 5);
});

it('inserts the loaded assault carrier into a bound Earth orbit', () => {
  const catalog = createSolarSystemCatalog();
  const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  expect(flight.vehicle.id).toBe('scirocco');
  flight.startNavigation('Earth');
  for (let day = 0; day < 6 && flight.pilot?.active; day++) flight.advance(DAY_SECONDS);
  expect(flight.impact).toBeNull();
  expect(flight.pilot).toMatchObject({ active: false, complete: true });
  expect(flight.navigation.name).toBe('Earth');
  expect(flight.navigation.speed).toBeLessThan(flight.navigation.escapeSpeed);
  expect(flight.navigation.periapsisAltitude).toBeGreaterThan(0);
  expect(flight.propellant).toBeGreaterThan(0);
}, 30_000);
