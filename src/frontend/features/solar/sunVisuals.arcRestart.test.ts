import { Group, type Line, type LineBasicMaterial, type PointsMaterial } from 'three';
import { expect, it } from 'vitest';
import { SOLAR_RADIUS_AU as radius } from './solarDisplayScale';
import {
  buildSolarFeatureBlendView, materializeSolarFeatureSetFromBlendView, normalizeSolarFeatureSetFromState,
  type SolarFeatureBlendView, type SolarFeatureSet
} from './solarFeatureBlending';
import {
  clearSunCoronalLoops, createSunEruptionLayer, updateSunCoronalLoopsFromBlendView,
  updateSunEruptionLayerFromBlendView
} from './sunVisuals';

const jd = 2451552;
function arches(height: number) {
  // Match the high-fidelity solar feed's 30 samples per path. Each update
  // changes the height and orientation of the same 180 magnetic arches.
  const features = Array.from({ length: 180 }, (_, i) => ({
    id: `arch-${i}`, brightness: 0.8, expansion_speed_kms: 300 * height,
    arc: Array.from({ length: 30 }, (_, k) => {
      const phase = k / 29;
      const r = 1 + height * Math.sin(Math.PI * phase);
      const theta = i * Math.PI / 90 + 0.3 * phase + height * 0.1;
      return [r * Math.cos(theta), r * Math.sin(theta), 0.1 * Math.sin(2 * Math.PI * phase + height)];
    })
  }));
  return normalizeSolarFeatureSetFromState({ corona: { features } }, jd)!;
}

function blend(currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet, start: number, now: number) {
  return buildSolarFeatureBlendView({
    currentFeatureSet, targetFeatureSet, blendStartMs: start * 1000, nowMs: now * 1000, blendDurationMs: 1500
  });
}

it('keeps every line vertex and intermediate marker in place when a changing arch is retargeted', () => {
  const group = new Group();
  const layer = createSunEruptionLayer(radius);
  layer.userData.sunBursts.phases.fill(0.2);
  function draw(blendView: SolarFeatureBlendView) {
    const timeSec = 30.75;
    updateSunCoronalLoopsFromBlendView(group, blendView, radius, 144, timeSec);
    updateSunEruptionLayerFromBlendView({ sunEruptionLayer: layer, blendView, sunRadiusAu: radius, timeSec, activity: 0.5 });
    const lines = group.children.filter(child => child.visible) as Line[];
    expect(lines).toHaveLength(144);
    return {
      lines: lines.flatMap(line => Array.from(line.geometry.getAttribute('position').array)),
      markers: layer.geometry.getAttribute('position').array.slice()
    };
  }

  try {
    const view = blend(arches(0.4), arches(1.3), 30, 30.75);
    const before = draw(view);
    const shown = materializeSolarFeatureSetFromBlendView(view, jd)!;
    const after = draw(blend(shown, arches(0.9), 30.75, 30.75));
    for (const key of ['lines', 'markers'] as const) {
      const delta = before[key].map((v, i) => Math.abs(after[key][i] - v) / radius);
      expect.soft(Math.max(...delta), key).toBeLessThan(1e-7);
    }
  } finally {
    clearSunCoronalLoops(group);
    const material = layer.material as PointsMaterial;
    layer.geometry.dispose();
    material.alphaMap?.dispose();
    material.dispose();
  }
});

it('fades each occupied slot only once when an entirely new set of lines replaces the old one', () => {
  const a = arches(0.7);
  const b = arches(0.7);
  b.featureById.clear();
  for (const feature of b.features) {
    feature.id = 'new-' + feature.id;
    b.featureById.set(feature.id, feature);
  }
  const group = new Group();
  function total(elapsed: number) {
    updateSunCoronalLoopsFromBlendView(group, blend(a, b, 0, elapsed), radius, 144, 0);
    expect(group.children).toHaveLength(144);
    return group.children.reduce((sum, line) =>
      sum + (line.visible ? ((line as Line).material as LineBasicMaterial).opacity : 0), 0);
  }
  try {
    const start = total(0);
    const end = total(1.5);
    for (const elapsed of [0.25, 0.5, 0.75, 1, 1.25]) {
      // A slot reaches zero during handover. The other slots keep their light.
      const shown = total(elapsed);
      expect(shown).toBeGreaterThan(0.6 * Math.min(start, end));
      expect(shown).toBeLessThanOrEqual(1.02 * Math.max(start, end));
    }
  } finally {
    clearSunCoronalLoops(group);
  }
});
