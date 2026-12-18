import { describe, expect, it } from 'vitest';
import {
  buildSolarFeatureBlendView,
  materializeSolarFeatureSetFromBlendView,
  normalizeSolarFeatureSetFromState,
  solarFeatureEntryBrightness,
  sampleSolarFeatureEntryPoint,
  SolarEase,
  type SolarArcPoint,
  type SolarFeature,
  type SolarFeatureBlendEntry,
  type SolarFeatureSet
} from './solarFeatureBlending';

function featureSet(activityIndex: number | null): SolarFeatureSet {
  const feature = { id: 'loop-1', kind: 'loop', brightness: 1, speedFactor: 1, peakExtent: 1.2, arc: [[1, 0, 0], [0, 1, 0]] };
  return { features: [feature], featureById: new Map([[feature.id, feature]]), activityIndex, epochJd: 2_460_000.5 } as SolarFeatureSet;
}

const halfway = (current: SolarFeatureSet, target: SolarFeatureSet) => buildSolarFeatureBlendView({
  currentFeatureSet: current,
  targetFeatureSet: target,
  blendStartMs: 0,
  blendDurationMs: 1_000,
  nowMs: 500
});

// Number(null) is 0, so a missing activity used to blend as a completely quiet Sun.
describe('solar feature blending with unknown activity', () => {
  it('takes the target activity when the current one is unknown', () => {
    expect(halfway(featureSet(null), featureSet(0.6)).activityIndex).toBe(0.6);
  });

  it('keeps the current activity when the target one is unknown', () => {
    expect(halfway(featureSet(0.6), featureSet(null)).activityIndex).toBe(0.6);
  });

  it('keeps unknown activity unknown when a blend is materialized', () => {
    const view = halfway(featureSet(null), featureSet(null));
    expect(materializeSolarFeatureSetFromBlendView(view, 2_460_000.5)?.activityIndex).toBeNull();
  });
});

function feature(id: string, arc: SolarArcPoint[]): SolarFeature {
  return {
    id,
    kind: 'loop',
    brightness: 1,
    speedFactor: 0.2,
    peakExtent: 1,
    arc,
  };
}

function entry(fromPoint: SolarArcPoint, toPoint: SolarArcPoint): SolarFeatureBlendEntry {
  return {
    id: 'persistent-loop',
    kind: 'loop',
    fromFeature: feature('persistent-loop', [fromPoint, fromPoint]),
    toFeature: feature('persistent-loop', [toPoint, toPoint]),
    fromWeight: 1,
    toWeight: 1,
  };
}

function radius(point: SolarArcPoint): number {
  return Math.hypot(...point);
}

function pointAtDegrees(angleDeg: number, pointRadius = 1): SolarArcPoint {
  const angle = angleDeg * Math.PI / 180;
  return [Math.cos(angle) * pointRadius, Math.sin(angle) * pointRadius, 0];
}

