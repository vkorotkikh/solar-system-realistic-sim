import { describe, expect, it } from 'vitest';
import { MeanElementPropagator, averagedRates, j2RadialOffsetKm, tesseralResonance, type MeanElements } from './averaged';
import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S, EGM96_RADIUS_KM } from './constants';
import { propagateCowell } from './cowell';
import {
  cartesianToClassical,
  classicalToCartesian,
  classicalToEquinoctial,
  equinoctialStateAtEccentricLongitude,
  meanMotionRadS,
  wrapToPi
} from './elements';
import { createForceModel } from './forceModel';
import { zonalCoefficient } from './gravity';
import { type Vec3 } from './vec';

const DEG = Math.PI / 180;
const JD = 2_460_000.5;
const spacecraft = { massKg: 1_000, dragAreaM2: 10, cd: 2.2, srpAreaM2: 10, cr: 1.3 };
const j2Only = createForceModel({ gravityDegree: 2, gravityOrder: 0, sun: false, moon: false, radiationPressure: false, drag: false });

function orbit(aKm: number, e: number, inclinationDeg: number): MeanElements {
  return { epochJd: JD, aKm, e, iRad: inclinationDeg * DEG, raanRad: 1, argPeriapsisRad: 0.5, meanAnomalyRad: 0.2 };
}

/** First-order secular J2 rates, rad/s (e.g. Vallado, section 9.6), with EGM96's J2 and radius. */
function secularRates(aKm: number, e: number, inclinationDeg: number) {
  const n = meanMotionRadS(aKm);
  const factor = 1.5 * zonalCoefficient(2) * (EGM96_RADIUS_KM / (aKm * (1 - e * e))) ** 2 * n;
  const cosI = Math.cos(inclinationDeg * DEG);
  return {
    node: -factor * cosI,
    perigee: 0.5 * factor * (5 * cosI * cosI - 1),
    meanAnomaly: 0.5 * factor * Math.sqrt(1 - e * e) * (3 * cosI * cosI - 1)
  };
}

function degPerDay(radPerSecond: number): number {
  return (radPerSecond * 86_400) / DEG;
}

/** Least-squares node rate, deg/day, of a Cowell run sampled every minute. */
function cowellNodeRate(elements: MeanElements, days: number): { rate: number; meanAxisKm: number } {
  const r: Vec3 = [0, 0, 0];
  const v: Vec3 = [0, 0, 0];
  classicalToCartesian(elements, r, v);
  const times: number[] = [];
  const nodes: number[] = [];
  let axisSum = 0;
  propagateCowell(j2Only, spacecraft, { jd: JD, rKm: r, vKmS: v }, JD + days, {
    sampleEveryS: 60,
    onSample: (jd, position, velocity) => {
      const osculating = cartesianToClassical(position, velocity);
      const previous = nodes.length ? nodes[nodes.length - 1] : osculating.raanRad;
      nodes.push(previous + wrapToPi(osculating.raanRad - previous));
      times.push(jd - JD);
      axisSum += osculating.aKm;
    }
  });
  const meanTime = times.reduce((sum, value) => sum + value, 0) / times.length;
  const meanNode = nodes.reduce((sum, value) => sum + value, 0) / nodes.length;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < times.length; i += 1) {
    numerator += (times[i] - meanTime) * (nodes[i] - meanNode);
    denominator += (times[i] - meanTime) ** 2;
  }
  return { rate: numerator / denominator / DEG, meanAxisKm: axisSum / times.length };
}

