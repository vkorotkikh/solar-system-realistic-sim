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

  it.each([[1, 0], [0, 1], [0, -1]])('samples equal solid angles in a fallback cone about (%i, 0, %i)', (x, z) => {
    const source = createSolarWindSource(state(line(400, 16, [x, 0, z])), 8192)!;
    const rim = Math.cos(Math.PI / 18);
    let inner = 0;
    let minAlignment = 1;
    const quadrants = [0, 0, 0, 0];
    // Slot zero marks the axis. The rest should fill a 10° cap uniformly.
    for (let i = 1; i < source.count; i++) {
      const { lon, sinLat } = source.sample(i, 190);
      const cosLat = Math.sqrt(1 - sinLat ** 2);
      const px = cosLat * Math.cos(lon);
      const py = cosLat * Math.sin(lon);
      const alignment = x * px + z * sinLat;
      minAlignment = Math.min(minAlignment, alignment);
      // The area of a cap is proportional to 1 - cos(half-angle).
      if (alignment >= (1 + rim) / 2) inner++;
      quadrants[(py > 0 ? 2 : 0) + (x * sinLat - z * px > 0 ? 1 : 0)]++;
    }
    expect(minAlignment).toBeGreaterThanOrEqual(rim);
    expect(Math.abs(inner / (source.count - 1) - 0.5)).toBeLessThan(0.02);
    for (const n of quadrants) expect(Math.abs(n / (source.count - 1) - 0.25)).toBeLessThan(0.02);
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
  const grid = (cells: unknown[], rows = 2, columns = 2) => ({ heliosphere: { parker_spiral: {
    lines: [line(400, 6)], wind_grid: { rows, columns, cells },
  } } });

  it('samples a constant-density 12 × 24 map in proportion to spherical area, including within polar cells', () => {
    // Tag each cell with a distinct speed in the backend's south-to-north row order.
    const cells = Array.from({ length: 12 * 24 }, (_, i) => [300 + i, 16]);
    const source = createSolarWindSource(grid(cells, 12, 24), 8192)!;
    expect(source.count).toBe(8192);
    // Cut through cells so that sampling only their centers would fail.
    const belt = Math.sin(10 * Math.PI / 180);
    const caps = Math.sin(60 * Math.PI / 180);
    let mismatches = 0;
    let equatorial = 0;
    let polar = 0;
    let sector = 0;
    for (let i = 0; i < source.count; i++) {
      const { lon, sinLat, kms } = source.sample(i, 190);
      const row = Math.floor((sinLat + 1) * 6);
      const column = Math.floor(lon * 24 / (2 * Math.PI));
      if (kms !== cells[row * 24 + column][0]) mismatches++;
      if (Math.abs(sinLat) < belt) equatorial++;
      if (Math.abs(sinLat) > caps) polar++;
      if (lon < 100 * Math.PI / 180) sector++;
    }
    expect(mismatches).toBe(0);
    expect(Math.abs(equatorial / source.count - belt)).toBeLessThan(0.01);
    expect(Math.abs(polar / source.count - (1 - caps))).toBeLessThan(0.01);
    expect(Math.abs(sector / source.count - 100 / 360)).toBeLessThan(0.01);
  });

  it('preserves the supplied speeds, densities and proton flux ratio across equal-area latitude bands', () => {
    // Controlled inputs from backend/tests/test_solar_wind_flux.py at minimum activity.
    // The belt within ±30° and both caps combined each cover half the sphere.
    const slow = [400, 5.85143];
    const fast = [750, 1.79017];
    const cells = Array.from({ length: 12 * 24 }, (_, i) => i < 3 * 24 || i >= 9 * 24 ? fast : slow);
    const source = createSolarWindSource(grid(cells, 12, 24), 8192)!;
    let equatorial = 0;
    let polar = 0;
    for (let i = 0; i < source.count; i++) {
      const { sinLat, kms } = source.sample(i, 190);
      if (Math.abs(sinLat) < 0.5 && kms === slow[0]) equatorial++;
      if (Math.abs(sinLat) >= 0.5 && kms === fast[0]) polar++;
    }
    expect(polar + equatorial).toBe(source.count);
    expect(Math.abs(polar - 8192 / 2 * fast[1] / 16)).toBeLessThan(3);
    expect(Math.abs(equatorial - 8192 / 2 * slow[1] / 16)).toBeLessThan(3);
    // For equal travel distances the crossing rate is population times speed.
    const crossingRatio = polar * fast[0] / (equatorial * slow[0]);
    expect(crossingRatio).toBeCloseTo(fast[1] * fast[0] / (slow[1] * slow[0]), 2);
  });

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
