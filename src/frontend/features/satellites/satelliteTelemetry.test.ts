import { describe, expect, it } from 'vitest';
import { spacecraftModelById } from './models/spacecraftCatalog';
import { spacecraftProperties } from './models/spacecraftModel';
import { SPACE_WEATHER_HIGH, SPACE_WEATHER_LOW, SPACE_WEATHER_MODERATE } from './physics/atmosphere';
import { type MeanElements } from './physics/averaged';
import {
  formatAcceleration, formatAxisRate, observedAxisRateKmPerDay, SatelliteTelemetryModel
} from './satelliteTelemetry';

const JD = 2_461_400.5;
const DEG = Math.PI / 180;
const iss: MeanElements = {
  epochJd: JD, aKm: 6_795, e: 0.0005, iRad: 51.64 * DEG, raanRad: 2.1, argPeriapsisRad: 0.4, meanAnomalyRad: 1.2
};
const geo: MeanElements = {
  epochJd: JD, aKm: 42_164.2, e: 0.0002, iRad: 0.05 * DEG, raanRad: 1, argPeriapsisRad: 0.3, meanAnomalyRad: 2
};

describe('SatelliteTelemetryModel', () => {
  const issCraft = spacecraftProperties(spacecraftModelById('iss'));
  const comsat = spacecraftProperties(spacecraftModelById('geo-comsat'));

  it('reports the ISS orbit: altitude, speed, period and a force ranking led by gravity, J2, then drag or the tides', () => {
    const figures = new SatelliteTelemetryModel(SPACE_WEATHER_MODERATE).at(iss, issCraft);
    expect(figures.altitudeKm).toBeGreaterThan(400);
    expect(figures.altitudeKm).toBeLessThan(440);
    expect(figures.speedKmS).toBeCloseTo(7.66, 1);
    expect(figures.periodMin).toBeCloseTo(92.9, 0);
    expect(figures.inclinationDeg).toBeCloseTo(51.64, 10);
    const { budget } = figures;
    expect(budget.centralMS2).toBeCloseTo(8.63, 1);
    expect(budget.j2MS2 / budget.centralMS2).toBeGreaterThan(5e-4);
    expect(budget.j2MS2 / budget.centralMS2).toBeLessThan(3e-3);
    expect(budget.j2MS2).toBeGreaterThan(budget.higherHarmonicsMS2);
    expect(budget.higherHarmonicsMS2).toBeGreaterThan(budget.moonMS2);
    expect(budget.moonMS2).toBeGreaterThan(budget.sunMS2);
    expect(budget.dragMS2).toBeGreaterThan(budget.radiationPressureMS2);
    expect(budget.dragMS2).toBeGreaterThan(1e-7);
    expect(budget.dragMS2).toBeLessThan(1e-4);
  });

  it('gives an ISS decay of tens to hundreds of metres a day that grows with solar activity', () => {
    const rate = (weather: typeof SPACE_WEATHER_LOW) => new SatelliteTelemetryModel(weather).at(iss, issCraft).axisRateKmPerDay;
    const [low, moderate, high] = [rate(SPACE_WEATHER_LOW), rate(SPACE_WEATHER_MODERATE), rate(SPACE_WEATHER_HIGH)];
    // About 110 m a day at moderate activity. Adding each part's own shadow, with none hiding another, gave 170.
    expect(moderate).toBeLessThan(-0.08);
    expect(moderate).toBeGreaterThan(-0.15);
    expect(low).toBeGreaterThan(moderate);
    expect(moderate).toBeGreaterThan(high);
    expect(high / low).toBeGreaterThan(5);
  });

  it('follows a change of solar activity without a new model', () => {
    const model = new SatelliteTelemetryModel(SPACE_WEATHER_LOW);
    const quiet = model.at(iss, issCraft).budget.densityKgM3;
    model.setWeather(SPACE_WEATHER_HIGH);
    expect(model.at(iss, issCraft).budget.densityKgM3).toBeGreaterThan(5 * quiet);
  });

  it('finds no air at the geostationary belt: the Moon, the Sun and sunlight pressure are what is left', () => {
    const figures = new SatelliteTelemetryModel(SPACE_WEATHER_HIGH).at(geo, comsat);
    const { budget } = figures;
    expect(figures.altitudeKm).toBeGreaterThan(35_700);
    expect(figures.altitudeKm).toBeLessThan(35_900);
    expect(figures.periodMin / 60).toBeCloseTo(23.934, 2);
    expect(budget.dragMS2).toBe(0);
    expect(budget.densityKgM3).toBe(0);
    expect(budget.centralMS2).toBeCloseTo(0.2242, 3);
    // Tides at 42,164 km: the Moon near 7e-6 m/s2 and the Sun near 3e-6, each within a factor of two with geometry.
    expect(budget.moonMS2).toBeGreaterThan(3e-6);
    expect(budget.moonMS2).toBeLessThan(2e-5);
    expect(budget.sunMS2).toBeGreaterThan(1.5e-6);
    expect(budget.sunMS2).toBeLessThan(8e-6);
    expect(budget.j2MS2).toBeGreaterThan(budget.moonMS2);
    expect(Math.abs(figures.axisRateKmPerDay)).toBeLessThan(0.2);
  });
});

describe('observedAxisRateKmPerDay', () => {
  it('turns a rising mean motion into a falling orbit: da/dt = -(2a / 3n) dn/dt', () => {
    // 15.5 rev/day rising by 2e-4 rev/day² at 6795 km: -58 m a day.
    expect(observedAxisRateKmPerDay(6_795, 15.5, 2e-4)).toBeCloseTo(-0.05845, 4);
    expect(observedAxisRateKmPerDay(6_795, 15.5, 0)).toBeCloseTo(0, 12);
    expect(observedAxisRateKmPerDay(6_795, 15.5, -2e-4)).toBeGreaterThan(0);
  });
});

describe('number formats', () => {
  it('writes accelerations in plain decimals or powers of ten', () => {
    expect(formatAcceleration(8.6312)).toBe('8.63');
    expect(formatAcceleration(0.2242)).toBe('0.224');
    expect(formatAcceleration(1.234e-5)).toBe('1.2 × 10⁻⁵');
    expect(formatAcceleration(9.97e-7)).toBe('1.0 × 10⁻⁶');
    expect(formatAcceleration(3.4e-13)).toBe('3.4 × 10⁻¹³');
    expect(formatAcceleration(0)).toBe('0');
  });

  it('writes orbit decay in the unit that keeps a few digits, with a true minus sign', () => {
    expect(formatAxisRate(-0.1014)).toBe('−101 m/day');
    expect(formatAxisRate(-0.00231)).toBe('−2.31 m/day');
    expect(formatAxisRate(0.000004)).toBe('+4.0 mm/day');
    expect(formatAxisRate(0.00025)).toBe('+250 mm/day');
    expect(formatAxisRate(-0.0000004)).toBe('0 m/day');
    expect(formatAxisRate(-2.5)).toBe('−2.50 km/day');
    expect(formatAxisRate(0)).toBe('0 m/day');
    expect(formatAxisRate(Number.NaN)).toBe('not available');
  });
});
