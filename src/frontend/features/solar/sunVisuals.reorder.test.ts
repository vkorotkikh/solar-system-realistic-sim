import { Group, type Line, type LineBasicMaterial, type PointsMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { buildSolarFeatureBlendView, normalizeSolarFeatureSetFromState, type SolarFeatureSet } from './solarFeatureBlending';
import {
  clearSunCoronalLoops, createSunEruptionLayer,
  updateSunCoronalLoopsFromBlendView, updateSunEruptionLayerFromBlendView
} from './sunVisuals';

// A full poll can supply 180 paths. The display draws at most 144 lines and
// distributes a fixed pool of particles across the paths.
function snapshot(replacement = false) {
  const features = Array.from({ length: 180 }, (_, i) => {
    const angle = i * Math.PI / 90 + (replacement ? 0.4 : 0);
    const x = Math.cos(angle), y = Math.sin(angle);
    return {
      id: `${replacement ? 'new' : 'old'}-${i}`,
      brightness: 0.4 + i / 360,
      expansion_speed_kms: 200 + i * 5,
      electron_density_m3: 1e15 + i * 1e13,
      arc: [[x, y, 0], [1.25 * x, 1.25 * y, 0.2], [x, y, 0.1]]
    };
  });
  return normalizeSolarFeatureSetFromState({ corona: { features } }, 2461390.5)!;
}

describe('coronal snapshot changes', () => {
  it('keeps the v2 snapshot epoch when the deprecated alias is absent and the clock has advanced', () => {
    const state = normalizeSolarFeatureSetFromState({
      epoch_jd_tdb: 2461390.5,
      corona: { features: [{ id: 'tube-1', arc: [[1, 0, 0], [1.2, 0, 0]] }] }
    }, 2461395.5);
    expect(state?.epochJd).toBe(2461390.5);
  });

  it('fades successive births of one tube ID in place instead of sweeping a line across the disc', () => {
    const generation = (birth: number, x: number, y: number) =>
      normalizeSolarFeatureSetFromState({ corona: { features: [{
        id: 'tube-1', region_birth_jd_tdb: birth, brightness: 1,
        arc: [[x, y, 0], [1.2 * x, 1.2 * y, 0]]
      }] } }, birth + 5);
    const view = buildSolarFeatureBlendView({
      currentFeatureSet: generation(2461390.5, 1, 0),
      targetFeatureSet: generation(2461450.5, 0, 1),
      blendStartMs: 0, blendDurationMs: 1500, nowMs: 750
    });
    const group = new Group();
    try {
      updateSunCoronalLoopsFromBlendView(group, view, SOLAR_RADIUS_AU);
      const directions = group.children.filter(line => line.visible).map(child => {
        const line = child as Line;
        const position = line.geometry.getAttribute('position');
        expect((line.material as LineBasicMaterial).opacity).toBeGreaterThan(0);
        return Math.atan2(position.getY(0), position.getX(0));
      });
      expect(directions.sort((a, b) => a - b)).toEqual([0, Math.PI / 2]);
    } finally {
      clearSunCoronalLoops(group);
    }
  });

  it.each([
    { mode: 'reversed', featureLimit: 480 },
    { mode: 'disjoint', featureLimit: 480 },
    { mode: 'disjoint', featureLimit: 220 }
  ])('keeps the drawn frame for 180 $mode IDs with a $featureLimit entry limit', ({ mode, featureLimit }) => {
    const currentFeatureSet = snapshot();
    const target = snapshot(mode === 'disjoint');
    if (mode === 'reversed') target.features.reverse();
    const group = new Group();
    const layer = createSunEruptionLayer(SOLAR_RADIUS_AU);
    const material = layer.material as PointsMaterial;
    const poolSize = layer.geometry.getAttribute('position').count;
    const draw = (targetFeatureSet: SolarFeatureSet | null, elapsedMs: number) => {
      const timeSec = 15 + elapsedMs / 1000;
      const blendView = buildSolarFeatureBlendView({
        currentFeatureSet, targetFeatureSet, featureLimit,
        blendStartMs: 15000, blendDurationMs: 1500, nowMs: 15000 + elapsedMs
      });
      updateSunCoronalLoopsFromBlendView(group, blendView, SOLAR_RADIUS_AU, 144, timeSec);
      updateSunEruptionLayerFromBlendView({
        sunEruptionLayer: layer, blendView, sunRadiusAu: SOLAR_RADIUS_AU, timeSec, activity: 0.7
      });
      const lines = group.children.filter(line => line.visible).map(child => {
        const line = child as Line;
        return {
          positions: line.geometry.getAttribute('position').array.slice(),
          opacity: (line.material as LineBasicMaterial).opacity
        };
      });
      return {
        lines,
        positions: layer.geometry.getAttribute('position').array.slice(),
        colors: layer.geometry.getAttribute('color').array.slice(),
        opacity: material.opacity
      };
    };

    try {
      const before = draw(null, 0);
      expect(before.lines).toHaveLength(144);
      expect(before.colors.some((value, i) => i % 4 !== 3 && value > 0)).toBe(true);
      const start = draw(target, 0);
      expect(start.lines).toHaveLength(before.lines.length);
      before.lines.forEach((line, i) => expect(start.lines[i]).toEqual(line));
      expect(start.positions).toHaveLength(before.positions.length);
      expect(start.positions.findIndex((value, i) => value !== before.positions[i])).toBe(-1);
      expect(start.colors).toHaveLength(before.colors.length);
      expect(start.colors.findIndex((value, i) => value !== before.colors[i])).toBe(-1);
      expect(start.opacity).toBe(before.opacity);

      for (const ms of [375, 750, 1125, 1500]) {
        const frame = draw(target, ms);
        expect(group.children.length).toBeLessThanOrEqual(144);
        expect(frame.lines.length).toBeGreaterThan(0);
        expect(frame.lines.every(line => line.positions.every(Number.isFinite)
          && line.opacity >= 0 && line.opacity <= 1)).toBe(true);
        expect(frame.positions).toHaveLength(3 * poolSize);
        expect(frame.positions.every(Number.isFinite)).toBe(true);
        expect(frame.colors).toHaveLength(4 * poolSize);
        expect(frame.colors.every(value => value >= 0 && value <= 1)).toBe(true);
        expect(frame.colors.some((value, i) => i % 4 !== 3 && value > 0)).toBe(true);
        if (ms === 1500) expect(frame.lines).toHaveLength(144);
      }
    } finally {
      clearSunCoronalLoops(group);
      layer.geometry.dispose();
      material.alphaMap?.dispose();
      material.dispose();
    }
  });
});
