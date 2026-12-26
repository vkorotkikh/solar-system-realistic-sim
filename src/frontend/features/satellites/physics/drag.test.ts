import { describe, expect, it } from 'vitest';
import {
  EXPONENTIAL_ATMOSPHERE,
  EXPONENTIAL_ATMOSPHERE_TABLE,
  SPACE_WEATHER_MODERATE,
  constantAtmosphere,
  exponentialDensityKgM3
} from './atmosphere';
import { MeanElementPropagator } from './averaged';
import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S, WGS84_FLATTENING } from './constants';
import { propagateCowell } from './cowell';
import { airRelativeVelocity, dragAcceleration } from './drag';
import { cartesianToClassical, classicalToCartesian, meanMotionRadS, type ClassicalElements } from './elements';
import { createForceModel } from './forceModel';
import { geodeticAltitudeKm } from './frames';
import { dot, norm, type Vec3 } from './vec';

const DEG = Math.PI / 180;
const JD = 2_460_000.5;
const SUN: Vec3 = [1.5e8, 0, 0];
const spacecraft = { massKg: 1_000, dragAreaM2: 10, cd: 2.2, srpAreaM2: 10, cr: 1.3 };
const ballistic = (spacecraft.cd * spacecraft.dragAreaM2) / spacecraft.massKg; // m²/kg
const dragOnly = createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: false, drag: true });

function circular(altitudeKm: number, inclinationDeg: number): ClassicalElements {
  return {
    aKm: EARTH_EQUATORIAL_RADIUS_KM + altitudeKm, e: 0, iRad: inclinationDeg * DEG,
    raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 0
  };
}

/** King-Hele's decay of a circular orbit, m/day: -rho (C_D A/m) sqrt(mu a) (1 - (omega/n) cos i)². */
function kingHeleMPerDay(aKm: number, densityKgM3: number, inclinationDeg: number): number {
  const rotation = 1 - (EARTH_ROTATION_RAD_S / meanMotionRadS(aKm)) * Math.cos(inclinationDeg * DEG);
  return -densityKgM3 * ballistic * Math.sqrt(EARTH_MU_KM3_S2 * 1e9 * aKm * 1e3) * rotation ** 2 * 86_400;
}

describe('static exponential atmosphere', () => {
  it('holds the tabulated densities and scale heights', () => {
    expect(EXPONENTIAL_ATMOSPHERE_TABLE).toHaveLength(28);
    expect(exponentialDensityKgM3(0)).toBe(1.225);
    expect(exponentialDensityKgM3(400)).toBe(3.725e-12);
    expect(exponentialDensityKgM3(425)).toBeCloseTo(3.725e-12 * Math.exp(-25 / 58.515), 20);
    expect(exponentialDensityKgM3(1_500)).toBeCloseTo(3.019e-15 * Math.exp(-500 / 268), 22);
    expect(exponentialDensityKgM3(-3)).toBe(1.225);
  });

  it('is continuous from band to band within 0.2 % and thins monotonically', () => {
    for (let i = 0; i < EXPONENTIAL_ATMOSPHERE_TABLE.length - 1; i += 1) {
      const [base, density, scaleHeight] = EXPONENTIAL_ATMOSPHERE_TABLE[i];
      const [nextBase, nextDensity] = EXPONENTIAL_ATMOSPHERE_TABLE[i + 1];
      expect(nextDensity).toBeLessThan(density);
      expect(Math.abs((density * Math.exp(-(nextBase - base) / scaleHeight)) / nextDensity - 1)).toBeLessThan(2e-3);
    }
  });

  it('measures height from the ellipsoid, so the same radius is thinner over the pole', () => {
    const range = EARTH_EQUATORIAL_RADIUS_KM + 400;
    const equator = EXPONENTIAL_ATMOSPHERE.densityKgM3(JD, [range, 0, 0], SUN, SPACE_WEATHER_MODERATE);
    const pole = EXPONENTIAL_ATMOSPHERE.densityKgM3(JD, [0, 0, range], SUN, SPACE_WEATHER_MODERATE);
    expect(equator).toBe(3.725e-12);
    expect(pole / equator).toBeCloseTo(Math.exp((-EARTH_EQUATORIAL_RADIUS_KM * WGS84_FLATTENING) / 58.515), 10);
  });
});

