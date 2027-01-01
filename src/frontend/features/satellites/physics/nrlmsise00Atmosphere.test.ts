import { describe, expect, it } from 'vitest';
import { julianDateFromUnixMs, utcJulianDateToTdb } from '../../../../constants';
import {
  EXPONENTIAL_ATMOSPHERE, SPACE_WEATHER_HIGH, SPACE_WEATHER_LOW, SPACE_WEATHER_MODERATE,
  type SpaceWeather
} from './atmosphere';
import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2 } from './constants';
import { createForceModel } from './forceModel';
import { earthRotationAngleRad } from './frames';
import { nrlmsise00DensityKgM3 } from './nrlmsise00';
import { createNrlmsise00Atmosphere } from './nrlmsise00Atmosphere';
import { sunPositionEciKm } from './sunMoon';
import { type Vec3 } from './vec';

const DEG = Math.PI / 180;

function tdbFromUtc(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(year, month - 1, day, hour, minute, second)));
}

/** A point over the equator at a given height and local solar time. */
function overEquator(sunKm: Vec3, altitudeKm: number, localTimeHours: number): Vec3 {
  const rightAscension = Math.atan2(sunKm[1], sunKm[0]) + ((localTimeHours - 12) * Math.PI) / 12;
  const range = EARTH_EQUATORIAL_RADIUS_KM + altitudeKm;
  return [range * Math.cos(rightAscension), range * Math.sin(rightAscension), 0];
}

