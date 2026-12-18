import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { insideMagnetopause, magnetopause, radiusAtCos } from './boundary';

const nominal = { speedKmS: 400, densityCm3: 5, bzNt: 0 };

describe('Shue 1998 magnetopause', () => {
  it('uses proton momentum flux in nPa, linear in density and quadratic in speed', () => {
    const { pressureNPa } = magnetopause(nominal);
    expect(pressureNPa).toBeCloseTo(1.33809754076, 11);
    expect(magnetopause({ ...nominal, densityCm3: 10 }).pressureNPa).toBeCloseTo(2 * pressureNPa, 11);
    expect(magnetopause({ ...nominal, speedKmS: 800 }).pressureNPa).toBeCloseTo(4 * pressureNPa, 11);
  });

  it('reduces to the analytic coefficients when P = 1 nPa and Bz = −8.14 nT', () => {
    const densityCm3 = 1 / (1.67262192595e-6 * 500 ** 2);
    const boundary = magnetopause({ speedKmS: 500, densityCm3, bzNt: -8.14 });
    expect(boundary.noseRe).toBeCloseTo(10.22, 12);
    expect(boundary.alpha).toBeCloseTo(0.63698, 12);
  });

  it('reproduces the published Shue estimate for 17 March 2015, 16–17 UT', () => {
    // Le et al. (2016), §4, https://doi.org/10.1002/2016GL068257
    // Choose a proton density to reproduce the reported 10.53 nPa at 700 km/s.
    const densityCm3 = 10.53 / (1.67262192595e-6 * 700 ** 2);
    const boundary = magnetopause({ speedKmS: 700, densityCm3, bzNt: -15.8 });
    expect(boundary.noseRe).toBeCloseTo(6.35, 2);
    expect(Math.abs(boundary.alpha - 0.729)).toBeLessThan(0.001);
  });

  // Independent evaluations of NOAA MAG ATBD §3.4.2.3, Eq. 3.
  it.each([
    [280, 1, 15, 15.657973178, 0.451840456, 21.416725746],
    [400, 5, 0, 10.895546229, 0.584054184, 16.333032876],
    [900, 30, -20, 5.112534428, 0.784020132, 8.803387580],
  ])('fits %i km/s, %i protons/cm³ and %i nT', (speedKmS, densityCm3, bzNt, nose, alpha, flank) => {
    const boundary = magnetopause({ speedKmS, densityCm3, bzNt });
    expect(boundary.noseRe).toBeCloseTo(nose, 8);
    expect(boundary.alpha).toBeCloseTo(alpha, 8);
    expect(radiusAtCos(boundary, 0)).toBeCloseTo(flank, 8);
  });

  it('compresses the nose and increases the flaring exponent for southward IMF at fixed pressure', () => {
    const north = magnetopause({ ...nominal, bzNt: 10 });
    const south = magnetopause({ ...nominal, bzNt: -10 });
    expect(south.pressureNPa).toBe(north.pressureNPa);
    expect(south.noseRe).toBeLessThan(north.noseRe);
    expect(south.alpha).toBeGreaterThan(north.alpha);
    expect(magnetopause({ ...nominal, speedKmS: 800, bzNt: -10 }).noseRe).toBeLessThan(south.noseRe);
  });

  it('rejects invalid input instead of extrapolating beyond the simulator range', () => {
    for (const invalid of [
      { speedKmS: 279 }, { speedKmS: 901 }, { speedKmS: NaN },
      { densityCm3: 0 }, { densityCm3: 31 }, { densityCm3: Infinity },
      { bzNt: -21 }, { bzNt: 16 }, { bzNt: NaN },
    ]) {
      expect(() => magnetopause({ ...nominal, ...invalid })).toThrow(RangeError);
    }
  });
});

describe('magnetopause geometry', () => {
  const boundary = magnetopause(nominal);

  it('places the nose on +X and leaves the antisolar axis open through the scene', () => {
    expect(radiusAtCos(boundary, 1)).toBe(boundary.noseRe);
    expect(insideMagnetopause(boundary, new Vector3())).toBe(true);
    expect(insideMagnetopause(boundary, new Vector3(boundary.noseRe, 0, 0))).toBe(true);
    expect(insideMagnetopause(boundary, new Vector3(boundary.noseRe + 1e-6, 0, 0))).toBe(false);
    expect(insideMagnetopause(boundary, new Vector3(-100, 0, 0))).toBe(true);
    expect(radiusAtCos(boundary, -1)).toBeGreaterThan(100);
    expect(Number.isFinite(radiusAtCos(boundary, -1))).toBe(true);
  });

  it('includes the nightside surface after a round trip through Cartesian coordinates', () => {
    const surface = new Vector3(-0.6, 0.8, 0).multiplyScalar(radiusAtCos(boundary, -0.6));
    expect(insideMagnetopause(boundary, surface)).toBe(true);
  });

  it('classifies points on either side of the nightside flank across meridians', () => {
    const flank = radiusAtCos(boundary, -0.5);
    expect(flank).toBeCloseTo(24.484129324, 8);
    for (const yz of [[1, 0], [0, -1], [-0.8, 0.6]]) {
      const point = new Vector3(-0.5, yz[0] * Math.sqrt(0.75), yz[1] * Math.sqrt(0.75));
      expect(insideMagnetopause(boundary, point.clone().multiplyScalar(flank - 1e-6))).toBe(true);
      expect(insideMagnetopause(boundary, point.clone().multiplyScalar(flank + 1e-6))).toBe(false);
    }
  });

  it('tolerates cosine roundoff and excludes nonfinite positions', () => {
    expect(radiusAtCos(boundary, 1 + Number.EPSILON)).toBe(boundary.noseRe);
    expect(radiusAtCos(boundary, -1 - Number.EPSILON)).toBe(radiusAtCos(boundary, -1));
    expect(() => radiusAtCos(boundary, NaN)).toThrow(RangeError);
    expect(insideMagnetopause(boundary, new Vector3(Infinity, 0, 0))).toBe(false);
    expect(insideMagnetopause(boundary, new Vector3(0, NaN, 0))).toBe(false);
  });
});
