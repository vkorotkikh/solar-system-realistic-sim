import { describe, expect, it } from 'vitest';
import { HEIGHT_DECODE, NO_HEIGHTS, type PatchRead } from './heightSource';
import { decodeSurface } from './surfaceSampling';

describe('Earth height source contract', () => {
  it('clears every binding when falling back to smooth WGS84 after a textured draw', () => {
    const read: PatchRead = {
      texture: 12, layer: 3, scaleU: 0.5, scaleV: 0.5, offsetU: 0.3, offsetV: 0.7, level: 4, fade: 0.5,
    };
    const range = [-11, 9];
    NO_HEIGHTS.patch(5, 7, 12, 25, read);
    NO_HEIGHTS.bounds(5, 7, 12, 25, range);
    expect(read).toEqual({ texture: 0, layer: 0, scaleU: 0, scaleV: 0, offsetU: 0, offsetV: 0, level: 0, fade: 1 });
    expect(range).toEqual([0, 0]);
    expect(NO_HEIGHTS.textures).toHaveLength(0);
    expect(NO_HEIGHTS.spacing(0, 0)).toBe(Infinity);
    expect(NO_HEIGHTS.maxLevel).toBe(7);
  });

  it('converts normalized R16 values to the solid height after masking off the sea flag', () => {
    const [scale, offset] = HEIGHT_DECODE;
    for (const word of [0, 1, 12345, 36044, 65534, 65535]) {
      expect(((word & ~1) / 65535) * scale + offset).toBeCloseTo(decodeSurface(word)[0], 12);
    }
  });
});
