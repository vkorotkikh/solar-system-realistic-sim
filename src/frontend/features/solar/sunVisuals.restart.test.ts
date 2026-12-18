import { Group, type BufferGeometry, type Line, type LineBasicMaterial, type PointsMaterial } from 'three';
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

const jd = 2461390.5;
function paths(prefix: string, count: number) {
  const features = Array.from({ length: count }, (_, i) => {
    const angle = i / count * 2 * Math.PI + prefix.charCodeAt(0);
    const x = Math.cos(angle), y = Math.sin(angle);
    return { id: prefix + i, brightness: 0.8, arc: [[x, y, 0], [1.3 * x, 1.3 * y, 0.1], [x, y, 0.2]] };
  });
  return normalizeSolarFeatureSetFromState({ corona: { features } }, jd)!;
}

function blend(currentFeatureSet: SolarFeatureSet, targetFeatureSet: SolarFeatureSet, start: number, nowMs: number) {
  return buildSolarFeatureBlendView({
    currentFeatureSet, targetFeatureSet, blendStartMs: start, nowMs, blendDurationMs: 1500, featureLimit: 480
  });
}

it.each(['disjoint', 'rank swap', 'sparse'])('preserves line and marker slots through repeated %s restarts', mode => {
  const a = paths('a', mode === 'sparse' ? 1 : 180);
  const b = paths(mode === 'disjoint' ? 'b' : 'a', mode === 'sparse' ? 48 : 180);
  if (mode === 'rank swap') [b.features[0], b.features[144]] = [b.features[144], b.features[0]];
  const group = new Group();
  const layer = createSunEruptionLayer(radius);
  layer.userData.sunBursts.phases.fill(0.2);

  const draw = (blendView: SolarFeatureBlendView, timeSec: number) => {
    updateSunCoronalLoopsFromBlendView(group, blendView, radius, 144, timeSec);
    updateSunEruptionLayerFromBlendView({ sunEruptionLayer: layer, blendView, sunRadiusAu: radius, timeSec, activity: 0.6 });
    return {
      lines: group.children.filter(child => child.visible).map(child => {
        const line = child as Line<BufferGeometry, LineBasicMaterial>;
        const position = line.geometry.getAttribute('position');
        return [position.getX(0), position.getY(0), line.material.opacity];
      }),
      markers: layer.geometry.getAttribute('position').array.slice(),
      colors: layer.geometry.getAttribute('color').array.slice()
    };
  };

  try {
    let source = a, target = b, start = 30000;
    for (const [index, elapsed] of [300, 825, 600].entries()) {
      const now = start + elapsed;
      const view = blend(source, target, start, now);
      const before = draw(view, now / 1000);
      expect(before.lines.length).toBeGreaterThan(0);
      source = materializeSolarFeatureSetFromBlendView(view, jd)!;
      target = mode === 'disjoint' ? paths('cde'[index], 180) : target === a ? b : a;
      start = now;
      const after = draw(blend(source, target, start, now), now / 1000);
      expect(after.lines).toHaveLength(before.lines.length);
      for (const [i, line] of after.lines.entries()) {
        expect(line.slice(0, 2)).toEqual(before.lines[i].slice(0, 2));
        expect(line[2]).toBeCloseTo(before.lines[i][2], 10);
      }
      expect(after.markers.every((v, i) => Math.abs(v - before.markers[i]) < radius * 2e-6)).toBe(true);
      expect(after.colors.every((v, i) => Math.abs(v - before.colors[i]) < 1e-6)).toBe(true);
    }
  } finally {
    clearSunCoronalLoops(group);
    const material = layer.material as PointsMaterial;
    layer.geometry.dispose();
    material.alphaMap?.dispose();
    material.dispose();
  }
});
