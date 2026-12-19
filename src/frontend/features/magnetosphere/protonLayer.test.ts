import { BufferAttribute, Group, LineSegments, Points, ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { magnetopause } from './boundary';
import { EARTH_RADIUS_KM } from './field';
import { createProtonLayer } from './protonLayer';
import { BEAM_COUNT, protonLaunch, type ProtonEnergy } from './protonSpectrum';
import { ESCAPE_RE, LAUNCH_RE, protonSpeedReSec, traceProton } from './protons';

const quiet = magnetopause({ speedKmS: 420, densityCm3: 5, bzNt: 0 });
const storm = magnetopause({ speedKmS: 700, densityCm3: 20, bzNt: -15 });
const north = new Vector3(0, 0, 1);
const energies = ['mixed', 10, 100, 1000] as const;

function setup(fieldOn: boolean, energy: ProtonEnergy = 100) {
  const layer = createProtonLayer();
  layer.update(north, quiet, 0, fieldOn, energy, 0);
  const paths = layer.group.children.find(child => child instanceof LineSegments)!;
  const beads = layer.group.children.find(child => child instanceof Points)!;
  const vertices = paths.geometry.getAttribute('position') as BufferAttribute;
  const markers = beads.geometry.getAttribute('position') as BufferAttribute;
  const visibility = (paths.material as ShaderMaterial).uniforms.visibility.value as Float32Array;
  const firstVertices = () => {
    const indices = paths.geometry.getAttribute('rayIndex');
    const starts: number[] = [];
    for (let i = 0; i < paths.geometry.drawRange.count; i += 2) {
      if (i === 0 || indices.getX(i) !== indices.getX(i - 1)) starts.push(i);
    }
    return starts;
  };
  const snapshot = () => ({
    vertices: vertices.array.slice(0, 3 * paths.geometry.drawRange.count),
    markers: markers.array.slice(0, 3 * beads.geometry.drawRange.count),
    visibility: visibility.slice(),
    counts: { ...layer.counts },
    speedKmS: { ...layer.speedKmS },
  });
  return { layer, paths, beads, vertices, markers, visibility, snapshot, firstVertices };
}

describe('energetic proton paths', () => {
  it.each(energies)('shows five straight atmospheric crossings for %s across the full domain', energy => {
    const { layer, paths, vertices, firstVertices } = setup(false, energy);
    expect(layer.counts).toEqual({ total: 11, atmosphere: 5, escaped: 6, limit: 0 });
    const starts = firstVertices();
    expect(starts).toHaveLength(BEAM_COUNT);
    let impacts = 0;
    for (let i = 0; i < BEAM_COUNT; i++) {
      const last = (starts[i + 1] ?? paths.geometry.drawRange.count) - 1;
      const start = new Vector3().fromBufferAttribute(vertices, starts[i]);
      const end = new Vector3().fromBufferAttribute(vertices, last);
      expect(start.x).toBe(LAUNCH_RE);
      expect(start.x).toBeGreaterThan(80);
      const direction = end.clone().sub(start).normalize();
      let maxStep = 0, maxError = 0;
      for (let j = starts[i]; j < last; j += 2) {
        const a = new Vector3().fromBufferAttribute(vertices, j);
        const b = new Vector3().fromBufferAttribute(vertices, j + 1);
        maxStep = Math.max(maxStep, a.distanceTo(b));
        maxError = Math.max(maxError, b.sub(start).cross(direction).length());
      }
      expect(maxStep).toBeLessThan(1.00001);
      expect(maxError).toBeLessThan(0.00001);
      if (end.length() < 2) {
        impacts++;
        expect(end.length()).toBeCloseTo(1 + 100 / EARTH_RADIUS_KM, 6);
      } else {
        expect(end.x).toBeLessThan(-80);
        expect(end.length()).toBeCloseTo(ESCAPE_RE, 5);
      }
    }
    expect(impacts).toBe(layer.counts.atmosphere);
    layer.dispose();
  });

  it('replaces the same incident rays with separate curved paths and restores them without stale segments', () => {
    const { layer, paths, vertices, snapshot, firstVertices } = setup(false, 'mixed');
    const straight = snapshot();
    const starts = firstVertices();
    layer.update(north, quiet, 0, true, 'mixed', 0);
    expect(layer.counts).toEqual({ total: 11, atmosphere: 0, escaped: 11, limit: 0 });
    let n = 0;
    for (let i = 0; i < paths.geometry.drawRange.count; i += 2) {
      const start = new Vector3().fromBufferAttribute(vertices, i);
      if (start.x === LAUNCH_RE) {
        expect(start).toEqual(new Vector3().fromArray(straight.vertices, starts[n] * 3));
        n++;
      } else {
        expect(start).toEqual(new Vector3().fromBufferAttribute(vertices, i - 1));
      }
    }
    expect(n).toBe(layer.counts.total);
    expect(paths.geometry.drawRange.count).toBeGreaterThan(2 * n);
    layer.update(north, quiet, 0, false, 'mixed', 0);
    expect(snapshot()).toEqual(straight);
    layer.dispose();
  });

  it('reports integration limits separately from escapes even while hidden', () => {
    const { layer, paths, vertices, markers } = setup(false);
    layer.group.visible = false;
    const tilt = 25 * Math.PI / 180;
    const pole = new Vector3(Math.sin(tilt), 0, Math.cos(tilt));
    layer.update(pole, storm, 0, true, 'mixed', 0);
    expect(layer.counts).toEqual({ total: 11, atmosphere: 0, escaped: 10, limit: 1 });
    expect(paths.geometry.drawRange.count).toBeLessThanOrEqual(vertices.count);
    expect(markers.array.every(Number.isFinite)).toBe(true);
    layer.update(pole, storm, 0, false, 'mixed', 0);
    expect(layer.counts.limit).toBe(0);
    layer.dispose();
  });

  it.each([0.1, 10, 100, 1000])('moves %s MeV markers at relativistic speed at ±1× and ±20×', energy => {
    const { layer, markers } = setup(false, energy);
    const epoch = 836_975_374.536;
    const at = (second: number) => {
      layer.update(north, quiet, second, false, energy, second);
      return new Vector3().fromBufferAttribute(markers, 0);
    };
    const start = at(epoch);
    const direction = new Vector3().fromBufferAttribute(markers, 1).sub(start).normalize();
    expect(direction.x).toBeLessThan(-0.99);
    // Invert K = (γ − 1)mc² independently of the trajectory solver.
    const gamma = 1 + energy / 938.27208943;
    const speedKmS = 299792.458 * Math.sqrt(1 - 1 / gamma ** 2);
    expect(layer.speedKmS.min).toBeCloseTo(speedKmS, 6);
    expect(layer.speedKmS.max).toBe(layer.speedKmS.min);
    for (const rate of [1, -1, 20, -20]) {
      const dt = rate / 60;
      // At 60 fps even 1 GeV travels <16 Re per frame. Unwrap the
      // first marker's displacement if another enters at the launch plane.
      const shift = at(epoch + dt).sub(start).dot(direction);
      const travel = shift - 32 * Math.round(shift / 32);
      const measuredKmS = travel * EARTH_RADIUS_KM / dt;
      expect(Math.abs(measuredKmS / speedKmS - 1)).toBeLessThan(0.001);
    }
    layer.dispose();
  });

  it('reports the speed range of the current staggered launches even when motion is frozen', () => {
    const { layer } = setup(true, 'mixed');
    const slot = 4 * 3600;
    for (const second of [0, slot / 2, slot, -slot]) {
      layer.update(north, quiet, 0, true, 'mixed', second);
      const speeds = Array.from({ length: BEAM_COUNT }, (_, i) => {
        const offset = (i + 0.5) / BEAM_COUNT;
        const launchSec = (Math.floor(second / slot + offset) - offset) * slot;
        const { energyMeV } = protonLaunch(i, 'mixed', launchSec);
        return protonSpeedReSec(energyMeV) * EARTH_RADIUS_KM;
      });
      expect(layer.speedKmS).toEqual({ min: Math.min(...speeds), max: Math.max(...speeds) });
    }
    layer.update(north, quiet, 0, true, 100, -slot);
    const speed = protonSpeedReSec(100) * EARTH_RADIUS_KM;
    expect(layer.speedKmS).toEqual({ min: speed, max: speed });
    layer.dispose();
  });

  it.each(energies)('animates %s markers at flight speed through adaptive steps', energy => {
    const { layer, beads, markers } = setup(true, energy);
    const launch = protonLaunch(0, energy, -4 * 3600 * 0.5 / BEAM_COUNT);
    const { points, timesSec } = traceProton({ ...launch, north, boundary: quiet, fieldOn: true });
    // Infer a marker age on the straight incoming leg, then advance the
    // marker clock alone to a turn in the independently integrated orbit.
    const marker = new Vector3().fromBufferAttribute(markers, 0);
    const age = marker.distanceTo(points[0]) / protonSpeedReSec(launch.energyMeV);
    expect(age).toBeGreaterThan(0);
    expect(age).toBeLessThan(timesSec[1]);
    expect(marker.distanceTo(new Vector3().fromBufferAttribute(markers, 1))).toBeCloseTo(32, 4);
    const turn = Math.floor(points.length / 2);
    layer.update(north, quiet, timesSec[turn] - age, true, energy, 0);
    const rayIndices = beads.geometry.getAttribute('rayIndex');
    let error = Infinity;
    for (let i = 0; i < beads.geometry.drawRange.count && rayIndices.getX(i) === 0; i++) {
      error = Math.min(error, marker.fromBufferAttribute(markers, i).distanceTo(points[turn]));
    }
    expect(error).toBeLessThan(0.0001);
    layer.dispose();
  });

  it.each(energies)('fades one %s ray through each replacement and changes the whole beam over four hours', energy => {
    const { layer, vertices, snapshot, visibility, firstVertices } = setup(false, energy);
    const first = snapshot();
    const starts = firstVertices();
    const boundarySeconds = 4 * 3600 * 0.5 / BEAM_COUNT;
    layer.update(north, quiet, 0, false, energy, boundarySeconds - 1);
    expect(snapshot().vertices).toEqual(first.vertices);
    const fading = visibility.indexOf(Math.min(...visibility));
    expect(visibility[fading]).toBeLessThan(1e-5);
    layer.update(north, quiet, 0, false, energy, boundarySeconds + 1);
    expect(visibility[fading]).toBeLessThan(1e-5);
    const changed = () => {
      const updated = firstVertices();
      const indices = [];
      for (let i = 0; i < BEAM_COUNT; i++) {
        if (vertices.getY(updated[i]) !== first.vertices[3 * starts[i] + 1]) indices.push(i);
      }
      return indices;
    };
    expect(changed()).toEqual([fading]);
    layer.update(north, quiet, 0, false, energy, 4 * 3600);
    expect(changed()).toHaveLength(BEAM_COUNT);
    expect(layer.counts).toEqual(first.counts);
    layer.dispose();
  });

  it('replays the same mixed trajectories, markers and fades across negative time, seeks and reversal', () => {
    const { layer, snapshot } = setup(true, 'mixed');
    function at(second: number) {
      layer.update(north, quiet, second, true, 'mixed', second);
      return snapshot();
    }
    const epoch = 836_975_374.536;
    const future = at(epoch);
    const past = at(-epoch);
    expect(past.vertices).not.toEqual(future.vertices);
    expect(past.markers).not.toEqual(future.markers);
    at(-epoch - 240);
    expect(at(-epoch)).toEqual(past);
    expect(at(epoch)).toEqual(future);
    layer.dispose();
  });

  it('skips frozen frames and updates just the markers between launches in a steady field', () => {
    const { layer, vertices, markers } = setup(true);
    const pole = north.clone();
    const boundary = { ...quiet };
    const v = vertices.version, m = markers.version;
    layer.update(pole, boundary, 0, true, 100);
    layer.update(pole, boundary, 0, true, 100, 72);
    expect(markers.version).toBe(m);
    layer.update(pole, boundary, 0.02, true, 100, 72);
    expect(markers.version).toBeGreaterThan(m);
    expect(vertices.version).toBe(v);
    const before = new Vector3().fromBufferAttribute(markers, 0);
    pole.set(0.01, 0, 1).normalize();
    layer.update(pole, boundary, 0.02, true, 100, 72);
    expect(vertices.version).toBe(v + 1);
    expect(new Vector3().fromBufferAttribute(markers, 0)).toEqual(before);
    boundary.noseRe -= 1;
    layer.update(pole, boundary, 0.02, true, 100, 72);
    expect(vertices.version).toBe(v + 2);
    layer.update(pole, boundary, 0.02, true, 1000, 72);
    expect(vertices.version).toBe(v + 3);
    layer.update(pole, boundary, 0.02, false, 1000, 72);
    layer.update(north, quiet, 0.02, false, 1000, 72);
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
