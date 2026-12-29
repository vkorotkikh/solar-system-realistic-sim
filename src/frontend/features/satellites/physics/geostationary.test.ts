import { describe, expect, it } from 'vitest';
import { julianDateFromUnixMs, utcJulianDateToTdb } from '../../../../constants';
import { MeanElementPropagator, averagedRates } from './averaged';
import { EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S, OBLIQUITY_J2000_RAD } from './constants';
import { meanMotionRadS, wrapToPi } from './elements';
import { createForceModel, type ForceModel } from './forceModel';
import { earthRotationAngleRad } from './frames';

const DEG = Math.PI / 180;
const YEAR_DAYS = 365.25;
const spacecraft = { massKg: 1_000, dragAreaM2: 10, cd: 2.2, srpAreaM2: 40, cr: 1.5 };
/** Two-body geostationary radius, 42164.17 km. */
const GEO_KM = Math.cbrt(EARTH_MU_KM3_S2 / EARTH_ROTATION_RAD_S ** 2);
const JD_2025 = utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(2025, 0, 1)));

function gravityOnly(degree: number, order: number): ForceModel {
  return createForceModel({ gravityDegree: degree, gravityOrder: order, sun: false, moon: false, radiationPressure: false, drag: false });
}

/** Mean longitude acceleration, deg/day², of a geostationary satellite over an east longitude. */
function longitudeAcceleration(forces: ForceModel, eastLongitudeDeg: number, jd = JD_2025): number {
  const rates = new Float64Array(6);
  averagedRates(forces, spacecraft, jd, [GEO_KM, 0, 0, 0, 0, earthRotationAngleRad(jd) + eastLongitudeDeg * DEG], rates);
  // d(n)/dt = -(3/2)(n/a) da/dt.
  return ((-1.5 * meanMotionRadS(GEO_KM) * rates[0]) / GEO_KM) * 86_400 ** 2 / DEG;
}

/** Longitudes where the acceleration changes sign, with the sign of the slope there. */
function equilibria(forces: ForceModel): { stable: number[]; unstable: number[] } {
  const stable: number[] = [];
  const unstable: number[] = [];
  let previous = longitudeAcceleration(forces, 0);
  for (let longitude = 1; longitude <= 360; longitude += 1) {
    const current = longitudeAcceleration(forces, longitude);
    if (previous > 0 !== current > 0) {
      const crossing = longitude - 1 + previous / (previous - current);
      // Pushed back toward the point from both sides: stable.
      (previous > 0 ? stable : unstable).push(crossing);
    }
    previous = current;
  }
  return { stable, unstable };
}

