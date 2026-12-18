import { Group, type BufferGeometry, type Line, type LineBasicMaterial, type PointsMaterial } from 'three';
import { expect, it } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import {
  buildSolarFeatureBlendView, materializeSolarFeatureSetFromBlendView, normalizeSolarFeatureSetFromState,
  type SolarFeatureBlendView, type SolarFeatureSet
} from './solarFeatureBlending';
import {
  clearSunCoronalLoops, createSunEruptionLayer, updateSunCoronalLoopsFromBlendView,
  updateSunEruptionLayerFromBlendView
} from './sunVisuals';

const jd = 2451552;
const empty: SolarFeatureSet = { features: [], featureById: new Map(), activityIndex: null, epochJd: jd };

function arch(speed: number) {
  return normalizeSolarFeatureSetFromState({ corona: { features: [{
    id: 'arch0', kind: 'loop', brightness: 0.8, electron_density_m3: 3e15,
    arc: [[1, 0, 0], [1.4, 0.1, 0.1], [1, 0.2, 0.1]], expansion_speed_kms: speed
  }] } }, jd)!;
}

function blend(currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet, start: number, now: number) {
  return buildSolarFeatureBlendView({
    currentFeatureSet, targetFeatureSet, blendStartMs: start * 1000, blendDurationMs: 1500, nowMs: now * 1000
  });
}

function maxDelta(a: ArrayLike<number>, b: ArrayLike<number>) {
  expect(b.length).toBe(a.length);
  let delta = 0;
  for (let i = 0; i < a.length; i++) delta = Math.max(delta, Math.abs(a[i] - b[i]));
  return delta;
}

// At the midpoint, a 30 s start exposes a half-turn in wobble and flicker.
// A 42 s start exposes a half-turn in radial flow instead.
it.each([30, 42])('preserves the rendered phases across two interruptions of a blend started at %s s', start => {
  const loops = new Group();
  const particles = createSunEruptionLayer(SOLAR_RADIUS_AU);
  particles.userData.sunBursts.phases.fill(0);
  const material = particles.material as PointsMaterial;

  function draw(blendView: SolarFeatureBlendView, timeSec: number) {
    updateSunCoronalLoopsFromBlendView(loops, blendView, SOLAR_RADIUS_AU, 144, timeSec);
    updateSunEruptionLayerFromBlendView({
      sunEruptionLayer: particles, blendView, sunRadiusAu: SOLAR_RADIUS_AU, timeSec, activity: 0.5
    });
    const line = loops.children[0] as Line<BufferGeometry, LineBasicMaterial>;
    expect(line.visible).toBe(true);
    return {
      line: line.geometry.getAttribute('position').array.slice(),
      lineOpacity: line.material.opacity,
      particles: particles.geometry.getAttribute('position').array.slice(),
      colors: particles.geometry.getAttribute('color').array.slice(),
      particleOpacity: material.opacity
    };
  }

  function interrupt(view: SolarFeatureBlendView, now: number, target: SolarFeatureSet) {
    const before = draw(view, now);
    const shown = materializeSolarFeatureSetFromBlendView(view, jd)!;
    const restart = blend(shown, target, now, now);
    expect(restart.blendAlpha).toBe(0);
    const after = draw(restart, now);
    // Each arc resampling clips the final point at phase 0.999999.
    for (const key of ['line', 'particles'] as const) {
      expect.soft(maxDelta(before[key], after[key]) / SOLAR_RADIUS_AU, `${key} at ${now} s`).toBeLessThan(2e-6);
    }
    expect.soft(after.lineOpacity).toBeCloseTo(before.lineOpacity, 9);
    expect.soft(maxDelta(before.colors, after.colors)).toBeLessThan(1e-6);
    expect.soft(after.particleOpacity).toBeCloseTo(before.particleOpacity, 9);
    return shown;
  }

  try {
    const midpoint = start + 0.75;
    const faster = arch(2200);
    const shown = interrupt(blend(arch(420), arch(1400), start, midpoint), midpoint, faster);
    const fadeStart = midpoint + 0.375;
    interrupt(blend(shown, faster, midpoint, fadeStart), fadeStart, empty);
  } finally {
    clearSunCoronalLoops(loops);
    particles.geometry.dispose();
    material.alphaMap?.dispose();
    material.dispose();
  }
});
