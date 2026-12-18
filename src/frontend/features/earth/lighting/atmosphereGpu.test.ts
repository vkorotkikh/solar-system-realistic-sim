/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { planetFragmentShader } from '../planetShaders';
import { lightEarthSurface } from './surfaceLighting';
import { renderFragments } from './fragmentFixture.testSupport';
import { readFileSync } from 'node:fs';
import { atmosphereGLSL } from './atmosphereShaders';
import { decodeAtmosphereTable, integrateAtmosphereReference } from './atmosphere';

// Explicit opt-in, serialized with the repository GPU lock by the caller.
describe.skipIf(process.env.ATMOSPHERE_GPU_TEST !== '1')('finite atmosphere production GLSL [Mesa EGL]', () => {
  it('fades city emission between civil twilight and sunrise and respects a missing image', () => {
    // Dot an eastward equatorial arc with a fixed body-frame Sun. Keep the base black
    // to isolate emission at each solar elevation, including when diffuse is zero.
    const cases = [-60, -6, -3, 0, 25].map(degrees => {
      const radians = degrees * Math.PI / 180;
      const up = [Math.cos(radians), 0, Math.sin(radians)];
      return { sphere: up, position: up, normal: up };
    });
    const shader = lightEarthSurface(planetFragmentShader, false, true);
    const render = (ready: number, city: number) => renderFragments({
      defines: '', shader, cases,
      uniforms: { uColorBase: [0, 0, 0], uLightDirection: [0, 0, 1], uCameraPositionLocal: [0, 0, 7000], uNightReady: ready },
      textures: { uNightMap: { width: 1, height: 1, rgba: [city, city, city, 255] } },
    }).colours;
    const [night, civil, half, sunrise, day] = render(1, 255);
    expect(night.slice(0, 3)).toEqual([expect.closeTo(.8), expect.closeTo(.656), expect.closeTo(.44)]);
    expect(civil[0]).toBeCloseTo(night[0], 5);
    expect(half[0]).toBeCloseTo(.4, 2);
    for (const pixel of [sunrise, day, ...render(1, 0), ...render(0, 255)]) {
      expect(pixel.slice(0, 3)).toEqual([0, 0, 0]);
    }
  }, 120000);

  // protects: finite view distance, phase, solar occlusion, LUT orientation and km units in the real shader
  // fails_when: finite endpoint is replaced by atmosphere exit, phase/sun shadow removed, or units differ
  // no_claim: real-GPU frame rate, sky observations, clouds or multiple scattering
  it('matches high-sample CPU transport from orbit, ground, night and empty space', async () => {
    const metadata = JSON.parse(readFileSync('public/data/atmosphere-table.json', 'utf8'));
    const table = await decodeAtmosphereTable(metadata, Uint8Array.from(readFileSync('public/data/atmosphere-table.f16')).buffer);
    const cases = [
      { sphere: [0, 0, 6778.137], position: [0, 0, 6378.137], normal: [0, 0, 1] },
      { sphere: [0, 0, 6378.237], position: [0.25, 0, 6378.237], normal: [0, 0, 1] },
      { sphere: [0, 0, 6378.237], position: [100, 0, 6378.237], normal: [0, 0, 1] },
      { sphere: [0, 0, 6778.137], position: [0, 0, 6378.137], normal: [0, 0, -1] },
      { sphere: [0, 0, 7000], position: [0, 0, 8000], normal: [0, 0, 1] },
    ];
    const expected = cases.map(c => {
      const delta = c.position.map((v, i) => v - c.sphere[i]), length = Math.hypot(...delta);
      return integrateAtmosphereReference(c.sphere, delta.map(v => v / length), length, c.normal, table);
    });
    const halfFloats = Array.from({ length: table.width * table.height }, (_, i) =>
      [table.values[i * 2], table.values[i * 2 + 1], 0, 0]).flat();
    const request = {
      defines: '', shader: `varying vec3 vSpherePosition; varying vec3 vPosition; varying vec3 vNormal; varying float vHeight;
        ${atmosphereGLSL}
        void main() {
          AtmosphereTransport a;
          if (vHeight > 1.5) {
            a.transmittance = vec3(1.0); a.radiance = vec3(0.0);
            atmosphereStep(vSpherePosition, vPosition, vNormal.x, a);
          } else a = atmosphereSegment(vSpherePosition, vPosition, normalize(vNormal));
          gl_FragColor = vec4(mod(vHeight, 2.0) > 0.5 ? a.transmittance : a.radiance, 1.0);
        }`,
      cases: [...cases.flatMap(c => [{ ...c, height: 0 }, { ...c, height: 1 }]),
        ...[2, 3].map(height => ({ sphere: [.01, .02, .04], position: [.002, .003, .005], normal: [37, 0, 0], height }))],
      uniforms: { uAtmosphereReady: 1, uAtmosphereExposure: 1, uAtmosphereLutSize: [table.width, table.height] },
      textures: { uAtmosphereLut: { width: table.width, height: table.height, halfFloats } },
    };
    const result = renderFragments(request);
    expected.forEach((value, index) => {
      for (let c = 0; c < 3; c++) {
        expect(result.colours[index * 2][c]).toBeCloseTo(value.radiance[c], 3);
        expect(result.colours[index * 2 + 1][c]).toBeCloseTo(value.transmittance[c], 2);
      }
    });
    expect(result.colours[4][2]).toBeGreaterThan(result.colours[2][2]);
    expect(result.colours[6].slice(0, 3)).toEqual([0, 0, 0]);
    expect(result.colours[8].slice(0, 3)).toEqual([0, 0, 0]);
    expect(result.colours[9].slice(0, 3)).toEqual([1, 1, 1]);
    // Independent uniform-slab closed form exercises the production integration step.
    // The original 1% acceptance bar is applied directly, without a shader-specific waiver.
    for (const [channel, sigma, source] of [[0, .01, .002], [1, .02, .003], [2, .04, .005]]) {
      const expectedRadiance = source * (1 - Math.exp(-37 * sigma)) / sigma;
      expect(Math.abs(result.colours[10][channel] / expectedRadiance - 1)).toBeLessThanOrEqual(.01);
      expect(Math.abs(result.colours[11][channel] / Math.exp(-37 * sigma) - 1)).toBeLessThanOrEqual(.01);
    }
  }, 120000);
});
