import { describe, expect, it } from 'vitest';
import { createSolarWindSource } from './solarWindSource';

const line = (kms: number, density: number, start = [2.5, 0, 0]) => ({
  wind_speed_kms: kms,
  proton_density_1au_cm3: density,
  proton_flux_1au_m2_s: density * kms * 1e9,
  arc: [start, [200, 0, 0]]
});
const state = (...lines: unknown[]) => ({ heliosphere: { parker_spiral: { lines } } });

describe('solar wind tracer source', () => {
  it('gives slower streams longer residence at equal proton flux', () => {
    const slow = line(400, 6);
    const fast = line(800, 3);
    const source = createSolarWindSource(state(slow, fast), 8192)!;
    expect(source.count).toBe(2304);
    let slowCount = 0;
    for (let i = 0; i < source.count; i++) {
      if (source.speedKms(i) === 400) slowCount++;
    }
    expect(Math.abs(slowCount - 2 * (source.count - slowCount))).toBeLessThan(10);
    expect(createSolarWindSource(state(slow, slow), 8192)?.count).toBe(3072);
    expect(createSolarWindSource(state(fast), 1)?.count).toBe(1);
    expect(createSolarWindSource(state(line(400, 20)), 100)?.count).toBe(100);
  });

  it('preserves existing samples across buffer sizes and deterministically resamples on launch', () => {
    const snapshot = state(line(400, 6), line(800, 3, [0, 0, 2.5]));
    const small = createSolarWindSource(snapshot, 200)!;
    const large = createSolarWindSource(snapshot, 8192)!;
    expect(small.sample(0)).toMatchObject({ kms: 400, lon: 0, sinLat: 0 });
    expect(small.sample(1)).toMatchObject({ kms: 800, sinLat: 1 });
    for (let i = 2; i < small.count; i++) {
      const sample = small.sample(i, -20);
      expect(sample).toEqual(large.sample(i, -20));
      expect(sample).not.toEqual(small.sample(i, -21));
      expect(sample.kms).toBe(small.speedKms(i));
      const alignment = sample.kms === 400
        ? Math.cos(sample.lon) * Math.sqrt(1 - sample.sinLat ** 2) : sample.sinLat;
      expect(alignment).toBeGreaterThanOrEqual(Math.cos(Math.PI / 18));
      expect(sample.size).toBeGreaterThanOrEqual(4);
      expect(sample.size).toBeLessThanOrEqual(7);
      expect(sample.brightness).toBeGreaterThanOrEqual(0.55);
      expect(sample.brightness).toBeLessThanOrEqual(1);
    }
  });

  it('uses density for population and size, speed for brightness', () => {
    const sparse = createSolarWindSource(state(line(400, 3)), 8192)!;
    const dense = createSolarWindSource(state(line(400, 6)), 8192)!;
    const fast = createSolarWindSource(state(line(800, 3)), 8192)!;
    expect(dense.count).toBe(2 * sparse.count);
    expect(dense.sample(42).size).toBeGreaterThan(sparse.sample(42).size);
    expect(fast.sample(42).brightness).toBeGreaterThan(sparse.sample(42).brightness);
    expect(dense.sample(42).lon).toBe(sparse.sample(42).lon);
  });

  it('accepts complete legacy snapshots and skips malformed directions, speeds and fluxes', () => {
    const legacy = { wind_speed_kms: 400, arc: [[2.5, 0, 0]] };
    const invalid = [
      null, {}, ...[0, -1, NaN, Infinity, 1e308, '400'].map(wind_speed_kms => ({ ...legacy, wind_speed_kms })),
      line(400, 6, [0, 0, 0]), line(400, 6, [1, 0, Infinity]), line(400, 6, [1, 0]),
      line(400, NaN), line(400, -1), { ...legacy, proton_flux_1au_m2_s: 2.4e12 },
      { ...line(400, 6), proton_flux_1au_m2_s: 1 }
    ];
    expect(createSolarWindSource(null, 100)).toBeNull();
    expect(createSolarWindSource(state(legacy), 0)).toBeNull();
    expect(createSolarWindSource(state(...invalid), 8192)).toBeNull();
    expect(createSolarWindSource(state(legacy, ...invalid), 8192)?.count).toBe(3072);
  });
});

describe('equal-area source-surface wind', () => {
  const grid = (cells: unknown[]) => ({ heliosphere: { parker_spiral: {
    lines: [line(400, 6)], wind_grid: { rows: 2, columns: 2, cells },
  } } });
  it('draws the covered cells according to their own density and never fills unknown cells', () => {
    const source = createSolarWindSource(grid([[350, 8], null, null, [650, 2]]), 8192)!;
    expect(source.count).toBe(1280);
    let southern = 0;
    for (let index = 0; index < source.count; index++) {
      const parcel = source.sample(index, 190);
      expect(parcel.kms).toBe(source.speedKms(index));
      if (parcel.kms === 350) {
        southern++;
        expect(parcel.sinLat).toBeLessThan(0);
        expect(parcel.lon).toBeLessThan(Math.PI);
      } else {
        expect(parcel.sinLat).toBeGreaterThanOrEqual(0);
        expect(parcel.lon).toBeGreaterThanOrEqual(Math.PI);
      }
    }
    expect(Math.abs(southern - 1024)).toBeLessThan(4);
  });

  it('rejects malformed maps without silently drawing the six-arm fallback', () => {
    for (const cell of [null, [350], [400, -1], [Infinity, 1], [400, NaN], [0, 0]]) {
      expect(createSolarWindSource(grid([null, null, null, cell]), 8192)).toBeNull();
    }
    expect(createSolarWindSource(grid([[350, 5]]), 8192)).toBeNull();
  });
});
