import { describe, expect, it } from 'vitest';
import {
  createNrlmsise00Flags, createNrlmsise00Output, gtd7, gtd7d, nrlmsise00DensityKgM3,
  type Nrlmsise00Flags, type Nrlmsise00Input, type Nrlmsise00Output,
} from './nrlmsise00';
import { PAVGM, PD, PDL, PDM, PMA, PS, PT, PTL, PTM, SAM } from './nrlmsise00Data';

// The 17 standard cases of the C package's test driver, nrlmsise-00_test.c:
// every case starts from BASE and changes what CHANGES lists. The last two use
// the Ap history (all seven values 100) with switches[9] = -1.
const BASE: Nrlmsise00Input = {
  year: 0, doy: 172, sec: 29000, alt: 400, gLat: 60, gLong: -70, lst: 16, f107A: 150, f107: 150, ap: 4,
};
const AP_HISTORY = new Float64Array(7).fill(100);
const CHANGES: Partial<Nrlmsise00Input>[] = [
  {}, { doy: 81 }, { sec: 75000, alt: 1000 }, { alt: 100 }, { gLat: 0 }, { gLong: 0 }, { lst: 4 },
  { f107A: 70 }, { f107: 180 }, { ap: 40 },
  { alt: 0 }, { alt: 10 }, { alt: 30 }, { alt: 50 }, { alt: 70 },
  { apArray: AP_HISTORY }, { alt: 100, apArray: AP_HISTORY },
];

// Expected output, copied by script from section 7 of the package's
// DOCUMENTATION file, one line per case, exactly as printed with C's "%E":
// d[0] to d[8], then t[0] and t[1], in cgs units. SHA-256 of that file:
// ddeb6c430007af087acceaa422d4a5b15bcbfa84258383f6fd75888ccb82f920
const EXPECTED: string[] = [
  '6.665177E+05 1.138806E+08 1.998211E+07 4.022764E+05 3.557465E+03 4.074714E-15 3.475312E+04 4.095913E+06 2.667273E+04 1.250540E+03 1.241416E+03',
  '3.407293E+06 1.586333E+08 1.391117E+07 3.262560E+05 1.559618E+03 5.001846E-15 4.854208E+04 4.380967E+06 6.956682E+03 1.166754E+03 1.161710E+03',
  '1.123767E+05 6.934130E+04 4.247105E+01 1.322750E-01 2.618848E-05 2.756772E-18 2.016750E+04 5.741256E+03 2.374394E+04 1.239892E+03 1.239891E+03',
  '5.411554E+07 1.918893E+11 6.115826E+12 1.225201E+12 6.023212E+10 3.584426E-10 1.059880E+07 2.615737E+05 2.819879E-42 1.027318E+03 2.068878E+02',
  '1.851122E+06 1.476555E+08 1.579356E+07 2.633795E+05 1.588781E+03 4.809630E-15 5.816167E+04 5.478984E+06 1.264446E+03 1.212396E+03 1.208135E+03',
  '8.673095E+05 1.278862E+08 1.822577E+07 2.922214E+05 2.402962E+03 4.355866E-15 3.686389E+04 3.897276E+06 2.667273E+04 1.220146E+03 1.212712E+03',
  '5.776251E+05 6.979139E+07 1.236814E+07 2.492868E+05 1.405739E+03 2.470651E-15 5.291986E+04 1.069814E+06 2.667273E+04 1.116385E+03 1.112999E+03',
  '3.740304E+05 4.782720E+07 5.240380E+06 1.759875E+05 5.501649E+02 1.571889E-15 8.896776E+04 1.979741E+06 9.121815E+03 1.031247E+03 1.024848E+03',
  '6.748339E+05 1.245315E+08 2.369010E+07 4.911583E+05 4.578781E+03 4.564420E-15 3.244595E+04 5.370833E+06 2.667273E+04 1.306052E+03 1.293374E+03',
  '5.528601E+05 1.198041E+08 3.495798E+07 9.339618E+05 1.096255E+04 4.974543E-15 2.686428E+04 4.889974E+06 2.805445E+04 1.361868E+03 1.347389E+03',
  '1.375488E+14 0.000000E+00 2.049687E+19 5.498695E+18 2.451733E+17 1.261066E-03 0.000000E+00 0.000000E+00 0.000000E+00 1.027318E+03 2.814648E+02',
  '4.427443E+13 0.000000E+00 6.597567E+18 1.769929E+18 7.891680E+16 4.059139E-04 0.000000E+00 0.000000E+00 0.000000E+00 1.027318E+03 2.274180E+02',
  '2.127829E+12 0.000000E+00 3.170791E+17 8.506280E+16 3.792741E+15 1.950822E-05 0.000000E+00 0.000000E+00 0.000000E+00 1.027318E+03 2.374389E+02',
  '1.412184E+11 0.000000E+00 2.104370E+16 5.645392E+15 2.517142E+14 1.294709E-06 0.000000E+00 0.000000E+00 0.000000E+00 1.027318E+03 2.795551E+02',
  '1.254884E+10 0.000000E+00 1.874533E+15 4.923051E+14 2.239685E+13 1.147668E-07 0.000000E+00 0.000000E+00 0.000000E+00 1.027318E+03 2.190732E+02',
  '5.196477E+05 1.274494E+08 4.850450E+07 1.720838E+06 2.354487E+04 5.881940E-15 2.500078E+04 6.279210E+06 2.667273E+04 1.426412E+03 1.408608E+03',
  '4.260860E+07 1.241342E+11 4.929562E+12 1.048407E+12 4.993465E+10 2.914304E-10 8.831229E+06 2.252516E+05 2.415246E-42 1.027318E+03 1.934071E+02',
];
const COLUMNS = ['He', 'O', 'N2', 'O2', 'Ar', 'mass density', 'H', 'N', 'anomalous O', 'T exospheric', 'T at altitude'];

