import { describe, expect, it } from 'vitest';
import {
  circularSpeedKmS, debrisFluxPerM2Yr, diameterAtFluxCm, earthFocusing, grunFluxPerM2Yr, meteoroidPopulation,
  meteoroidSpeedDensity, populationFluxPerM2Yr, sphereMassG, tabulatedPopulation
} from './environment';

describe('meteoroids', () => {
  it('has a speed distribution that sums to one with a mean near 17 km/s', () => {
    let total = 0;
    let mean = 0;
    for (let v = 11; v < 73; v += 0.01) { total += meteoroidSpeedDensity(v) * 0.01; mean += v * meteoroidSpeedDensity(v) * 0.01; }
    expect(total).toBeCloseTo(1, 1);
    expect(mean / total).toBeGreaterThan(16);
    expect(mean / total).toBeLessThan(18);
  });

  it('falls with mass and follows the power law of the large ones', () => {
    // For large masses F goes as m^(-0.306 × 4.38) = m^-1.34.
    const slope = Math.log10(grunFluxPerM2Yr(1) / grunFluxPerM2Yr(0.1));
    expect(slope).toBeGreaterThan(-1.35);
    expect(slope).toBeLessThan(-1.32);
  });

  it('splits into densities without losing any: together the bands count what the flux by mass counts', () => {
    const population = meteoroidPopulation();
    const small = 1e-3;
    const all = grunFluxPerM2Yr(sphereMassG(small, 2));
    expect(populationFluxPerM2Yr(population, small) / all).toBeCloseTo(1, 6);
    let last = Infinity;
    for (let d = 1e-3; d < 10; d *= 1.1) {
      const flux = populationFluxPerM2Yr(population, d);
      expect(flux).toBeLessThanOrEqual(last);
      last = flux;
    }
  });

  it('is nearly doubled by the Earth in a low orbit', () => {
    expect(earthFocusing(415)).toBeGreaterThan(1.9);
    expect(earthFocusing(415)).toBeLessThan(2);
  });
});

describe('orbital debris', () => {
  const iss = { altitudeKm: 415, inclinationDeg: 51.6, year: 2026.98, solarFluxF107: 130 };

  it('is thinned by a strong Sun, and grows with height and time', () => {
    const base = debrisFluxPerM2Yr(0.5, iss);
    expect(debrisFluxPerM2Yr(0.5, { ...iss, solarFluxF107: 200 })).toBeLessThan(base);
    expect(debrisFluxPerM2Yr(0.5, { ...iss, altitudeKm: 600 })).toBeGreaterThan(base);
    expect(debrisFluxPerM2Yr(0.5, { ...iss, year: 2010 })).toBeLessThan(base);
  });

  it('outnumbers meteoroids at a centimetre and not at a tenth of a millimetre', () => {
    const meteoroids = meteoroidPopulation(415);
    expect(debrisFluxPerM2Yr(1, iss)).toBeGreaterThan(populationFluxPerM2Yr(meteoroids, 1));
    expect(debrisFluxPerM2Yr(0.01, iss) / populationFluxPerM2Yr(meteoroids, 0.01))
      .toBeLessThan(debrisFluxPerM2Yr(1, iss) / populationFluxPerM2Yr(meteoroids, 1));
  });

  it('orbits at 7.66 km/s at the station\'s height', () => {
    expect(circularSpeedKmS(415)).toBeCloseTo(7.665, 2);
  });
});

describe('a table in place of a formula', () => {
  const population = tabulatedPopulation('debris', 'test', [[1, 1e-6], [0.1, 1e-3]], 2.8, 'test');

  it('joins its rows in log-log and inverts', () => {
    const [band] = population.bands;
    expect(band.fluxPerM2Yr(0.1)).toBeCloseTo(1e-3, 12);
    expect(band.fluxPerM2Yr(Math.sqrt(0.1)) / Math.sqrt(1e-9)).toBeCloseTo(1, 6);
    expect(diameterAtFluxCm(band, 1e-6)).toBeCloseTo(1, 6);
  });
});
