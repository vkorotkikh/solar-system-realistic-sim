import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.007053428305934369, 0.001267331855486774, 214.99264262429546],
    tensor: [6585003087155.502, 979558.4466021307, 299938003.0160042,
      6579130614363.299, -5962061133.872798, 777840645713.8512],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 310542127.53087014,
    com: [-0.006132583871130225, 0.0011018782015248924, 196.97732418721856],
    tensor: [7358465040253.738, 979873.5407833979, 334246837.407219,
      7352592569158.596, -5968225608.347151, 980604800786.8337],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 351084255.0617403,
    com: [-0.005424411989843791, 0.0009746367034353467, 184.97034330801185],
    tensor: [7848409497244.559, 980115.8627551628, 357113239.68381554,
      7842537027454.543, -5972334152.273389, 1183368955441.7275],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 432168510.1234805,
    com: [-0.004406673781155738, 0.0007917735627791585, 172.2176218016574],
    tensor: [8362415080673.838, 980464.1120093152, 381399849.5334825,
      8356542612759.453, -5976697873.429861, 1588897263967.8892],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 353584255.0617403,
    com: [-0.00538605895296368, 0.0009677455827937817, 184.69300213728388],
    tensor: [7852592088690.193, 980128.9863820188, 357641415.3210992,
      7846727596410.293, -5972429052.764524, 1183427603387.827],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 434872510.1234805,
    com: [-0.004379273461230107, 0.0007868503826196517, 172.15010495097602],
    tensor: [8371274725048.297, 980473.4878398541, 381528430.35522795,
      8365410234623.844, -5976720976.318887, 1589000616452.4412],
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
