import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Group, type BufferAttribute, type BufferGeometry, type Line, type LineBasicMaterial,
  type Points, type PointsMaterial
} from 'three';
import captured from '../../../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import {
  buildSolarFeatureBlendView, materializeSolarFeatureSetFromBlendView, normalizeSolarFeatureSetFromState,
  type SolarFeatureBlendView, type SolarFeatureSet
} from './solarFeatureBlending';
import { solarFeaturesInBodyFrame, validatedSolarLayerFrames } from './solarGeometryContract';
import type { SolarPhysicsStatePayload } from './solarPhysicsClient';
import {
  clearSunCoronalLoops, createSunEruptionLayer, updateSunCoronalLoopsFromBlendView,
  updateSunEruptionLayerFromBlendView
} from './sunVisuals';

const jd = captured.epoch_jd_tdb;
const empty: SolarFeatureSet = { features: [], featureById: new Map(), activityIndex: null, epochJd: jd };

function arches(density: unknown, { count = 1, brightness = 0.8, speed = 420 } = {}) {
  const features = Array.from({ length: count }, (_, i) => ({
    id: `arch${i}`, kind: 'loop', arc: [[1, 0, 0], [1.4, 0.1, 0.1], [1, 0.2, 0.1]],
    brightness, electron_density_m3: density, expansion_speed_kms: speed
  }));
  return normalizeSolarFeatureSetFromState({ corona: { features } }, jd)!;
}

function blend(currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet | null = null, nowMs = 0) {
  return buildSolarFeatureBlendView({ currentFeatureSet, targetFeatureSet, blendStartMs: 0, blendDurationMs: 1000, nowMs });
}

