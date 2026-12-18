import { describe, expect, it } from 'vitest';
import { blendSurface, decodeSurface, sampleSurface } from './surfaceSampling';
const word = (m: number, sea = 0) => Math.round((m + 11000) / 20000 * 32767) * 2 + sea;
const field = (words: number[], size = Math.sqrt(words.length)) => ({ width: size, height: size, words });

describe('raw solid and independent water/display proxy', () => {
  it('retains the bed and puts the isolated sea texel exactly at zero proxy height', () => {
    const levels = [field([word(-100, 1), word(500), word(500), word(500)])];
    expect(sampleSurface(levels, 0.25, 0.25, 0)).toEqual([decodeSurface(word(-100, 1))[0], 0, 1]);
    expect(sampleSurface(levels, 0.75, 0.25, 0)).toEqual(decodeSurface(word(500)));
    const midpoint = sampleSurface(levels, 0.5, 0.5, 0);
    expect(midpoint[1]).toBeCloseTo(0.75 * decodeSurface(word(500))[0], 12);
    expect(midpoint[2]).toBe(0.25);
  });
  it('uses the same convex weights across loaded mip, coast, border and coarse/fine transitions', () => {
    const levels = [field([word(-4000, 1), word(-5000, 1), word(-6000, 1), word(-7000, 1)]), field([word(1000)], 1)];
    for (const [u, v] of [[0, 0], [-1, 2], [1, 1], [0.5, 0.5], [0.25, 0.25]]) {
      const fine = sampleSurface(levels, u, v, 0), coarse = sampleSurface(levels, u, v, 1);
      for (const t of [0, 1e-6, 0.5, 1 - 1e-6, 1]) {
        expect(sampleSurface(levels, u, v, t)).toEqual(blendSurface(fine, coarse, t));
        expect(sampleSurface(levels, u, v, t, 1)).toEqual(coarse);
      }
    }
  });
  it('does not leak the packed sea bit into raw height and preserves exact blend endpoints', () => {
    expect(decodeSurface(word(123, 0))[0]).toBe(decodeSurface(word(123, 1))[0]);
    const a = decodeSurface(word(-4000, 1)), b = decodeSurface(word(200));
    expect(blendSurface(a, b, 0)).toBe(a);
    expect(blendSurface(a, b, 1)).toBe(b);
    expect(blendSurface(a, b, -1)).toBe(a); expect(blendSurface(a, b, 2)).toBe(b);
    expect(() => sampleSurface([field([0], 1)], 0, 0, 0, 0.5, 0)).toThrow(/state/);
    expect(() => sampleSurface([field([0], 1)], 0, 0, 0, 0, 1)).toThrow(/state/);
    for (const morph of [0, 0.5, 1]) for (const fade of [0, 0.5, 1]) {
      const out = blendSurface(a, b, (1 - morph) * fade);
      expect(out[0]).toBeGreaterThanOrEqual(a[0]); expect(out[0]).toBeLessThanOrEqual(b[0]);
      expect(out[2]).toBe(1 - (1 - morph) * fade);
    }
  });
});
