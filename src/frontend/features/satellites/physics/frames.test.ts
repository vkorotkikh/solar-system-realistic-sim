import { describe, expect, it } from 'vitest';
import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_ROTATION_DEG_PER_DAY, J2000_JD, OBLIQUITY_J2000_RAD, WGS84_FLATTENING } from './constants';
import {
  earthRotationAngleRad,
  ecefToEci,
  eciToEcef,
  eciToEcliptic,
  eclipticToEci,
  geodeticAltitudeKm,
  geodeticFromEcef,
  localSolarTimeHours
} from './frames';
import { distance, type Vec3 } from './vec';

const DEG = Math.PI / 180;

describe('Earth rotation', () => {
  it('puts Greenwich at right ascension 280.147 deg at J2000, as src/data/planets.ts does', () => {
    expect(earthRotationAngleRad(J2000_JD) / DEG).toBeCloseTo(280.147, 9);
    const greenwich = ecefToEci([0, 0, 0], [EARTH_EQUATORIAL_RADIUS_KM, 0, 0], J2000_JD);
    expect((Math.atan2(greenwich[1], greenwich[0]) / DEG + 360) % 360).toBeCloseTo(280.147, 9);
  });

  it('turns once per stellar day at the IAU rate, also decades from the epoch', () => {
    const stellarDay = 360 / EARTH_ROTATION_DEG_PER_DAY;
    const jd = J2000_JD + 9_855.25;
    const turned = earthRotationAngleRad(jd + stellarDay) - earthRotationAngleRad(jd);
    expect(Math.abs(Math.sin(turned))).toBeLessThan(1e-8);
    // The Earth's rotation period against the stars is 86164.0989 s (IERS).
    expect(Math.abs(stellarDay * 86_400 - 86_164.0989)).toBeLessThan(0.005);
  });

  it('round-trips between the inertial and the Earth-fixed frame', () => {
    const r: Vec3 = [-4_321.5, 5_210.25, 1_234.75];
    const jd = J2000_JD + 9_490.3;
    const back = ecefToEci([0, 0, 0], eciToEcef([0, 0, 0], r, jd), jd);
    expect(distance(back, r)).toBeLessThan(1e-9);
    expect(eciToEcef([0, 0, 0], r, jd)[2]).toBe(r[2]);
  });
});

describe('ecliptic and equatorial J2000', () => {
  it('tilts the equatorial pole by the J2000 obliquity, matching toEcliptic in the satellite layer', () => {
    const pole = eciToEcliptic([0, 0, 0], [0, 0, 1]);
    expect(pole[0]).toBe(0);
    expect(pole[1]).toBeCloseTo(Math.sin(OBLIQUITY_J2000_RAD), 15);
    expect(pole[2]).toBeCloseTo(Math.cos(OBLIQUITY_J2000_RAD), 15);
    expect(OBLIQUITY_J2000_RAD / DEG).toBeCloseTo(23.4392911, 7);
  });

  it('round-trips', () => {
    const r: Vec3 = [0.3, -0.8, 0.52];
    expect(distance(eclipticToEci([0, 0, 0], eciToEcliptic([0, 0, 0], r)), r)).toBeLessThan(1e-15);
  });
});

describe('WGS84 geodetic coordinates', () => {
  function fromGeodetic(latitudeDeg: number, longitudeDeg: number, altitudeKm: number): Vec3 {
    const e2 = WGS84_FLATTENING * (2 - WGS84_FLATTENING);
    const lat = latitudeDeg * DEG;
    const lon = longitudeDeg * DEG;
    const primeVertical = EARTH_EQUATORIAL_RADIUS_KM / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
    return [
      (primeVertical + altitudeKm) * Math.cos(lat) * Math.cos(lon),
      (primeVertical + altitudeKm) * Math.cos(lat) * Math.sin(lon),
      (primeVertical * (1 - e2) + altitudeKm) * Math.sin(lat)
    ];
  }

  it.each([
    [0, 0, 400],
    [45, 30, 400],
    [-51.6, -120, 408],
    [89.9, 10, 800],
    [-89.999, 170, 0],
    [28.5, -80.6, 35_786],
    [60, 100, 0]
  ])('recovers latitude %d deg, longitude %d deg, height %d km', (latitudeDeg, longitudeDeg, altitudeKm) => {
    const geodetic = geodeticFromEcef(fromGeodetic(latitudeDeg, longitudeDeg, altitudeKm));
    expect(geodetic.latitudeRad / DEG).toBeCloseTo(latitudeDeg, 9);
    expect(geodetic.longitudeRad / DEG).toBeCloseTo(longitudeDeg, 9);
    expect(geodetic.altitudeKm).toBeCloseTo(altitudeKm, 7);
  });

  it('measures height from the ellipsoid: 21.385 km more over the pole than over the equator', () => {
    const range = EARTH_EQUATORIAL_RADIUS_KM + 400;
    expect(geodeticAltitudeKm([range, 0, 0])).toBeCloseTo(400, 9);
    expect(geodeticAltitudeKm([0, 0, range]) - 400).toBeCloseTo(EARTH_EQUATORIAL_RADIUS_KM * WGS84_FLATTENING, 9);
    expect(EARTH_EQUATORIAL_RADIUS_KM * WGS84_FLATTENING).toBeCloseTo(21.3847, 4);
  });
});

describe('local solar time', () => {
  it('is noon under the Sun, midnight opposite, and 18 h a quarter turn east', () => {
    const sun: Vec3 = [1.2e8, 0.9e8, 0.3e8];
    const sunAngle = Math.atan2(sun[1], sun[0]);
    const at = (angle: number): Vec3 => [7_000 * Math.cos(angle), 7_000 * Math.sin(angle), 1_000];
    expect(localSolarTimeHours(at(sunAngle), sun)).toBeCloseTo(12, 9);
    expect(localSolarTimeHours(at(sunAngle + Math.PI), sun) % 24).toBeCloseTo(0, 9);
    expect(localSolarTimeHours(at(sunAngle + Math.PI / 2), sun)).toBeCloseTo(18, 9);
    expect(localSolarTimeHours(at(sunAngle - Math.PI / 2), sun)).toBeCloseTo(6, 9);
  });
});
