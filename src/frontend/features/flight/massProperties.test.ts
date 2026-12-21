import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.007084993198102217, 0.0013331839441754565, 219.58016595621203],
    tensor: [6438974938182.541, 1108337.8661951553, 292446803.26946676,
      6433075478598.434, -5987446972.1530075, 682623261943.378],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 308176633.92642313,
    com: [-0.006207310849998813, 0.0011680303608394699, 201.8864982375153],
    tensor: [7217493382699.262, 1108653.7964390912, 326293872.4373075,
      7211593924734.668, -5993815978.856366, 873449168363.0125],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 346353267.8528463,
    com: [-0.00552311278985924, 0.0010392847371092449, 189.8018642909782],
    tensor: [7721979108495.271, 1108900.080143563, 349411150.75175554,
      7716079651793.172, -5998165959.642531, 1064275074399.4182],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 422706535.70569265,
    com: [-0.004525475718737123, 0.0008515592604368753, 176.38075610606754],
    tensor: [8264307743077.238, 1109259.1892494033, 375085035.00604874,
      8258408288215.992, -6002997017.247726, 1445926885737.8723],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 348853267.8528463,
    com: [-0.005483532303600265, 0.0010318368726854289, 189.48613764067298],
    tensor: [7727160072553.553, 1108914.3275221344, 350015119.46762097,
      7721268593363.918, -5998279608.501784, 1064333722348.5211],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 425410535.70569265,
    com: [-0.004496710830901973, 0.0008461465683501556, 176.2852757780517],
    tensor: [8273456825883.152, 1109269.54344879, 375267683.92417586,
      8267565348514.412, -6003031386.314606, 1446030238225.5354],
  },
];

describe('Hyperion mass distribution', () => {
  it.each(snapshots)('matches Python at fill $fraction with $carriedKg kg at y = $carriedYM m', expected => {
    const { mass, com, inertia } = massProperties(ship.waterKg * expected.fraction, expected.carriedKg, expected.carriedYM, expected.crewed);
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
    const step = massProperties(ship.waterKg);
    const tensor = step.inertia.toArray();
    const centre = step.com.toArray();
    step.inertia.invert();
    step.com.negate();
    const next = massProperties(ship.waterKg);
    expect(next.inertia.toArray()).toEqual(tensor);
    expect(next.com.toArray()).toEqual(centre);
  });

  it('rejects impossible loads', () => {
    for (const water of [-1, ship.waterKg + 1, NaN]) {
      expect(() => massProperties(water)).toThrow(RangeError);
    }
    expect(() => massProperties(0, 2_500_000, NaN)).toThrow(RangeError);
    for (const carried of [-1, Infinity, NaN]) {
      expect(() => massProperties(0, carried)).toThrow(RangeError);
    }
  });
});
