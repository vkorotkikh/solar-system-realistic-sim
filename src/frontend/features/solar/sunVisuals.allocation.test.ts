import type { PointsMaterial } from 'three';
import { expect, it } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import {
  buildSolarFeatureBlendView, materializeSolarFeatureSetFromBlendView, normalizeSolarFeatureSetFromState,
  type SolarFeatureBlendView, type SolarFeatureSet
} from './solarFeatureBlending';
import { createSunEruptionLayer, updateSunEruptionLayerFromBlendView } from './sunVisuals';

function paths(count: number, shared: boolean, loneRank = 0) {
  const features = Array.from({ length: count }, (_, i) => {
    // Isolate the lone stream on +X so we can track it as markers change paths.
    const x = count === 1 || (shared && i === loneRank) ? 1 : -1;
    return {
      id: x > 0 ? 'lone' : `${i < loneRank ? 'before' : 'other'}-${i}`, kind: 'loop', brightness: 0.8,
      arc: [[x, 0, 0], [1.4 * x, 0.1, 0.1], [x, 0.2, 0.1]]
    };
  });
  return normalizeSolarFeatureSetFromState({ corona: { features } }, 2451552)!;
}

function withLoneStream(run: (measure: (blendView: SolarFeatureBlendView) => number) => void) {
  const layer = createSunEruptionLayer(SOLAR_RADIUS_AU);
  const material = layer.material as PointsMaterial;
  // Fix the decorative clock and phase offsets so only allocation and fading change.
  layer.userData.sunBursts.phases.fill(Math.PI / 2);

  function measure(blendView: SolarFeatureBlendView) {
    updateSunEruptionLayerFromBlendView({
      sunEruptionLayer: layer, blendView, sunRadiusAu: SOLAR_RADIUS_AU, timeSec: 0, activity: 0.5
    });
    const positions = layer.geometry.getAttribute('position');
    const colors = layer.geometry.getAttribute('color');
    let total = 0;
    for (let i = 0; i < positions.count; i++) {
      if (positions.getX(i) <= 0) continue;
      const alpha = colors.itemSize === 4 ? colors.getW(i) : 1;
      total += alpha * (colors.getX(i) + colors.getY(i) + colors.getZ(i));
    }
    return total * material.opacity;
  }

  try {
    run(measure);
  } finally {
    layer.geometry.dispose();
    material.alphaMap?.dispose();
    material.dispose();
  }
}

it.each([
  { from: 1, to: 48, shared: true },
  { from: 48, to: 1, shared: true },
  { from: 1, to: 48, shared: false },
  { from: 48, to: 1, shared: false }
])('avoids a brightness spike on the lone stream during $from → $to paths (shared $shared)', ({ from, to, shared }) => {
  const source = paths(from, shared);
  const target = paths(to, shared);
  withLoneStream(measure => {
    function draw(currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet | null = null, nowMs = 0) {
      return measure(buildSolarFeatureBlendView({
        currentFeatureSet, targetFeatureSet, blendStartMs: 0, blendDurationMs: 1000, nowMs
      }));
    }

    const start = draw(source);
    const end = draw(target);
    const peak = Math.max(start, end);
    expect(peak).toBeGreaterThan(0);
    expect(draw(source, target, 0)).toBeCloseTo(start, 5);
    const samples = Array.from({ length: 9 }, (_, i) => draw(source, target, (i + 1) * 100));
    expect(draw(source, target, 1000)).toBeCloseTo(end, 5);
    // Allow small differences in phase sampling as the staggered slots switch.
    expect(Math.max(...samples)).toBeLessThanOrEqual(peak * 1.02);
    if (shared) expect(Math.min(...samples)).toBeGreaterThan(peak * 0.5);
    else expect(samples[4]).toBeGreaterThan(0);
  });
});

it('keeps the shared stream within its brightness budget after restarting a 1 → 48 blend toward 3 paths', () => {
  function blend(
    currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet | null, startMs: number, elapsedMs: number
  ) {
    return buildSolarFeatureBlendView({
      currentFeatureSet, targetFeatureSet, blendStartMs: startMs, blendDurationMs: 1500, nowMs: startMs + elapsedMs
    });
  }

  const first = blend(paths(1, true), paths(48, true), 0, 700);
  const shown = materializeSolarFeatureSetFromBlendView(first, 2451552)!;
  const target = paths(3, true);
  withLoneStream(measure => {
    const draw = (elapsedMs: number) => measure(blend(shown, target, 700, elapsedMs));
    const start = measure(first);
    const end = measure(blend(target, null, 0, 0));
    expect(draw(0)).toBeCloseTo(start, 5);
    expect(draw(1500)).toBeCloseTo(end, 5);
    const samples = Array.from({ length: 14 }, (_, i) => draw((i + 1) * 100));
    expect(Math.max(...samples)).toBeLessThanOrEqual(Math.max(start, end) * 1.02);
    expect(Math.min(...samples)).toBeGreaterThan(Math.min(start, end) * 0.5);

    // Interrupt again while the cap is active. The saved slots must retain the correction.
    const midway = blend(shown, target, 700, 800);
    const capped = materializeSolarFeatureSetFromBlendView(midway, 2451552)!;
    expect(measure(blend(capped, paths(1, true), 1500, 0))).toBeCloseTo(measure(midway), 5);
  });
});

it('bounds a shared stream when its marker rank changes twice in a dense pool', () => {
  const blend = (currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet | null, nowMs: number) =>
    buildSolarFeatureBlendView({ currentFeatureSet, targetFeatureSet, blendStartMs: 0, blendDurationMs: 1000, nowMs });

  // At these ranks the stream gains markers before its old ones switch away.
  const first = blend(paths(98, true), paths(175, true, 135), 368);
  const shown = materializeSolarFeatureSetFromBlendView(first, 2451552)!;
  const target = paths(144, true, 64);
  withLoneStream(measure => {
    const peak = Math.max(measure(first), measure(blend(target, null, 0)));
    expect(measure(blend(shown, target, 0))).toBeCloseTo(measure(first), 5);
    expect(measure(blend(shown, target, 319))).toBeLessThanOrEqual(peak * 1.02);
  });
});