describe('J2 secular motion', () => {
  it.each([
    ['an ISS-like orbit regresses 4.97 deg/day', 6_788, 51.64, -4.9725],
    ['a 700 km orbit at 98.19 deg keeps pace with the Sun, +0.9856 deg/day', 7_078.137, 98.19, 0.9856]
  ])('%s, in the averaged propagator and in Cowell, within 1 %', (_label, aKm, inclinationDeg, expected) => {
    const elements = orbit(aKm, 0.001, inclinationDeg);
    expect(Math.abs(degPerDay(secularRates(aKm, 0.001, inclinationDeg).node) / expected - 1)).toBeLessThan(1e-3);

    const propagator = new MeanElementPropagator(j2Only, spacecraft, elements);
    expect(propagator.advanceTo(JD + 5)).toBe(true);
    const averaged = wrapToPi(propagator.elements().raanRad - elements.raanRad) / DEG / 5;
    expect(Math.abs(averaged / expected - 1)).toBeLessThan(0.01);
    // The average of a first-order theory is its closed-form secular rate.
    expect(Math.abs(averaged / degPerDay(secularRates(aKm, 0.001, inclinationDeg).node) - 1)).toBeLessThan(1e-6);

    const cowell = cowellNodeRate(elements, 5);
    expect(Math.abs(cowell.rate / expected - 1)).toBeLessThan(0.01);
    // Started from the same numbers as osculating elements, Cowell's mean axis sits a
    // few km lower; with that axis the closed form agrees to the J2-squared level.
    expect(Math.abs(cowell.rate / degPerDay(secularRates(cowell.meanAxisKm, 0.001, inclinationDeg).node) - 1)).toBeLessThan(3e-3);
  });

  it('leaves the perigee still at the critical inclination, 63.435 deg', () => {
    const critical = Math.acos(Math.sqrt(1 / 5)) / DEG;
    expect(critical).toBeCloseTo(63.435, 3);
    const perigeeRate = (inclinationDeg: number) => {
      const start = orbit(8_000, 0.1, inclinationDeg);
      const propagator = new MeanElementPropagator(j2Only, spacecraft, start);
      propagator.advanceTo(JD + 10);
      return wrapToPi(propagator.elements().argPeriapsisRad - start.argPeriapsisRad) / DEG / 10;
    };
    expect(perigeeRate(0)).toBeGreaterThan(5);
    expect(Math.abs(perigeeRate(critical))).toBeLessThan(1e-6 * perigeeRate(0));
    expect(perigeeRate(70)).toBeLessThan(0);
  });

  it.each([
    ['low circular', 6_788, 0.0006, 51.64],
    ['sun-synchronous', 7_078, 0.001, 98.19],
    ['Molniya', 26_554, 0.72, 63.4],
    ['eccentric, low inclination', 26_554, 0.72, 30]
  ])('matches the closed-form rates of node, perigee and mean anomaly on a %s orbit', (_label, aKm, e, inclinationDeg) => {
    const elements = orbit(aKm, e, inclinationDeg);
    const expected = secularRates(aKm, e, inclinationDeg);
    const n = meanMotionRadS(aKm);
    const propagator = new MeanElementPropagator(j2Only, spacecraft, elements);
    const rates = propagator.rates();
    // Mean longitude = M + perigee + node: Kozai's mean motion plus the two slow angles.
    expect(Math.abs(rates.meanLongitudeRadS - (n + expected.meanAnomaly + expected.perigee + expected.node))).toBeLessThan(1e-9 * n);
    expect(Math.abs(rates.aKmS)).toBeLessThan(1e-10);
    propagator.advanceTo(JD + 2);
    const after = propagator.elements();
    expect(Math.abs(wrapToPi(after.raanRad - elements.raanRad) / (2 * 86_400) - expected.node)).toBeLessThan(1e-9 * n);
    expect(Math.abs(wrapToPi(after.argPeriapsisRad - elements.argPeriapsisRad) / (2 * 86_400) - expected.perigee)).toBeLessThan(1e-9 * n);
    // No secular change of size, shape or tilt at first order.
    expect(Math.abs(after.aKm - aKm)).toBeLessThan(1e-5);
    expect(Math.abs(after.e - e)).toBeLessThan(1e-9);
    expect(Math.abs(after.iRad - elements.iRad)).toBeLessThan(1e-10);
  });
});

