import { describe, expect, it } from 'vitest';
import { parseDateInputToJulian } from '../../../constants';
import { IGRF_RADIUS_KM, mainField, parseShc, type MainField } from './igrf';
import { igrf14 } from './igrf14';
import text from './igrf14.shc?raw';

const RAD = Math.PI / 180;
const on = (date: string) => mainField(igrf14, parseDateInputToJulian(date)!);

/** North, east and down in nT at a geodetic place on or above WGS84. */
function northEastDown(field: MainField, latitude: number, longitude: number, heightKm: number) {
  const a = 6378.137, e2 = 0.00669437999014;
  const sinLat = Math.sin(latitude * RAD), cosLat = Math.cos(latitude * RAD);
  const sinLon = Math.sin(longitude * RAD), cosLon = Math.cos(longitude * RAD);
  const n = a / Math.sqrt(1 - e2 * sinLat ** 2);
  const [x, y, z] = field.field([
    (n + heightKm) * cosLat * cosLon, (n + heightKm) * cosLat * sinLon, (n * (1 - e2) + heightKm) * sinLat,
  ], [0, 0, 0]);
  const outward = x * cosLon + y * sinLon;
  return [-sinLat * outward + cosLat * z, -sinLon * x + cosLon * y, -cosLat * outward - sinLat * z];
}

// NOAA's geomagnetic calculator, January 1, 2010, 5 km above WGS84, to 0.1 nT: latitude, longitude,
// north, east, down. A sample of the grid kept with IAGA's ppigrf. IGRF-14 keeps the definitive 2010 field.
const NOAA_2010 = [
  [80, -120, 1138.6, 509.4, 57238.4], [80, 60, 4105.5, 3036.5, 56513.5],
  [55, -60, 13470.8, -5942.4, 53053.9], [55, 120, 17518.5, -3544.6, 56912.5],
  [25, -179, 27537.4, 3804.1, 21697.8], [25, 0, 32532.9, -591.7, 19665.8],
  [0, -60, 25899.6, -6897.1, 7187.9], [0, 0, 27462.3, -2940.1, -15388.1], [0, 120, 39326.7, 654.4, -11649.5],
  [-25, -60, 19836.6, -3759.4, -10115.5], [-25, 0, 10956.5, -4257, -24628],
  [-55, 0, 13173.1, -4853.1, -24038.4], [-55, 120, 6324.8, -3735.3, -65221.8],
  [-80, -179, -7640.6, 9166.2, -59924.8], [-80, 60, 4677.3, -17130.2, -49349.9],
];

// IAGA's own Python evaluator, ppigrf, with the same IGRF-14 file: date, latitude, longitude, height, north, east, down.
const PPIGRF: [string, number, number, number, number, number, number][] = [
  ['1957-10-04', -26, -60, 0, 23423.74, -699.38, -8499.36],
  ['1957-10-04', 51.6, 20, 420, 16024.99, -120.86, 36782.94],
  ['2026-12-24', 40.02, -105.27, 1.6, 20569.72, 2757.94, 46632.36],
  ['2026-12-24', -22, -60, 415, 16375.82, -3834.94, -8521.29],
  ['2026-12-24', 89.5, -150, 800, -513.01, -353.98, 41140.16],
  ['2026-12-24', -89.5, 77, 800, -3909.26, -9539.45, -36364.25],
  ['2026-12-24', 10, -75, 20180, 373.57, -9.46, 256.64],
  ['2026-12-24', 0, -105, 35786, 99.38, 8.76, 28.11],
  ['2029-07-01', -51.6, -100, 420, 16034.41, 7712.71, -26066.85],
];

describe('IGRF-14 main field', () => {
  it('matches NOAA to the last digit it prints', () => {
    const field = on('2010-01-01');
    for (const [latitude, longitude, ...expected] of NOAA_2010) {
      northEastDown(field, latitude, longitude, 5).forEach((value, i) =>
        expect(Math.abs(value - expected[i]), `${latitude}, ${longitude}`).toBeLessThan(0.051));
    }
  });

  it('matches IAGA’s evaluator from the ground to geostationary orbit, between and after its epochs', () => {
    for (const [date, latitude, longitude, height, ...expected] of PPIGRF) {
      northEastDown(on(date), latitude, longitude, height).forEach((value, i) =>
        expect(Math.abs(value - expected[i]), `${date}, ${latitude}, ${longitude}`).toBeLessThan(0.2));
    }
  });

  it('is weak over South America, where a centered dipole is not', () => {
    const strength = (latitude: number, longitude: number) => Math.hypot(...northEastDown(on('2026-12-24'), latitude, longitude, 415));
    expect(strength(-22, -60)).toBeLessThan(19_000);
    expect(strength(22, 120)).toBeGreaterThan(1.8 * strength(-22, -60));
  });

  it('stays finite and continuous at the poles', () => {
    const field = on('2026-12-24');
    const pole = field.field([0, 0, 6771], [0, 0, 0]);
    const beside = field.field([1e-6, -1e-6, 6771], [0, 0, 0]);
    pole.forEach((value, i) => expect(value).toBeCloseTo(beside[i], 4));
    expect(Math.hypot(...pole)).toBeGreaterThan(45_000);
  });

  it('falls off as a dipole when cut at degree 1', () => {
    const field = on('2025-01-01');
    const near = Math.hypot(...field.field([IGRF_RADIUS_KM, 0, 0], [0, 0, 0], 1));
    expect(near / Math.hypot(...field.field([2 * IGRF_RADIUS_KM, 0, 0], [0, 0, 0], 1))).toBeCloseTo(8, 9);
  });

  it('holds the last covered year and says so', () => {
    expect(on('2026-12-24').covered).toBe(true);
    const later = on('2050-01-01');
    expect(later.covered).toBe(false);
    expect(later.year).toBe(2030);
    expect(on('1850-01-01').year).toBe(1900);
  });

  it('refuses a damaged file and a position at the center', () => {
    expect(() => parseShc(text.split('\n').slice(0, -3).join('\n'))).toThrow('complete degree 13');
    expect(() => on('2025-01-01').field([0, 0, 0], [0, 0, 0])).toThrow(RangeError);
  });
});
