import { describe, expect, it } from 'vitest';
import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_J2, EARTH_MU_KM3_S2 } from './constants';
import {
  brouwerFromKozaiMeanMotion,
  cartesianToClassical,
  cartesianToEquinoctial,
  classicalToCartesian,
  classicalToEquinoctial,
  equinoctialToCartesian,
  equinoctialToClassical,
  meanMotionRadS,
  solveEccentricLongitude,
  solveKepler,
  type ClassicalElements
} from './elements';
import { cross, distance, dot, norm, type Vec3 } from './vec';

const DEG = Math.PI / 180;

function state(elements: ClassicalElements): { r: Vec3; v: Vec3 } {
  const r: Vec3 = [0, 0, 0];
  const v: Vec3 = [0, 0, 0];
  classicalToCartesian(elements, r, v);
  return { r, v };
}

describe('Kepler solvers', () => {
  it.each([0, 0.01, 0.3, 0.74, 0.95, 0.999])('solve M = E - e sin E at e = %d', (e) => {
    for (let m = -7; m <= 7; m += 0.137) {
      const eccentric = solveKepler(m, e);
      expect(Math.abs(eccentric - e * Math.sin(eccentric) - m)).toBeLessThan(1e-12);
    }
  });

  it('solves the equinoctial form lambda = F + h cos F - k sin F', () => {
    for (let lambda = -7; lambda <= 7; lambda += 0.137) {
      const f = solveEccentricLongitude(lambda, 0.31, -0.42);
      expect(Math.abs(f + 0.31 * Math.cos(f) + 0.42 * Math.sin(f) - lambda)).toBeLessThan(1e-12);
    }
  });
});

describe('element conversions', () => {
  it('reproduce Vallado example 2-5 (position and velocity to classical elements)', () => {
    // "Fundamentals of Astrodynamics and Applications": p = 11067.790 km,
    // a = 36127.343 km, e = 0.832853, i = 87.870 deg, node 227.898 deg (printed
    // 227.89), argument of perigee 53.38 deg, true anomaly 92.335 deg.
    const elements = cartesianToClassical([6_524.834, 6_862.875, 6_448.296], [4.901327, 5.533756, -1.976341]);
    expect(Math.abs(elements.aKm - 36_127.343)).toBeLessThan(0.01);
    expect(Math.abs(elements.aKm * (1 - elements.e ** 2) - 11_067.790)).toBeLessThan(0.01);
    expect(Math.abs(elements.e - 0.832853)).toBeLessThan(1e-6);
    expect(Math.abs(elements.iRad / DEG - 87.870)).toBeLessThan(1e-3);
    expect(Math.abs(elements.raanRad / DEG - 227.898)).toBeLessThan(1e-3);
    expect(Math.abs(elements.argPeriapsisRad / DEG - 53.38)).toBeLessThan(1e-2);
    const eccentric = solveKepler(elements.meanAnomalyRad, elements.e);
    const trueAnomaly = 2 * Math.atan2(
      Math.sqrt(1 + elements.e) * Math.sin(eccentric / 2),
      Math.sqrt(1 - elements.e) * Math.cos(eccentric / 2)
    );
    expect(Math.abs(trueAnomaly / DEG - 92.335)).toBeLessThan(1e-3);
  });

  it('place a circular equatorial orbit on the equator at circular speed', () => {
    const { r, v } = state({ aKm: 7_000, e: 0, iRad: 0, raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 30 * DEG });
    expect(norm(r)).toBeCloseTo(7_000, 9);
    expect(r[2]).toBe(0);
    expect(Math.atan2(r[1], r[0]) / DEG).toBeCloseTo(30, 10);
    expect(norm(v)).toBeCloseTo(Math.sqrt(EARTH_MU_KM3_S2 / 7_000), 12);
    expect(Math.abs(dot(r, v))).toBeLessThan(1e-9);
  });

  it('give the angular momentum sqrt(mu p) along the orbit normal and perigee at a(1 - e)', () => {
    const elements = { aKm: 26_554, e: 0.72, iRad: 63.4 * DEG, raanRad: 40 * DEG, argPeriapsisRad: 270 * DEG, meanAnomalyRad: 0 };
    const { r, v } = state(elements);
    const momentum = cross([0, 0, 0], r, v);
    expect(norm(momentum)).toBeCloseTo(Math.sqrt(EARTH_MU_KM3_S2 * elements.aKm * (1 - elements.e ** 2)), 8);
    expect(Math.acos(momentum[2] / norm(momentum)) / DEG).toBeCloseTo(63.4, 10);
    expect(norm(r)).toBeCloseTo(elements.aKm * (1 - elements.e), 8);
    // Perigee of a Molniya orbit sits at the southern apex.
    expect(r[2]).toBeLessThan(0);
  });

  const cases: Array<[string, ClassicalElements]> = [
    ['an ISS-like orbit', { aKm: 6_788, e: 0.0006, iRad: 51.64 * DEG, raanRad: 31.2 * DEG, argPeriapsisRad: 145.3 * DEG, meanAnomalyRad: 325.7 * DEG }],
    ['a Molniya orbit', { aKm: 26_554, e: 0.72, iRad: 63.4 * DEG, raanRad: 300 * DEG, argPeriapsisRad: 270 * DEG, meanAnomalyRad: 10 * DEG }],
    ['a retrograde sun-synchronous orbit', { aKm: 7_078, e: 0.001, iRad: 98.19 * DEG, raanRad: 200 * DEG, argPeriapsisRad: 90 * DEG, meanAnomalyRad: 181 * DEG }],
    ['a nearly circular orbit', { aKm: 7_000, e: 1e-12, iRad: 45 * DEG, raanRad: 10 * DEG, argPeriapsisRad: 20 * DEG, meanAnomalyRad: 30 * DEG }],
    ['a nearly equatorial orbit', { aKm: 42_164, e: 0.0002, iRad: 1e-12, raanRad: 75 * DEG, argPeriapsisRad: 90 * DEG, meanAnomalyRad: 10 * DEG }],
    ['a circular equatorial orbit', { aKm: 42_164, e: 0, iRad: 0, raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 123 * DEG }],
    ['a nearly polar retrograde orbit', { aKm: 8_000, e: 0.1, iRad: 179 * DEG, raanRad: 1, argPeriapsisRad: 2, meanAnomalyRad: 3 }]
  ];

  it.each(cases)('round-trip the state of %s through classical and equinoctial elements', (_label, elements) => {
    const { r, v } = state(elements);
    const viaClassical = state(cartesianToClassical(r, v));
    expect(distance(viaClassical.r, r)).toBeLessThan(1e-7);
    expect(distance(viaClassical.v, v)).toBeLessThan(1e-10);
    const rBack: Vec3 = [0, 0, 0];
    const vBack: Vec3 = [0, 0, 0];
    equinoctialToCartesian(cartesianToEquinoctial(r, v), rBack, vBack);
    expect(distance(rBack, r)).toBeLessThan(1e-7);
    expect(distance(vBack, v)).toBeLessThan(1e-10);
  });

  it('keep regular elements regular: the angles of a well-defined orbit come back unchanged', () => {
    const elements = cases[0][1];
    const back = equinoctialToClassical(classicalToEquinoctial(elements));
    expect(back.aKm).toBeCloseTo(elements.aKm, 9);
    expect(back.e).toBeCloseTo(elements.e, 14);
    expect(back.iRad).toBeCloseTo(elements.iRad, 13);
    expect(back.raanRad).toBeCloseTo(elements.raanRad, 13);
    expect(back.argPeriapsisRad).toBeCloseTo(elements.argPeriapsisRad, 9);
    expect(back.meanAnomalyRad).toBeCloseTo(elements.meanAnomalyRad, 9);
  });

  it('name the node zero for an equatorial orbit and the perigee zero for a circular one', () => {
    const circularEquatorial = equinoctialToClassical({ aKm: 42_164, h: 0, k: 0, p: 0, q: 0, meanLongitudeRad: 2 });
    expect(circularEquatorial.raanRad).toBe(0);
    expect(circularEquatorial.argPeriapsisRad).toBe(0);
    expect(circularEquatorial.meanAnomalyRad).toBeCloseTo(2, 14);
  });
});

