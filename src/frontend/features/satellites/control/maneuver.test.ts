import { describe, expect, it } from 'vitest';
import { classicalToCartesian } from '../physics/elements';
import type { Vec3 } from '../physics/vec';
import { axisGainKm, elementsAfterDeltaV } from './maneuver';

const DEG = Math.PI / 180;

describe('raising an orbit', () => {
  const elements = { aKm: 6_795.6, e: 0.0005, iRad: 51.64 * DEG, raanRad: 1, argPeriapsisRad: 0.3, meanAnomalyRad: 2 };
  const state = () => {
    const rKm: Vec3 = [0, 0, 0];
    const vKmS: Vec3 = [0, 0, 0];
    classicalToCartesian(elements, rKm, vKmS);
    return { rKm, vKmS, speed: Math.hypot(...vKmS) };
  };

  it('lifts the station by the published 2.36 km for 1.35 m/s', () => {
    // Cygnus NG-19's reboost of 2023: 1.35 m/s raised the mean altitude 2.36 km.
    const { vKmS, speed } = state();
    const push: Vec3 = [(vKmS[0] / speed) * 1.35, (vKmS[1] / speed) * 1.35, (vKmS[2] / speed) * 1.35];
    const after = elementsAfterDeltaV(elements, push);
    expect(after.aKm - elements.aKm).toBeCloseTo(axisGainKm(elements.aKm, 1.35), 2);
    expect((after.aKm - elements.aKm) / 2.36).toBeGreaterThan(0.98);
    expect((after.aKm - elements.aKm) / 2.36).toBeLessThan(1.03);
    // The plane does not move for a push along the flight direction.
    expect(after.iRad).toBeCloseTo(elements.iRad, 12);
    expect(after.raanRad).toBeCloseTo(elements.raanRad, 10);
    // A quarter of a metre a second, a Progress burn of 4 minutes 48 seconds: 440 m.
    expect(axisGainKm(6_795.6, 0.25)).toBeCloseTo(0.444, 2);
  });

  it('leaves the craft where it was, and turns the plane for a push across it', () => {
    const { rKm, vKmS } = state();
    // Across the orbit: along r × v.
    const normal: Vec3 = [rKm[1] * vKmS[2] - rKm[2] * vKmS[1], rKm[2] * vKmS[0] - rKm[0] * vKmS[2], rKm[0] * vKmS[1] - rKm[1] * vKmS[0]];
    const size = Math.hypot(...normal);
    const after = elementsAfterDeltaV(elements, [(normal[0] / size) * 10, (normal[1] / size) * 10, (normal[2] / size) * 10]);
    const rAfter: Vec3 = [0, 0, 0];
    classicalToCartesian(after, rAfter, [0, 0, 0]);
    for (let k = 0; k < 3; k += 1) expect(rAfter[k]).toBeCloseTo(rKm[k], 6);
    // 10 m/s across 7.66 km/s turns the plane 0.075 degrees. The speed grows by v·(Δv/v)²/2, which lifts the orbit 12 m.
    expect(after.aKm - elements.aKm).toBeCloseTo(0.0116, 3);
    expect(Math.hypot(after.iRad - elements.iRad, (after.raanRad - elements.raanRad) * Math.sin(elements.iRad)) / DEG).toBeCloseTo(0.0748, 3);
  });
});
