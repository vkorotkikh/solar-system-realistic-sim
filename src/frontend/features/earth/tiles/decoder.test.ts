import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeTile, type TileRecord } from './decoder';
import { readLocalTile } from './localTile.testSupport';
import golden from './fixtures/golden-tile.json';
import reference from './fixtures/browser_decode_reference.json';

// Synthetic record and six expected hash pairs from Earth 261f7dd, scripts/fixtures/terrain
// and docs/reports/2026-12-17-t20-evidence respectively. No real terrain bytes are vendored.
const data = readFileSync(new URL('./fixtures/golden-tile.bin', import.meta.url));
const record: TileRecord = {
  level: 8, offset: 0, heightsLength: golden.heightsLength, flagsLength: golden.flagsLength,
  lowest: -11001, highest: 8533, filled: 0.4805, adjusted: 572,
};
const hash = (a: Uint8Array | Uint16Array) => createHash('sha256').update(a).digest('hex');

describe('T20 raw deflate decoder', () => {
  it('recovers the Python golden bytes and all three half-up, majority-bit reductions', async () => {
    const tile = await decodeTile(data, record);
    expect(tile.heights.map(a => Math.sqrt(a.length))).toEqual([264, 132, 66, 33]);
    // Independent integer reductions of the T20 golden_samples() grid.
    expect(tile.heights.map(hash)).toEqual([
      golden.heightsSha256,
      'd25804cf6a82a08c21d8f4c5ad2689a2fa1b451fffc3e88dd6a78986dc3b24da',
      '84a442c08d1c8edb1fa9cd869226ebcc59f9ddd2a4b07053dfbd6c00980581fc',
      '65c7f12e8e792f89e3656591122eeaf2ce179cee9064589195e32eaa53dad09b',
    ]);
    expect(tile.flags.map(hash)).toEqual([
      golden.flagsSha256,
      'c97500cce56abd08767a50629029a14f6906ed40513b7cc535248bb092b1a492',
      '522ed74a759d426bd0808e37e4d37ae09885d8adc8358ac6f676032f7c40932a',
      '8b1926269392001c6fd468736ff2121e52ef600cb8748168ba611ee6eeb525e8',
    ]);
  });

  it('rejects short records, truncated streams and incorrect inflated lengths', async () => {
    await expect(decodeTile(data.subarray(1), record)).rejects.toThrow(/record length/);
    await expect(decodeTile(data.subarray(0, -1), { ...record, flagsLength: record.flagsLength - 1 })).rejects.toThrow();
    for (const size of [1, 264 ** 2 * 32]) {
      const flags = deflateRawSync(new Uint8Array(size));
      const bytes = Buffer.concat([data.subarray(0, record.heightsLength), flags]);
      await expect(decodeTile(bytes, { ...record, flagsLength: flags.length })).rejects.toThrow(/Short|Oversized/);
    }
  });

  it('refuses disagreeing bounds, flag statistics or a contradictory level 9 sea classification', async () => {
    await expect(decodeTile(data, { ...record, highest: record.highest + 1 })).rejects.toThrow(/bounds/);
    await expect(decodeTile(data, { ...record, adjusted: 0 })).rejects.toThrow(/flags/);
    await expect(decodeTile(data, { ...record, level: 9 })).rejects.toThrow(/ocean/);
  });

  it.skipIf(!process.env.TILE_TEST_DIR).each(reference)(
    'matches the builder for $bundle L$level ($x,$y)', async ({ bundle, level, x, y, heightsSha256, flagsSha256 }) => {
      const face = Number(bundle.split('-')[1]);
      const tile = await readLocalTile({ face, level: level as 8 | 9, x, y });
      expect(hash(tile.heights[0])).toBe(heightsSha256);
      expect(hash(tile.flags[0])).toBe(flagsSha256);
    },
  );
});
