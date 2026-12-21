import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.007173371131384718, 0.0012888827038046004, 219.33648633900322],
    tensor: [6516145401302.971, 1122249.0333012447, 296625217.17955583,
      6510173418864.912, -6061933722.055087, 692190769381.4836],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 310542127.53087014,
    com: [-0.006236867831342274, 0.0011206155274139048, 200.7540671763143],
    tensor: [7332530564563.375, 1122574.9348857247, 332615836.256245,
      7326558583880.584, -6068400372.891569, 894954924516.5603],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 351084255.0617403,
    com: [-0.005516653559793714, 0.0009912103006899143, 188.31095965882156],
    tensor: [7851151009513.32, 1122825.5682494852, 356715773.8839336,
      7845179030180.418, -6072730553.528006, 1097719079219.2012],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 432168510.1234805,
    com: [-0.0044816088171729185, 0.000805237591067917, 174.93146553505662],
    tensor: [8395805443311.145, 1123185.7620914208, 382629314.64691925,
      8389833465918.209, -6077386595.139686, 1503247387813.9885],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 353584255.0617403,
    com: [-0.005477648333452184, 0.000984201997248088, 188.00999882529055],
    tensor: [7856011855411.162, 1122839.1420031143, 357298677.8977644,
      7850047853590.807, -6072835287.395478, 1097777727167.8877],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 434872510.1234805,
    com: [-0.004453742557615158, 0.0008002306927343585, 174.84707423661348],
    tensor: [8404843251305.533, 1123195.459503211, 382792764.5749971,
      8398879251404.266, -6077415963.170612, 1503350740300.3914],
  },
];

describe('Hyperion mass distribution', () => {
  it.each(snapshots)('matches Python at fill $fraction with $carriedKg kg at y = $carriedYM m', expected => {
    const { mass, com, inertia } = massProperties(ship.propellantKg * expected.fraction, expected.carriedKg, expected.carriedYM, expected.crewed);
    expect(mass).toBeCloseTo(expected.mass, 6);
    com.toArray().forEach((v, i) => expect(v).toBeCloseTo(expected.com[i], 11));
    expect(inertia.equals(inertia.clone().transpose())).toBe(true);
    const [xx, xy, xz, , yy, yz, , , zz] = inertia.elements;
    [xx, xy, xz, yy, yz, zz].forEach((v, i) => {
      const reference = expected.tensor[i];
      expect(Math.abs(v - reference)).toBeLessThan(Math.max(1e-4, 1e-12 * Math.abs(reference)));
    });
  });

  it('allows an attitude step to invert its tensor without changing the next state', () => {
    const step = massProperties(ship.propellantKg);
    const tensor = step.inertia.toArray();
    const centre = step.com.toArray();
    step.inertia.invert();
    step.com.negate();
    const next = massProperties(ship.propellantKg);
    expect(next.inertia.toArray()).toEqual(tensor);
    expect(next.com.toArray()).toEqual(centre);
  });

  it('rejects impossible loads', () => {
    for (const propellant of [-1, ship.propellantKg + 1, NaN]) {
      expect(() => massProperties(propellant)).toThrow(RangeError);
    }
    expect(() => massProperties(0, 2_500_000, NaN)).toThrow(RangeError);
    for (const carried of [-1, Infinity, NaN]) {
      expect(() => massProperties(0, carried)).toThrow(RangeError);
    }
  });
});