describe('drag acceleration', () => {
  it('sees no wind on a point that turns with the Earth', () => {
    const r: Vec3 = [5_000, 4_000, 2_000];
    const v: Vec3 = [-EARTH_ROTATION_RAD_S * r[1], EARTH_ROTATION_RAD_S * r[0], 0];
    expect(norm(airRelativeVelocity([0, 0, 0], r, v))).toBeLessThan(1e-15);
    expect(norm(dragAcceleration([0, 0, 0], r, v, 1e-9, 0.02))).toBe(0);
  });

  it('is half rho (C_D A/m) v² against the relative wind', () => {
    const r: Vec3 = [6_778.137, 0, 0];
    const v: Vec3 = [0, 4.7, 6.0];
    const wind = airRelativeVelocity([0, 0, 0], r, v);
    const acceleration = dragAcceleration([0, 0, 0], r, v, 3e-12, 0.022);
    const expectedMS2 = 0.5 * 3e-12 * 0.022 * (norm(wind) * 1_000) ** 2;
    expect(Math.abs(norm(acceleration) * 1_000 - expectedMS2)).toBeLessThan(1e-12 * expectedMS2);
    expect(dot(acceleration, wind)).toBeLessThan(0);
    expect(wind[1]).toBeCloseTo(4.7 - EARTH_ROTATION_RAD_S * 6_778.137, 14);
  });

  it('is skipped above the drag ceiling', () => {
    const forces = createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: false, drag: true, dragCeilingKm: 1_000 });
    const acceleration = forces.perturbation([0, 0, 0], JD, [EARTH_EQUATORIAL_RADIUS_KM + 1_001, 0, 0], [0, 7.3, 0], spacecraft);
    expect(norm(acceleration)).toBe(0);
    expect(norm(forces.perturbation([0, 0, 0], JD, [EARTH_EQUATORIAL_RADIUS_KM + 999, 0, 0], [0, 7.3, 0], spacecraft))).toBeGreaterThan(0);
  });
});