describe('density-weighted coronal lines and particles', () => {
  let loops: Group;
  let particles: Points;
  beforeEach(() => {
    loops = new Group();
    particles = createSunEruptionLayer(SOLAR_RADIUS_AU);
    particles.userData.sunBursts.phases.fill(Math.PI / 2);
  });

  afterEach(() => {
    clearSunCoronalLoops(loops);
    const material = particles.material as PointsMaterial;
    particles.geometry.dispose();
    material.alphaMap?.dispose();
    material.dispose();
  });

  function draw(blendView: SolarFeatureBlendView | null, sunRadiusAu = SOLAR_RADIUS_AU, timeSec = 2.75) {
    updateSunCoronalLoopsFromBlendView(loops, blendView, sunRadiusAu, 144, timeSec);
    const colors = particles.geometry.getAttribute('color') as BufferAttribute;
    expect(colors.itemSize).toBe(4);
    const version = colors.version;
    updateSunEruptionLayerFromBlendView({ sunEruptionLayer: particles, blendView, sunRadiusAu, timeSec, activity: 0.5 });
    expect(colors.version).toBeGreaterThan(version);
    const line = loops.children[0] as Line<BufferGeometry, LineBasicMaterial>;
    const material = particles.material as PointsMaterial;
    expect(material.vertexColors).toBe(true);
    return {
      visible: line.visible,
      opacity: line.material.opacity,
      linePositions: line.geometry.getAttribute('position').array.slice(),
      particlePositions: particles.geometry.getAttribute('position').array.slice(),
      particleOpacity: material.opacity * colors.getW(0),
      colors: colors.array.filter((_, i) => i % 4 !== 3)
    };
  }

  it.each([SOLAR_RADIUS_AU, 0.375])('changes emission without moving either geometry at radius %s AU', radius => {
    const low = arches(0.75e15);
    const high = arches(3e15);
    const midpoint = blend(low, high, 500);
    const faint = draw(blend(low), radius);
    const middle = draw(midpoint, radius);
    const bright = draw(blend(high), radius);
    expect(faint.visible).toBe(true);
    expect(faint.opacity).toBeGreaterThan(0);
    expect(faint.colors[0]).toBeGreaterThan(0);
    // At fixed source brightness 0.8, display emission is 0.16, 0.4 and 0.64.
    for (const [frame, factor] of [[middle, 2.5], [bright, 4]] as const) {
      expect(frame.opacity).toBeCloseTo(faint.opacity * factor, 9);
      expect(frame.colors.every((c, i) => Math.abs(c - faint.colors[i] * factor) < 1e-7)).toBe(true);
      expect(frame.particleOpacity).toBe(faint.particleOpacity);
      expect(frame.linePositions).toEqual(faint.linePositions);
      expect(frame.particlePositions).toEqual(faint.particlePositions);
    }

    const resumed = materializeSolarFeatureSetFromBlendView(midpoint, jd)!;
    const restarted = draw(blend(resumed, high, 0), radius);
    expect(restarted.opacity).toBeCloseTo(middle.opacity, 9);
    // Re-sampling the arc clips its end phase to 0.999999 on each pass.
    expect(restarted.colors.every((c, i) => Math.abs(c - middle.colors[i]) < 1e-6)).toBe(true);
    for (const key of ['linePositions', 'particlePositions'] as const) {
      expect(restarted[key].every((v, i) => Math.abs(v - middle[key][i]) < radius * 2e-6)).toBe(true);
    }
  });

  it('fades both layers to black at zero weight, including on reused buffers', () => {
    const feature = arches(3e15);
    const full = draw(blend(feature));
    for (const view of [blend(empty, feature, 500), blend(feature, empty, 500)]) {
      const half = draw(view);
      expect(half.opacity).toBeCloseTo(full.opacity / 2, 9);
      expect(half.colors[0]).toBeCloseTo(full.colors[0] / 2, 7);
    }
    const dark = draw(blend(empty, feature, 0));
    expect(dark.visible).toBe(false);
    expect(dark.opacity).toBe(0);
    expect(dark.colors.every(c => c === 0)).toBe(true);
  });

  it.each([0, 0.001])('preserves a fading region with source brightness %s', brightness => {
    const full = draw(blend(arches(3e15, { brightness: 1 })));
    const dim = draw(blend(arches(3e15, { brightness })));
    expect(dim.opacity).toBeCloseTo(full.opacity * brightness, 9);
    expect(dim.colors[0]).toBeCloseTo(full.colors[0] * brightness, 7);
    if (brightness === 0) expect(dim.visible).toBe(false);
  });

  it('keeps particle and loop phases continuous when a new speed arrives', () => {
    const slow = arches(3e15);
    const fast = arches(3e15, { speed: 1400 });
    const before = draw(blend(slow));
    const start = draw(blend(slow, fast, 0));
    const end = draw(blend(slow, fast, 1000));
    expect(start.opacity).toBe(before.opacity);
    expect(start.linePositions).toEqual(before.linePositions);
    expect(start.colors).toEqual(before.colors);
    expect(start.particlePositions).toEqual(before.particlePositions);
    expect(end.particlePositions).not.toEqual(before.particlePositions);
  });

  it('stays continuous when the two particle phases pass a half-cycle apart during a blend', () => {
    const slow = arches(3e15);
    const fast = arches(3e15, { speed: 1400 });
    // A particle advances by 0.08 * speedFactor cycles per decorative second.
    const crossing = 0.5 / (0.08 * (fast.features[0].speedFactor - slow.features[0].speedFactor));
    const sample = (t: number) => draw(buildSolarFeatureBlendView({
      currentFeatureSet: slow, targetFeatureSet: fast,
      blendStartMs: crossing * 1000 - 750, blendDurationMs: 1500, nowMs: t * 1000
    }), SOLAR_RADIUS_AU, t);
    const before = sample(crossing - 0.0001);
    const after = sample(crossing + 0.0001);
    const dx = after.particlePositions[0] - before.particlePositions[0];
    expect(Math.abs(dx) / SOLAR_RADIUS_AU).toBeLessThan(0.001);
    expect(Math.abs(after.colors[0] - before.colors[0])).toBeLessThan(0.001);
  });

  it('retains the source brightness for missing, nonnumeric and nonpositive densities', () => {
    const reference = draw(blend(arches(1.5e15)));
    for (const density of [undefined, null, NaN, Infinity, '1.5e15', -1, 0]) {
      const fallback = draw(blend(arches(density)));
      expect(fallback.opacity).toBeCloseTo(2 * reference.opacity, 9);
      expect(fallback.colors[0]).toBeCloseTo(2 * reference.colors[0], 7);
    }
  });

  it('limits additive overlap when a few paths share the particle pool', () => {
    const one = draw(blend(arches(3e15)));
    const four = draw(blend(arches(3e15, { count: 4 })));
    const many = draw(blend(arches(3e15, { count: 48 })));
    expect(one.particleOpacity).toBeGreaterThan(0);
    expect(four.particleOpacity).toBeCloseTo(4 * one.particleOpacity, 8);
    expect(many.particleOpacity).toBeGreaterThan(four.particleOpacity);
    expect(many.particleOpacity).toBeLessThanOrEqual(1);
  });

  it('keeps a lone path at its original opacity as the other 47 paths enter or leave', () => {
    const single = arches(3e15);
    const crowded = arches(3e15, { count: 48 });
    const original = draw(blend(single));
    const first = draw(blend(single, crowded, 0));
    const last = draw(blend(crowded, single, 999));
    const invalid = draw({ ...blend(crowded, single), blendAlpha: NaN });
    expect(first.particleOpacity).toBe(original.particleOpacity);
    expect(last.particleOpacity).toBeCloseTo(original.particleOpacity, 5);
    // Non-finite blend progress falls back to the target for geometry and opacity.
    expect(invalid.particleOpacity).toBeCloseTo(original.particleOpacity, 9);
  });

  it('clears prior model geometry and resumes the procedural plume for an unsupported frame', () => {
    const state = structuredClone(captured) as unknown as SolarPhysicsStatePayload;
    const acceptedView = () => {
      const frames = validatedSolarLayerFrames(state);
      const body = solarFeaturesInBodyFrame(state, frames.loops ?? frames.cme);
      const normalized = normalizeSolarFeatureSetFromState(body, jd);
      return normalized && blend(normalized);
    };
    const prior = draw(acceptedView());
    delete state.geometry_frames;
    const fallback = draw(acceptedView(), SOLAR_RADIUS_AU, 0);
    expect(prior.visible).toBe(true);
    expect(fallback.visible).toBe(false);
    // With all phases pinned to π/2 at t=0 each fallback plume is rising.
    expect(fallback.colors.every(c => c === 1)).toBe(true);
    expect(fallback.particleOpacity).toBeCloseTo(0.075, 8);
    expect(fallback.particlePositions).not.toEqual(prior.particlePositions);
  });
});
