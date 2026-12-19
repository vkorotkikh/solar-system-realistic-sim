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

function seconds(bounce: number, drift = bounce) {
  return { innerBounce: bounce, innerDrift: drift, outerBounce: bounce, outerDrift: drift };
}

// Independent dipole fits, using measured L and mirror latitude on each orbit.
function expectedMotion(shell: number, mirror: number) {
  const [kinetic, rest, chargePerKg] = shell < 2.5
    ? [10, 938.272, 9.57883e7] : [2.6, 0.510999, -1.75882e11];
  const gamma = 1 + kinetic / rest;
  const speed = 299792.458 / EARTH_RADIUS_KM * Math.sqrt(kinetic * (kinetic + 2 * rest)) / (kinetic + rest);
  const cyclotron = chargePerKg * EQUATORIAL_FIELD_NT * 1e-9 / gamma;
  const pitchSine = Math.cos(mirror) ** 3 / (1 + 3 * Math.sin(mirror) ** 2) ** 0.25;
  // Schulz & Lanzerotti fit, eqs. 2.75–76 at https://doi.org/10.1007/978-3-030-82167-8_2
  const period = 4 * shell / speed * (1.3802 - 0.3198 * (pitchSine + Math.sqrt(pitchSine)));
  // Guio et al., eq. 24, https://doi.org/10.1029/2020JA027827
  const drift = -3 * shell * speed ** 2 / cyclotron * (0.35 + 0.15 * pitchSine);
  return { period, drift };
}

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
    layer.update(north, quiet, seconds(9.5));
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

  it.each([1, -1])('bounces and drifts on trapped shells in signed seconds (direction %d)', direction => {
    const layer = createBeltLayer();
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const positions = geometry.getAttribute('position');
    const shells = geometry.getAttribute('shell');
    const epoch = 829_786_564.5;
    layer.update(NORTH, quiet, seconds(epoch));
    const orbits = Array.from({ length: material.uniforms.tracerCount.value }, (_, i) => ({
      start: new Vector3().fromBufferAttribute(positions, i),
      lastZ: positions.getZ(i), crossings: [] as number[], mirror: 0,
    }));
    const p = new Vector3();
    let minRadius = Infinity, maxError = 0;
    const dt = 0.005;
    for (let step = 1; step <= 600; step++) {
      layer.update(NORTH, quiet, seconds(epoch + direction * step * dt));
      for (const [i, orbit] of orbits.entries()) {
        p.fromBufferAttribute(positions, i);
        const r = p.length(), shell = shells.getX(i);
        minRadius = Math.min(minRadius, r);
        orbit.mirror = Math.max(orbit.mirror, Math.abs(Math.asin(p.z / r)));
        maxError = Math.max(maxError, Math.abs(r / (1 - (p.z / r) ** 2) - shell));
        // Interpolate consecutive equator crossings with the same sign of dz.
        if (orbit.lastZ < 0 && p.z >= 0) {
          orbit.crossings.push(dt * (step - p.z / (p.z - orbit.lastZ)));
        }
        orbit.lastZ = p.z;
      }
    }
    expect(maxError).toBeLessThan(1e-6);
    expect(minRadius).toBeGreaterThanOrEqual(BELT_MIN_RADIUS_RE);
    layer.update(NORTH, quiet, seconds(epoch + direction * 20));
    for (const [i, { start, crossings, mirror }] of orbits.entries()) {
      expect(mirror).toBeLessThanOrEqual(BELT_MAX_LATITUDE_RAD);
      const { period, drift } = expectedMotion(shells.getX(i), mirror);
      expect(crossings.length).toBeGreaterThanOrEqual(2);
      expect(Math.abs((crossings[1] - crossings[0]) / period - 1)).toBeLessThan(0.007);
      p.fromBufferAttribute(positions, i);
      const angle = Math.atan2(start.x * p.y - start.y * p.x, start.x * p.x + start.y * p.y);
      expect(Math.abs(angle / (direction * 20 * drift) - 1)).toBeLessThan(0.004);
    }
    layer.dispose();
  });

  it('replays both cloud and tracer motion at signed dates without depending on frame history', () => {
    const layer = createBeltLayer();
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const positions = geometry.getAttribute('position');
    const epoch = -829_786_564.5;
    layer.update(NORTH, quiet, seconds(epoch));
    const state = positions.array.slice();
    const drift = material.uniforms.cloudDrift.value.clone();
    expect(drift.x).toBeGreaterThan(0);
    expect(drift.y).toBeLessThan(0);
    expect(drift.length()).toBeLessThan(2 * Math.PI * Math.SQRT2);
    layer.update(NORTH, quiet, seconds(0));
    expect(material.uniforms.cloudDrift.value.length()).toBe(0);
    layer.update(NORTH, storm, seconds(0));
    expect(material.uniforms.cloudDrift.value.length()).toBe(0);
    layer.update(NORTH, quiet, seconds(epoch));
    expect(material.uniforms.cloudDrift.value.equals(drift)).toBe(true);
    expect(positions.array.every((value, i) => value === state[i])).toBe(true);
    layer.dispose();
  });

  it('scales the mean drift by the relativistic speed, charge sign and L shell', () => {
    const layer = createBeltLayer();
    layer.update(NORTH, quiet, seconds(1));
    const { material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const drift = material.uniforms.cloudDrift.value;
    const mirror = 22 * Math.PI / 180;
    expect(Math.abs(drift.x / expectedMotion(1.5, mirror).drift - 1)).toBeLessThan(0.004);
    expect(Math.abs(drift.y / expectedMotion(4.5, mirror).drift - 1)).toBeLessThan(0.004);
    layer.dispose();
  });

  it.each([1, -1])('runs inner particles at ½ and outer particles at ¼ speed (direction %d)', direction => {
    const layer = createBeltLayer();
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const positions = geometry.getAttribute('position') as BufferAttribute;
    const shells = geometry.getAttribute('shell');
    const cloud = material.uniforms.cloudDrift.value;
    const count = material.uniforms.tracerCount.value;
    const inner = direction / 2, outer = direction / 4;

    // Reference each population against its own physical timeline.
    layer.update(NORTH, quiet, seconds(outer));
    const quarter = positions.array.slice(0, count * 3);
    const outerAngle = cloud.y;
    layer.update(NORTH, quiet, seconds(inner));
    const half = positions.array.slice(0, count * 3);
    const innerAngle = cloud.x;
    expect(Math.sign(innerAngle)).toBe(-direction);
    expect(Math.sign(outerAngle)).toBe(direction);

    // Vary each outer clock alone while the inner clocks remain paused.
    layer.update(NORTH, quiet, { ...seconds(inner), outerBounce: outer, outerDrift: inner });
    expect(cloud.y).toBeCloseTo(2 * outerAngle, 12);
    for (let i = 0; i < count; i++) {
      const expected = shells.getX(i) < 2.5 ? half : quarter;
      expect(positions.getZ(i)).toBe(expected[i * 3 + 2]);
    }
    layer.update(NORTH, quiet, { ...seconds(inner), outerBounce: outer, outerDrift: outer });
    expect(cloud.x).toBe(innerAngle);
    expect(cloud.y).toBe(outerAngle);
    for (let i = 0; i < count; i++) {
      const expected = shells.getX(i) < 2.5 ? half : quarter;
      expect(positions.getX(i)).toBe(expected[i * 3]);
      expect(positions.getY(i)).toBe(expected[i * 3 + 1]);
      expect(positions.getZ(i)).toBe(expected[i * 3 + 2]);
    }
    const version = positions.version;
    layer.update(NORTH, quiet, { ...seconds(inner), outerBounce: outer, outerDrift: outer });
    expect(positions.version).toBe(version);
    layer.dispose();
  });

  it('allows a separate drift clock without advancing the bounce', () => {
    const layer = createBeltLayer();
    const { geometry, material } = layer.group.children[0] as Points<BufferGeometry, ShaderMaterial>;
    const positions = geometry.getAttribute('position');
    layer.update(NORTH, quiet, seconds(0.1, 0));
    const bounced = new Vector3().fromBufferAttribute(positions, 0);
    expect(material.uniforms.cloudDrift.value.length()).toBe(0);
    layer.update(NORTH, quiet, seconds(0.1, 4));
    const drifted = new Vector3().fromBufferAttribute(positions, 0);
    const cloud = material.uniforms.cloudDrift.value.clone();
    expect(drifted.z).toBe(bounced.z);
    expect(drifted.x).not.toBe(bounced.x);
    layer.update(NORTH, quiet, seconds(4));
    expect(material.uniforms.cloudDrift.value.equals(cloud)).toBe(true);
    expect(positions.getZ(0)).not.toBe(bounced.z);
    expect(Math.atan2(positions.getY(0), positions.getX(0))).toBeCloseTo(Math.atan2(drifted.y, drifted.x), 6);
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
    layer.update(NORTH, quiet, seconds(2));
    const version = positions.version;
    expect(positions.array[2]).not.toBe(initial[2]);
    const dynamicEnd = 3 * material.uniforms.tracerCount.value;
    expect(positions.updateRanges).toEqual([{ start: 0, count: dynamicEnd }]);
    expect(positions.array.every((value, i) => i < dynamicEnd || value === initial[i])).toBe(true);
    layer.update(NORTH, storm, seconds(2));
    expect(positions.version).toBe(version);
    expect(material.uniforms.noseRe.value).toBe(storm.noseRe);
    layer.update(NORTH, quiet, seconds(0));
    expect(positions.array.every((value, i) => value === initial[i])).toBe(true);

    const releaseGeometry = vi.spyOn(geometry, 'dispose');
    const releaseMaterial = vi.spyOn(material, 'dispose');
    layer.dispose();
    expect(layer.group.children).toHaveLength(0);
    expect(releaseGeometry).toHaveBeenCalledOnce();
    expect(releaseMaterial).toHaveBeenCalledOnce();
  });
});
