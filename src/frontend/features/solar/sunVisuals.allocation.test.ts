import type { PointsMaterial } from 'three';
import { expect, it } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import {
  buildSolarFeatureBlendView, normalizeSolarFeatureSetFromState, type SolarFeatureSet
} from './solarFeatureBlending';
import { createSunEruptionLayer, updateSunEruptionLayerFromBlendView } from './sunVisuals';

function paths(count: number, shared: boolean) {
  const features = Array.from({ length: count }, (_, i) => {
    // Isolate the lone stream on +X so we can track it as markers change paths.
    const x = count === 1 || (shared && i === 0) ? 1 : -1;
    return {
      id: x > 0 ? 'lone' : `other-${i}`, kind: 'loop', brightness: 0.8,
      arc: [[x, 0, 0], [1.4 * x, 0.1, 0.1], [x, 0.2, 0.1]]
    };
  });
  return normalizeSolarFeatureSetFromState({ corona: { features } }, 2451552)!;
}

it.each([
  { from: 1, to: 48, shared: true },
  { from: 48, to: 1, shared: true },
  { from: 1, to: 48, shared: false },
  { from: 48, to: 1, shared: false }
])('avoids a brightness spike on the lone stream during $from → $to paths (shared $shared)', ({ from, to, shared }) => {
  const source = paths(from, shared);
  const target = paths(to, shared);
  const layer = createSunEruptionLayer(SOLAR_RADIUS_AU);
  const material = layer.material as PointsMaterial;
  // Fix the decorative clock and phase offsets so only allocation and fading change.
  layer.userData.sunBursts.phases.fill(Math.PI / 2);

  function draw(currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet | null = null, nowMs = 0) {
    const blendView = buildSolarFeatureBlendView({
      currentFeatureSet, targetFeatureSet, blendStartMs: 0, blendDurationMs: 1000, nowMs
    });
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
  } finally {
    layer.geometry.dispose();
    material.alphaMap?.dispose();
    material.dispose();
  }
});