describe('coronal-loop spherical cross-fade (B066)', () => {
  it('moves along the sphere while interpolating radial height separately', () => {
    const from: SolarArcPoint = [1, 0, 0];
    const to: SolarArcPoint = [-0.8, 0.8 * Math.sqrt(3), 0];
    const midpoint = sampleSolarFeatureEntryPoint(entry(from, to), 0, 0.5)!;

    // A Cartesian midpoint has radius 0.7 and would disappear below the photosphere.
    expect(radius([
      (from[0] + to[0]) * 0.5,
      (from[1] + to[1]) * 0.5,
      (from[2] + to[2]) * 0.5,
    ])).toBeCloseTo(0.7, 12);
    expect(radius(midpoint)).toBeCloseTo(1.3, 12);
    expect(midpoint[0]).toBeCloseTo(0.65, 12);
    expect(midpoint[1]).toBeCloseTo(1.3 * Math.sqrt(3) / 2, 12);
    expect(midpoint[2]).toBeCloseTo(0, 12);

    const quarter = sampleSolarFeatureEntryPoint(entry(from, to), 0, 0.25)!;
    expect(radius(quarter)).toBeCloseTo(1.15, 12);
    expect(Math.atan2(quarter[1], quarter[0])).toBeCloseTo(Math.PI / 6, 12);
  });

  it('preserves exact endpoints and handles parallel and antipodal directions', () => {
    const from: SolarArcPoint = [2, 0, 0];
    const to: SolarArcPoint = [-4, 0, 0];
    const blendEntry = entry(from, to);

    expect(sampleSolarFeatureEntryPoint(blendEntry, 0, 0)).toEqual(from);
    expect(sampleSolarFeatureEntryPoint(blendEntry, 0, 1)).toEqual(to);

    const antipodalMidpoint = sampleSolarFeatureEntryPoint(blendEntry, 0, 0.5)!;
    expect(antipodalMidpoint.every(Number.isFinite)).toBe(true);
    expect(radius(antipodalMidpoint)).toBeCloseTo(3, 12);
    expect(antipodalMidpoint[0]).toBeCloseTo(0, 12);

    const parallelMidpoint = sampleSolarFeatureEntryPoint(
      entry([2, 0, 0], [4, 0, 0]),
      0,
      0.5,
    )!;
    expect(parallelMidpoint).toEqual([3, 0, 0]);
  });

  it('uses the defined direction when one endpoint is at the origin', () => {
    expect(sampleSolarFeatureEntryPoint(
      entry([0, 0, 0], [0, 4, 0]),
      0,
      0.25,
    )).toEqual([0, 1, 0]);
    expect(sampleSolarFeatureEntryPoint(
      entry([2, 0, 0], [0, 0, 0]),
      0,
      0.5,
    )).toEqual([1, 0, 0]);
    expect(sampleSolarFeatureEntryPoint(
      entry([0, 0, 0], [0, 0, 0]),
      0,
      0.5,
    )).toEqual([0, 0, 0]);
  });

  it('takes the constant-speed shortest arc across longitude wrap and near antipodes', () => {
    const wrapped = sampleSolarFeatureEntryPoint(
      entry(pointAtDegrees(170), pointAtDegrees(-170)),
      0,
      0.25,
    )!;
    expect(radius(wrapped)).toBeCloseTo(1, 12);
    expect(Math.atan2(wrapped[1], wrapped[0]) * 180 / Math.PI).toBeCloseTo(175, 12);

    const nearAntipodal = sampleSolarFeatureEntryPoint(
      entry(pointAtDegrees(0), pointAtDegrees(179)),
      0,
      0.25,
    )!;
    expect(radius(nearAntipodal)).toBeCloseTo(1, 12);
    expect(Math.atan2(nearAntipodal[1], nearAntipodal[0]) * 180 / Math.PI)
      .toBeCloseTo(44.75, 12);
  });

  it('materializes interrupted blends without baking a chord through the Sun', () => {
    const blendEntry = entry(
      [1, 0, 0],
      [-0.5, Math.sqrt(3) / 2, 0],
    );
    const materialized = materializeSolarFeatureSetFromBlendView({
      blendAlpha: 0.5,
      activityIndex: 0.5,
      entries: [blendEntry],
      nextCurrentFeatureSet: null,
      nextTargetFeatureSet: null,
      nextBlendStartMs: 0,
      complete: false,
    }, 2_451_672);

    expect(materialized?.features).toHaveLength(1);
    for (const point of materialized!.features[0]!.arc) {
      expect(radius(point)).toBeCloseTo(1, 12);
      expect(Math.atan2(point[1], point[0])).toBeCloseTo(Math.PI / 3, 12);
    }
  });
});

describe('SolarEase (H2.9)', () => {
  it('shows the first target directly when nothing was shown before', () => {
    const ease = new SolarEase();
    ease.restart(0);
    expect(ease.step(0.7, 10, 1_500)).toBe(0.7);
  });

  it('eases from the shown value to the new target, then follows a moving target', () => {
    const ease = new SolarEase();
    ease.step(0.2, 0, 1_500);
    ease.restart(1_000);
    // Halfway through a smoothstep is exactly halfway.
    expect(ease.step(0.8, 1_750, 1_500)).toBeCloseTo(0.5, 12);
    expect(ease.step(0.9, 2_500, 1_500)).toBe(0.9);
    expect(ease.step(0.95, 2_600, 1_500)).toBe(0.95);
  });

  it('restarts from the value shown mid-ease', () => {
    const ease = new SolarEase();
    ease.step(0, 0, 1_000);
    ease.restart(0);
    expect(ease.step(1, 500, 1_000)).toBeCloseTo(0.5, 12);
    ease.restart(500);
    expect(ease.step(0, 1_000, 1_000)).toBeCloseTo(0.25, 12);
  });

  it('skips an ease when asked and does not resume it later', () => {
    const ease = new SolarEase();
    ease.step(0.2, 0, 1_500);
    ease.restart(0);
    expect(ease.step(0.8, 0, 1_500, true)).toBe(0.8);
    expect(ease.step(0.8, 100, 1_500)).toBe(0.8);
  });
});

describe('density-weighted coronal emission', () => {
  function state(density: unknown) {
    return normalizeSolarFeatureSetFromState({ corona: { features: [{
      id: 'arch', arc: [[1, 0, 0], [1, 1, 0]], brightness: 0.8, electron_density_m3: density
    }] } }, 2_460_000.5)!;
  }

  it('blends the two intensities without changing the brightness used for geometry', () => {
    const faint = state(0.75e15);
    const bright = state(3e15);
    expect(faint.features[0].emission).toBeCloseTo(0.16);
    expect(bright.features[0].emission).toBeCloseTo(0.64);
    const view = halfway(faint, bright);
    const entry = view.entries[0];
    expect(solarFeatureEntryBrightness(entry, view.blendAlpha, 'emission')).toBeCloseTo(0.4);
    expect(solarFeatureEntryBrightness(entry, view.blendAlpha)).toBeCloseTo(0.8);
    expect(materializeSolarFeatureSetFromBlendView(view, 2_460_000.5)?.features[0].emission).toBeCloseTo(0.4);
  });

  it('retains the source brightness for absent or invalid density', () => {
    for (const invalid of [undefined, null, 0, -1, '1.5e15', NaN, Infinity]) {
      expect(state(invalid).features[0].emission).toBe(0.8);
    }
  });
});
