import { describe, expect, it } from 'vitest';
import { SPACE_WEATHER_HIGH } from './atmosphere';
import { MeanElementPropagator } from './averaged';
import { EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S } from './constants';
import { propagateCowell } from './cowell';
import {
  EQ_A, EQ_H, EQ_K, EQ_L, EQ_P, EQ_Q,
  cartesianToClassical,
  cartesianToEquinoctialArray,
  classicalToCartesian,
  equinoctialToClassical,
  meanMotionRadS,
  wrapToPi,
  type ClassicalElements
} from './elements';
import { createForceModel, type ForceModel } from './forceModel';
import { createNrlmsise00Atmosphere } from './nrlmsise00Atmosphere';
import { type Vec3 } from './vec';

const DEG = Math.PI / 180;
const spacecraft = { massKg: 1_000, dragAreaM2: 10, cd: 2.2, srpAreaM2: 10, cr: 1.3 };
const SLOW = [EQ_A, EQ_H, EQ_K, EQ_P, EQ_Q];

/** Mean of the five slow osculating elements over the samples in [fromDay, fromDay + windowDays). */
function windowMean(times: number[], samples: number[][], fromDay: number, windowDays: number): ClassicalElements {
  const sum = [0, 0, 0, 0, 0];
  let count = 0;
  for (let i = 0; i < times.length; i += 1) {
    if (times[i] < fromDay || times[i] >= fromDay + windowDays) continue;
    for (const slot of SLOW) sum[slot] += samples[i][slot];
    count += 1;
  }
  return equinoctialToClassical({
    aKm: sum[EQ_A] / count, h: sum[EQ_H] / count, k: sum[EQ_K] / count,
    p: sum[EQ_P] / count, q: sum[EQ_Q] / count, meanLongitudeRad: 0
  });
}

interface LowOrbitComparison {
  cowellDecayKm: number;
  averagedDecayKm: number;
  cowellNodeDriftRad: number;
  averagedNodeDriftRad: number;
}

/**
 * Runs Cowell and the averaged propagator side by side in low orbit.
 *
 * Cowell's osculating elements are read at each northward equator crossing,
 * where the J2 wobble is at the same phase every time, and averaged over a day
 * of crossings, which also evens out the daily wobble from the Earth's
 * longitude-dependent gravity. The averaged propagator starts from Cowell's
 * elements averaged over the first three revolutions and is read at the same
 * instants. The change is from the first day of crossings to the day that
 * starts `days` later.
 */
function compareInLowOrbit(forces: ForceModel, start: ClassicalElements, days: number): LowOrbitComparison {
  const jd = 2_460_000.5;
  const r: Vec3 = [0, 0, 0];
  const v: Vec3 = [0, 0, 0];
  classicalToCartesian(start, r, v);
  const seedWindowDays = (3 * 2 * Math.PI) / meanMotionRadS(start.aKm) / 86_400;

  const times: number[] = [];
  const samples: number[][] = [];
  const crossingDay: number[] = [];
  const cowellAxis: number[] = [];
  const cowellNode: number[] = [];
  let previousZ = NaN;
  let previousDay = 0;
  let previousAxis = 0;
  let previousNode = 0;
  propagateCowell(forces, spacecraft, { jd, rKm: r, vKmS: v }, jd + days + 1.3, {
    sampleEveryS: 10,
    onSample: (sampleJd, position, velocity) => {
      const day = sampleJd - jd;
      const osculating = cartesianToClassical(position, velocity);
      if (day < seedWindowDays) {
        const packed = [0, 0, 0, 0, 0, 0];
        cartesianToEquinoctialArray(packed, position, velocity);
        times.push(day);
        samples.push(packed);
      }
      if (previousZ < 0 && position[2] >= 0 && previousDay >= seedWindowDays / 2) {
        const fraction = -previousZ / (position[2] - previousZ);
        crossingDay.push(previousDay + fraction * (day - previousDay));
        cowellAxis.push(previousAxis + fraction * (osculating.aKm - previousAxis));
        const node = previousNode + fraction * wrapToPi(osculating.raanRad - previousNode);
        const last = cowellNode.length ? cowellNode[cowellNode.length - 1] : node;
        cowellNode.push(last + wrapToPi(node - last));
      }
      previousZ = position[2];
      previousDay = day;
      previousAxis = osculating.aKm;
      previousNode = osculating.raanRad;
    }
  });

  const seed = windowMean(times, samples, 0, seedWindowDays);
  const propagator = new MeanElementPropagator(forces, spacecraft, { epochJd: jd + seedWindowDays / 2, ...seed });
  const averagedAxis: number[] = [];
  const averagedNode: number[] = [];
  for (const day of crossingDay) {
    propagator.advanceTo(jd + day);
    const elements = propagator.elements();
    averagedAxis.push(elements.aKm);
    const last = averagedNode.length ? averagedNode[averagedNode.length - 1] : elements.raanRad;
    averagedNode.push(last + wrapToPi(elements.raanRad - last));
  }

  const dayMean = (series: number[], fromDay: number): number => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < crossingDay.length; i += 1) {
      if (crossingDay[i] < fromDay || crossingDay[i] >= fromDay + 1) continue;
      sum += series[i];
      count += 1;
    }
    return sum / count;
  };
  const first = crossingDay[0];
  const change = (series: number[]) => dayMean(series, first + days) - dayMean(series, first);
  return {
    cowellDecayKm: change(cowellAxis),
    averagedDecayKm: change(averagedAxis),
    cowellNodeDriftRad: change(cowellNode),
    averagedNodeDriftRad: change(averagedNode)
  };
}

