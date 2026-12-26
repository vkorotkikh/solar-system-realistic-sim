import { describe, expect, it } from 'vitest';
import { SPACE_WEATHER_HIGH, SPACE_WEATHER_LOW, SPACE_WEATHER_MODERATE, constantAtmosphere, exponentialDensityKgM3 } from './atmosphere';
import {
  AU_KM, EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S,
  MOON_MU_KM3_S2, SOLAR_RADIATION_PRESSURE_N_M2, SUN_MU_KM3_S2
} from './constants';
import { createForceModel } from './forceModel';
import { earthRotationAngleRad } from './frames';
import { thirdBodyAcceleration } from './thirdBody';
import { distance, norm, sub, type Vec3 } from './vec';

const JD = 2_460_676.5;
// The ISS, roughly: 420 t, about 1000 m² to the wind and 2500 m² of arrays to the Sun.
const station = { massKg: 420_000, dragAreaM2: 1_000, cd: 2.2, srpAreaM2: 2_500, cr: 1.3 };
// A communications satellite: 3 t, 60 m² of arrays.
const comsat = { massKg: 3_000, dragAreaM2: 20, cd: 2.2, srpAreaM2: 60, cr: 1.3 };

describe('force model', () => {
  const forces = createForceModel();

  it('defaults to EGM96 4x4, Sun, Moon, shadowed radiation pressure and drag below 2000 km', () => {
    expect(forces.options.gravityDegree).toBe(4);
    expect(forces.options.gravityOrder).toBe(4);
    expect(forces.options.sun && forces.options.moon && forces.options.radiationPressure && forces.options.shadow && forces.options.drag).toBe(true);
    expect(forces.options.dragCeilingKm).toBe(2_000);
    expect(forces.options.weather).toEqual(SPACE_WEATHER_MODERATE);
    expect(SPACE_WEATHER_LOW.f107).toBeLessThan(SPACE_WEATHER_HIGH.f107);
  });

  it('adds the central term to the perturbation', () => {
    const r: Vec3 = [4_000, -4_500, 3_200];
    const v: Vec3 = [5.1, 4.9, 1.2];
    const total = forces.acceleration([0, 0, 0], JD, r, v, station);
    const perturbation = forces.perturbation([0, 0, 0], JD, r, v, station);
    const central = sub([0, 0, 0], total, perturbation);
    const range = norm(r);
    for (let axis = 0; axis < 3; axis += 1) {
      expect(central[axis]).toBeCloseTo((-EARTH_MU_KM3_S2 * r[axis]) / range ** 3, 14);
    }
  });

  it('sums its parts: switching one off removes exactly that term', () => {
    const r: Vec3 = [0, EARTH_EQUATORIAL_RADIUS_KM + 400, 0];
    const v: Vec3 = [-7.67, 0, 0];
    const everything = forces.perturbation([0, 0, 0], JD, r, v, station);
    const noMoon = createForceModel({ moon: false }).perturbation([0, 0, 0], JD, r, v, station);
    const sun: Vec3 = [0, 0, 0];
    const moon: Vec3 = [0, 0, 0];
    forces.ephemeris(JD, sun, moon);
    const moonTide = thirdBodyAcceleration([0, 0, 0], r, moon, MOON_MU_KM3_S2);
    for (let axis = 0; axis < 3; axis += 1) {
      expect(everything[axis] - noMoon[axis]).toBeCloseTo(moonTide[axis], 18);
    }
    const none = createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: false, drag: false });
    expect(norm(none.perturbation([0, 0, 0], JD, r, v, station))).toBe(0);
  });

  it('splits off the terms that turn with the Earth: the rest plus those at today\'s Greenwich is the whole', () => {
    const r: Vec3 = [-3_100, 5_200, 3_300];
    const v: Vec3 = [-5.4, -4.6, 2.1];
    expect(forces.hasTesserals).toBe(true);
    const whole = forces.perturbation([0, 0, 0], JD, r, v, station);
    const rest = forces.perturbationWithoutTesserals([0, 0, 0], JD, r, v, station);
    const turning = forces.tesseralAcceleration([0, 0, 0], r, earthRotationAngleRad(JD));
    for (let axis = 0; axis < 3; axis += 1) expect(rest[axis] + turning[axis]).toBeCloseTo(whole[axis], 18);
    // At 500 km the J22 term alone reaches 1.2e-4 m/s²; all of them together a few times that.
    expect(norm(turning) * 1_000).toBeGreaterThan(2e-5);
    expect(norm(turning) * 1_000).toBeLessThan(5e-4);
    // Six hours of Earth turn later the pull is a different one.
    const later = forces.tesseralAcceleration([0, 0, 0], r, earthRotationAngleRad(JD) + Math.PI / 2);
    expect(norm(sub([0, 0, 0], later, turning))).toBeGreaterThan(0.5 * norm(turning));

    const zonal = createForceModel({ gravityOrder: 0 });
    expect(zonal.hasTesserals).toBe(false);
    expect(norm(zonal.tesseralAcceleration([1, 1, 1], r, 1))).toBe(0);
    const same = zonal.perturbationWithoutTesserals([0, 0, 0], JD, r, v, station);
    const full = zonal.perturbation([0, 0, 0], JD, r, v, station);
    // The same to rounding: one is rotated through Greenwich and back, the other is not.
    for (let axis = 0; axis < 3; axis += 1) expect(same[axis]).toBeCloseTo(full[axis], 18);
  });

  it('takes the air where it is told to: drag at a lifted position is thinner, gravity and tides do not move', () => {
    const range = EARTH_EQUATORIAL_RADIUS_KM + 350;
    const r: Vec3 = [range, 0, 0];
    const lifted: Vec3 = [range + 10, 0, 0];
    const v: Vec3 = [0, 7.7, 0];
    const dragOnly = createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: false });
    const here = norm(dragOnly.perturbationWithoutTesserals([0, 0, 0], JD, r, v, station));
    const above = norm(dragOnly.perturbationWithoutTesserals([0, 0, 0], JD, r, v, station, lifted));
    // Ten km up from 350 km the density falls by exp(-10 / 53.298); the wind barely changes.
    expect(Math.abs(above / here / Math.exp(-10 / 53.298) - 1)).toBeLessThan(1e-3);
    const noDrag = createForceModel({ drag: false });
    const a = noDrag.perturbationWithoutTesserals([0, 0, 0], JD, r, v, station);
    const b = noDrag.perturbationWithoutTesserals([0, 0, 0], JD, r, v, station, lifted);
    for (let axis = 0; axis < 3; axis += 1) expect(b[axis]).toBe(a[axis]);
  });

  it('takes an injected ephemeris in place of the analytic Sun and Moon', () => {
    const fixedSun: Vec3 = [AU_KM, 0, 0];
    const fixedMoon: Vec3 = [0, 384_400, 0];
    const custom = createForceModel({
      gravityDegree: 0, radiationPressure: false, drag: false,
      ephemeris: (_jd, sunOut, moonOut) => {
        sunOut[0] = fixedSun[0]; sunOut[1] = fixedSun[1]; sunOut[2] = fixedSun[2];
        moonOut[0] = fixedMoon[0]; moonOut[1] = fixedMoon[1]; moonOut[2] = fixedMoon[2];
      }
    });
    const r: Vec3 = [7_000, 0, 0];
    const expected = thirdBodyAcceleration([0, 0, 0], r, fixedSun, SUN_MU_KM3_S2);
    const lunar = thirdBodyAcceleration([0, 0, 0], r, fixedMoon, MOON_MU_KM3_S2);
    const actual = custom.perturbation([0, 0, 0], JD, r, [0, 7.5, 0], station);
    for (let axis = 0; axis < 3; axis += 1) expect(actual[axis]).toBeCloseTo(expected[axis] + lunar[axis], 20);
    // Toward the Sun the tide stretches: 2 mu r / d³, to first order in r / d.
    expect(Math.abs(expected[0] / ((2 * SUN_MU_KM3_S2 * 7_000) / AU_KM ** 3) - 1)).toBeLessThan(1e-4);
  });
});