type Model = (input: Nrlmsise00Input, flags: Nrlmsise00Flags, output: Nrlmsise00Output) => void;

/** Runs one of the 17 cases and returns d[0..8] followed by t[0..1]. */
function evaluate(index: number, model: Model = gtd7, outputInSi = false): number[] {
  const switches = new Array<number>(24).fill(1);
  switches[0] = outputInSi ? 1 : 0;
  switches[9] = index >= 15 ? -1 : 1;
  const output = createNrlmsise00Output();
  model({ ...BASE, ...CHANGES[index] }, createNrlmsise00Flags(switches), output);
  return [...output.d, ...output.t];
}

/**
 * Lists the values that differ from a published line by more than half a unit
 * of its last printed digit, which is all the table can tell. The 0.501 leaves
 * room for the last bits of the arithmetic, nothing more.
 */
function mismatches(values: number[], published: string): string[] {
  const found: string[] = [];
  published.split(' ').forEach((token, j) => {
    const reference = Number(token);
    const lastDigit = Number(`1E${token.split('E')[1]}`) * 1e-6;
    const agrees = reference === 0 ? values[j] === 0 : Math.abs(values[j] - reference) <= 0.501 * lastDigit;
    if (!agrees) found.push(`${COLUMNS[j]}: got ${values[j]}, published ${token}`);
  });
  return found;
}

const relativeDifference = (a: number, b: number) => (a === b ? 0 : Math.abs(a / b - 1));

describe('NRLMSISE-00 at exactly 32.5 km', () => {
  // Keep this test first: it is the only one that sees the module before any
  // other evaluation. The C source leaves the nodes below 32.5 km unset there.
  it('is finite on a fresh module and continuous with its neighbours', () => {
    const output = createNrlmsise00Output();
    const flags = createNrlmsise00Flags();
    const at = (alt: number) => {
      gtd7({ ...BASE, alt }, flags, output);
      return [...output.d, ...output.t];
    };
    const middle = at(32.5);
    for (const value of middle) expect(Number.isFinite(value)).toBe(true);
    const below = at(32.5 - 1e-6);
    const above = at(32.5 + 1e-6);
    // 1e-6 km is about 1.5e-7 of a density scale height at this altitude.
    for (const j of [0, 2, 3, 4, 5, 10]) {
      expect(relativeDifference(below[j], middle[j])).toBeLessThan(1e-6);
      expect(relativeDifference(above[j], middle[j])).toBeLessThan(1e-6);
    }
  });
});

describe('NRLMSISE-00 coefficient tables', () => {
  it('have the dimensions of the C arrays', () => {
    expect(PT).toHaveLength(150);
    expect(PS).toHaveLength(150);
    expect(PTM).toHaveLength(10);
    expect(SAM).toHaveLength(100);
    expect(PAVGM).toHaveLength(10);
    const tables: [readonly (readonly number[])[], number, number][] = [
      [PD, 9, 150], [PDL, 2, 25], [PDM, 8, 10], [PTL, 4, 100], [PMA, 10, 100],
    ];
    for (const [table, rows, columns] of tables) {
      expect(table).toHaveLength(rows);
      for (const row of table) expect(row).toHaveLength(columns);
    }
    const all = [PT, PS, PTM, SAM, PAVGM, ...PD, ...PDL, ...PDM, ...PTL, ...PMA].flat();
    expect(all).toHaveLength(3300);
    expect(all.every(Number.isFinite)).toBe(true);
  });
});

