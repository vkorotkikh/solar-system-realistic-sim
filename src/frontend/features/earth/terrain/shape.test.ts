import { describe, expect, it } from 'vitest';
import { geodetic, surfacePoint } from './shape';

// WGS84 radii (as used in the source terrain): a = 6,378.137 km at the equator, b = 6,356.752 km at the poles.
const length = (p: readonly number[]) => Math.hypot(...p);

describe('surfacePoint: a direction (the local vertical) and a height to a position on the ellipsoid', () => {
  it('is 6,378.137 km out at the equator and 6,356.752 km at the poles', () => {
    expect(length(surfacePoint([1, 0, 0]))).toBeCloseTo(6378.137, 9);
    expect(length(surfacePoint([0, 0, -1]))).toBeCloseTo(6378.137, 9);
    const north = surfacePoint([0, 1, 0]);
    expect(north[0]).toBe(0);
    expect(north[1]).toBeCloseTo(6356.752, 9);
    expect(north[2]).toBe(0);
    expect(surfacePoint([0, -1, 0])[1]).toBeCloseTo(-6356.752, 9);
  });

  it('has the given direction as its surface normal, so the direction is the local vertical', () => {
    // The ellipsoid's normal at P is along (x / a^2, y / b^2, z / a^2).
    const n = [0.48, 0.6, 0.64];
    const [x, y, z] = surfacePoint(n);
    const normal = [x / 6378.137 ** 2, y / 6356.752 ** 2, z / 6378.137 ** 2];
    const k = length(normal);
    normal.forEach((c, i) => expect(c / k).toBeCloseTo(n[i], 12));
    expect(x ** 2 / 6378.137 ** 2 + y ** 2 / 6356.752 ** 2 + z ** 2 / 6378.137 ** 2).toBeCloseTo(1, 12);
  });

  it('adds height along the direction', () => {
    const n = [0, 0.6, 0.8];
    const ground = surfacePoint(n), high = surfacePoint(n, 8.849);
    high.forEach((c, i) => expect(c - ground[i]).toBeCloseTo(8.849 * n[i], 9));
  });

  it('is a sphere when both radii are equal', () => {
    const p = surfacePoint([0, 0.6, 0.8], 2, { equatorialKm: 6371, polarKm: 6371 });
    [0, 0.6 * 6373, 0.8 * 6373].forEach((c, i) => expect(p[i]).toBeCloseTo(c, 9));
  });
});

// A repeatable spread of unit directions, poles and equator included, and heights from -11 to 9 km.
function* places(count: number) {
  let seed = 7;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  yield [[0, 1, 0], 9] as const;
  yield [[0, -1, 0], -11] as const;
  yield [[1, 0, 0], 0] as const;
  for (let k = 3; k < count; k++) {
    const y = 2 * random() - 1, lon = 2 * Math.PI * random(), r = Math.sqrt(1 - y * y);
    yield [[r * Math.sin(lon), y, r * Math.cos(lon)], -11 + 20 * random()] as const;
  }
}

describe('geodetic: a position back to its direction (the local vertical) and height', () => {
  it('returns the direction and height surfacePoint was given, within 1 mm, at 1,000 places', () => {
    let worstHeight = 0, worstGround = 0;
    for (const [n, heightKm] of places(1000)) {
      const back = geodetic(surfacePoint(n, heightKm));
      worstHeight = Math.max(worstHeight, Math.abs(back.heightKm - heightKm));
      worstGround = Math.max(worstGround, 6378.137 * Math.hypot(...back.n.map((c, i) => c - n[i])));
    }
    expect(worstHeight).toBeLessThan(1e-6);
    expect(worstGround).toBeLessThan(1e-6);
  });

  it('is the direction and the distance less the radius when both radii are equal', () => {
    const sphere = { equatorialKm: 6371, polarKm: 6371 };
    const back = geodetic([3000, -4000, 6000], sphere);
    const length = Math.hypot(3000, 4000, 6000);
    [3000 / length, -4000 / length, 6000 / length].forEach((c, i) => expect(back.n[i]).toBeCloseTo(c, 12));
    expect(back.heightKm).toBeCloseTo(length - 6371, 9);
  });
});
