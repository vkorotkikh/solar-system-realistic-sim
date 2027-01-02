import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [0.0013902853301552185, -0.00013899632074031455, 224.97119898679472],
    tensor: [6755324269072.676, 1250987.804257169, -25752856.246870786,
      6747123474529.318, -9264809206.026237, 786272850217.3385],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 310542127.53087014,
    com: [0.0012087797624320514, -0.00012084996936898449, 205.6531526144163],
    tensor: [7629370155052.26, 1250994.6159808177, -33004407.296140283,
      7621169360576.359, -9264084218.936432, 989037003548.8456],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 351084255.0617403,
    com: [0.00106919360162106, -0.00010689458743538707, 192.6443138123314],
    tensor: [8186712488993.916, 1250999.854510768, -37887626.688341305,
      8178511694569.885, -9263596010.139172, 1191801156864.456],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 432168510.1234805,
    com: [0.0008685895208668839, -8.68388272647677e-05, 178.45178776878208],
    tensor: [8773314233633.496, 1251007.3829826387, -43215175.09251327,
      8765113439284.016, -9263063378.735615, 1597329463465.8953],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 353584255.0617403,
    com: [0.0010616339211042172, -0.00010613879453804269, 192.3050396519387],
    tensor: [8192799132652.998, 1251000.138218068, -38014982.418126866,
      8184603873820.264, -9263583277.516968, 1191865149726.2993],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 434872510.1234805,
    com: [0.0008631887056630046, -8.62988708787978e-05, 178.33926741000798],
    tensor: [8782829762960.914, 1251007.5856698682, -43257412.65163308,
      8774634504201.928, -9263059155.958328, 1597438160886.9048],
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
