import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.006857277398550139, 0.0012320882430718544, 212.3998373828576],
    tensor: [6487786895152.998, 952382.8637148199, 296397424.84668046,
      6482077732072.85, -5797122916.653829, 764012313002.2438],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 310542127.53087014,
    com: [-0.005962041003356264, 0.0010712357394934491, 194.7230167901694],
    tensor: [7236262301656.416, 952680.6764788878, 329125437.6753664,
      7230553140180.254, -5803003355.417156, 966776467975.9418],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 351084255.0617403,
    com: [-0.005273562886729131, 0.0009475327384615973, 182.9763563801016],
    tensor: [7709577845922.57, 952909.7082430271, 350873967.0887349,
      7703868685679.951, -5806911044.407539, 1169540622554.4805],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 432168510.1234805,
    com: [-0.004284127265726814, 0.0007697548938360894, 170.5977503885639],
    tensor: [8205990057179.998, 953238.8576819238, 373792521.5633937,
      8200280898710.145, -5811028958.832643, 1575068930970.907],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 353584255.0617403,
    com: [-0.0052362764209770854, 0.0009408332550648033, 182.71311359539743],
    tensor: [7713381997561.541, 952922.1121013684, 351361351.8641634,
      7707680814825.158, -5806998615.759368, 1169599270496.4426],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 434872510.1234805,
    com: [-0.004257488929532063, 0.0007649686238731025, 170.54030575950853],
    tensor: [8214762221343.861, 953247.7192927507, 373898878.2776458,
      8209061040361.166, -5811048068.582706, 1575172283452.5051],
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
