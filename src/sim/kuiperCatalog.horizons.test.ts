import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NAMED_KBOS, propagateKBOPositions } from './kuiperBelt';
import { decodeKuiperCatalog, populationFromCatalog, type KuiperCatalogMeta } from './kuiperCatalog';

// JPL Horizons API 1.2, fetched 2026-12-20: Sun-centred position vectors (DE441), ecliptic of
// J2000.0, AU, at JD 2461394.5 TDB (2026-12-20 00:00). COMMAND 'DES=<spkid>;'.
// Horizons uses the same orbit solutions as the catalog, so this checks the file layout, the
// angle order and the propagation, not how well each orbit is known.
const JD_TDB = 2_461_394.5;
const HORIZONS: readonly [spkid: number, au: [number, number, number], toleranceAu: number][] = [
  [20055637, [21.79869451897578, 32.07838613687272, -7.081677928096496], 1e-3], // 55637 Uni (2002 UX25), condition code 0
  [20749801, [27.29050961167574, -6.561775063392985, 4.076178279323829], 1e-3], // 749801 (2014 OY393), code 2
  [54442410, [-42.00654040227454, -4.19246934468245, 1.195322733417168], 1e-3], // (2019 EN7), code 5
  [54410275, [46.17947137094622, 0.3252542872754438, -0.2722755525249184], 1e-3], // (2019 QG110), code 6
  [54667392, [-30.36677236006112, -32.54432976683378, -0.759228122618894], 1e-3], // (2014 HW209), code 7
  // Elements from 2020, carried 6.9 years on a fixed ellipse with no planetary pull.
  [50989290, [-5.064613696514623, -16.68133278293655, -4.885924191594148], 3e-2], // A/2020 B1, code 4
];

describe('the Kuiper catalog against JPL Horizons', () => {
  const dir = new URL('../../public/data/kuiper-catalog/', import.meta.url);
  const meta: KuiperCatalogMeta = JSON.parse(readFileSync(new URL('kuiper_sbdb_tno.meta.json', dir), 'utf8'));
  const file = readFileSync(new URL('kuiper_sbdb_tno.bin', dir));
  const records = decodeKuiperCatalog(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, meta);
  // The app moves a primary off its orbit when it has a partner; compare the orbit itself.
  const singles = populationFromCatalog(records, meta).kbos.map(kbo => ({ ...kbo, binary: null }));
  const positions = new Float32Array(singles.length * 3);
  propagateKBOPositions(singles, JD_TDB, positions);

  it.each(HORIZONS)('places %i where Horizons does', (spkid, expected, toleranceAu) => {
    const index = records.findIndex(record => record.sourceId === spkid);
    expect(index).toBeGreaterThanOrEqual(0);
    const at = (NAMED_KBOS.length + index) * 3;
    const offsetAu = Math.hypot(positions[at] - expected[0], positions[at + 1] - expected[1], positions[at + 2] - expected[2]);
    expect(offsetAu).toBeLessThan(toleranceAu);
  });
});
