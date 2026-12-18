import { describe, expect, it } from 'vitest';
import { directionToFace, wrapLongitude } from '../sim/cubeFaces';
import { blendSurface, decodeSurface } from '../terrain/surfaceSampling';
import { baseCoast, sampleTileCoast, tileCoast } from './coast';
import { readLocalTile } from './localTile.testSupport';

const word = (m: number, bit = 0) => Math.round((m + 11_000) / 20_000 * 32_767) * 2 + bit;
const dry = { bed: -400, top: -400, spillTop: 20, lake: 0 };

describe('Present-day coast', () => {
  it('keeps non-land GEBCO ice and dry basins intact except in the approximate fallback', () => {
    const ice = decodeSurface(word(4049, 1)), basin = decodeSurface(word(-400, 1));
    expect(baseCoast(ice, { ...dry, top: 4000, lake: 1 })).toEqual([ice[0], 0, 0]);
    expect(baseCoast(basin, dry)).toEqual([basin[0], 0, 0]);
    expect(baseCoast(basin, { ...dry, lake: 1 })).toEqual([0, 1, 0]);
    expect(baseCoast(basin, { ...dry, spillTop: -1 })).toEqual([0, 1, 1]);
    expect(baseCoast(ice)).toEqual([0, 1, 1]);
  });

  it('distinguishes Copernicus ocean, inland water, fill and shore adjustment', () => {
    for (const flags of [0, 2, 4, 6]) {
      const h = word(-427);
      expect(tileCoast(decodeSurface(h), flags)).toEqual([decodeSurface(h)[0], 0, 0]);
      expect(tileCoast(decodeSurface(h), flags | 1)).toEqual([decodeSurface(h)[0], 1, 0]);
      expect(tileCoast(decodeSurface(h | 1), flags)).toEqual([0, 1, 1]);
      // Two inland and two ocean children set both bits in a reduced texel.
      expect(tileCoast(decodeSurface(h | 1), flags | 1)).toEqual([0, 1, 1]);
    }
  });

  it('filters decoded values and unions water bits before bilinear and mip interpolation', () => {
    const land = word(250), ocean = word(-1000, 1), lake = word(-427);
    const tile = {
      heights: [Uint16Array.of(land, ocean, lake, ocean), Uint16Array.of(ocean)],
      flags: [Uint8Array.of(6, 0, 3, 1), Uint8Array.of(1)],
    };
    const centre = [(decodeSurface(land)[0] + decodeSurface(lake)[0]) / 4, 0.75, 0.5] as const;
    expect(sampleTileCoast(tile, 0.5, 0.5)).toEqual(centre);
    expect(sampleTileCoast(tile, 0.5, 0.5, 0.5)).toEqual(blendSurface(centre, [0, 1, 1], 0.5));
    expect(sampleTileCoast(tile, -0.01, 1.02)).toEqual(tileCoast(decodeSurface(lake), 3));
    expect(sampleTileCoast(tile, 1.01, -0.02)).toEqual(tileCoast(decodeSurface(ocean), 0));
  });
});

describe.skipIf(!process.env.TILE_TEST_DIR)('Local Copernicus coast', () => {
  it('agrees at the dateline across adjacent tiles, including their four-texel borders', async () => {
    const meridian = (lon: number) => {
      const p = -16.8 * Math.PI / 180, l = wrapLongitude(lon) * Math.PI / 180;
      return directionToFace([Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)]);
    };
    const { face, s, t } = meridian(-180);
    expect(meridian(180)).toEqual({ face, s, t });
    expect(s).toBeCloseTo(0, 12);
    const y = Math.floor((t + 0.5) * 512), v = (4 + ((t + 0.5) * 512 - y) * 256) / 264;
    const [left, right] = await Promise.all([255, 256].map(x => readLocalTile({ face, level: 9, x, y })));
    for (const channel of ['heights', 'flags'] as const) {
      for (let j = 0; j < 264; j++) {
        const row = j * 264;
        expect(left[channel][0].slice(row + 256, row + 264)).toEqual(right[channel][0].slice(row, row + 8));
      }
    }
    for (const lod of [0, 0.5, 1, 2]) {
      const a = sampleTileCoast(left, 260 / 264, v, lod), b = sampleTileCoast(right, 4 / 264, v, lod);
      a.forEach((channel, i) => expect(channel).toBeCloseTo(b[i], 8));
    }
  });
});