describe('orbital decay of a circular orbit (King-Hele)', () => {
  const orbit = circular(400, 0);
  const density = exponentialDensityKgM3(400);

  it('starts at -rho (C_D A/m) sqrt(mu a) with the co-rotation factor: 322 m/day here', () => {
    const expected = kingHeleMPerDay(orbit.aKm, density, 0);
    expect(expected).toBeCloseTo(-322.12, 1);
    const averaged = new MeanElementPropagator(dragOnly, spacecraft, { epochJd: JD, ...orbit });
    expect(Math.abs(averaged.rates().aKmS * 1e3 * 86_400 - expected)).toBeLessThan(1e-4 * Math.abs(expected));
  });

  it('agrees between Cowell, the averaged propagator and the formula over a day, within 2 %', () => {
    const expected = kingHeleMPerDay(orbit.aKm, density, 0);
    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    classicalToCartesian(orbit, r, v);
    const end = propagateCowell(dragOnly, spacecraft, { jd: JD, rKm: r, vKmS: v }, JD + 1);
    const cowell = (cartesianToClassical(end.rKm, end.vKmS).aKm - orbit.aKm) * 1e3;
    const propagator = new MeanElementPropagator(dragOnly, spacecraft, { epochJd: JD, ...orbit });
    expect(propagator.advanceTo(JD + 1)).toBe(true);
    const averaged = (propagator.elements().aKm - orbit.aKm) * 1e3;
    expect(Math.abs(cowell / expected - 1)).toBeLessThan(0.02);
    expect(Math.abs(averaged / expected - 1)).toBeLessThan(0.02);
    // The two integrations see the same thickening air on the way down.
    expect(Math.abs(averaged / cowell - 1)).toBeLessThan(1e-3);
    expect(cowell).toBeLessThan(expected);
  });

  it('is faster against the Earth\'s spin than with it, by ((1 + omega/n) / (1 - omega/n))²', () => {
    const rate = (inclinationDeg: number) =>
      new MeanElementPropagator(dragOnly, spacecraft, { epochJd: JD, ...circular(400, inclinationDeg) }).rates().aKmS;
    const ratio = EARTH_ROTATION_RAD_S / meanMotionRadS(orbit.aKm);
    expect(rate(180) / rate(0)).toBeCloseTo(((1 + ratio) / (1 - ratio)) ** 2, 5);
  });

  it('lies between the equatorial and the polar density on an inclined orbit over the oblate Earth', () => {
    const rate = new MeanElementPropagator(dragOnly, spacecraft, { epochJd: JD, ...circular(400, 51.6) }).rates().aKmS * 1e3 * 86_400;
    const thick = kingHeleMPerDay(orbit.aKm, density, 51.6);
    const thin = kingHeleMPerDay(orbit.aKm, exponentialDensityKgM3(400 + 21.385 * Math.sin(51.6 * DEG) ** 2), 51.6);
    expect(rate).toBeGreaterThan(thick);
    expect(rate).toBeLessThan(thin);
  });

  it('scales with density: a uniform atmosphere ten times thicker decays ten times faster', () => {
    const rate = (densityKgM3: number) => new MeanElementPropagator(
      createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: false, atmosphere: constantAtmosphere(densityKgM3) }),
      spacecraft,
      { epochJd: JD, ...circular(400, 30) }
    ).rates().aKmS;
    expect(rate(1e-11) / rate(1e-12)).toBeCloseTo(10, 9);
    // Off the equator King-Hele's rotation factor is itself good to a few parts in ten thousand.
    expect(Math.abs((rate(1e-12) * 1e3 * 86_400) / kingHeleMPerDay(orbit.aKm, 1e-12, 30) - 1)).toBeLessThan(1e-3);
  });
});

describe('re-entry', () => {
  const forces = createForceModel({ gravityDegree: 2, gravityOrder: 0, sun: false, moon: false, radiationPressure: false, drag: true });
  const fluffy = { ...spacecraft, dragAreaM2: 20 };
  const initial = { epochJd: JD, aKm: EARTH_EQUATORIAL_RADIUS_KM + 250, e: 0.0005, iRad: 51.6 * DEG, raanRad: 1, argPeriapsisRad: 0.5, meanAnomalyRad: 0.2 };

  it('ends the averaged propagation where Cowell falls through 120 km, within 5 %', () => {
    const propagator = new MeanElementPropagator(forces, fluffy, initial);
    expect(propagator.decayed).toBe(false);
    expect(propagator.advanceTo(JD + 30)).toBe(false);
    expect(propagator.decayed).toBe(true);
    const averagedDays = propagator.jd - JD;

    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    classicalToCartesian(initial, r, v);
    let cowellDays = NaN;
    propagateCowell(forces, fluffy, { jd: JD, rKm: r, vKmS: v }, JD + 4, {
      sampleEveryS: 60,
      onSample: (jd, position) => {
        if (Number.isNaN(cowellDays) && geodeticAltitudeKm(position) < 120) cowellDays = jd - JD;
      }
    });
    expect(cowellDays).toBeGreaterThan(2);
    expect(Math.abs(averagedDays / cowellDays - 1)).toBeLessThan(0.05);
  });

  it('leaves a decayed state where it stopped', () => {
    const propagator = new MeanElementPropagator(forces, fluffy, initial);
    propagator.advanceTo(JD + 30);
    const stopped = propagator.jd;
    propagator.step(1);
    expect(propagator.advanceTo(JD + 60)).toBe(false);
    expect(propagator.jd).toBe(stopped);
  });

  it('flags an orbit that starts below the decay altitude', () => {
    const sunk = new MeanElementPropagator(forces, spacecraft, { ...initial, aKm: EARTH_EQUATORIAL_RADIUS_KM + 110, e: 0 });
    expect(sunk.decayed).toBe(true);
  });
});