describe('tesseral resonance', () => {
  const full = createForceModel();
  const synchronousKm = Math.cbrt(EARTH_MU_KM3_S2 / EARTH_ROTATION_RAD_S ** 2);

  it('is 1 at geostationary height (42 164 km) and 2 for GPS and Molniya (26 562 km)', () => {
    expect(synchronousKm).toBeCloseTo(42_164.17, 1);
    expect(tesseralResonance(full, synchronousKm)).toBe(1);
    expect(tesseralResonance(full, synchronousKm / 2 ** (2 / 3))).toBe(2);
    expect(tesseralResonance(full, 26_560)).toBe(2);
  });

  it('holds within 2 % of a whole number of revolutions a day: 300 km above the belt, not 1000 km', () => {
    expect(tesseralResonance(full, synchronousKm + 300)).toBe(1);
    expect(tesseralResonance(full, synchronousKm - 300)).toBe(1);
    expect(tesseralResonance(full, synchronousKm + 1_000)).toBe(0);
  });

  it('is 0 in low orbit, and wherever the gravity model lacks the order that resonates', () => {
    expect(tesseralResonance(full, 6_778)).toBe(0);
    // 14 revolutions a day would take order-14 terms.
    expect(tesseralResonance(full, Math.cbrt(EARTH_MU_KM3_S2 / (14 * EARTH_ROTATION_RAD_S) ** 2))).toBe(0);
    expect(tesseralResonance(j2Only, synchronousKm)).toBe(0);
    const orderOne = createForceModel({ gravityDegree: 2, gravityOrder: 1 });
    expect(tesseralResonance(orderOne, synchronousKm)).toBe(1);
    expect(tesseralResonance(orderOne, 26_560)).toBe(0);
  });

  it('doubles the quadrature span for two revolutions a day and adds a net push on the semi-major axis', () => {
    const out = new Float64Array(6);
    const gravity = createForceModel({ sun: false, moon: false, radiationPressure: false, drag: false });
    const zonal = createForceModel({ gravityOrder: 0, sun: false, moon: false, radiationPressure: false, drag: false });
    const gps = classicalToEquinoctial({ aKm: 26_561.76, e: 0.005, iRad: 55 * DEG, raanRad: 1, argPeriapsisRad: 0.3, meanAnomalyRad: 0 });
    const packed = [gps.aKm, gps.h, gps.k, gps.p, gps.q, gps.meanLongitudeRad];
    expect(averagedRates(zonal, spacecraft, JD, packed, out)).toBe(17);
    expect(Math.abs(out[0])).toBeLessThan(1e-13);
    expect(averagedRates(gravity, spacecraft, JD, packed, out)).toBe(34);
    // Metres a day, as GPS orbits show (their yearly repositioning burns undo it).
    expect(Math.abs(out[0]) * 86_400 * 1_000).toBeGreaterThan(0.5);
    expect(Math.abs(out[0]) * 86_400 * 1_000).toBeLessThan(20);
  });
});