describe('geostationary longitude drift from the Earth\'s equatorial ellipticity', () => {
  it('peaks at 1.7e-3 deg/day² for J22 alone and follows -A sin 2(lambda - 75.07 deg)', () => {
    const forces = gravityOnly(2, 2);
    let peak = 0;
    for (let longitude = 0; longitude < 360; longitude += 1) {
      peak = Math.max(peak, Math.abs(longitudeAcceleration(forces, longitude)));
    }
    // 18 n² J22 (R/a)² with EGM96's J22: 1.7006e-3 deg/day².
    expect(Math.abs(peak / 1.7e-3 - 1)).toBeLessThan(0.10);
    expect(Math.abs(peak / 1.7006e-3 - 1)).toBeLessThan(1e-3);
    for (const longitude of [0, 40, 120, 200, 310]) {
      const expected = -1.7006e-3 * Math.sin(2 * (longitude - 75.07) * DEG);
      expect(Math.abs(longitudeAcceleration(forces, longitude) - expected)).toBeLessThan(2e-6);
    }
  });

  it('does not depend on the time of day: the pattern turns with the Earth', () => {
    const forces = gravityOnly(2, 2);
    const reference = longitudeAcceleration(forces, 30);
    for (const hours of [3, 7.3, 12, 19.9]) {
      expect(Math.abs(longitudeAcceleration(forces, 30, JD_2025 + hours / 24) / reference - 1)).toBeLessThan(1e-6);
    }
  });

  it('has its stable points near 75 deg E and 105 deg W', () => {
    const j22 = equilibria(gravityOnly(2, 2));
    expect(j22.stable).toHaveLength(2);
    expect(Math.abs(j22.stable[0] - 75)).toBeLessThan(1.5);
    expect(Math.abs(j22.stable[1] - 255)).toBeLessThan(1.5);

    // With the degree 3 and 4 terms: 75.1 E and 105.3 W stable, 161.9 E and 11.5 W unstable.
    const full = equilibria(gravityOnly(4, 4));
    expect(full.stable).toHaveLength(2);
    expect(full.unstable).toHaveLength(2);
    expect(Math.abs(full.stable[0] - 75.1)).toBeLessThan(0.5);
    expect(Math.abs(full.stable[1] - (360 - 105.3))).toBeLessThan(0.5);
    expect(Math.abs(full.unstable[0] - 161.9)).toBeLessThan(0.5);
    expect(Math.abs(full.unstable[1] - (360 - 11.5))).toBeLessThan(0.5);
  });

  it('swings a satellite released 5 deg east of the stable point back and forth in 817 days', () => {
    const forces = gravityOnly(2, 2);
    const start = (75.07 + 5) * DEG;
    const angle = earthRotationAngleRad(JD_2025);
    // The mean semi-major axis with no drift is 2 km above the two-body radius: J2 adds to the mean motion.
    const drift = (aKm: number) => {
      const rates = new Float64Array(6);
      averagedRates(forces, spacecraft, JD_2025, [aKm, 0, 0, 0, 0, angle + start], rates);
      return rates[5] - EARTH_ROTATION_RAD_S;
    };
    let low = GEO_KM - 10;
    let high = GEO_KM + 10;
    for (let i = 0; i < 60; i += 1) {
      const mid = (low + high) / 2;
      if (drift(mid) > 0) low = mid;
      else high = mid;
    }
    expect(low - GEO_KM).toBeGreaterThan(1.9);
    expect(low - GEO_KM).toBeLessThan(2.2);

    const propagator = new MeanElementPropagator(forces, spacecraft, {
      epochJd: JD_2025, aKm: low, e: 0, iRad: 0, raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: angle + start
    }, { maxStepDays: 1 });
    let westmost = Infinity;
    let westmostDay = 0;
    let longitude = start;
    for (let day = 2; day <= 600; day += 2) {
      propagator.advanceTo(JD_2025 + day);
      longitude += wrapToPi(propagator.equinoctial()[5] - earthRotationAngleRad(JD_2025 + day) - longitude);
      if (longitude < westmost) {
        westmost = longitude;
        westmostDay = day;
      }
    }
    // A pendulum in 2 lambda: small-swing period 2 pi / sqrt(2 A), 815.5 days, 0.2 % longer at 5 deg.
    const smallSwingDays = (2 * Math.PI) / Math.sqrt(2 * 1.7006e-3 * DEG);
    expect(smallSwingDays).toBeCloseTo(815.5, 0);
    expect(Math.abs((2 * westmostDay) / (smallSwingDays * (1 + (10 * DEG) ** 2 / 16)) - 1)).toBeLessThan(0.015);
    expect(Math.abs(westmost / DEG - (75.07 - 5))).toBeLessThan(0.1);
  });
});