describe('NRLMSISE-00 behind the atmosphere interface', () => {
  const atmosphere = createNrlmsise00Atmosphere();
  const jd = tdbFromUtc(2025, 3, 20, 12);
  const sun = sunPositionEciKm([0, 0, 0], jd);

  it('hands the model the day of year, UT, geodetic place and local solar time of the sim', () => {
    expect(atmosphere.name).toBe('NRLMSISE-00');
    const r = overEquator(sun, 400, 15);
    // 20 March 2025 is day 79; noon UT; over the equator at 3 pm local time. The
    // longitude is the point's right ascension less that of the sim's Greenwich.
    const rightAscension = Math.atan2(r[1], r[0]);
    const longitude = Math.atan2(Math.sin(rightAscension - earthRotationAngleRad(jd)), Math.cos(rightAscension - earthRotationAngleRad(jd)));
    const direct = nrlmsise00DensityKgM3(79, 43_200, 400, 0, longitude / DEG, 15, 140, 140, 15);
    const viaAdapter = atmosphere.densityKgM3(jd, r, sun, SPACE_WEATHER_MODERATE);
    expect(Math.abs(viaAdapter / direct - 1)).toBeLessThan(1e-7);
    // At noon UT, 3 pm local time is 45 deg east, as far as this Earth model and the equation of time allow.
    expect(Math.abs(longitude / DEG - 45)).toBeLessThan(3);
  });

  it('gives a few 1e-12 kg/m³ at 400 km in moderate activity, within a factor of two of the static table', () => {
    const density = atmosphere.densityKgM3(jd, overEquator(sun, 400, 15), sun, SPACE_WEATHER_MODERATE);
    expect(density).toBeGreaterThan(2e-12);
    expect(density).toBeLessThan(8e-12);
    const table = EXPONENTIAL_ATMOSPHERE.densityKgM3(jd, overEquator(sun, 400, 15), sun, SPACE_WEATHER_MODERATE);
    expect(table).toBeCloseTo(3.725e-12, 15);
    expect(density / table).toBeGreaterThan(0.5);
    expect(density / table).toBeLessThan(2);
  });

  it('thickens tenfold and more from a quiet Sun to an active one, and thins with height', () => {
    const at = (altitudeKm: number, weather: SpaceWeather) => atmosphere.densityKgM3(jd, overEquator(sun, altitudeKm, 15), sun, weather);
    const low = at(400, SPACE_WEATHER_LOW);
    const moderate = at(400, SPACE_WEATHER_MODERATE);
    const high = at(400, SPACE_WEATHER_HIGH);
    expect(low).toBeLessThan(moderate);
    expect(moderate).toBeLessThan(high);
    expect(high / low).toBeGreaterThan(10);
    expect(high / low).toBeLessThan(100);
    let previous = Infinity;
    for (const altitudeKm of [200, 300, 400, 500, 600, 800, 1_000]) {
      const density = at(altitudeKm, SPACE_WEATHER_MODERATE);
      expect(density).toBeLessThan(previous);
      expect(density).toBeGreaterThan(0);
      previous = density;
    }
    // 200 km: a few 1e-10 kg/m³ whatever the Sun does.
    expect(at(200, SPACE_WEATHER_MODERATE)).toBeGreaterThan(1.5e-10);
    expect(at(200, SPACE_WEATHER_MODERATE)).toBeLessThan(5e-10);
  });

  it('is denser by day than by night: the afternoon bulge at 400 km holds two to four times the pre-dawn air', () => {
    const afternoon = atmosphere.densityKgM3(jd, overEquator(sun, 400, 15), sun, SPACE_WEATHER_MODERATE);
    const beforeDawn = atmosphere.densityKgM3(jd, overEquator(sun, 400, 4), sun, SPACE_WEATHER_MODERATE);
    expect(afternoon / beforeDawn).toBeGreaterThan(2);
    expect(afternoon / beforeDawn).toBeLessThan(4);
  });

  it('counts days from 1 January UTC, across a year end and through a leap year', () => {
    const quiet = SPACE_WEATHER_LOW;
    const check = (jdTdb: number, dayOfYear: number, secondsUt: number) => {
      const sunNow = sunPositionEciKm([0, 0, 0], jdTdb);
      const r = overEquator(sunNow, 350, 10);
      const rightAscension = Math.atan2(r[1], r[0]);
      const longitude = Math.atan2(Math.sin(rightAscension - earthRotationAngleRad(jdTdb)), Math.cos(rightAscension - earthRotationAngleRad(jdTdb)));
      const direct = nrlmsise00DensityKgM3(dayOfYear, secondsUt, 350, 0, longitude / DEG, 10, quiet.f107A, quiet.f107, quiet.ap);
      expect(Math.abs(atmosphere.densityKgM3(jdTdb, r, sunNow, quiet) / direct - 1)).toBeLessThan(1e-7);
    };
    check(tdbFromUtc(2025, 12, 31, 23, 59, 30), 365, 86_370);
    check(tdbFromUtc(2026, 1, 1, 0, 0, 30), 1, 30);
    check(tdbFromUtc(2024, 12, 31, 6), 366, 21_600);
    check(tdbFromUtc(2024, 3, 1, 6), 61, 21_600);
  });

  it('plugs into the force model: the budget reports its density and the drag that follows', () => {
    const forces = createForceModel({ atmosphere, weather: SPACE_WEATHER_HIGH });
    const r = overEquator(sun, 400, 15);
    const range = Math.hypot(r[0], r[1], r[2]);
    const speed = Math.sqrt(EARTH_MU_KM3_S2 / range);
    const v: Vec3 = [(-speed * r[1]) / range, (speed * r[0]) / range, 0];
    const station = { massKg: 420_000, dragAreaM2: 1_000, cd: 2.2, srpAreaM2: 2_500, cr: 1.3 };
    const budget = forces.budget(jd, r, v, station);
    expect(budget.densityKgM3).toBe(atmosphere.densityKgM3(jd, r, sun, SPACE_WEATHER_HIGH));
    const static400 = createForceModel().budget(jd, r, v, station);
    expect(budget.dragMS2 / static400.dragMS2).toBeCloseTo(budget.densityKgM3 / static400.densityKgM3, 9);
    expect(budget.dragMS2).toBeGreaterThan(static400.dragMS2);
  });
});
