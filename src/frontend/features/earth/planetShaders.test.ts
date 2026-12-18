import { describe, expect, it } from 'vitest';
import { Texture } from 'three';
import { CloudShell } from './cloudShell';
import { colourShare, colourSwitchKm, createPlanetShaderMaterial, rimGlowShare } from './planetShaders';

/** Samplers a shader's text declares, arrays counted by their length; code behind every #ifdef counts. */
function samplers(source: string) {
  return [...source.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?\w*sampler\w*\s+\w+\s*(?:\[\s*(\d+)\s*\])?\s*;/g)]
    .reduce((sum, [, length]) => sum + (length ? Number(length) : 1), 0);
}

describe('Earth shaders', () => {
  it('fades the rim by camera height above the ellipsoid', () => {
    for (const [height, share] of [[0, 0], [30, 0], [50, 0], [175, 0.5], [300, 1], [400, 1]]) {
      expect(rimGlowShare(height)).toBe(share);
    }
    expect(rimGlowShare(50.001)).toBeLessThan(1e-9);
    expect(rimGlowShare(299.999)).toBeGreaterThan(1 - 1e-9);
    expect(createPlanetShaderMaterial().uniforms.uRimGlow.value).toBe(1);
  });

  it('fades close-up colour with distance and keeps orbit on the existing image', () => {
    expect(colourSwitchKm(100)).toBeCloseTo(244.59849, 4);
    expect(colourSwitchKm(10000)).toBe(300);
    expect(colourShare(400, colourSwitchKm(10000))).toBe(0);
    expect([0, 30, 500, 750, 1000, 20000].map((d) => colourShare(d, 1000))).toEqual([1, 1, 1, 0.5, 0, 0]);
    expect(colourShare(500.001, 1000)).toBeGreaterThan(1 - 1e-9);
    expect(colourShare(999.999, 1000)).toBeLessThan(1e-9);
    expect(createPlanetShaderMaterial().uniforms.uColourReady.value).toBe(0);
  });
  it('declare at most 16 samplers in each stage', () => {
    const earth = createPlanetShaderMaterial();
    const clouds = new CloudShell(new Texture()).mesh.material;
    for (const material of [earth, clouds]) {
      for (const stage of [material.vertexShader, material.fragmentShader]) expect(samplers(stage)).toBeLessThanOrEqual(16);
    }
    // Both stages use the terrain and flag arrays and the height/inland pair. The fragment stage
    // also has colour, close-up colour, water and the fallback slope map.
    expect(samplers(earth.fragmentShader)).toBe(10);
    expect(samplers(earth.vertexShader)).toBe(6);
    expect(samplers('uniform highp sampler2DArray a; uniform sampler2D b[16];')).toBe(17);
  });

  it('keeps measured terrain and static water independent of simulation controls', () => {
    const earth = createPlanetShaderMaterial();
    const source = earth.vertexShader + earth.fragmentShader + Object.keys(earth.uniforms).join(' ');
    expect(source).not.toMatch(/TERRAIN_EDITS|TERRAIN_SOLID|LAYER2|uMelt|uSeaLevel\b|uComparePx|uExaggeration|surfaceGrain/i);
    for (const stage of [earth.vertexShader, earth.fragmentShader]) {
      expect(stage).toContain('uSeaLevels');
      expect(stage).toContain('uCoarseLevels');
      expect(stage).toContain('PLANET_EARTH_HEIGHTS');
    }
    earth.dispose();
  });
});
