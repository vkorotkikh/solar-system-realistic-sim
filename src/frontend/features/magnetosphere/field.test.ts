import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { surfaceUv } from '../earth/surfaceUv';
import { geodetic } from '../earth/terrain/shape';
import { dipoleFieldNt, EARTH_RADIUS_KM, EQUATORIAL_FIELD_NT, northInBodyFrame } from './field';

describe('IGRF-14 centered dipole at 2025.0', () => {
  it('locates geomagnetic north on the Earth texture', () => {
    const north = northInBodyFrame();
    expect(north.length()).toBeCloseTo(1, 14);
    expect(Math.acos(north.y) * 180 / Math.PI).toBeCloseTo(9.21064, 5);

    // Table 3 reports WGS-84 geodetic latitude. Use the surface normal for the shader UV.
    // https://link.springer.com/content/pdf/10.1186/s40623-025-02360-0.pdf#page=14
    const point = north.multiplyScalar(EARTH_RADIUS_KM);
    const [u, v] = surfaceUv(...geodetic(point.toArray()).n);
    expect((u - 0.5) * 360).toBeCloseTo(-72.76, 2);
    expect((v - 0.5) * 180).toBeCloseTo(80.85, 2);
  });

  it('recovers the signed Gauss coefficients at the geographic equator on Greenwich', () => {
    // At +Z in the mesh frame the east, north and radial terms are -h11, -g10, 2g11.
    const b = dipoleFieldNt(new Vector3(0, 0, 1), northInBodyFrame());
    expect(b.x).toBeCloseTo(-4545.5, 9);
    expect(b.y).toBeCloseTo(29350, 9);
    expect(b.z).toBeCloseTo(-2820.6, 9);
  });

  it('points north on the magnetic equator, into Earth at the north pole and out at the south pole', () => {
    expect(EARTH_RADIUS_KM).toBe(6371.2);
    expect(EQUATORIAL_FIELD_NT).toBeCloseTo(29733.365372, 6);
    const north = new Vector3(0, 0, 1);
    const equator = dipoleFieldNt(new Vector3(1, 0, 0), north);
    expect(equator).toEqual(new Vector3(0, 0, EQUATORIAL_FIELD_NT));
    for (const pole of [north, north.clone().negate()]) {
      expect(dipoleFieldNt(pole, north).dot(pole)).toBeCloseTo(-pole.z * 2 * EQUATORIAL_FIELD_NT, 9);
    }
  });

  it('scales every field component as inverse radius cubed off axis', () => {
    const north = northInBodyFrame();
    const position = new Vector3(2, -3, 1);
    const near = dipoleFieldNt(position, north);
    const far = dipoleFieldNt(position.clone().multiplyScalar(3), north);
    expect(far.distanceTo(near.divideScalar(27))).toBeLessThan(1e-12);
  });

  it('supports reusing the output vector, including either input', () => {
    const position = new Vector3(2, 3, 4);
    const north = northInBodyFrame();
    const expected = dipoleFieldNt(position, north);
    const out = new Vector3();
    expect(dipoleFieldNt(position, north, out)).toBe(out);
    expect(out).toEqual(expected);
    expect(dipoleFieldNt(position, north, position)).toEqual(expected);
    expect(dipoleFieldNt(new Vector3(2, 3, 4), north, north)).toEqual(expected);
  });

  it.each([0, NaN, Infinity, 1e-120])('rejects an invalid radius of %s Re', (r) => {
    expect(() => dipoleFieldNt(new Vector3(r, 0, 0), northInBodyFrame())).toThrow(RangeError);
  });

  it.each([0, NaN, Infinity, 2])('rejects a north vector of length %s', (n) => {
    expect(() => dipoleFieldNt(new Vector3(1, 0, 0), new Vector3(0, 0, n))).toThrow(RangeError);
  });
});
