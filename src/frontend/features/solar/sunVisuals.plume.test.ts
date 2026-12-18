import { Group, type BufferGeometry, type Line, type LineBasicMaterial } from 'three';
import { expect, it } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { buildSolarFeatureBlendView, normalizeSolarFeatureSetFromState } from './solarFeatureBlending';
import { clearSunCoronalLoops, updateSunCoronalLoopsFromBlendView } from './sunVisuals';

function drawTrace(kind: string, brightness = 0.8) {
  // A fixed ID and time give all kinds the same flicker phase.
  const features = [{
    id: 'arch0', kind, brightness, electron_density_m3: 1.5e15, expansion_speed_kms: 420,
    arc: [[1, 0, 0], [1.4, 0.1, 0.1], [1, 0.2, 0.1]]
  }];
  const view = buildSolarFeatureBlendView({
    currentFeatureSet: normalizeSolarFeatureSetFromState({ corona: { features } }, 2451552),
    targetFeatureSet: null, blendStartMs: 0, blendDurationMs: 1000, nowMs: 0
  });
  const group = new Group();
  try {
    updateSunCoronalLoopsFromBlendView(group, view, SOLAR_RADIUS_AU, 1, 2.75);
    const line = group.children[0] as Line<BufferGeometry, LineBasicMaterial>;
    return { visible: line.visible, opacity: line.material.opacity };
  } finally {
    clearSunCoronalLoops(group);
  }
}

it('gives plumes the same white-light gain as loops and keeps CME and unknown traces faint', () => {
  const loop = drawTrace('loop');
  expect(loop.visible).toBe(true);
  expect(loop.opacity).toBeGreaterThan(0);
  expect(drawTrace('plume')).toEqual(loop);
  for (const kind of ['cme', 'unknown']) {
    const trace = drawTrace(kind);
    expect(trace.visible).toBe(true);
    expect(trace.opacity).toBeCloseTo(loop.opacity * (0.09 / 0.32), 9);
  }
});

it.each(['loop', 'plume'])('uses the source brightness threshold for %s visibility', kind => {
  expect(drawTrace(kind, 0.003).visible).toBe(false);
  expect(drawTrace(kind, 0.004).visible).toBe(true);
});
