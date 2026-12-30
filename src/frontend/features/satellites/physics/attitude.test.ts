import { describe, expect, it } from 'vitest';
import { bodyAxes, createBodyAxes, toBodyFrame, tumbleAxisFromSeed, type AttitudeLaw } from './attitude';
import { cross, dot, norm, type Vec3 } from './vec';

const r: Vec3 = [7_000, 0, 0];
const v: Vec3 = [0, 5, 5.5];
const sun: Vec3 = [1.0e8, 1.1e8, 2.0e7];
const inputs = { rKm: r, vKmS: v, sunKm: sun, elapsedS: 1_234.5, spinPeriodS: 90, tumbleAxis: tumbleAxisFromSeed(25_544) };

/** Compares directions by value, so that a negative zero in a component counts as zero. */
function expectAxis(actual: Vec3, expected: Vec3): void {
  for (let i = 0; i < 3; i += 1) expect(actual[i]).toBeCloseTo(expected[i], 12);
}

describe('attitude steering laws', () => {
  it.each(['nadir', 'yaw-steering', 'inertial', 'spin', 'tumbling'] as AttitudeLaw[])(
    '%s gives a right-handed set of unit axes', (law) => {
      const axes = bodyAxes(createBodyAxes(), law, inputs);
      for (const axis of [axes.x, axes.y, axes.z]) expect(norm(axis)).toBeCloseTo(1, 12);
      expect(dot(axes.x, axes.y)).toBeCloseTo(0, 12);
      expect(dot(axes.y, axes.z)).toBeCloseTo(0, 12);
      const z = cross([0, 0, 0], axes.x, axes.y);
      expect(dot(z, axes.z)).toBeCloseTo(1, 12);
    }
  );

  it('nadir: +Z to the Earth, +X forward, +Y against the angular momentum', () => {
    const axes = bodyAxes(createBodyAxes(), 'nadir', inputs);
    expectAxis(axes.z, [-1, 0, 0]);
    expect(dot(axes.x, v)).toBeCloseTo(norm(v), 9);
    const h = cross([0, 0, 0], r, v);
    expect(dot(axes.y, h)).toBeCloseTo(-norm(h), 6);
  });

  it('yaw steering: +Z to the Earth, +Y square to the Sun, +X on the Sun side', () => {
    const axes = bodyAxes(createBodyAxes(), 'yaw-steering', inputs);
    const toSun: Vec3 = [sun[0] - r[0], sun[1] - r[1], sun[2] - r[2]];
    expectAxis(axes.z, [-1, 0, 0]);
    expect(dot(axes.y, toSun) / norm(toSun)).toBeCloseTo(0, 12);
    expect(dot(axes.x, toSun)).toBeGreaterThan(0);
    // With the Sun square to +Y, a drive about +Y can face its cells exactly at it.
    const inBody = toBodyFrame([0, 0, 0], axes, toSun);
    expect(inBody[1] / norm(toSun)).toBeCloseTo(0, 12);
  });

  it('yaw steering falls back to the nadir frame when the Sun is on the local vertical', () => {
    const overhead: Vec3 = [1.5e8, 0, 0];
    const yaw = bodyAxes(createBodyAxes(), 'yaw-steering', { ...inputs, sunKm: overhead });
    const nadir = bodyAxes(createBodyAxes(), 'nadir', inputs);
    expect(yaw.y).toEqual(nadir.y);
  });

  it('inertial: +X along the angular momentum whatever the place in the orbit', () => {
    const here = bodyAxes(createBodyAxes(), 'inertial', inputs);
    // A quarter of an orbit on, in the same plane.
    const there = bodyAxes(createBodyAxes(), 'inertial', {
      ...inputs, rKm: [0, 4_709, 5_180], vKmS: [-7.43, 0, 0]
    });
    expect(dot(here.x, there.x)).toBeCloseTo(1, 4);
  });

  it('spin and tumble turn once a period about a fixed axis', () => {
    for (const law of ['spin', 'tumbling'] as AttitudeLaw[]) {
      const start = bodyAxes(createBodyAxes(), law, { ...inputs, elapsedS: 0 });
      const quarter = bodyAxes(createBodyAxes(), law, { ...inputs, elapsedS: 22.5 });
      const full = bodyAxes(createBodyAxes(), law, { ...inputs, elapsedS: 90 });
      expect(dot(start.z, quarter.z)).toBeCloseTo(1, 12);
      expect(dot(start.x, quarter.x)).toBeCloseTo(0, 12);
      expect(dot(start.x, quarter.y)).toBeCloseTo(-1, 12);
      expect(dot(start.x, full.x)).toBeCloseTo(1, 12);
    }
    expectAxis(bodyAxes(createBodyAxes(), 'spin', inputs).z, [0, 0, 1]);
  });

  it('seeds give repeatable, well-spread unit axes', () => {
    expect(tumbleAxisFromSeed(7)).toEqual(tumbleAxisFromSeed(7));
    let sum: Vec3 = [0, 0, 0];
    for (let seed = 1; seed <= 400; seed += 1) {
      const axis = tumbleAxisFromSeed(seed);
      expect(norm(axis)).toBeCloseTo(1, 12);
      sum = [sum[0] + axis[0], sum[1] + axis[1], sum[2] + axis[2]];
    }
    // The mean of evenly spread directions is near zero.
    expect(norm(sum) / 400).toBeLessThan(0.1);
  });
});