describe('Kozai and Brouwer mean motion', () => {
  it('inverts the J2 secular correction of the mean anomaly rate, up to SGP4\'s second-order remainder', () => {
    const orbits = [[6_788, 0.0006, 51.64], [7_078, 0.001, 98.19], [26_554, 0.72, 63.4], [42_164, 0.0002, 0.05], [6_700, 0.001, 0]];
    for (const [aKm, e, iDeg] of orbits) {
      const cosI = Math.cos(iDeg * DEG);
      const delta = (0.75 * EARTH_J2 * (EARTH_EQUATORIAL_RADIUS_KM / aKm) ** 2 * (3 * cosI * cosI - 1)) / (1 - e * e) ** 1.5;
      const kozai = meanMotionRadS(aKm) * (1 + delta);
      const brouwer = brouwerFromKozaiMeanMotion(kozai, e, iDeg * DEG);
      // SGP4 evaluates delta at its intermediate axis: the remainder is (4/3) delta² a.
      const remainderKm = (4 / 3) * delta * delta * aKm;
      expect(Math.abs(brouwer.aKm - aKm - remainderKm)).toBeLessThan(0.01 * remainderKm + 1e-8);
      expect(brouwer.aKm).toBeCloseTo(Math.cbrt(EARTH_MU_KM3_S2 / brouwer.meanMotionRadS ** 2), 9);
    }
  });

  it('matches SGP4 for Vallado\'s catalogue 00005 test case: 0.04722944544 becomes 0.047206302 rad/min', () => {
    // Vanguard 1: 10.82419157 rev/day, e = 0.1859667, i = 34.2682 deg, with SGP4's
    // WGS-72 constants. SGP4 (Vallado et al. 2006) reports no_unkozai = 0.047206302.
    const wgs72 = { muKm3S2: 398_600.8, equatorialRadiusKm: 6_378.135, j2: 0.001082616 };
    const kozai = (10.82419157 * 2 * Math.PI) / 86_400;
    const brouwer = brouwerFromKozaiMeanMotion(kozai, 0.1859667, 34.2682 * DEG, wgs72);
    expect(Math.abs(kozai * 60 - 0.04722944544)).toBeLessThan(1e-11);
    expect(Math.abs(brouwer.meanMotionRadS * 60 - 0.047206302)).toBeLessThan(1e-9);
  });

  it('matters: the ISS would drift 0.6 deg a day along its orbit without it', () => {
    const kozai = (15.5 * 2 * Math.PI) / 86_400;
    const brouwer = brouwerFromKozaiMeanMotion(kozai, 0.0006, 51.64 * DEG);
    const naiveAxisKm = Math.cbrt(EARTH_MU_KM3_S2 / (kozai * kozai));
    expect(brouwer.aKm - naiveAxisKm).toBeGreaterThan(0.4);
    expect(brouwer.aKm - naiveAxisKm).toBeLessThan(0.6);
    const driftDegPerDay = ((kozai - brouwer.meanMotionRadS) * 86_400) / DEG;
    expect(driftDegPerDay).toBeGreaterThan(0.55);
    expect(driftDegPerDay).toBeLessThan(0.7);
  });
});
