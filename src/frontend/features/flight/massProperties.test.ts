import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 269999999.99999994,
    com: [-0.0006291695555596865, 0.0017981426882850253, 218.96062867301376],
    tensor: [6521563222668.24, 930501.122517772, 51825337.6292168,
      6515560951802.344, -6096488079.216971, 684095047982.7946],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 308176633.9264231,
    com: [-0.0005512286179414661, 0.0015753904494682394, 201.34370865502063],
    tensor: [7294175086323.139, 930538.962728088, 54818025.658490635,
      7288172815362.338, -6105041067.915495, 874920952785.4073],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 346353267.85284626,
    com: [-0.0004904696902507348, 0.0014017437422973256, 189.31890344726932],
    tensor: [7794627904120.176, 930568.4610979133, 56860748.82251887,
      7788625633085.391, -6110879093.117334, 1065746857561.2585],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 422706535.7056925,
    com: [-0.00040187639804885946, 0.0011485474787524526, 175.98503223540567],
    tensor: [8332481097800.672, 930611.4730106763, 59125850.59506862,
      8326478826658.008, -6117352667.934394, 1447398667061.6895],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 348853267.85284626,
    com: [-0.0004869548192759729, 0.0013916983745777905, 189.00663785701582],
    tensor: [7799703820736.877, 930570.1675625901, 56913795.18323068,
      7793709527137.244, -6111030697.601072, 1065805505437.4398],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 425410535.7056925,
    com: [-0.00039932198604182844, 0.001141247066275844, 175.892067212622],
    tensor: [8341598658399.592, 930612.7131739402, 59141643.100826815,
      8335604364693.254, -6117397802.315909, 1447502019496.3557],
  },
];

describe('Arsia mass distribution', () => {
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
