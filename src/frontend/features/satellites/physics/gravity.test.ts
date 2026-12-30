import { describe, expect, it } from 'vitest';
import { EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S, EGM96_GM_KM3_S2, EGM96_RADIUS_KM } from './constants';
import { propagateCowell } from './cowell';
import { classicalToCartesian } from './elements';
import { createForceModel } from './forceModel';
import { eciToEcef } from './frames';
import { EGM96_NORMALIZED_COEFFICIENTS, createGravityField, zonalCoefficient } from './gravity';
import { norm, type Vec3 } from './vec';

const DEG = Math.PI / 180;
const POINTS: Vec3[] = [
  [6_778, 0, 0],
  [0, 0, 6_900],
  [4_000, -4_500, 3_200],
  [-30_000, 25_000, 15_000],
  [1_234.5, 6_543.2, -2_345.6]
];

describe('EGM96 coefficients', () => {
  it('give the familiar zonal terms J2, J3 and J4', () => {
    expect(Math.abs(zonalCoefficient(2) - 1.08262668e-3)).toBeLessThan(1e-11);
    expect(Math.abs(zonalCoefficient(3) + 2.5327e-6)).toBeLessThan(1e-10);
    expect(Math.abs(zonalCoefficient(4) + 1.6196e-6)).toBeLessThan(1e-10);
  });

  it('give the equatorial ellipticity J22 = 1.815e-6 with its long axis at 14.93 deg W', () => {
    const row = EGM96_NORMALIZED_COEFFICIENTS.find(([n, m]) => n === 2 && m === 2);
    if (!row) throw new Error('missing C22');
    const unnormalize = Math.sqrt((2 * 5) / 24); // (2 - 0)(2n + 1)(n - m)! / (n + m)! for n = m = 2
    const c22 = row[2] * unnormalize;
    const s22 = row[3] * unnormalize;
    expect(Math.abs(Math.hypot(c22, s22) - 1.815e-6)).toBeLessThan(1e-9);
    expect(Math.abs((0.5 * Math.atan2(s22, c22)) / DEG + 14.93)).toBeLessThan(0.01);
  });
});

describe('harmonic gravity', () => {
  it.each([[2, 0], [2, 2], [3, 3], [4, 0], [4, 2], [4, 4]])(
    'degree %d, order %d: the acceleration is the gradient of the potential',
    (degree, order) => {
      const field = createGravityField(degree, order);
      const step = 1e-2;
      for (const point of POINTS) {
        const acceleration = field.accelerationEcef([0, 0, 0], point);
        for (let axis = 0; axis < 3; axis += 1) {
          const ahead: Vec3 = [point[0], point[1], point[2]];
          const behind: Vec3 = [point[0], point[1], point[2]];
          ahead[axis] += step;
          behind[axis] -= step;
          const slope = (field.potentialEcef(ahead) - field.potentialEcef(behind)) / (2 * step);
          expect(Math.abs(slope - acceleration[axis])).toBeLessThan(2e-8 * norm(acceleration));
        }
      }
    }
  );

  it('reduces to the closed-form J2 acceleration for degree 2, order 0', () => {
    const field = createGravityField(2, 0);
    const j2 = zonalCoefficient(2);
    for (const [x, y, z] of POINTS) {
      const r = Math.hypot(x, y, z);
      const factor = (-1.5 * j2 * EGM96_GM_KM3_S2 * EGM96_RADIUS_KM ** 2) / r ** 5;
      const ratio = (5 * z * z) / (r * r);
      const expected = [factor * x * (1 - ratio), factor * y * (1 - ratio), factor * z * (3 - ratio)];
      const actual = field.accelerationEcef([0, 0, 0], [x, y, z]);
      for (let axis = 0; axis < 3; axis += 1) {
        expect(Math.abs(actual[axis] - expected[axis])).toBeLessThan(1e-13 * Math.hypot(...expected));
      }
    }
  });

  it('is 1.25e-2 m/s² at 400 km over the equator, a thousandth of the central pull', () => {
    const j2 = norm(createGravityField(2, 0).accelerationEcef([0, 0, 0], [6_778.137, 0, 0])) * 1_000;
    expect(Math.abs(j2 - 1.2475e-2)).toBeLessThan(2e-6);
  });

  it('turns with the Earth: the inertial acceleration is the fixed-frame one rotated back', () => {
    const field = createGravityField(4, 4);
    const jd = 2_460_676.5;
    const r: Vec3 = [4_000, -4_500, 3_200];
    const inertial = field.accelerationEci([0, 0, 0], r, jd);
    const fixed = field.accelerationEcef([0, 0, 0], eciToEcef([0, 0, 0], r, jd));
    const rotated = eciToEcef([0, 0, 0], inertial, jd);
    for (let axis = 0; axis < 3; axis += 1) expect(Math.abs(rotated[axis] - fixed[axis])).toBeLessThan(1e-18);
    expect(Math.abs(norm(inertial) - norm(fixed))).toBeLessThan(1e-18);
  });

  it('rejects truncations the stored coefficients cannot serve', () => {
    expect(() => createGravityField(5, 5)).toThrow(RangeError);
    expect(() => createGravityField(1, 0)).toThrow(RangeError);
    expect(() => createGravityField(3, 4)).toThrow(RangeError);
  });

  it('conserves the Jacobi integral over a day in a field that turns with the Earth', () => {
    // In the rotating frame the 4x4 field is static, so v²/2 - U - omega * h_z
    // is constant while the inertial energy alone is not.
    const forces = createForceModel({ gravityDegree: 4, gravityOrder: 4, sun: false, moon: false, radiationPressure: false, drag: false });
    const field = createGravityField(4, 4);
    const spacecraft = { massKg: 1_000, dragAreaM2: 10, cd: 2.2, srpAreaM2: 10, cr: 1.3 };
    const r: Vec3 = [0, 0, 0];
    const v: Vec3 = [0, 0, 0];
    classicalToCartesian({ aKm: 7_000, e: 0.01, iRad: 60 * DEG, raanRad: 1, argPeriapsisRad: 0.3, meanAnomalyRad: 0 }, r, v);
    const jacobi: number[] = [];
    const energy: number[] = [];
    propagateCowell(forces, spacecraft, { jd: 2_460_000.5, rKm: r, vKmS: v }, 2_460_001.5, {
      sampleEveryS: 300,
      onSample: (jd, position, velocity) => {
        const potential = EARTH_MU_KM3_S2 / norm(position) + field.potentialEcef(eciToEcef([0, 0, 0], position, jd));
        const specificEnergy = 0.5 * (velocity[0] ** 2 + velocity[1] ** 2 + velocity[2] ** 2) - potential;
        energy.push(specificEnergy);
        jacobi.push(specificEnergy - EARTH_ROTATION_RAD_S * (position[0] * velocity[1] - position[1] * velocity[0]));
      }
    });
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(jacobi.length).toBe(289);
    expect(spread(jacobi) / Math.abs(jacobi[0])).toBeLessThan(1e-8);
    expect(spread(energy)).toBeGreaterThan(1_000 * spread(jacobi));
  });
});
