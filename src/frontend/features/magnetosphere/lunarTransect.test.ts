import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { magnetopause } from './boundary';
import { EARTH_RADIUS_KM } from './field';
import { lunarTransect } from './lunarTransect';

const north = new Vector3(0, 0, 1);
const nominal = magnetopause({ speedKmS: 400, densityCm3: 5, bzNt: 0 });
const rangeRe = 384_400 / EARTH_RADIUS_KM;

describe('Earth to Moon straight-line snapshot', () => {
  it('subtracts both spherical radii and stops at the dayside nose', () => {
    const moon = new Vector3(rangeRe, 0, 0);
    const path = lunarTransect(moon, north, nominal)!;
    expect(path.distanceKm).toBeCloseTo(376_291.4, 3);
    expect(path.insideKm).toBeCloseTo(63_046.504, 3);
    expect(path.moonInside).toBe(false);
    expect(path.innerKm).toBeCloseTo(7_135.744, 3);
    expect(path.outerKm).toBeCloseTo(24_210.56, 3);
    expect(moon.toArray()).toEqual([rangeRe, 0, 0]);
  });

  it('stops at the near lunar surface along the open antisolar tail', () => {
    const path = lunarTransect(new Vector3(-rangeRe, 0, 0), north, nominal)!;
    expect(path.moonInside).toBe(true);
    expect(path.insideKm).toBe(path.distanceKm);
  });

  it('allows the near surface to enter the tail before the lunar center', () => {
    // Invert the Shue radius for a boundary 0.1 Re short of the center.
    const cosTheta = 2 * (nominal.noseRe / (rangeRe - 0.1)) ** (1 / nominal.alpha) - 1;
    const moon = new Vector3(cosTheta, Math.sqrt(1 - cosTheta ** 2), 0).multiplyScalar(rangeRe);
    const path = lunarTransect(moon, north, nominal)!;
    expect(path.insideKm).toBe(path.distanceKm);
    expect(path.moonInside).toBe(false);
  });

  it('intersects the flank but misses both belts over a magnetic pole', () => {
    const path = lunarTransect(new Vector3(0, 0, rangeRe), north, nominal)!;
    expect(path.insideKm).toBeCloseTo(97_689.819, 3);
    expect(path.innerKm).toBe(0);
    expect(path.outerKm).toBe(0);
  });

  it('projects L shells onto a tilted ray and clips the inner belt at the loss radius', () => {
    // At ±30° magnetic latitude, r = 0.75 L.
    const moon = new Vector3(rangeRe, 0, 0);
    const tilted = new Vector3(0.5, 0, Math.sqrt(0.75));
    const path = lunarTransect(moon, tilted, nominal)!;
    expect(path.innerKm).toBeCloseTo((2.2 * 0.75 - 1.05) * EARTH_RADIUS_KM, 5);
    expect(path.outerKm).toBeCloseTo((6.5 - 2.7) * 0.75 * EARTH_RADIUS_KM, 5);
    expect(lunarTransect(moon, tilted.clone().negate(), nominal)).toEqual(path);
  });

  it('respects the latitude envelope even where dipole field lines continue', () => {
    const tilted = new Vector3(Math.sin(0.66), 0, Math.cos(0.66));
    const path = lunarTransect(new Vector3(rangeRe, 0, 0), tilted, nominal)!;
    expect(path.innerKm).toBe(0);
    expect(path.outerKm).toBe(0);
  });

  it('clips complete L shells to the compressed nose even on the nightside', () => {
    const storm = magnetopause({ speedKmS: 900, densityCm3: 30, bzNt: -20 });
    const path = lunarTransect(new Vector3(-rangeRe, 0, 0), north, storm)!;
    expect(path.insideKm).toBe(path.distanceKm);
    expect(path.outerKm).toBeCloseTo(15_370.739, 3);
  });

  it('returns no snapshot for overlapping bodies, missing ephemerides or an invalid frame', () => {
    for (const range of [0, 1.2, NaN, Infinity]) {
      expect(lunarTransect(new Vector3(range, 0, 0), north, nominal)).toBeNull();
    }
    const moon = new Vector3(rangeRe, 0, 0);
    expect(lunarTransect(moon, new Vector3(), nominal)).toBeNull();
    expect(lunarTransect(moon, new Vector3(NaN, 0, 1), nominal)).toBeNull();
    expect(lunarTransect(moon, north, { ...nominal, noseRe: NaN })).toBeNull();
  });
});
