import { Group, Line, PerspectiveCamera, type BufferGeometry, type LineBasicMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { clearSunParkerSpiralLines, updateSunParkerSpiralFromPhysicsState } from './sunVisuals';

function snapshot(x: number) {
  const lines = Array.from({ length: 6 }, (_, i) => ({
    id: `spiral-${i}`, wind_speed_kms: 420, polarity: i % 2 ? 1 : -1,
    arc: [[2, 0, 0], [x, 0, i], [2 * x, 0, i]]
  }));
  return { heliosphere: { parker_spiral: { lines } } };
}

function fixture() {
  const group = new Group();
  const camera = new PerspectiveCamera();
  camera.position.z = 3;
  function draw(x: number | null, t: number, blend = true, radius = SOLAR_RADIUS_AU) {
    updateSunParkerSpiralFromPhysicsState(group, x === null ? null : snapshot(x), radius, 6, 120, t, camera, blend);
    return (group.children as Line<BufferGeometry, LineBasicMaterial>[])
      .filter(line => line.visible && line.material.opacity > 0)
      .map(line => {
        const attr = line.geometry.getAttribute('position');
        return {
          first: Math.round(attr.getX(0) / SOLAR_RADIUS_AU),
          last: Math.round(attr.getX(line.geometry.drawRange.count - 1) / SOLAR_RADIUS_AU),
          opacity: line.material.opacity
        };
      });
  }
  return { group, camera, draw };
}

describe('Parker spiral snapshot transitions', () => {
  it('cross-fades complete arms in inertial coordinates and re-clips both on scale changes', () => {
    const { draw, group } = fixture();
    const before = draw(100, 30);
    expect(draw(-100, 30)).toEqual(before);
    const mid = draw(-100, 30.75);
    const reference = fixture().draw(100, 30.75);
    expect(mid.map(p => p.last)).toEqual([...Array(6).fill(200), ...Array(6).fill(-200)]);
    mid.forEach((p, i) => expect(p.opacity).toBeCloseTo(reference[i % 6].opacity / 2, 12));
    const buffers = group.children.map(line => (line as Line).geometry.getAttribute('position'));
    const enlarged = draw(-100, 30.75, true, 0.246);
    expect(enlarged).toEqual(mid.map(p => ({ ...p, first: p.last / 2 })));
    group.children.forEach((line, i) => expect((line as Line).geometry.getAttribute('position')).toBe(buffers[i]));
    expect(draw(-100, 31.5)).toEqual(fixture().draw(-100, 31.5));
  });

  it('coalesces rapid updates, accepts a replacement at zero weight and keeps two pools at most', () => {
    const { draw, group } = fixture();
    draw(100, 30);
    draw(-100, 30);
    draw(200, 30);
    for (let i = 1; i < 30; i++) {
      expect(new Set(draw(200 + i, 30 + i / 20).map(p => p.last))).toEqual(new Set([200, 400]));
      expect(group.children.length).toBeLessThanOrEqual(12);
    }
    expect(draw(229, 31.5)).toEqual(fixture().draw(200, 31.5));
    expect(draw(229, 33)).toEqual(fixture().draw(229, 33));
  });

  it('avoids duplicates, follows camera fade and immediately honors suppressed motion and withdrawal', () => {
    const { camera, draw, group } = fixture();
    draw(100, 0);
    expect(draw(100, 1)).toHaveLength(6);
    expect(group.children).toHaveLength(6);
    draw(200, 2);
    camera.position.z = 0.4;
    expect(draw(200, 2.5)).toHaveLength(0);
    camera.position.z = 3;
    expect(draw(300, 2.5, false)).toEqual(fixture().draw(300, 2.5));
    draw(400, 3);
    expect(draw(null, 3.5)).toEqual([]);
    expect(draw(500, 3.5)).toEqual(fixture().draw(500, 3.5));
  });

  it('releases both active sets on disposal and clears the pending transition', () => {
    const { group, draw } = fixture();
    draw(100, 1);
    draw(-100, 2);
    expect(draw(-100, 2.5)).toHaveLength(12);
    const disposals = (group.children as Line<BufferGeometry, LineBasicMaterial>[]).flatMap(line =>
      [vi.spyOn(line.geometry, 'dispose'), vi.spyOn(line.material, 'dispose')]);
    clearSunParkerSpiralLines(group);
    clearSunParkerSpiralLines(group);
    disposals.forEach(spy => expect(spy).toHaveBeenCalledOnce());
    expect(draw(200, 2.5)).toEqual(fixture().draw(200, 2.5));
  });
});