describe('NRLMSISE-00 against the published reference output', () => {
  it('has one published line of 11 numbers for each of the 17 cases', () => {
    expect(CHANGES).toHaveLength(17);
    expect(EXPECTED).toHaveLength(17);
    for (const line of EXPECTED) expect(line.split(' ')).toHaveLength(11);
  });

  CHANGES.forEach((change, index) => {
    const what = Object.entries(change)
      .map(([key, value]) => (key === 'apArray' ? 'Ap history' : `${key} ${String(value)}`))
      .join(', ') || 'base';
    it(`case ${index + 1} (${what}) matches every printed digit`, () => {
      expect(mismatches(evaluate(index), EXPECTED[index])).toEqual([]);
    });
  });

  it('gtd7d only adds anomalous oxygen to the mass density', () => {
    for (const index of [0, 2, 3, 12, 16]) {
      const plain = evaluate(index, gtd7);
      const drag = evaluate(index, gtd7d);
      const added = 1.66e-24 * 16 * plain[8];
      expect(relativeDifference(drag[5], plain[5] + added)).toBeLessThan(1e-12);
      drag[5] = plain[5];
      expect(drag).toEqual(plain);
    }
    // At 1000 km anomalous oxygen adds about a fifth to the mass density.
    expect(evaluate(2, gtd7d)[5]).toBeGreaterThan(1.15 * evaluate(2, gtd7)[5]);
  });
});

describe('NRLMSISE-00 units and state', () => {
  it('gives m^-3 and kg/m^3 with switches[0] = 1', () => {
    for (const model of [gtd7, gtd7d]) {
      for (const index of [0, 3, 12, 14, 16]) {
        const cgs = evaluate(index, model, false);
        const si = evaluate(index, model, true);
        for (let j = 0; j < 9; j++) {
          const scaled = cgs[j] * (j === 5 ? 1e3 : 1e6);
          expect(relativeDifference(si[j], scaled)).toBeLessThan(1e-12);
        }
        expect(si[9]).toBe(cgs[9]);
        expect(si[10]).toBe(cgs[10]);
      }
    }
  });

  it('gives case A again, bit for bit, after a different case B', () => {
    const first = evaluate(16); // 100 km, Ap history
    evaluate(10); // surface, daily Ap
    expect(evaluate(16)).toEqual(first);

    const high = evaluate(0);
    evaluate(12, gtd7d, true);
    nrlmsise00DensityKgM3(1, 0, 20, -80, 170, 3, 70, 250, 300);
    expect(evaluate(0)).toEqual(high);
  });

  it('does not depend on the order of evaluation', () => {
    const alone = CHANGES.map((_, index) => evaluate(index));
    const orders = [
      [...alone.keys()].reverse(),
      [10, 2, 16, 0, 14, 3, 15, 12, 7, 11, 1, 13, 9, 4, 8, 5, 6],
    ];
    for (const order of orders) {
      for (const index of order) expect(evaluate(index)).toEqual(alone[index]);
    }
  });

  it('leaves the input alone and refreshes sw and swc from the switches', () => {
    const input: Nrlmsise00Input = { ...BASE, alt: 30 };
    const flags = createNrlmsise00Flags();
    const output = createNrlmsise00Output();
    gtd7(input, flags, output);
    expect(input).toEqual({ ...BASE, alt: 30 });
    expect(flags.switches).toEqual([0, ...new Array<number>(23).fill(1)]);
    const withDiurnal = output.d[5];
    flags.switches[7] = 0;
    flags.switches[2] = 2;
    gtd7(input, flags, output);
    expect(flags.sw[7]).toBe(0);
    expect(flags.sw[2]).toBe(0);
    expect(flags.swc[2]).toBe(1);
    expect(output.d[5]).not.toBe(withDiurnal);
  });

  it('asks for the Ap history when switches[9] is -1', () => {
    const flags = createNrlmsise00Flags();
    flags.switches[9] = -1;
    const output = createNrlmsise00Output();
    expect(() => gtd7({ ...BASE }, flags, output)).toThrow('Ap history');
    expect(() => gtd7({ ...BASE, apArray: [100, 100, 100] }, flags, output)).toThrow('Ap history');
  });
});

describe('nrlmsise00DensityKgM3', () => {
  it('is the gtd7d mass density in SI units, here a few 1e-12 kg/m^3 at 400 km', () => {
    const density = nrlmsise00DensityKgM3(172, 29000, 400, 60, -70, 16, 150, 150, 4);
    expect(density).toBeGreaterThan(1e-12);
    expect(density).toBeLessThan(1e-11);
    expect(density).toBe(evaluate(0, gtd7d, true)[5]);

    // Case 1 of the published table, plus its anomalous oxygen, in kg/m^3.
    const published = EXPECTED[0].split(' ').map(Number);
    const expected = (published[5] + 1.66e-24 * 16 * published[8]) * 1e3;
    expect(relativeDifference(density, expected)).toBeLessThan(5e-7);
  });

  it('falls steadily with altitude and rises with solar activity', () => {
    let previous = Infinity;
    for (let alt = 100; alt <= 1500; alt += 5) {
      const density = nrlmsise00DensityKgM3(172, 29000, alt, 60, -70, 16, 150, 150, 4);
      expect(density).toBeGreaterThan(0);
      expect(density).toBeLessThan(previous);
      previous = density;
    }
    const quiet = nrlmsise00DensityKgM3(172, 29000, 400, 60, -70, 16, 70, 70, 4);
    const active = nrlmsise00DensityKgM3(172, 29000, 400, 60, -70, 16, 230, 230, 4);
    expect(active).toBeGreaterThan(5 * quiet);
  });
});
