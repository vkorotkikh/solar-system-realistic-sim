import { describe, expect, it } from 'vitest';
import { SUN } from '../../../data/planets';
import { Texture, type Vector4 } from 'three';
import { FLARE_SLOTS } from './solarDisplayScale';
import { SUN_SURFACE_FRAGMENT_SHADER, createSunSurfaceMaterial, updateSunFlaresUniforms } from './sunVisuals';

// tests/browser/solar-disc.spec.ts exercises the actual output, including the
// longitude seam (B062), both display scales, the pole, time and camera distance.
describe('solar surface reference scales', () => {
  it('clears unused highlights when fewer than four surface flashes arrive', () => {
    const material = createSunSurfaceMaterial(new Texture())!;
    const slots: Vector4[] = material.uniforms.flarePoints.value;
    updateSunFlaresUniforms(material, new Array(FLARE_SLOTS * 4).fill(1));
    expect(slots[3].z).toBe(1);
    updateSunFlaresUniforms(material, [0, 0.2, 0.4, 1]);
    expect(slots.map(slot => slot.z)).toEqual([0.4, 0, 0, 0]);
  });

  it('sets the fine field scale from one solar radius and a 1,000 km granule', () => {
    const frequency = /const float cellsPerRadius = ([\d.]+);/.exec(SUN_SURFACE_FRAGMENT_SHADER);
    expect(SUN.radiusKm / Number(frequency?.[1])).toBeCloseTo(1000, 6);
  });

  it('recovers the published mean-to-center intensity ratios from the shader coefficients', () => {
    // Neckel & Labs (1994) Table I, last column (F/I), at 640.970, 541.760, 457.345 nm.
    // For a disk seen at infinity F/I = 2 integral_0^1 mu * I(mu)/I(1) dmu.
    const source = SUN_SURFACE_FRAGMENT_SHADER.split('vec3 limbIntensity(float mu) {')[1].split('}')[0];
    const coefficients = [...source.matchAll(/vec3\(([^)]+)\)/g)]
      .map(match => match[1].split(',').map(Number)).reverse();
    expect(coefficients).toHaveLength(6);
    for (const [channel, expected] of [0.8290, 0.8002, 0.7651].entries()) {
      const center = coefficients.reduce((sum, a) => sum + a[channel], 0);
      const mean = coefficients.reduce((sum, a, k) => sum + 2 * a[channel] / (k + 2), 0);
      expect(center).toBeCloseTo(1, 5);
      expect(mean / center).toBeCloseTo(expected, 4);
    }
  });
});
