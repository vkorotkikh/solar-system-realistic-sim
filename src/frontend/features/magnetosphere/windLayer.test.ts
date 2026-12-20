import { Group, Vector3, type InstancedBufferAttribute, type InstancedBufferGeometry, type Mesh, type ShaderMaterial } from 'three';
import { onTestFinished, describe, expect, it, vi } from 'vitest';
import { magnetopause, radiusAtCos, type Wind } from './boundary';
import { EARTH_RADIUS_KM } from './field';
import { createWindLayer } from './windLayer';

const quiet: Wind = { speedKmS: 350, densityCm3: 5, bzNt: 3 };
const typical: Wind = { speedKmS: 400, densityCm3: 5, bzNt: 0 };
const storm: Wind = { speedKmS: 700, densityCm3: 20, bzNt: -15 };

function setup() {
  const layer = createWindLayer();
  const mesh = layer.group.children[0] as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  const { geometry } = mesh;
  const head = geometry.getAttribute('head') as InstancedBufferAttribute;
  const tail = geometry.getAttribute('tail');
  onTestFinished(() => { if (layer.group.children.length) layer.dispose(); });
  return { layer, mesh, geometry, head, tail };
}

describe('solar wind layer', () => {
  it('deflects the incident wind and populates the flanks on the first still frame', () => {
    const { layer, geometry, head, tail } = setup();
    const boundary = magnetopause(typical);
    layer.update(typical, boundary, 0, true);
    let curved = 0;
    let incident = 0;
    let downstream = 0;
    for (let i = 0; i < geometry.instanceCount; i++) {
      const sideways = Math.abs(head.getZ(i) - tail.getZ(i));
      // Long strokes on both sides of lunar distance. Exclude inlet
      // strokes while they are still growing into the visible volume.
      const dx = tail.getX(i) - head.getX(i);
      if (head.getX(i) > 65 && dx > 2) incident++;
      if (head.getX(i) < -65 && dx > 2) downstream++;
      if (sideways > 0.3) curved++;
    }
    expect(incident).toBeGreaterThan(10);
    expect(downstream).toBeGreaterThan(10);
    expect(curved).toBeGreaterThan(20);
  });

  it('keeps even the chords of advancing trails outside the boundary at parameter extremes', () => {
    const { layer, geometry, head, tail } = setup();
    const style = geometry.getAttribute('style');
    const p = new Vector3();
    const q = new Vector3();
    let minClearance = Infinity;
    let minX = Infinity;
    let maxX = -Infinity;
    let time = 0;
    for (const speedKmS of [280, 900]) {
      for (const densityCm3 of [1, 30]) {
        for (const bzNt of [-20, 15]) {
          const wind = { speedKmS, densityCm3, bzNt };
          const boundary = magnetopause(wind);
          for (let frame = 0; frame < 4; frame++) {
            time += 53;
            layer.update(wind, boundary, time, true);
            for (let i = 0; i < geometry.instanceCount; i++) {
              q.fromBufferAttribute(tail, i);
              for (const fraction of [0, 0.5, 1]) {
                p.fromBufferAttribute(head, i).lerp(q, fraction);
                const r = p.length();
                // Estimate the normal gap and subtract the entire half-width,
                // including the faint outer glow of a broadside stroke.
                const cos = p.x / r;
                const slope = boundary.alpha * Math.sqrt((1 - cos) / (1 + cos));
                const normalGap = (r - radiusAtCos(boundary, cos)) / Math.hypot(1, slope);
                minClearance = Math.min(minClearance, normalGap - style.getX(i));
                minX = Math.min(minX, p.x);
                maxX = Math.max(maxX, p.x);
              }
            }
          }
        }
      }
    }
    expect(minClearance).toBeGreaterThan(0);
    expect(minX).toBeGreaterThanOrEqual(-120);
    expect(minX).toBeLessThan(-119);
    expect(maxX).toBeGreaterThan(95);
    expect(maxX).toBeLessThanOrEqual(96);
  });

  it.each([1, 20, -1, -20])('moves straight rays at the stated km/s over a signed %d s interval', dt => {
    const epoch = 850_765_432.125;
    for (const wind of [quiet, typical, storm]) {
      const { layer, geometry, head } = setup();
      const boundary = magnetopause(wind);
      layer.update(wind, boundary, epoch, false);
      const first = head.clone();
      layer.update(wind, boundary, epoch + dt, false);
      let measured = 0;
      let maxErrorKm = 0;
      const delta = new Vector3(), initial = new Vector3();
      for (let i = 0; i < geometry.instanceCount; i++) {
        delta.fromBufferAttribute(head, i).sub(initial.fromBufferAttribute(first, i));
        if (Math.abs(delta.x) > 90) continue; // recycled at Earth or the tail
        delta.multiplyScalar(6371.2); // IGRF reference radius in km
        delta.x += wind.speedKmS * dt; // wind points toward −X
        maxErrorKm = Math.max(maxErrorKm, delta.length());
        measured++;
      }
      expect(measured).toBeGreaterThan(0.95 * geometry.instanceCount);
      expect(maxErrorKm).toBeLessThan(0.05); // Float32 positions out to 120 Re
    }
  });

  it.each([1, 20, -1, -20])('advects along a constant-flux tube over a signed %d s interval', dt => {
    const { layer, geometry, head } = setup();
    const boundary = magnetopause(typical);
    const style = geometry.getAttribute('style');
    const epoch = 850_765_432.125;
    layer.update(typical, boundary, epoch, true);
    const first = head.clone();
    layer.update(typical, boundary, epoch + dt, true);
    const speed = typical.speedKmS / EARTH_RADIUS_KM;
    const p = new Vector3(), q = new Vector3();
    let maxSpeedError = 0;
    let maxFluxError = 0;
    let slowestDayside = Infinity;
    let fastestFlank = 0;
    for (let i = 0; i < geometry.instanceCount; i++) {
      p.fromBufferAttribute(first, i);
      q.fromBufferAttribute(head, i);
      if (Math.abs(q.x - p.x) > 200) continue; // wrapped through the inlet
      const localSpeed = p.distanceTo(q) / Math.abs(dt);
      if (p.x > 0) slowestDayside = Math.min(slowestDayside, localSpeed);
      if (Math.abs(p.x) < 5) fastestFlank = Math.max(fastestFlank, localSpeed);
      const theta0 = Math.acos(p.x / p.length());
      const theta = Math.acos(q.x / q.length());
      const polarSpeed = (theta - theta0) * (p.length() + q.length()) / (2 * dt);
      const expected = speed * Math.sin((theta0 + theta) / 2);
      maxSpeedError = Math.max(maxSpeedError, Math.abs(polarSpeed / expected - 1));

      const surface = radiusAtCos(boundary, Math.cos(theta)) +
        0.18 * Math.hypot(1, boundary.alpha * Math.tan(theta / 2));
      const tubeArea = (q.lengthSq() - surface ** 2) * Math.sin(theta) ** 2;
      maxFluxError = Math.max(maxFluxError, Math.abs(tubeArea - style.getZ(i) ** 2));
    }
    // Only the polar component follows U sin θ. Total speed varies along the tube.
    expect(slowestDayside).toBeLessThan(speed);
    expect(fastestFlank).toBeGreaterThan(speed);
    expect(maxSpeedError).toBeLessThan(0.02);
    expect(maxFluxError).toBeLessThan(0.08); // equivalent upstream b² in Re²
  });

  it('uses straight control rays and ends every Earth-intersecting ray on the dayside', () => {
    const { layer, geometry, head, tail } = setup();
    const boundary = magnetopause(storm);
    let misses = 0;
    let hits = 0;
    let minGap = Infinity;
    let maxDeflection = 0;
    for (let frame = 0; frame < 8; frame++) {
      layer.update(storm, boundary, frame, false);
      for (let i = 0; i < geometry.instanceCount; i++) {
        const rho = Math.hypot(head.getY(i), head.getZ(i));
        if (rho < 1) {
          hits++;
          minGap = Math.min(minGap, head.getX(i) - Math.sqrt(1 - rho ** 2));
        } else if (head.getX(i) < -1) misses++;
        maxDeflection = Math.max(maxDeflection, Math.abs(head.getY(i) - tail.getY(i)),
          Math.abs(head.getZ(i) - tail.getZ(i)), head.getX(i) - tail.getX(i));
      }
    }
    expect(maxDeflection).toBe(0);
    expect(minGap).toBeGreaterThanOrEqual(0);
    expect(hits).toBeGreaterThan(0);
    expect(misses).toBeGreaterThan(0);
  });

  it('scales speed and particle count independently with no phase jump or paused upload', () => {
    const { layer, geometry, head } = setup();
    const boundary = magnetopause(typical);
    layer.update(typical, boundary, 1000, false, 3_600_000);
    const count = geometry.instanceCount;
    const version = head.version;
    const start = head.getX(1);
    // Reduced motion also freezes the display clock while TDB advances.
    layer.update(typical, boundary, 1000, false, 3_610_000);
    expect(head.version).toBe(version);
    layer.update(storm, magnetopause(storm), 1000, false);
    expect(head.getX(1)).toBe(start);
    expect(geometry.instanceCount).toBe(count * 4);
    layer.update(storm, magnetopause(storm), 1001, false);
    expect(start - head.getX(1)).toBeCloseTo(storm.speedKmS / EARTH_RADIUS_KM, 5);
  });

  it('applies a new speed from the change instant, including for rays hidden by lower density', () => {
    const { layer, head } = setup();
    const sparse = { ...storm, densityCm3: 1 };
    layer.update(storm, magnetopause(storm), 0, false);
    const first = head.clone();
    layer.update(sparse, magnetopause(sparse), 10, false);
    layer.update(quiet, magnetopause(quiet), 20, false);
    layer.update(storm, magnetopause(storm), 30, false);
    const expectedKm = 20 * storm.speedKmS + 10 * quiet.speedKmS;
    for (const i of [1, 101, 1001]) {
      expect((first.getX(i) - head.getX(i)) * EARTH_RADIUS_KM).toBeCloseTo(expectedKm, 1);
    }
  });

  it.each([false, true])('keeps phase while hidden without uploading changed wind, field=%s', fieldOn => {
    const visible = setup();
    const hidden = setup();
    const boundary = magnetopause(typical);
    for (const { layer } of [visible, hidden]) layer.update(typical, boundary, 0, fieldOn);
    const version = hidden.head.version;
    hidden.layer.group.visible = false;
    for (const { layer } of [visible, hidden]) {
      layer.update(storm, magnetopause(storm), 20, !fieldOn);
      layer.update(typical, boundary, 3500, fieldOn);
    }
    expect(hidden.head.version).toBe(version);
    hidden.layer.group.visible = true;
    hidden.layer.update(typical, boundary, 3500, fieldOn);
    const count = visible.geometry.instanceCount * 3;
    expect(hidden.head.array.slice(0, count)).toEqual(visible.head.array.slice(0, count));
  });

  it.each([false, true])('replays a steady wind across J2000 and reverse seeks, field=%s', fieldOn => {
    const { layer, head } = setup();
    const boundary = magnetopause(typical);
    const epoch = -768_551_400.5;
    layer.update(typical, boundary, epoch, fieldOn, epoch);
    const start = head.clone();
    for (const t of [epoch + 0.1, 0, 31_557_600_000, -31_557_600_000, epoch]) {
      layer.update(typical, boundary, t, fieldOn, t);
    }
    expect(head.array.findIndex((value, i) => value !== start.array[i])).toBe(-1);
  });

  it('reuses a single bounded mesh across modes and releases both GPU resources', () => {
    const { layer, mesh, geometry, head } = setup();
    const parent = new Group();
    parent.add(layer.group);
    const materialDispose = vi.spyOn(mesh.material, 'dispose');
    const geometryDispose = vi.spyOn(geometry, 'dispose');
    const maximum = { ...storm, densityCm3: 30 };
    const boundary = magnetopause(maximum);
    for (let i = 0; i < 120; i++) layer.update(maximum, boundary, i / 60, i % 2 === 0);
    expect(layer.group.children).toHaveLength(1);
    expect(geometry.getAttribute('head')).toBe(head);
    expect(geometry.instanceCount).toBeLessThanOrEqual(head.count);
    expect(head.count).toBeLessThan(3000);
    expect(mesh.material.depthTest).toBe(true);
    layer.dispose();
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
    expect(parent.children).toHaveLength(0);
  });
});
