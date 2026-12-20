import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.000625514833019169, 0.0006353369196632241, 219.84847395064511],
    tensor: [6525359467098.113, 925292.4091130578, 51374347.10267177,
      6519396408417.359, -6010226126.260474, 682356096892.7002],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 308176633.92642313,
    com: [-0.0005480266390199386, 0.0005566319747331192, 202.1215684878907],
    tensor: [7306443889765.924, 925305.7015128889, 54368226.52650175,
      7300480831084.756, -6013267016.788678, 873182001600.5146],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 346353267.8528463,
    com: [-0.0004876206480226738, 0.0004952774644584915, 190.01102402821996],
    tensor: [7812682390670.256, 925316.0636150762, 56413564.32927654,
      7806719331988.768, -6015344471.31204, 1064007906302.4689],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 422706535.70569265,
    com: [-0.0003995419768781711, 0.00040581574643195267, 176.5521354257083],
    tensor: [8356958297067.664, 925331.1727156118, 58686622.632618934,
      8350995238385.701, -6017653222.095279, 1445659715695.1418],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 348853267.8528463,
    com: [-0.00048412619424398394, 0.000491728139354653, 189.69379846879943],
    tensor: [7817909207783.707, 925316.6630570611, 56467140.238340735,
      7811954126541.629, -6015398888.491675, 1064066554174.3679],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 425410535.70569265,
    com: [-0.0003970024029494567, 0.0004032362950873081, 176.45556577422394],
    tensor: [8366121292579.164, 925331.6083565826, 58702932.18496314,
      8360166211336.623, -6017669787.746804, 1445763068126.7026],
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