describe('force budget', () => {
  it('at 400 km: gravity 8.7 m/s², J2 a thousandth of it, then drag, Moon, Sun and sunlight', () => {
    const forces = createForceModel();
    const range = EARTH_EQUATORIAL_RADIUS_KM + 400;
    const speed = Math.sqrt(EARTH_MU_KM3_S2 / range);
    const sun: Vec3 = [0, 0, 0];
    const moon: Vec3 = [0, 0, 0];
    forces.ephemeris(JD, sun, moon);
    // Over the equator on the sunward side, so the satellite is lit.
    const sunAngle = Math.atan2(sun[1], sun[0]);
    const r: Vec3 = [range * Math.cos(sunAngle), range * Math.sin(sunAngle), 0];
    const v: Vec3 = [-speed * Math.sin(sunAngle), speed * Math.cos(sunAngle), 0];
    const budget = forces.budget(JD, r, v, station);

    expect(budget.altitudeKm).toBeCloseTo(400, 6);
    expect(budget.centralMS2).toBeCloseTo((EARTH_MU_KM3_S2 / range ** 2) * 1_000, 10);
    expect(Math.abs(budget.centralMS2 - 8.676)).toBeLessThan(1e-3);
    expect(Math.abs(budget.j2MS2 - 1.2475e-2)).toBeLessThan(1e-5);
    expect(budget.higherHarmonicsMS2).toBeGreaterThan(1e-5);
    expect(budget.higherHarmonicsMS2).toBeLessThan(2e-4);
    // Tides are at most 2 mu r / d³: 1.1e-6 m/s² for the Moon, 5e-7 for the Sun.
    expect(budget.moonMS2).toBeGreaterThan(4e-7);
    expect(budget.moonMS2).toBeLessThan(1.4e-6);
    // mu r / d³ * sqrt(1 + 3 cos² psi), psi the angle from the Sun: here its declination.
    const cosPsi = (r[0] * sun[0] + r[1] * sun[1] + r[2] * sun[2]) / (range * norm(sun));
    const solarTide = ((SUN_MU_KM3_S2 * range * 1_000) / norm(sun) ** 3) * Math.sqrt(1 + 3 * cosPsi ** 2);
    expect(Math.abs(budget.sunMS2 / solarTide - 1)).toBeLessThan(1e-3);
    expect(budget.illumination).toBe(1);
    const sunlight = SOLAR_RADIATION_PRESSURE_N_M2 * (AU_KM / distance(r, sun)) ** 2 * ((station.cr * station.srpAreaM2) / station.massKg);
    expect(Math.abs(budget.radiationPressureMS2 / sunlight - 1)).toBeLessThan(1e-12);
    expect(budget.densityKgM3).toBe(exponentialDensityKgM3(budget.altitudeKm));
    const wind = (speed - EARTH_ROTATION_RAD_S * range) * 1_000;
    const drag = 0.5 * budget.densityKgM3 * ((station.cd * station.dragAreaM2) / station.massKg) * wind ** 2;
    expect(Math.abs(budget.dragMS2 / drag - 1)).toBeLessThan(1e-9);
    // The order of things in low orbit.
    expect(budget.j2MS2).toBeGreaterThan(budget.higherHarmonicsMS2);
    expect(budget.higherHarmonicsMS2).toBeGreaterThan(budget.moonMS2);
    expect(budget.moonMS2).toBeGreaterThan(budget.sunMS2);
    expect(budget.sunMS2).toBeGreaterThan(budget.dragMS2);
    expect(budget.dragMS2).toBeGreaterThan(budget.radiationPressureMS2);
  });

  it('at geostationary height: no drag; Moon, J2 and Sun within a factor of a few, sunlight a hundred times less', () => {
    const forces = createForceModel();
    const range = Math.cbrt(EARTH_MU_KM3_S2 / EARTH_ROTATION_RAD_S ** 2);
    const budget = forces.budget(JD, [0, range, 0], [-3.0747, 0, 0], comsat);
    expect(Math.abs(budget.centralMS2 - 0.2242)).toBeLessThan(1e-4);
    expect(budget.dragMS2).toBe(0);
    expect(budget.densityKgM3).toBe(0);
    expect(Math.abs(budget.j2MS2 - 8.33e-6)).toBeLessThan(5e-8);
    expect(budget.moonMS2).toBeGreaterThan(3e-6);
    expect(budget.moonMS2).toBeLessThan(9e-6);
    expect(budget.sunMS2).toBeGreaterThan(1.5e-6);
    expect(budget.sunMS2).toBeLessThan(3.5e-6);
    expect(budget.higherHarmonicsMS2).toBeGreaterThan(1e-8);
    expect(budget.higherHarmonicsMS2).toBeLessThan(2e-7);
    const sunlight = SOLAR_RADIATION_PRESSURE_N_M2 * ((comsat.cr * comsat.srpAreaM2) / comsat.massKg);
    expect(Math.abs(budget.radiationPressureMS2 * budget.illumination / sunlight - budget.illumination)).toBeLessThan(0.08 * budget.illumination + 1e-12);
  });

  it('reports shadow and the density of the model in use', () => {
    const forces = createForceModel({ atmosphere: constantAtmosphere(2e-12) });
    const sun: Vec3 = [0, 0, 0];
    const moon: Vec3 = [0, 0, 0];
    forces.ephemeris(JD, sun, moon);
    const range = EARTH_EQUATORIAL_RADIUS_KM + 400;
    const behind: Vec3 = [(-range * sun[0]) / norm(sun), (-range * sun[1]) / norm(sun), (-range * sun[2]) / norm(sun)];
    const budget = forces.budget(JD, behind, [0, 0, 7.67], station);
    expect(budget.illumination).toBe(0);
    expect(budget.radiationPressureMS2).toBe(0);
    expect(budget.densityKgM3).toBe(2e-12);
  });
});
