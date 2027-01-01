import { describe, expect, it } from 'vitest';
import { EARTH_MU_KM3_S2 } from './constants';
import { propagateCowell } from './cowell';
import { classicalToCartesian, meanMotionRadS } from './elements';
import { createForceModel } from './forceModel';
import { createDormandPrince, createRk4, type Derivative } from './integrators';
import { distance, type Vec3 } from './vec';

const DEG = Math.PI / 180;
const oscillator: Derivative = (_t, y, dydt) => {
  dydt[0] = y[1];
  dydt[1] = -y[0];
};

function rk4Error(steps: number): number {
  const step = createRk4(2);
  const y = Float64Array.of(1, 0);
  const h = 10 / steps;
  for (let i = 0; i < steps; i += 1) step(oscillator, i * h, y, h);
  return Math.hypot(y[0] - Math.cos(10), y[1] + Math.sin(10));
}

describe('RK4', () => {
  it('is fourth order: halving the step cuts the error sixteen-fold', () => {
    const ratio = rk4Error(200) / rk4Error(400);
    expect(ratio).toBeGreaterThan(15);
    expect(ratio).toBeLessThan(17);
  });
});

describe('Dormand-Prince 5(4)', () => {
  const options = { rtol: 1e-11, atol: [1e-13, 1e-13] };

  it('lands exactly on the end time, within tolerance, and returns when run backward', () => {
    const { integrate } = createDormandPrince(2);
    const y = Float64Array.of(1, 0);
    const forward = integrate(oscillator, 0, y, 25, options);
    expect(Math.hypot(y[0] - Math.cos(25), y[1] + Math.sin(25))).toBeLessThan(1e-8);
    expect(forward.steps).toBeGreaterThan(50);
    expect(forward.nextStep).toBeGreaterThan(0);
    integrate(oscillator, 25, y, 0, { ...options, initialStep: forward.nextStep });
    expect(Math.hypot(y[0] - 1, y[1])).toBeLessThan(2e-8);
  });

  it('takes shorter steps where the solution turns faster', () => {
    const { integrate } = createDormandPrince(2);
    const stiff: Derivative = (_t, y, dydt) => {
      dydt[0] = y[1];
      dydt[1] = -100 * y[0];
    };
    const slow = integrate(oscillator, 0, Float64Array.of(1, 0), 10, options).steps;
    const fast = integrate(stiff, 0, Float64Array.of(1, 0), 10, options).steps;
    expect(fast).toBeGreaterThan(5 * slow);
  });

  it('does nothing over an empty interval', () => {
    const y = Float64Array.of(1, 0);
    expect(createDormandPrince(2).integrate(oscillator, 3, y, 3, options).steps).toBe(0);
    expect(y[0]).toBe(1);
  });
});

describe('Cowell propagation of two-body motion', () => {
  const pointMass = createForceModel({ gravityDegree: 0, sun: false, moon: false, radiationPressure: false, drag: false });
  const spacecraft = { massKg: 1_000, dragAreaM2: 10, cd: 2.2, srpAreaM2: 10, cr: 1.3 };
  const elements = { aKm: 8_000, e: 0.2, iRad: 40 * DEG, raanRad: 1, argPeriapsisRad: 2, meanAnomalyRad: 0.5 };
  const jd = 2_460_000.5;

  function keplerState(days: number): { r: Vec3; v: Vec3 } {
    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    classicalToCartesian({ ...elements, meanAnomalyRad: elements.meanAnomalyRad + meanMotionRadS(elements.aKm) * days * 86_400 }, r, v);
    return { r, v };
  }

  it('follows the Kepler orbit to 5 cm over a day with the adaptive integrator', () => {
    const start = keplerState(0);
    const end = propagateCowell(pointMass, spacecraft, { jd, rKm: start.r, vKmS: start.v }, jd + 1);
    expect(distance(end.rKm, keplerState(1).r)).toBeLessThan(5e-5);
    expect(end.jd).toBe(jd + 1);
  });

  it('runs backward to where it started', () => {
    const start = keplerState(0);
    const end = propagateCowell(pointMass, spacecraft, { jd, rKm: start.r, vKmS: start.v }, jd + 0.5);
    const back = propagateCowell(pointMass, spacecraft, end, jd);
    expect(distance(back.rKm, start.r)).toBeLessThan(5e-5);
  });

  it('samples at the start, at every interval and at the end', () => {
    const start = keplerState(0);
    const times: number[] = [];
    propagateCowell(pointMass, spacecraft, { jd, rKm: start.r, vKmS: start.v }, jd + 1_000 / 86_400, {
      sampleEveryS: 300,
      onSample: (sampleJd) => times.push(Math.round((sampleJd - jd) * 86_400))
    });
    expect(times).toEqual([0, 300, 600, 900, 1_000]);
  });

  it('agrees with fixed RK4 steps of 10 s to a few metres over three revolutions', () => {
    const start = keplerState(0);
    const periodDays = (2 * Math.PI) / meanMotionRadS(elements.aKm) / 86_400;
    const end = propagateCowell(pointMass, spacecraft, { jd, rKm: start.r, vKmS: start.v }, jd + 3 * periodDays, { fixedStepS: 10 });
    expect(distance(end.rKm, start.r)).toBeLessThan(5e-3);
    const energy = 0.5 * (end.vKmS[0] ** 2 + end.vKmS[1] ** 2 + end.vKmS[2] ** 2) - EARTH_MU_KM3_S2 / Math.hypot(...end.rKm);
    expect(Math.abs(energy + EARTH_MU_KM3_S2 / (2 * elements.aKm))).toBeLessThan(1e-8);
  });
});
