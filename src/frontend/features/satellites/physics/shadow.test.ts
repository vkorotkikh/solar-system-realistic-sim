import { describe, expect, it } from 'vitest';
import { AU_KM, EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S, SOLAR_RADIATION_PRESSURE_N_M2 } from './constants';
import { sunlitFraction } from './shadow';
import { radiationPressureAcceleration } from './srp';
import { norm, type Vec3 } from './vec';

const SUN: Vec3 = [AU_KM, 0, 0];

/** Sunlit fraction around a circular orbit whose plane contains the Sun (beta = 0). */
function sweep(radiusKm: number, samples: number): number[] {
  return Array.from({ length: samples }, (_, index) => {
    const angle = (2 * Math.PI * (index + 0.5)) / samples;
    return sunlitFraction([radiusKm * Math.cos(angle), radiusKm * Math.sin(angle), 0], SUN);
  });
}

describe('Earth shadow', () => {
  it('is full sunlight on the day side and beside the Earth, full shadow right behind it', () => {
    expect(sunlitFraction([7_000, 0, 0], SUN)).toBe(1);
    expect(sunlitFraction([0, 7_000, 0], SUN)).toBe(1);
    expect(sunlitFraction([-7_000, 0, 0], SUN)).toBe(0);
    expect(sunlitFraction([-42_164, 0, 0], SUN)).toBe(0);
  });

  it('ends: beyond the 1.38 million km umbra the Earth only dents the Sun', () => {
    // The Earth still spans 10/11 of the solar diameter here: 17 % of the disc shows.
    const annular = sunlitFraction([-1.5e6, 0, 0], SUN);
    expect(annular).toBeGreaterThan(0.1);
    expect(annular).toBeLessThan(0.25);
    expect(sunlitFraction([-1.2e6, 0, 0], SUN)).toBe(0);
  });

  it('dims monotonically through the penumbra', () => {
    const radius = 42_164;
    let previous = 1;
    let partial = 0;
    for (let angle = 170; angle <= 180; angle += 0.01) {
      const fraction = sunlitFraction([radius * Math.cos((angle * Math.PI) / 180), radius * Math.sin((angle * Math.PI) / 180), 0], SUN);
      expect(fraction).toBeLessThanOrEqual(previous);
      if (fraction > 0 && fraction < 1) partial += 1;
      previous = fraction;
    }
    // The penumbra is one solar diameter wide, 0.53 deg, on each side of the umbra.
    expect(Math.abs(partial * 0.01 - 0.533)).toBeLessThan(0.02);
  });

  it('covers 39 % of a 400 km orbit at beta = 0', () => {
    const fractions = sweep(EARTH_EQUATORIAL_RADIUS_KM + 400, 36_000);
    const dark = fractions.filter((fraction) => fraction < 0.5).length / fractions.length;
    expect(dark).toBeGreaterThan(0.38);
    expect(dark).toBeLessThan(0.40);
    // Cylindrical estimate: asin(R / r) / pi.
    expect(Math.abs(dark - Math.asin(EARTH_EQUATORIAL_RADIUS_KM / (EARTH_EQUATORIAL_RADIUS_KM + 400)) / Math.PI)).toBeLessThan(2e-3);
  });

  it('lasts 67 minutes in umbra and 72 minutes in all at geostationary height at the equinox', () => {
    const radius = Math.cbrt(EARTH_MU_KM3_S2 / EARTH_ROTATION_RAD_S ** 2);
    const periodMinutes = (2 * Math.PI) / EARTH_ROTATION_RAD_S / 60;
    const fractions = sweep(radius, 144_000);
    const umbra = (fractions.filter((fraction) => fraction === 0).length / fractions.length) * periodMinutes;
    const any = (fractions.filter((fraction) => fraction < 1).length / fractions.length) * periodMinutes;
    expect(umbra).toBeGreaterThan(67);
    expect(umbra).toBeLessThan(68);
    expect(any).toBeGreaterThan(71);
    expect(any).toBeLessThan(73);
  });
});

describe('radiation pressure', () => {
  it('pushes away from the Sun with P * C_R * A / m at 1 AU', () => {
    const acceleration: Vec3 = [0, 0, 0];
    const crAreaToMass = 1.3 * 0.02;
    const illumination = radiationPressureAcceleration(acceleration, [0, 7_000, 0], SUN, crAreaToMass);
    expect(illumination).toBe(1);
    expect(Math.abs(norm(acceleration) * 1_000 - SOLAR_RADIATION_PRESSURE_N_M2 * crAreaToMass) / (SOLAR_RADIATION_PRESSURE_N_M2 * crAreaToMass))
      .toBeLessThan(1e-8);
    expect(acceleration[0]).toBeLessThan(0);
    expect(Math.abs(SOLAR_RADIATION_PRESSURE_N_M2 - 4.5398e-6)).toBeLessThan(1e-10);
  });

  it('falls with the square of the distance from the Sun and vanishes in the umbra', () => {
    const near: Vec3 = [0, 0, 0];
    const far: Vec3 = [0, 0, 0];
    radiationPressureAcceleration(near, [0.5 * AU_KM, 0, 0], SUN, 0.02);
    radiationPressureAcceleration(far, [-AU_KM, 0, 3e7], SUN, 0.02);
    expect(Math.abs(norm(near) / norm(far) - (4 + 3e7 ** 2 / AU_KM ** 2) / 0.25)).toBeLessThan(1e-9);
    const shadowed: Vec3 = [1, 1, 1];
    expect(radiationPressureAcceleration(shadowed, [-7_000, 0, 0], SUN, 0.02)).toBe(0);
    expect(norm(shadowed)).toBe(0);
    expect(radiationPressureAcceleration(shadowed, [-7_000, 0, 0], SUN, 0.02, false)).toBe(1);
    expect(norm(shadowed)).toBeGreaterThan(0);
  });
});
