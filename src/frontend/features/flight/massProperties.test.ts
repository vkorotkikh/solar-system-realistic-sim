import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.007182849165069035, 0.0012905856790806217, 219.4527432190579],
    tensor: [6520531664993.826, 1123728.5360995866, 296791677.202966,
      6514551791875.467, -6069902724.773323, 691283699764.0396],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 308176633.92642313,
    com: [-0.006293044511063294, 0.0011307091290865417, 201.77486051017277],
    tensor: [7297833181768.141, 1124038.5957683693, 331075619.768006,
      7291853310319.729, -6076062726.783672, 882109606226.6353],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 346353267.8528463,
    com: [-0.005599396496506022, 0.0010060772214218457, 189.70253178216458],
    tensor: [7801487808058.799, 1124280.3030607249, 354488323.1755975,
      7795507937912.199, -6080269427.917443, 1072935512296.5306],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 422706535.70569265,
    com: [-0.00458798033801615, 0.0008243500015206299, 176.29936597810521],
    tensor: [8342893576584.773, 1124632.7392473542, 380482011.1179393,
      8336913708336.357, -6084939870.05453, 1454587323683.8164],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 348853267.8528463,
    com: [-0.0055592693355153155, 0.0009988673332386696, 189.38751698206954],
    tensor: [7806647072000.35, 1124294.2856963405, 355099253.1999362,
      7800675179368.49, -6080379197.3866625, 1072994160247.5645],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 425410535.70569265,
    com: [-0.004558818157504058, 0.0008191102572806004, 176.20440298308316],
    tensor: [8352036107351.994, 1124642.90104634, 380666179.43270606,
      8346064216597.738, -6084972960.682513, 1454690676172.8867],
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
