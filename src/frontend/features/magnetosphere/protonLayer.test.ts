import { BufferAttribute, Group, LineSegments, Points, ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { magnetopause } from './boundary';
import { EARTH_RADIUS_KM } from './field';
import { createProtonLayer } from './protonLayer';
import { traceProton } from './protons';

const quiet = magnetopause({ speedKmS: 420, densityCm3: 5, bzNt: 0 });
const north = new Vector3(0, 0, 1);

function setup(fieldOn: boolean, energyMeV = 100) {
  const layer = createProtonLayer();
  layer.update(north, quiet, 0, fieldOn, energyMeV);
  const paths = layer.group.children.find(child => child instanceof LineSegments)!;
  const beads = layer.group.children.find(child => child instanceof Points)!;
  const vertices = paths.geometry.getAttribute('position') as BufferAttribute;
  const markers = beads.geometry.getAttribute('position') as BufferAttribute;
  return { layer, paths, beads, vertices, markers };
}

describe('energetic proton paths', () => {
  it('shows the same fixed incident rays with five atmospheric impacts in the straight control', () => {
    const { layer, paths, vertices } = setup(false);
    expect(layer.counts).toEqual({ total: 11, atmosphere: 5, escaped: 6, limit: 0 });
    expect(paths.geometry.drawRange.count).toBe(2 * layer.counts.total);
    let impacts = 0;
    for (let i = 0; i < paths.geometry.drawRange.count; i += 2) {
      const start = new Vector3().fromBufferAttribute(vertices, i);
      const end = new Vector3().fromBufferAttribute(vertices, i + 1);
      expect(start.x).toBe(20);
      expect(end.y).toBe(start.y);
      expect(end.z).toBe(start.z);
      if (end.x > 0) {
        impacts++;
        expect(end.length()).toBeCloseTo(1 + 100 / EARTH_RADIUS_KM, 6);
      } else {
        expect(end.length()).toBeCloseTo(32, 5);
      }
    }
    expect(impacts).toBe(layer.counts.atmosphere);
    layer.dispose();
  });

  it('replaces the control with separate curved paths and restores it without stale segments', () => {
    const { layer, paths, vertices } = setup(false);
    const straight = vertices.array.slice(0, 3 * paths.geometry.drawRange.count);
    layer.update(north, quiet, 0, true, 100);
    expect(layer.counts).toEqual({ total: 11, atmosphere: 0, escaped: 11, limit: 0 });
    let n = 0;
    for (let i = 0; i < paths.geometry.drawRange.count; i += 2) {
      const start = new Vector3().fromBufferAttribute(vertices, i);
      if (start.x === 20) {
        expect(start).toEqual(new Vector3().fromArray(straight, n * 6));
        n++;
      } else {
        expect(start).toEqual(new Vector3().fromBufferAttribute(vertices, i - 1));
      }
    }
    expect(n).toBe(layer.counts.total);
    expect(paths.geometry.drawRange.count).toBeGreaterThan(2 * n);
    layer.update(north, quiet, 0, false, 100);
    expect(paths.geometry.drawRange.count).toBe(straight.length / 3);
    expect(vertices.array.slice(0, straight.length)).toEqual(straight);
    layer.dispose();
  });

  it('keeps unresolved paths distinct from escapes and clears the count in the control', () => {
    const { layer, paths, vertices, markers } = setup(false);
    const tilt = 23 * Math.PI / 180;
    const pole = new Vector3(Math.sin(tilt), 0, Math.cos(tilt));
    const boundary = magnetopause({ speedKmS: 400, densityCm3: 5, bzNt: 0 });
    layer.update(pole, boundary, 0, true, 30);
    expect(layer.counts).toEqual({ total: 11, atmosphere: 0, escaped: 10, limit: 1 });
    expect(paths.geometry.drawRange.count).toBeLessThanOrEqual(vertices.count);
    expect(markers.array.every(Number.isFinite)).toBe(true);
    layer.update(pole, boundary, 0, false, 30);
    expect(layer.counts.limit).toBe(0);
    layer.dispose();
  });

  it.each([10, 100, 1000])('animates a %i MeV particle at quarter flight speed through adaptive steps', energyMeV => {
    const { layer, vertices, markers } = setup(true, energyMeV);
    const trace = traceProton({
      startRe: new Vector3().fromBufferAttribute(vertices, 0),
      direction: new Vector3(-1, 0, 0), north, boundary: quiet, fieldOn: true, energyMeV,
    });
    // The first marker starts on the straight incoming leg. Advance it to
    // an independently integrated turn in the middle of the magnetic arc.
    const { points, timesSec } = trace;
    const age = (points[0].x - markers.getX(0)) / (points[0].x - points[1].x) * timesSec[1];
    expect(age).toBeGreaterThan(0);
    expect(age).toBeLessThan(timesSec[1]);
    const turn = Math.floor(points.length / 2);
    layer.update(north, quiet, 4 * (timesSec[turn] - age), true, energyMeV);
    const marker = new Vector3().fromBufferAttribute(markers, 0);
    expect(marker.distanceTo(points[turn])).toBeLessThan(0.0001);
    layer.dispose();
  });

  it('skips frozen frames and negligible tilts, retracing when the field or energy changes', () => {
    const { layer, vertices, markers } = setup(true);
    const pole = north.clone();
    const boundary = { ...quiet };
    const v = vertices.version, m = markers.version;
    layer.update(pole, boundary, 0, true, 100);
    expect(markers.version).toBe(m);
    pole.set(0.00001, 0, 1).normalize();
    layer.update(pole, boundary, 0.02, true, 100);
    expect(markers.version).toBeGreaterThan(m);
    expect(vertices.version).toBe(v);
    const before = new Vector3().fromBufferAttribute(markers, 0);
    pole.set(0.01, 0, 1).normalize();
    layer.update(pole, boundary, 0.02, true, 100);
    expect(vertices.version).toBe(v + 1);
    expect(new Vector3().fromBufferAttribute(markers, 0)).toEqual(before);
    boundary.noseRe -= 1;
    layer.update(pole, boundary, 0.02, true, 100);
    expect(vertices.version).toBe(v + 2);
    layer.update(pole, boundary, 0.02, true, 1000);
    expect(vertices.version).toBe(v + 3);
    layer.update(pole, boundary, 0.02, false, 1000);
    layer.update(north, quiet, 0.02, false, 1000);
    expect(vertices.version).toBe(v + 4);
    layer.dispose();
  });

  it('depth tests both batches against Earth and disposes the reusable resources', () => {
    const { layer, paths, beads } = setup(true);
    const parent = new Group().add(layer.group);
    const dispose = vi.fn();
    for (const batch of [paths, beads]) {
      const material = batch.material as ShaderMaterial;
      expect(material.depthTest).toBe(true);
      expect(material.depthWrite).toBe(false);
      batch.geometry.addEventListener('dispose', dispose);
      material.addEventListener('dispose', dispose);
    }
    layer.dispose();
    expect(dispose).toHaveBeenCalledTimes(4);
    expect(layer.group.children).toHaveLength(0);
    expect(parent.children).toHaveLength(0);
  });
});
