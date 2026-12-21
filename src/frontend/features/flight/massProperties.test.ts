import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.0070862292946859305, 0.0012732254062724627, 215.33671120045068],
    tensor: [6593556575524.258, 984102.4710942958, 300674522.8610052,
      6587656793552.178, -5989668590.410096, 774430556041.0889],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 310542127.53087014,
    com: [-0.0061611026007252654, 0.001107002333071192, 197.2764736659078],
    tensor: [7370369894220.855, 984420.5026932042, 335228848.61829656,
      7364470113961.664, -5995877173.793616, 977194711130.9507],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 351084255.0617403,
    com: [-0.0054496374644563295, 0.0009791691160662014, 185.2349479270529],
    tensor: [7862548421778.379, 984665.0836747413, 358267681.9780113,
      7856648642836.473, -6000016699.448884, 1179958865798.8213],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 432168510.1234805,
    com: [-0.004427166405572985, 0.000795455595770598, 172.4325808127509],
    tensor: [8378928035006.16, 985016.5794296655, 382762219.37741774,
      8373028257957.373, -6004417780.197881, 1585487174343.6338],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 353584255.0617403,
    com: [-0.005411106072104705, 0.0009722459492251379, 184.95573588244372],
    tensor: [7866782716191.572, 984678.3296446152, 358801893.33189476,
      7860890914760.439, -6000112684.413497, 1180017513745.6228],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 434872510.1234805,
    com: [-0.0043996386642649165, 0.0007905095210454953, 172.3637273653602],
    tensor: [8387800347978.895, 985026.0426649604, 382893955.4327216,
      8381908548420.51, -6004441450.006683, 1585590526828.688],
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