describe('geostationary inclination drift from the Sun and Moon', () => {
  const forces = createForceModel({ gravityDegree: 2, gravityOrder: 0, sun: true, moon: true, radiationPressure: false, drag: false });
  const released = (jd: number) => new MeanElementPropagator(forces, spacecraft, {
    epochJd: jd, aKm: GEO_KM, e: 0, iRad: 0, raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 0
  }, { maxStepDays: 1 });

  it('is 0.95 deg in the year from 2025.0, when the Moon\'s orbit is tilted most to the equator', () => {
    const propagator = released(JD_2025);
    propagator.advanceTo(JD_2025 + YEAR_DAYS);
    expect(Math.abs(propagator.elements().iRad / DEG - 0.95)).toBeLessThan(0.06);
    // The orbit pole starts off toward the vernal equinox: the node opens near 90 deg.
    expect(Math.abs(propagator.elements().raanRad / DEG - 90)).toBeLessThan(10);
  });

  it('is 0.75 deg in the year from 2015.8, when it is tilted least', () => {
    const start = utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(2015, 9, 19)));
    const propagator = released(start);
    propagator.advanceTo(start + YEAR_DAYS);
    expect(Math.abs(propagator.elements().iRad / DEG - 0.75)).toBeLessThan(0.06);
  });

  it('grows to 15 deg after 27 years and then comes back', () => {
    const propagator = released(JD_2025);
    let steepest = 0;
    let steepestYear = 0;
    let at40 = 0;
    for (let quarter = 1; quarter <= 160; quarter += 1) {
      propagator.advanceTo(JD_2025 + (quarter / 4) * YEAR_DAYS);
      const inclination = propagator.elements().iRad / DEG;
      if (inclination > steepest) {
        steepest = inclination;
        steepestYear = quarter / 4;
      }
      if (quarter === 160) at40 = inclination;
    }
    expect(steepest).toBeGreaterThan(14);
    expect(steepest).toBeLessThan(16);
    expect(steepestYear).toBeGreaterThanOrEqual(26);
    expect(steepestYear).toBeLessThanOrEqual(28);
    expect(at40).toBeLessThan(steepest - 4);
  });
});

describe('geostationary eccentricity circle from radiation pressure', () => {
  it('has radius 0.0112 C_R A/m over a year, flattened by cos(obliquity) toward the equinoxes', () => {
    const forces = createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: true, drag: false });
    const propagator = new MeanElementPropagator(forces, spacecraft, {
      epochJd: JD_2025, aKm: GEO_KM, e: 0, iRad: 0, raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 0
    }, { maxStepDays: 1 });
    const h = { min: 0, max: 0 };
    const k = { min: 0, max: 0 };
    let largest = 0;
    for (let day = 1; day <= 366; day += 1) {
      propagator.advanceTo(JD_2025 + day);
      const state = propagator.equinoctial();
      h.min = Math.min(h.min, state[1]);
      h.max = Math.max(h.max, state[1]);
      k.min = Math.min(k.min, state[2]);
      k.max = Math.max(k.max, state[2]);
      largest = Math.max(largest, Math.hypot(state[1], state[2]));
    }
    // (3/2) P C_R (A/m) / (n a * 2 pi / year): the Sun turns the push once a year.
    const expected = 0.0112 * ((spacecraft.cr * spacecraft.srpAreaM2) / spacecraft.massKg);
    // h is the component toward right ascension 90 deg (the solstices), k toward the equinoxes.
    const towardSolstices = (h.max - h.min) / 2;
    const towardEquinoxes = (k.max - k.min) / 2;
    // Measured: 0.981 and 0.909 of it. The mean radius and the long half-axis are within
    // 7 %; the short half-axis is not, and should not be: the orbit lies in the equator.
    expect(Math.abs(towardSolstices / expected - 1)).toBeLessThan(0.07);
    expect(Math.abs((towardSolstices + towardEquinoxes) / 2 / expected - 1)).toBeLessThan(0.07);
    expect(Math.abs(towardEquinoxes / towardSolstices - Math.cos(OBLIQUITY_J2000_RAD))).toBeLessThan(0.03);
    // Released circular, the orbit is most eccentric half a year on and circular again after a year.
    expect(largest).toBeGreaterThan(1.7 * expected);
    expect(Math.hypot(propagator.equinoctial()[1], propagator.equinoctial()[2])).toBeLessThan(0.05 * expected);
  });
});
