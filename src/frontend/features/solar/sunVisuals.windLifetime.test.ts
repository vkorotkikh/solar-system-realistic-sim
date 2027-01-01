import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Vector3, type BufferAttribute, type Points, type PointsMaterial } from 'three';
import { AU_KM, DAY_SECONDS, J2000_JD } from '../../../constants';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { createSolarWindLayer, updateSolarWindLayer } from './sunVisuals';

const CAPACITY = 8192;
const SOURCE_AU = 2.5 * SOLAR_RADIUS_AU;
const OUTER_AU = 3;

// A single cell per hemisphere makes each tracer's speed identifiable from
// its rendered latitude, independently of the sampler and flight cache.
function grid(south: number | null, north: number | null) {
  const cells = [south, north].map(speed => speed === null ? null : [speed, 16]);
  return { heliosphere: { parker_spiral: {
    lines: [], wind_grid: { rows: 2, columns: 1, cells }
  } } };
}

describe('solar wind grid population over time', () => {
  let layer: Points;

  function at(source: ReturnType<typeof grid> | null, jd: number, seconds: number) {
    updateSolarWindLayer(layer, source, SOLAR_RADIUS_AU, seconds, null, jd);
  }

  beforeEach(() => {
    layer = createSolarWindLayer();
  });

  afterEach(() => {
    const material = layer.material as PointsMaterial;
    material.alphaMap?.dispose();
    material.dispose();
    layer.geometry.dispose();
  });

  it('moves every slot at its own speed at 1× and +4 d/s and recycles the entire population', () => {
    const source = grid(265, 850);
    at(source, J2000_JD, 0);
    const positions = layer.geometry.getAttribute('position') as BufferAttribute;
    const previous = Array.from({ length: CAPACITY }, (_, i) => new Vector3().fromBufferAttribute(positions, i));
    expect(previous.some(p => p.z < 0)).toBe(true);
    expect(previous.some(p => p.z > 0)).toBe(true);
    const recycled = new Set<number>();
    const next = new Vector3();
    let jd = J2000_JD;
    let elapsed = 0;
    function advance(realSeconds: number, rate: number) {
      const seconds = realSeconds * rate;
      elapsed += realSeconds;
      jd += seconds / DAY_SECONDS;
      const version = positions.version;
      at(source, jd, elapsed);
      expect(layer.visible).toBe(true);
      expect(layer.geometry.drawRange).toEqual({ start: 0, count: CAPACITY });
      expect(layer.geometry.getAttribute('position')).toBe(positions);
      expect(positions.version).toBeGreaterThan(version);
      let maxError = 0;
      previous.forEach((before, i) => {
        next.fromBufferAttribute(positions, i);
        const step = (before.z < 0 ? 265 : 850) * seconds / AU_KM;
        const from = before.length();
        const to = next.length();
        if (to < from) {
          recycled.add(i);
          const travel = OUTER_AU - from + to - SOURCE_AU;
          maxError = Math.max(maxError, Math.abs(travel - step));
        } else {
          maxError = Math.max(maxError, next.distanceTo(before.setLength(from + step)));
        }
        before.copy(next);
      });
      // Two Float32 positions at up to 3 AU. Even the smallest 1× step
      // exceeds this tolerance by a factor of five.
      expect(maxError).toBeLessThan(3.5e-7);
    }
    advance(1, 1);
    advance(1 / 60, 4 * DAY_SECONDS);
    // Twenty days covers even a 265 km/s parcel launched at the first frame.
    for (let i = 0; i < 5; i++) advance(1, 4 * DAY_SECONDS);
    expect(recycled.size).toBe(CAPACITY);
  });

  it('retires old launches on crossing and reuses buffers through pause, withdrawal and reverse', () => {
    const south = grid(400, null);
    const north = grid(null, 400);
    at(south, J2000_JD, 0);
    const position = layer.geometry.getAttribute('position');
    const buffers = Object.entries(layer.geometry.attributes).map(([name, attr]) => [name, attr.array] as const);
    const count = CAPACITY / 2;
    const initial = position.array.slice(0, count * 3);
    expect(layer.geometry.drawRange.count).toBe(count);
    const radii = Array.from({ length: count }, (_, i) => new Vector3().fromBufferAttribute(position, i).length());
    const oldest = radii.indexOf(Math.max(...radii));
    const remaining = (OUTER_AU - radii[oldest]) * AU_KM / 400;

    at(north, J2000_JD, 30);
    expect(position.array.slice(0, count * 3)).toEqual(initial);
    at(north, J2000_JD + (remaining - 0.5) / DAY_SECONDS, 31);
    expect(position.getZ(oldest)).toBeLessThan(0);
    at(north, J2000_JD + (remaining + 0.5) / DAY_SECONDS, 32);
    expect(position.getZ(oldest)).toBeGreaterThan(0);
    expect(new Vector3().fromBufferAttribute(position, oldest).length()).toBeCloseTo(SOURCE_AU + 200 / AU_KM, 6);

    at(north, J2000_JD + 16, 36);
    expect(Math.min(...Array.from({ length: count }, (_, i) => position.getZ(i)))).toBeGreaterThan(0);
    at(null, J2000_JD + 16, 37);
    expect(layer.visible).toBe(false);
    expect(layer.geometry.drawRange.count).toBe(0);
    at(south, J2000_JD + 16, 38);
    at(south, J2000_JD, 42);
    expect(layer.visible).toBe(true);
    expect(layer.geometry.drawRange.count).toBe(count);
    for (const [name, array] of buffers) expect(layer.geometry.getAttribute(name).array).toBe(array);
    expect(position.array.slice(0, count * 3)).toEqual(initial);
  });
});
