import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.007201411582993807, 0.001332584168563063, 218.8107341288813],
    tensor: [6523700048584.807, 1126529.151865858, 297236011.99233127,
      6517673069152.092, -6086427983.706552, 684781546542.2075],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 308176633.92642313,
    com: [-0.006309307433971607, 0.0011675048848704356, 201.21238290718532],
    tensor: [7294886696393.135, 1126850.128909596, 331453913.9813003,
      7288859718635.615, -6092759830.44888, 875607453017.421],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 346353267.8528463,
    com: [-0.005613866846015812, 0.0010388171814937018, 189.20205302120968],
    tensor: [7794366775535.295, 1127100.3468513712, 354806572.74553955,
      7788339799083.678, -6097081119.824503, 1066433359097.1501],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 422706535.70569265,
    com: [-0.00459983691560921, 0.0008511761591558035, 175.88928844273354],
    tensor: [8331141539122.771, 1127465.1925139325, 380691660.9455586,
      8325114564575.301, -6101871022.240116, 1448085170498.7751],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 348853267.8528463,
    com: [-0.00557363598562737, 0.0010313726677308847, 188.89062482046074],
    tensor: [7799417450309.746, 1127114.8218234342, 355412107.8616185,
      7793398451373.105, -6097193170.982793, 1066492007048.7533],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 425410535.70569265,
    com: [-0.004570599372163855, 0.0008457659021424474, 175.7969319878946],
    tensor: [8340251599476.93, 1127475.7121155637, 380871237.09334177,
      8334232602423.793, -6101904251.8825035, 1448188522988.2593],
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