describe('J2 radial offset', () => {
  // Around a 350 km orbit with its node on the x axis, every 5 deg from the node.
  const offsets = (inclinationDeg: number, e = 0): number[] => {
    const equinoctial = classicalToEquinoctial({
      aKm: EARTH_EQUATORIAL_RADIUS_KM + 350, e, iRad: inclinationDeg * DEG, raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 0
    });
    const packed = [equinoctial.aKm, equinoctial.h, equinoctial.k, equinoctial.p, equinoctial.q, 0];
    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    const result: number[] = [];
    for (let step = 0; step < 72; step += 1) {
      equinoctialStateAtEccentricLongitude(packed, (step * 2 * Math.PI) / 72, r, v);
      result.push(j2RadialOffsetKm(packed, r));
    }
    return result;
  };
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  // J2 R² / a at 350 km: the scale of the offset, 6.55 km.
  const scale = (zonalCoefficient(2) * EGM96_RADIUS_KM ** 2) / (EARTH_EQUATORIAL_RADIUS_KM + 350);

  it('puts an equatorial orbit a steady 1.5 J2 R²/a, 9.8 km, below its mean radius', () => {
    const values = offsets(0);
    expect(scale).toBeCloseTo(6.546, 2);
    for (const value of values) expect(value).toBeCloseTo(-1.5 * scale, 9);
    expect(values[0]).toBeCloseTo(-9.82, 2);
  });

  it('lifts a polar orbit 0.75 J2 R²/a on average, 0.5 J2 R²/a higher over the equator than over the poles', () => {
    const values = offsets(90);
    expect(mean(values)).toBeCloseTo(0.75 * scale, 9);
    expect(Math.max(...values)).toBeCloseTo(scale, 9);
    expect(Math.min(...values)).toBeCloseTo(0.5 * scale, 9);
  });

  it('nearly cancels on average at the critical value sin² i = 2/3 (54.74 deg), leaving the twice-per-revolution wobble', () => {
    const magic = Math.asin(Math.sqrt(2 / 3)) / DEG;
    expect(magic).toBeCloseTo(54.7356, 3);
    const values = offsets(magic);
    expect(Math.abs(mean(values))).toBeLessThan(1e-9);
    expect(Math.max(...values)).toBeCloseTo((scale * (2 / 3)) / 4, 9);
    // The space station's inclination is close to it: 0.76 km low on average.
    expect(mean(offsets(51.64))).toBeCloseTo(-0.763, 2);
  });

  it('is what Cowell shows: under J2 the time-mean radius differs from the time-mean semi-major axis by it, to 0.2 km', () => {
    // -9.9, -0.8 and +4.9 km in Cowell against -9.8, -0.8 and +4.9 km from the formula.
    for (const inclinationDeg of [0.01, 51.64, 90]) {
      const r: Vec3 = [0, 0, 0];
      const v: Vec3 = [0, 0, 0];
      classicalToCartesian({
        aKm: EARTH_EQUATORIAL_RADIUS_KM + 350, e: 0, iRad: inclinationDeg * DEG, raanRad: 0.4, argPeriapsisRad: 0, meanAnomalyRad: 0
      }, r, v);
      let radiusSum = 0;
      let axisSum = 0;
      let count = 0;
      propagateCowell(j2Only, spacecraft, { jd: JD, rKm: r, vKmS: v }, JD + 1, {
        sampleEveryS: 30,
        onSample: (_jd, position, velocity) => {
          radiusSum += Math.hypot(position[0], position[1], position[2]);
          axisSum += cartesianToClassical(position, velocity).aKm;
          count += 1;
        }
      });
      expect(Math.abs((radiusSum - axisSum) / count - mean(offsets(inclinationDeg)))).toBeLessThan(0.2);
    }
  });
});

