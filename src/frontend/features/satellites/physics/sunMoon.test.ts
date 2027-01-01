import { describe, expect, it } from 'vitest';
import { julianDateFromUnixMs, utcJulianDateToTdb } from '../../../../constants';
import { AU_KM, EARTH_EQUATORIAL_RADIUS_KM, J2000_JD } from './constants';
import { eciToEcliptic } from './frames';
import { moonPositionEciKm, sunPositionEciKm } from './sunMoon';
import { dot, norm, type Vec3 } from './vec';

const DEG = Math.PI / 180;

function jdAtUtc(year: number, month: number, day: number, hour: number, minute: number, second = 0): number {
  return utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(year, month - 1, day, hour, minute, second)));
}

function eclipticLongitudeLatitudeDeg(positionEci: Vec3): [number, number] {
  const ecliptic = eciToEcliptic([0, 0, 0], positionEci);
  return [
    (Math.atan2(ecliptic[1], ecliptic[0]) / DEG + 360) % 360,
    Math.asin(ecliptic[2] / norm(ecliptic)) / DEG
  ];
}

function separationDeg(a: Vec3, b: Vec3): number {
  return Math.acos(dot(a, b) / (norm(a) * norm(b))) / DEG;
}

describe('low-precision Sun', () => {
  it('is 0.98333 AU away at ecliptic longitude 280.38 deg at J2000.0, in the ecliptic plane', () => {
    const sun = sunPositionEciKm([0, 0, 0], J2000_JD);
    const [longitude, latitude] = eclipticLongitudeLatitudeDeg(sun);
    expect(Math.abs(norm(sun) / AU_KM - 0.98333)).toBeLessThan(2e-4);
    // Mean longitude 280.466 deg plus the equation of centre, -0.083 deg (Meeus ch. 25).
    expect(Math.abs(longitude - 280.38)).toBeLessThan(0.02);
    expect(Math.abs(latitude)).toBeLessThan(1e-9);
  });

  it('ranges between perihelion 0.9833 AU and aphelion 1.0167 AU over a year', () => {
    let nearest = Infinity;
    let farthest = 0;
    for (let day = 0; day < 366; day += 1) {
      const range = norm(sunPositionEciKm([0, 0, 0], J2000_JD + 9_131 + day)) / AU_KM;
      nearest = Math.min(nearest, range);
      farthest = Math.max(farthest, range);
    }
    expect(Math.abs(nearest - 0.9833)).toBeLessThan(3e-4);
    expect(Math.abs(farthest - 1.0167)).toBeLessThan(3e-4);
  });

  it('crosses the equator of date at the March 2025 equinox (20 March, 09:01 UTC)', () => {
    // In the J2000 frame the equinox of date has moved by the general precession,
    // 5028.8 arcsec per century: the Sun is then at J2000 longitude -0.352 deg.
    const centuries = (jdAtUtc(2025, 3, 20, 9, 1) - J2000_JD) / 36_525;
    const precessionDeg = (5_028.8 * centuries) / 3_600;
    const [longitude] = eclipticLongitudeLatitudeDeg(sunPositionEciKm([0, 0, 0], jdAtUtc(2025, 3, 20, 9, 1)));
    expect(Math.abs(longitude - 360 + precessionDeg)).toBeLessThan(0.02);
  });

  it('stands 23.44 deg north at the June 2025 solstice (21 June, 02:42 UTC)', () => {
    const sun = sunPositionEciKm([0, 0, 0], jdAtUtc(2025, 6, 21, 2, 42));
    expect(Math.abs(Math.asin(sun[2] / norm(sun)) / DEG - 23.44)).toBeLessThan(0.01);
  });
});

describe('low-precision Moon', () => {
  const start = jdAtUtc(2024, 1, 1, 0, 0);

  it('stays between 356 and 407 thousand km, 5.1 to 5.3 deg from the ecliptic at most', () => {
    let nearest = Infinity;
    let farthest = 0;
    let highest = 0;
    for (let hour = 0; hour < 2 * 365 * 24; hour += 3) {
      const moon = moonPositionEciKm([0, 0, 0], start + hour / 24);
      nearest = Math.min(nearest, norm(moon));
      farthest = Math.max(farthest, norm(moon));
      highest = Math.max(highest, Math.abs(eclipticLongitudeLatitudeDeg(moon)[1]));
    }
    expect(nearest).toBeGreaterThan(356_000);
    expect(nearest).toBeLessThan(358_500);
    expect(farthest).toBeLessThan(407_000);
    expect(farthest).toBeGreaterThan(405_500);
    expect(highest).toBeGreaterThan(5.1);
    expect(highest).toBeLessThan(5.32);
  });

  it('circles the sky in a sidereal month of 27.3217 days', () => {
    // Least-squares mean motion over eight years: the monthly swings average out.
    const times: number[] = [];
    const longitudes: number[] = [];
    let previous = eclipticLongitudeLatitudeDeg(moonPositionEciKm([0, 0, 0], start))[0];
    let unwrapped = previous;
    for (let hour = 0; hour <= 8 * 365.25 * 24; hour += 6) {
      const longitude = eclipticLongitudeLatitudeDeg(moonPositionEciKm([0, 0, 0], start + hour / 24))[0];
      unwrapped += ((longitude - previous + 540) % 360) - 180;
      previous = longitude;
      times.push(hour / 24);
      longitudes.push(unwrapped);
    }
    const meanTime = times.reduce((sum, value) => sum + value, 0) / times.length;
    const meanLongitude = longitudes.reduce((sum, value) => sum + value, 0) / longitudes.length;
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < times.length; i += 1) {
      numerator += (times[i] - meanTime) * (longitudes[i] - meanLongitude);
      denominator += (times[i] - meanTime) ** 2;
    }
    expect(Math.abs(360 / (numerator / denominator) - 27.3217)).toBeLessThan(0.002);
  });

  it('covers the Sun at the total solar eclipse of 8 April 2024 (greatest eclipse 18:17:16 UTC, gamma 0.3431)', () => {
    const jd = jdAtUtc(2024, 4, 8, 18, 17, 16);
    const moon = moonPositionEciKm([0, 0, 0], jd);
    // Gamma is the miss distance of the shadow axis in Earth radii: seen from the
    // Earth's centre the Moon is gamma * R / d from the Sun.
    const expected = (0.3431 * EARTH_EQUATORIAL_RADIUS_KM) / norm(moon) / DEG;
    expect(Math.abs(separationDeg(sunPositionEciKm([0, 0, 0], jd), moon) - expected)).toBeLessThan(0.05);
  });

  it('sits in the Earth shadow at the total lunar eclipse of 14 March 2025 (greatest 06:58:47 UTC, gamma 0.3485)', () => {
    const jd = jdAtUtc(2025, 3, 14, 6, 58, 47);
    const moon = moonPositionEciKm([0, 0, 0], jd);
    const expected = (0.3485 * EARTH_EQUATORIAL_RADIUS_KM) / norm(moon) / DEG;
    const fromShadowAxis = 180 - separationDeg(sunPositionEciKm([0, 0, 0], jd), moon);
    expect(Math.abs(fromShadowAxis - expected)).toBeLessThan(0.05);
  });
});
