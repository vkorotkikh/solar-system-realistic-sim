import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.006285674854693731, 0.001219040388342533, 212.95086377797475],
    tensor: [6506891035207.105, 942638.9333479711, 273311248.2894522,
      6501243674135.035, -5735533278.359894, 817650049005.9094],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 310542127.53087014,
    com: [-0.005465062741281697, 0.0010598913180298378, 195.20210517622692],
    tensor: [7260636957592.973, 942909.0303615124, 303433238.2136117,
      7254989597861.207, -5741375120.826081, 1020414203713.6709],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 351084255.0617403,
    com: [-0.004833974142386011, 0.0009374983358185703, 183.4001211161632],
    tensor: [7737456001519.779, 943116.747433995, 323462765.51290816,
      7731808642818.771, -5745259636.538666, 1223178358087.69],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 432168510.1234805,
    com: [-0.003927014974511673, 0.0007616031643731765, 170.94200760119406],
    tensor: [8237563348540.33, 943415.2647951734, 344605831.24455786,
      8231915991320.656, -5749360111.293737, 1628706666210.1948],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 353584255.0617403,
    com: [-0.004799795767124774, 0.000930869800169727, 183.13388212383668],
    tensor: [7741338927936.117, 943127.9969353549, 323914608.2825478,
      7735699546730.361, -5745347266.681507, 1223237006018.577],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 434872510.1234805,
    com: [-0.0039025971319396873, 0.0007568675811653985, 170.88242241029286],
    tensor: [8246352924064.518, 943423.3017059722, 344706955.191321,
      8240713544324.156, -5749379723.217386, 1628810018683.882],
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