describe('averaged propagator against Cowell on the same force model', () => {
  const station: ClassicalElements = { aKm: 6_728, e: 0.001, iRad: 51.64 * DEG, raanRad: 1, argPeriapsisRad: 0.3, meanAnomalyRad: 0 };

  it('low orbit, 4x4 gravity and drag: the same decay within 2 % and node drift within 0.5 % over three days', () => {
    const forces = createForceModel({ gravityDegree: 4, gravityOrder: 4, sun: false, moon: false, radiationPressure: false, drag: true });
    const result = compareInLowOrbit(forces, station, 3);
    // 2.7 km of decay and 15 deg of node regression in three days at 350 km.
    expect(result.cowellDecayKm).toBeLessThan(-2);
    expect(result.cowellNodeDriftRad / DEG).toBeLessThan(-15);
    expect(Math.abs(result.averagedDecayKm / result.cowellDecayKm - 1)).toBeLessThan(0.02);
    expect(Math.abs(result.averagedNodeDriftRad / result.cowellNodeDriftRad - 1)).toBeLessThan(0.005);
  });

  it('low orbit, every force on: the same decay within 2 % and node drift within 0.5 % over three days', () => {
    const result = compareInLowOrbit(createForceModel(), station, 3);
    expect(result.cowellDecayKm).toBeLessThan(-2);
    expect(Math.abs(result.averagedDecayKm / result.cowellDecayKm - 1)).toBeLessThan(0.02);
    expect(Math.abs(result.averagedNodeDriftRad / result.cowellNodeDriftRad - 1)).toBeLessThan(0.005);
  });

  it('low orbit in NRLMSISE-00 air at high solar activity: the same decay within 2 % over a day', () => {
    // The averaged propagator holds the clock still around each revolution; the
    // day-night bulge is fixed to the Sun, so that costs nothing visible here.
    const forces = createForceModel({
      gravityDegree: 4, gravityOrder: 4, sun: false, moon: false, radiationPressure: false,
      atmosphere: createNrlmsise00Atmosphere(), weather: SPACE_WEATHER_HIGH
    });
    const result = compareInLowOrbit(forces, station, 1);
    // Three times the decay of the static table: 2.8 km a day at 350 km.
    expect(result.cowellDecayKm).toBeLessThan(-2);
    expect(result.cowellDecayKm).toBeGreaterThan(-4);
    expect(Math.abs(result.averagedDecayKm / result.cowellDecayKm - 1)).toBeLessThan(0.02);
  });

  it.each([
    // Without the J2 radial offset in the drag the averaged decay is 17 % slow at
    // the equator and 10 % fast over the poles; with it both agree within 1 %.
    ['near-equatorial', 5],
    ['polar', 90]
  ])('J2 and drag on a %s orbit: the oblateness moves the real path through the air, and the decay still agrees within 1 %', (_label, inclinationDeg) => {
    const forces = createForceModel({ gravityDegree: 2, gravityOrder: 0, sun: false, moon: false, radiationPressure: false, drag: true });
    const result = compareInLowOrbit(forces, { ...station, iRad: inclinationDeg * DEG }, 3);
    expect(result.cowellDecayKm).toBeLessThan(-2);
    expect(Math.abs(result.averagedDecayKm / result.cowellDecayKm - 1)).toBeLessThan(0.01);
    if (inclinationDeg === 90) {
      // A polar orbit's node stands still under J2.
      expect(Math.abs(result.cowellNodeDriftRad) / DEG).toBeLessThan(1e-3);
      expect(Math.abs(result.averagedNodeDriftRad) / DEG).toBeLessThan(1e-3);
    } else {
      expect(Math.abs(result.averagedNodeDriftRad / result.cowellNodeDriftRad - 1)).toBeLessThan(0.005);
    }
  });

  it('geostationary orbit, 4x4 gravity, Sun, Moon and radiation pressure: the same inclination within 0.03 deg after a year', () => {
    const forces = createForceModel({ gravityDegree: 4, gravityOrder: 4, sun: true, moon: true, radiationPressure: true, drag: false });
    const jd = 2_460_676.5;
    const initial = {
      epochJd: jd, aKm: Math.cbrt(EARTH_MU_KM3_S2 / EARTH_ROTATION_RAD_S ** 2), e: 0.0002,
      iRad: 0.05 * DEG, raanRad: 1.2, argPeriapsisRad: 0.4, meanAnomalyRad: 2
    };
    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    classicalToCartesian(initial, r, v);
    const end = propagateCowell(forces, spacecraft, { jd, rKm: r, vKmS: v }, jd + 365.25, { rtol: 1e-10 });
    const cowell = cartesianToClassical(end.rKm, end.vKmS);

    const propagator = new MeanElementPropagator(forces, spacecraft, initial);
    expect(propagator.advanceTo(jd + 365.25)).toBe(true);
    const averaged = propagator.elements();
    expect(cowell.iRad / DEG).toBeGreaterThan(0.9);
    expect(Math.abs(averaged.iRad - cowell.iRad) / DEG).toBeLessThan(0.03);
    expect(Math.abs(wrapToPi(averaged.raanRad - cowell.raanRad)) / DEG).toBeLessThan(0.5);
    // The tesseral resonance has pushed both orbits the same few km in a year.
    expect(Math.abs(cowell.aKm - initial.aKm)).toBeGreaterThan(5);
    expect(Math.abs(averaged.aKm - cowell.aKm)).toBeLessThan(1.5);
  });

  it('GPS orbit, 4x4 gravity: two revolutions a day resonate, and both methods lose the same 0.6 km in 100 days within 3 %', () => {
    const forces = createForceModel({ gravityDegree: 4, gravityOrder: 4, sun: false, moon: false, radiationPressure: false, drag: false });
    const jd = 2_460_676.5;
    const aKm = Math.cbrt(EARTH_MU_KM3_S2 / (2 * EARTH_ROTATION_RAD_S) ** 2);
    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    classicalToCartesian({ aKm, e: 0.005, iRad: 55 * DEG, raanRad: 1, argPeriapsisRad: 0.3, meanAnomalyRad: 0 }, r, v);

    // Mean elements: osculating ones averaged over one sidereal day, two revolutions.
    const siderealDay = (2 * Math.PI) / EARTH_ROTATION_RAD_S / 86_400;
    const times: number[] = [];
    const samples: number[][] = [];
    propagateCowell(forces, spacecraft, { jd, rKm: r, vKmS: v }, jd + 100 + siderealDay + 0.01, {
      rtol: 1e-11,
      sampleEveryS: 300,
      onSample: (sampleJd, position, velocity) => {
        const day = sampleJd - jd;
        if (day >= siderealDay && day < 100) return;
        const packed = [0, 0, 0, 0, 0, 0];
        cartesianToEquinoctialArray(packed, position, velocity);
        times.push(day);
        samples.push(packed);
      }
    });
    const first = windowMean(times, samples, 0, siderealDay);
    const last = windowMean(times, samples, 100, siderealDay);
    // Where along the orbit: the osculating mean longitude in the middle of the first day.
    let middle = 0;
    for (let i = 0; i < times.length; i += 1) {
      if (Math.abs(times[i] - siderealDay / 2) < Math.abs(times[middle] - siderealDay / 2)) middle = i;
    }
    const meanAnomalyRad = wrapToPi(samples[middle][EQ_L] - first.raanRad - first.argPeriapsisRad);

    const propagator = new MeanElementPropagator(forces, spacecraft, { epochJd: jd + times[middle], ...first, meanAnomalyRad });
    expect(propagator.advanceTo(jd + times[middle] + 100)).toBe(true);
    const averaged = propagator.elements();
    const cowellChangeKm = last.aKm - first.aKm;
    expect(cowellChangeKm).toBeLessThan(-0.5);
    expect(cowellChangeKm).toBeGreaterThan(-0.7);
    expect(Math.abs((averaged.aKm - first.aKm) / cowellChangeKm - 1)).toBeLessThan(0.03);
    expect(Math.abs(averaged.iRad - last.iRad) / DEG).toBeLessThan(1e-4);
    expect(Math.abs(wrapToPi(averaged.raanRad - last.raanRad)) / DEG).toBeLessThan(1e-3);
    expect(Math.abs(averaged.e - last.e)).toBeLessThan(5e-6);
  });
});