describe('MeanElementPropagator', () => {
  const full = createForceModel();

  it('reports mean elements at its own time, with angles in [0, 2 pi)', () => {
    const propagator = new MeanElementPropagator(full, spacecraft, orbit(6_900, 0.002, 97.5));
    expect(propagator.jd).toBe(JD);
    expect(propagator.elements().aKm).toBeCloseTo(6_900, 9);
    propagator.advanceTo(JD + 1.25);
    const elements = propagator.elements();
    expect(elements.epochJd).toBeCloseTo(JD + 1.25, 9);
    for (const angle of [elements.raanRad, elements.argPeriapsisRad, elements.meanAnomalyRad]) {
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThan(2 * Math.PI);
    }
    expect(propagator.equinoctial()).toHaveLength(6);
  });

  it('retraces its steps when run backward, to a metre after three days', () => {
    const start = orbit(7_200, 0.01, 60);
    const propagator = new MeanElementPropagator(full, spacecraft, start);
    propagator.advanceTo(JD + 3);
    expect(Math.abs(wrapToPi(propagator.elements().raanRad - start.raanRad))).toBeGreaterThan(0.1);
    expect(propagator.advanceTo(JD)).toBe(true);
    const back = propagator.elements();
    expect(Math.abs(back.aKm - start.aKm)).toBeLessThan(1e-3);
    expect(Math.abs(back.e - start.e)).toBeLessThan(1e-7);
    expect(Math.abs(wrapToPi(back.raanRad - start.raanRad))).toBeLessThan(1e-7);
    const longitude = (elements: MeanElements) => elements.meanAnomalyRad + elements.argPeriapsisRad + elements.raanRad;
    expect(Math.abs(wrapToPi(longitude(back) - longitude(start)))).toBeLessThan(1e-5);
  });

  it('takes one RK4 step per call to step, of either sign', () => {
    const propagator = new MeanElementPropagator(j2Only, spacecraft, orbit(7_000, 0.001, 45));
    propagator.step(0.25);
    expect(propagator.jd).toBeCloseTo(JD + 0.25, 12);
    propagator.step(-0.25);
    expect(propagator.jd).toBeCloseTo(JD, 12);
    propagator.step(0);
    expect(propagator.jd).toBeCloseTo(JD, 12);
  });

  it('stops at a deadline and resumes', () => {
    const propagator = new MeanElementPropagator(full, spacecraft, orbit(7_000, 0.001, 45));
    let polls = 0;
    expect(propagator.advanceTo(JD + 10, { deadline: () => (polls += 1) > 3 })).toBe(false);
    expect(propagator.jd).toBeCloseTo(JD + 1.5, 9);
    expect(propagator.advanceTo(JD + 10)).toBe(true);
    expect(propagator.jd).toBeCloseTo(JD + 10, 9);
  });

  it('honours a shorter longest step', () => {
    const propagator = new MeanElementPropagator(full, spacecraft, orbit(7_000, 0.001, 45));
    let polls = 0;
    propagator.advanceTo(JD + 1, { maxStepDays: 0.1, deadline: () => (polls += 1) > 5 });
    expect(propagator.jd).toBeCloseTo(JD + 0.5, 9);
  });

  it('uses more quadrature nodes for an eccentric orbit that dips into the air', () => {
    const drag = createForceModel({ gravityDegree: 2, gravityOrder: 0, sun: false, moon: false, radiationPressure: false, drag: true });
    const out = new Float64Array(6);
    const pack = (aKm: number, e: number) => [aKm, 0, e, 0, 0, 0];
    expect(averagedRates(j2Only, spacecraft, JD, pack(7_000, 0), out)).toBe(16);
    expect(averagedRates(j2Only, spacecraft, JD, pack(26_554, 0.74), out)).toBe(70);
    const transfer = averagedRates(drag, spacecraft, JD, pack(24_400, 0.73), out);
    expect(transfer).toBeGreaterThan(200);
    expect(averagedRates(drag, spacecraft, JD, pack(24_400, 0.73), out, { maxNodes: 96 })).toBe(96);
    // Perigee at 210 km: drag lowers the apogee, so both a and e shrink.
    expect(out[0]).toBeLessThan(0);
  });

  it('converges with the node count on a geostationary transfer orbit with drag', () => {
    const drag = createForceModel({ gravityDegree: 2, gravityOrder: 0, sun: false, moon: false, radiationPressure: false, drag: true });
    const elements = [24_400, 0, 0.73, 0.1, 0.05, 1];
    const coarse = new Float64Array(6);
    const fine = new Float64Array(6);
    averagedRates(drag, spacecraft, JD, elements, coarse);
    averagedRates(drag, spacecraft, JD, elements, fine, { minNodes: 4_000, maxNodes: 4_000 });
    expect(Math.abs(coarse[0] / fine[0] - 1)).toBeLessThan(0.01);
  });
});
