import { Box3, Quaternion, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { pilotHoloModel } from './pilotHoloModel';
import { makeHull } from './pilotHoloSurface';
import { kite } from './vehicles';

afterEach(() => vi.unstubAllGlobals());

it('shows Kite’s aft depth, dorsal launch collars, ventral railgun and two pairs of aerials', () => {
  const { points, faces } = pilotHoloModel(kite);
  const hull = faces.filter(f => f.tone === 'hull').flatMap(f => f.indices.map(i => points[i]));
  for (const [z, width, depth] of [[-11, 6.91, 6.90], [5.20, 8.69, 7.55], [6.8, 8.08, 5.71]]) {
    const section = new Box3().setFromPoints(hull.filter(p => Math.abs(p.z - z) < 1e-6));
    expect(section.max.x).toBeCloseTo(width);
    expect(section.max.y).toBeCloseTo(depth);
    expect(section.min.y).toBeCloseTo(-depth);
  }

  function capCentres(tone: string, z: number) {
    return faces.filter(f => f.tone === tone && f.indices.every(i => Math.abs(points[i].z - z) < 1e-6))
      .map(f => f.indices.reduce((sum, i) => sum.add(points[i]), new Vector3()).divideScalar(f.indices.length));
  }
  const collars = capCentres('inset', 7.6);
  expect(collars).toHaveLength(2);
  for (const side of [-1, 1]) {
    expect(collars.some(p => p.distanceTo(new Vector3(7.44 * side, 2.12, 7.6)) < .001)).toBe(true);
  }
  expect(capCentres('detail', 28.35)[0].y).toBeCloseTo(-6.09);
  for (const z of [33.75, 32.71, 31.65, 30.61]) {
    const [mast] = capCentres('glass', z);
    expect(mast.y).toBeCloseTo(3.55);
    expect(Math.sign(mast.x)).toBe(z > 32 ? -1 : 1);
  }
});

it('repaints Kite’s deployed and folded profiles even when the pilot holds a fixed view', () => {
  const noop = () => {};
  const drawn = new Box3();
  const vertex = (x: number, y: number) => drawn.expandByPoint(new Vector3(x, y, 0));
  const layer = {
    setTransform: noop, clearRect: vi.fn(() => drawn.makeEmpty()), save: noop, restore: noop,
    beginPath: noop, moveTo: vertex, lineTo: vertex, closePath: noop, fill: noop, stroke: noop,
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => layer }) });
  const hull = makeHull(kite, 3);
  const pose = new Quaternion();
  const span = (extension: number) => {
    hull.project(pose, extension);
    return drawn.getSize(new Vector3()).divideScalar(hull.scale);
  };
  const deployed = span(1), partial = span(.5), folded = span(0);
  expect(deployed.x).toBeCloseTo(24.2);
  expect(deployed.y).toBeCloseTo(20.36);
  expect(folded.x).toBeCloseTo(21.282, 3);
  expect(folded.y).toBeCloseTo(17.702, 3);
  expect(partial.x).toBeGreaterThan(folded.x);
  expect(partial.x).toBeLessThan(deployed.x);
  expect(span(0)).toEqual(folded);
  expect(layer.clearRect).toHaveBeenCalledTimes(3);
  expect(span(1)).toEqual(deployed);
});
