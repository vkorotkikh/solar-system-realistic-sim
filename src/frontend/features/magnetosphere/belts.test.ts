import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  BELT_BANDS, BELT_MAX_LATITUDE_RAD, BELT_MIN_RADIUS_RE, createBeltLayer, createDipoleBounce,
} from './belts';
import { magnetopause } from './boundary';
import { dipoleFieldNt, EARTH_RADIUS_KM, EQUATORIAL_FIELD_NT } from './field';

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
    const pitchSine = Math.sqrt(dipoleFieldNt(position(0), NORTH).length() / mirrorField);
    // Independent dipole drift fit in Guio et al. (2020), eq. 24.
    const driftFit = 0.35 + 0.15 * pitchSine;
    expect(Math.abs(bounce.driftFactor / driftFit - 1)).toBeLessThan(0.004);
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
    expect(bounce.driftFactor).toBeCloseTo(0.5, 12);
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
    let maxError = 0, minRadius = Infinity, maxLatitude = 0;
    for (let i = 0; i < positions.count; i++) {
      position.fromBufferAttribute(positions, i).applyQuaternion(layer.group.quaternion);
      const r = position.length();
      minRadius = Math.min(minRadius, r);
      const shell = r / (1 - (position.dot(north) / r) ** 2);
      maxLatitude = Math.max(maxLatitude, Math.abs(Math.asin(position.dot(north) / r)));
      maxError = Math.max(maxError, Math.abs(shell - shells.getX(i)));
      (shell < 2.5 ? inner : outer).push(shell);
    }
    expect(maxError).toBeLessThan(1e-6);
    expect(minRadius).toBeGreaterThan(BELT_MIN_RADIUS_RE);
    expect(maxLatitude).toBeLessThan(BELT_MAX_LATITUDE_RAD);
    expect(Math.min(...inner)).toBeGreaterThanOrEqual(BELT_BANDS.inner.min);
    expect(Math.max(...inner)).toBeLessThanOrEqual(BELT_BANDS.inner.max);
    expect(Math.min(...outer)).toBeGreaterThanOrEqual(BELT_BANDS.outer.min);
    expect(Math.max(...outer)).toBeLessThanOrEqual(BELT_BANDS.outer.max);
    for (const [population, peak, width] of [[inner, 1.5, 0.22], [outer, 4.5, 0.62]] as const) {
      const mean = population.reduce((sum, x) => sum + x, 0) / population.length;
      const variance = population.reduce((sum, x) => sum + (x - mean) ** 2, 0) / population.length;
      expect(mean).toBeCloseTo(peak, 1);
      expect(Math.sqrt(variance)).toBeCloseTo(width, 1);
    }
    layer.dispose();
  });

  it('drifts west for protons and east for electrons while staying on trapped shells', () => {
    const layer = createBeltLayer();
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const positions = geometry.getAttribute('position');
    const shells = geometry.getAttribute('shell');
    const n = material.uniforms.tracerCount.value;
    const initial = Array.from({ length: n }, (_, i) => new Vector3().fromBufferAttribute(positions, i));
    const p = new Vector3();
    let minRadius = Infinity, maxError = 0, maxLatitude = 0;
    for (let step = 1; step <= 200; step++) {
      const t = step * 0.1;
      layer.update(NORTH, quiet, t, t * 3600);
      for (let i = 0; i < n; i++) {
        p.fromBufferAttribute(positions, i);
        const r = p.length(), shell = shells.getX(i);
        minRadius = Math.min(minRadius, r);
        maxLatitude = Math.max(maxLatitude, Math.abs(Math.asin(p.z / r)));
        maxError = Math.max(maxError, Math.abs(r / (1 - (p.z / r) ** 2) - shell));
        if (step === 10) {
          const { x, y } = initial[i];
          const drift = Math.atan2(x * p.y - y * p.x, x * p.x + y * p.y);
          expect(Math.sign(drift)).toBe(shell < 2.5 ? -1 : 1);
        }
      }
    }
    expect(maxError).toBeLessThan(1e-6);
    expect(minRadius).toBeGreaterThanOrEqual(BELT_MIN_RADIUS_RE);
    expect(maxLatitude).toBeLessThanOrEqual(BELT_MAX_LATITUDE_RAD);
    layer.dispose();
  });

  it('replays both cloud and tracer motion at signed dates without depending on frame history', () => {
    const layer = createBeltLayer();
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const positions = geometry.getAttribute('position');
    const epoch = -829_786_564.5;
    layer.update(NORTH, quiet, epoch / 3600, epoch);
    const state = positions.array.slice();
    const drift = material.uniforms.cloudDrift.value.clone();
    expect(drift.x).toBeGreaterThan(0);
    expect(drift.y).toBeLessThan(0);
    expect(drift.length()).toBeLessThan(2 * Math.PI * Math.SQRT2);
    layer.update(NORTH, quiet, 0, epoch);
    expect(material.uniforms.cloudDrift.value.length()).toBe(0);
    layer.update(NORTH, storm, 0, -epoch);
    expect(material.uniforms.cloudDrift.value.length()).toBe(0);
    layer.update(NORTH, quiet, epoch / 3600, epoch);
    expect(material.uniforms.cloudDrift.value.equals(drift)).toBe(true);
    expect(positions.array.every((value, i) => value === state[i])).toBe(true);
    layer.dispose();
  });

  it('scales the mean drift by the relativistic speed, charge sign and L shell', () => {
    const layer = createBeltLayer();
    layer.update(NORTH, quiet, 1);
    const { material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const drift = material.uniforms.cloudDrift.value;
    // Estimate rates independently via charge/mass and the published drift fit.
    const mirror = 22 * Math.PI / 180;
    const pitchSine = Math.cos(mirror) ** 3 / (1 + 3 * Math.sin(mirror) ** 2) ** 0.25;
    for (const [angle, shell, gamma, chargePerKg] of [
      [drift.x, 1.5, 1 + 10 / 938.272, 9.57883e7],
      [drift.y, 4.5, 1 + 2.6 / 0.510999, -1.75882e11],
    ]) {
      const speed2 = (299792.458 / EARTH_RADIUS_KM) ** 2 * (1 - 1 / gamma ** 2);
      const cyclotron = chargePerKg * EQUATORIAL_FIELD_NT * 1e-9 / gamma;
      const rate = -3 * shell * speed2 / cyclotron * (0.35 + 0.15 * pitchSine);
      expect(Math.abs(angle / (4 * rate) - 1)).toBeLessThan(0.004);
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
