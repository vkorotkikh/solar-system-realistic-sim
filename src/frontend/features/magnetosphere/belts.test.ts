import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createBeltLayer, createDipoleBounce } from './belts';
import { magnetopause } from './boundary';
import { dipoleFieldNt } from './field';

const NORTH = new Vector3(0, 0, 1);
const quiet = magnetopause({ speedKmS: 350, densityCm3: 5, bzNt: 3 });
const storm = magnetopause({ speedKmS: 900, densityCm3: 30, bzNt: -20 });

describe('guiding-center motion', () => {
  it.each([10, 14, 18, 22, 26, 30, 34])('mirrors at ±%d° conserving magnetic moment', degrees => {
    const mirror = degrees * Math.PI / 180;
    const bounce = createDipoleBounce(mirror);
    expect(bounce.latitudeAt(0)).toBe(0);
    expect(bounce.latitudeAt(0.25)).toBeCloseTo(mirror, 12);
    expect(bounce.latitudeAt(0.5)).toBeCloseTo(0, 12);
    expect(bounce.latitudeAt(0.75)).toBeCloseTo(-mirror, 12);
    expect(bounce.latitudeAt(1)).toBe(0);

    // Independently infer v_parallel from positions and |B| from the field module.
    // L = 1 and unit total speed make period the full cycle duration.
    function position(cycles: number): Vector3 {
      const lat = bounce.latitudeAt(cycles);
      return new Vector3(Math.cos(lat), 0, Math.sin(lat)).multiplyScalar(Math.cos(lat) ** 2);
    }
    const mirrorField = dipoleFieldNt(position(0.25), NORTH).length();
    const step = 0.001;
    let worst = 0;
    for (let i = 0; i < 1000; i++) {
      const phase = i / 1000;
      const ds = position(phase + step).distanceTo(position(phase - step));
      const parallel = ds / (2 * step * bounce.period);
      const field = dipoleFieldNt(position(phase), NORTH).length();
      // μ/μ_m = (v² - v_parallel²) / v² × B_m / B
      worst = Math.max(worst, Math.abs((1 - parallel ** 2) * mirrorField / field - 1));
    }
    expect(worst).toBeLessThan(0.001);
  });

  it('recovers the small-amplitude limit at the magnetic equator', () => {
    // B/B_eq ≈ 1 + (9/2)λ², giving a harmonic oscillator with ω = 3/√2.
    const bounce = createDipoleBounce(1e-7);
    expect(bounce.period).toBeCloseTo(2 * Math.PI * Math.SQRT2 / 3, 9);
  });

  it.each([0, -0.1, Math.PI / 2, NaN])('rejects invalid mirror latitude %s', latitude => {
    expect(() => createDipoleBounce(latitude)).toThrow(RangeError);
  });
});

describe('radiation belts', () => {
  it('places the two trapped populations on tilted L shells with a clear slot', () => {
    const layer = createBeltLayer();
    const north = new Vector3(0.38, -0.1, 1).normalize();
    layer.update(north, quiet, 9.5);
    const { geometry } = layer.group.children[0] as Points;
    const positions = geometry.getAttribute('position');
    const shells = geometry.getAttribute('shell');
    const inner: number[] = [], outer: number[] = [];
    const position = new Vector3();
    let maxError = 0, minRadius = Infinity;
    for (let i = 0; i < positions.count; i++) {
      position.fromBufferAttribute(positions, i).applyQuaternion(layer.group.quaternion);
      const r = position.length();
      minRadius = Math.min(minRadius, r);
      const shell = r / (1 - (position.dot(north) / r) ** 2);
      maxError = Math.max(maxError, Math.abs(shell - shells.getX(i)));
      (shell < 2.5 ? inner : outer).push(shell);
    }
    expect(maxError).toBeLessThan(1e-6);
    expect(minRadius).toBeGreaterThan(1.04);
    expect(Math.max(...inner)).toBeLessThan(2.21);
    expect(Math.min(...outer)).toBeGreaterThan(2.69);
    for (const [population, peak, width] of [[inner, 1.5, 0.22], [outer, 4.5, 0.62]] as const) {
      const mean = population.reduce((sum, x) => sum + x, 0) / population.length;
      const variance = population.reduce((sum, x) => sum + (x - mean) ** 2, 0) / population.length;
      expect(mean).toBeCloseTo(peak, 1);
      expect(Math.sqrt(variance)).toBeCloseTo(width, 1);
    }
    layer.dispose();
  });

  it('keeps a single depth-tested cloud, updates only tracers and respects a paused clock', () => {
    const layer = createBeltLayer();
    expect(layer.group.children).toHaveLength(1);
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);
    const positions = geometry.getAttribute('position') as BufferAttribute;
    const initial = positions.array.slice();
    layer.update(NORTH, quiet, 2);
    const version = positions.version;
    expect(positions.array[2]).not.toBe(initial[2]);
    const dynamicEnd = 3 * material.uniforms.tracerCount.value;
    expect(positions.updateRanges).toEqual([{ start: 0, count: dynamicEnd }]);
    expect(positions.array.every((value, i) => i < dynamicEnd || value === initial[i])).toBe(true);
    layer.update(NORTH, storm, 2);
    expect(positions.version).toBe(version);
    expect(material.uniforms.noseRe.value).toBe(storm.noseRe);
    layer.update(NORTH, quiet, 0);
    expect(positions.array.every((value, i) => value === initial[i])).toBe(true);

    const releaseGeometry = vi.spyOn(geometry, 'dispose');
    const releaseMaterial = vi.spyOn(material, 'dispose');
    layer.dispose();
    expect(layer.group.children).toHaveLength(0);
    expect(releaseGeometry).toHaveBeenCalledOnce();
    expect(releaseMaterial).toHaveBeenCalledOnce();
  });
});
