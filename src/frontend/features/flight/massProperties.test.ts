import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { massProperties } from './massProperties';

// Python MassModel(arsia.vehicle()).at(capacity * fraction), upper triangle in
// xx, xy, xz, yy, yz, zz order. Carried cases add Kite's tapered hull as one Structure.
const snapshots = [
  {
    fraction: 0, carriedKg: 0, carriedYM: 0, crewed: false, mass: 270000000.0,
    com: [-0.000629179974772626, 0.0017981724659990822, 218.95775859060842],
    tensor: [6521521836784.756, 930516.5268037342, 51826683.43593917,
      6515519466519.691, -6096590432.100486, 684100473939.6246],
  },
  {
    fraction: 0.25, carriedKg: 0, carriedYM: 0, crewed: false, mass: 308176633.92642313,
    com: [-0.0005512377464320263, 0.0015754165383468572, 201.3411941157463],
    tensor: [7294106397228.6, 930554.3682673483, 54819360.62574516,
      7288104026868.627, -6105143389.820218, 874926378742.2397],
  },
  {
    fraction: 0.5, carriedKg: 0, carriedYM: 0, crewed: false, mass: 346353267.8528463,
    com: [-0.0004904778125575089, 0.0014017669555409747, 189.31666607196104],
    tensor: [7794540578662.217, 930583.8676141831, 56862070.53358038,
      7788538208228.262, -6110981377.13636, 1065752283518.0974],
  },
  {
    fraction: 1, carriedKg: 0, carriedYM: 0, crewed: false, mass: 422706535.70569265,
    com: [-0.00040188305322746694, 0.0011485664989996363, 175.98319899606824],
    tensor: [8332373107228.945, 930626.8809515351, 59127141.16275969,
      8326370736687.105, -6117454862.946847, 1447404093018.5295],
  },
  {
    fraction: 0.5, carriedKg: 2_500_000, carriedYM: 0, crewed: false, mass: 348853267.8528463,
    com: [-0.00048696288337556125, 0.0013917214214675183, 189.00441651549247],
    tensor: [7799616011328.225, 930585.5741353793, 56915115.048957035,
      7793621618329.422, -6111132976.3462, 1065810931394.2697],
  },
  {
    fraction: 1, carriedKg: 2_500_000, carriedYM: 0, crewed: true, mass: 425410535.70569265,
    com: [-0.0003993285989187028, 0.0011412659656262843, 175.89024562574437],
    tensor: [8341490523755.5625, 930628.121155874, 59142931.95054245,
      8335496130650.047, -6117499992.418454, 1447507445453.1934],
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
