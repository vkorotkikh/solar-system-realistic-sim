import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import layout from '../../../../backend/shipyard/Martian/assault-carrier/layout.json';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { MarsFlight, solarField } from './marsFlight';
import { crewMassKg, massProperties } from './massProperties';
import { scirocco } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];

it('loads the carrier with crew and marines on their own decks and no additional corvette', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  expect(scirocco.crew.complement).toBe(430);
  expect(scirocco.marines).toBe(132);
  expect(scirocco.forceRecon).toBe(12);
  expect(scirocco.quartersM).toEqual([154, 150, 122, 118, 114, 110, 106, 102, 98, 94]);
  expect(scirocco.crew.berthsPerDeck).toEqual([48, 48, 48, 48, 36, 67, 67, 67, 67, 66]);
  expect(crewMassKg(scirocco)).toBe(56_200);
  expect(scirocco.dryMassKg).toBe(26_000_000);
  expect(flight.mass).toBeCloseTo(26_056_200 + scirocco.propellantKg, 6);
  expect(flight.properties.mass).toBe(flight.mass);
  expect(flight.bay.attached).toBe(false);
  expect(flight.operateBay('launch')).toMatch(/no rear hangar/);
  expect(flight.brakeMaxG).toBe(0);

  const empty = massProperties(0, 0, 0, false, scirocco);
  const boarded = massProperties(0, 0, 0, true, scirocco);
  const firstMoment = boarded.mass * boarded.com.z - empty.mass * empty.com.z;
  // Occupants are one metre above the floor. Only the final watch and
  // assault decks have fewer people than the preceding decks in their block.
  const crewMoment = 96 * 152 + 67 * (110 + 106 + 102 + 98) + 66 * 94;
  const marineMoment = 48 * (122 + 118) + 36 * 114;
  expect(firstMoment / 56_200).toBeCloseTo((crewMoment + marineMoment) / 562 + 1, 7);
  const rollMoment = boarded.inertia.elements[8] - empty.inertia.elements[8];
  // Boarding moves the roll axis from the dry centre toward the centreline.
  const offset = empty.mass / boarded.mass * (empty.com.x ** 2 + empty.com.y ** 2);
  expect(rollMoment / 56_200).toBeCloseTo((40 ** 2 + 29 ** 2) / 12 + offset, 7);
});

it('balances the dry carrier with outboard railguns and six pairs of recessed pods', () => {
  // Independent two-point Gauss quadrature per box axis. Each 500 t battery
  // sits at (±30.6885, 20.2108, 72) m. Each 40 t pod extends 10 m inward.
  const { dryComM: [x, y, z], dryInertiaKgM2: tensor } = scirocco;
  expect(x).toBe(0);
  expect(y).toBeCloseTo(.023830480, 8);
  expect(z).toBeCloseTo(86.735384615, 8);
  const expected = [
    [85_503_555_577, 0, 0],
    [0, 86_505_054_563, 600_827_564],
    [0, 600_827_564, 10_072_960_414],
  ];
  tensor.forEach((row, i) => row.forEach((value, j) => expect(value).toBeCloseTo(expected[i][j], 0)));
});

it('balances four CO₂ tanks between the drive axes as the load settles aft', () => {
  const capacity = 1_000 * Math.PI * 6.25 ** 2 * 28;
  expect(scirocco.propellantKg).toBeCloseTo(4 * capacity, 6);
  expect(scirocco.tanks.map(t => t.aftEndM)).toEqual(layout.tankAxes.map(axis => [...axis, 56]));
  const empty = massProperties(0, 0, 0, true, scirocco);
  const half = massProperties(2 * capacity, 0, 0, true, scirocco);
  const wet = massProperties(4 * capacity, 0, 0, true, scirocco);
  for (const [state, tankCentre] of [[half, 63], [wet, 70]] as const) {
    const fuelMoment = state.mass * state.com.z - empty.mass * empty.com.z;
    expect(fuelMoment / (state.mass - empty.mass)).toBeCloseTo(tankCentre, 8);
    for (const axis of ['x', 'y'] as const) {
      expect(state.com[axis] * state.mass).toBeCloseTo(empty.com[axis] * empty.mass, 6);
    }
    expect(state.inertia.determinant()).toBeGreaterThan(0);
    for (const i of [0, 4, 8]) expect(state.inertia.elements[i]).toBeGreaterThan(empty.inertia.elements[i]);
  }
});

it('sustains the carrier’s 8 g limit on full tanks and charges the shared CO₂ budget', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
  flight.steer('manual');
  flight.demand = 15;
  const initialMass = flight.mass;
  const dv = 8 * scirocco.standardGravity * 600;
  expect(flight.sustainedGravity).toBeCloseTo(8);
  flight.advance(600);
  expect(flight.velocity.x).toBeCloseTo(dv, 6);
  expect(flight.mass).toBeCloseTo(initialMass * Math.exp(-dv / (10 * scirocco.exhaustMps)), 5);
  flight.refillPropellant();
  expect(flight.properties.mass).toBe(initialMass);
});

it('turns under jet power and coasts with the main engines off', () => {
  const flight = new MarsFlight(J2000_JD, free, scirocco);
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
