import { Group, Vector3, type InstancedBufferAttribute, type InstancedBufferGeometry, type Mesh, type ShaderMaterial } from 'three';
import { onTestFinished, describe, expect, it, vi } from 'vitest';
import { magnetopause, radiusAtCos, type Wind } from './boundary';
import { EARTH_RADIUS_KM } from './field';
import { createWindLayer } from './windLayer';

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
            time += 0.713;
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

  it('advects along a constant-flux tube at the expected polar speed', () => {
    const { layer, geometry, head } = setup();
    const boundary = magnetopause(typical);
    const style = geometry.getAttribute('style');
    const dt = 0.01;
    layer.update(typical, boundary, 0, true);
    const first = head.clone();
    layer.update(typical, boundary, dt, true);
    const speed = 72 * typical.speedKmS / EARTH_RADIUS_KM;
    const p = new Vector3(), q = new Vector3();
    let maxSpeedError = 0;
    let maxFluxError = 0;
    for (let i = 0; i < geometry.instanceCount; i++) {
      p.fromBufferAttribute(first, i);
      q.fromBufferAttribute(head, i);
      if (p.x < q.x) continue; // wrapped through the inlet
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
    layer.update(storm, magnetopause(storm), 1000.01, false);
    expect(start - head.getX(1)).toBeCloseTo(0.01 * storm.speedKmS * 72 / EARTH_RADIUS_KM, 5);
  });

  it.each([false, true])('replays a steady wind across J2000 and reverse seeks, field=%s', fieldOn => {
    const { layer, geometry, head } = setup();
    const boundary = magnetopause(typical);
    const epoch = -213_486.5;
    layer.update(typical, boundary, epoch, fieldOn, epoch * 3600);
    const start = head.clone();
    for (const t of [epoch + 0.1, 0, 192_865.1, epoch]) {
      layer.update(typical, boundary, t, fieldOn, t * 3600);
    }
    let error = 0;
    const p = new Vector3(), q = new Vector3();
    for (let i = 0; i < geometry.instanceCount; i++) {
      error = Math.max(error, p.fromBufferAttribute(start, i).distanceTo(q.fromBufferAttribute(head, i)));
    }
    expect(error).toBeLessThan(1e-5);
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
