/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { renderFragments } from './fragmentFixture.testSupport';
import { readFileSync, writeFileSync } from 'node:fs';
import { decodeAtmosphereTable } from './atmosphere';
import { atmosphereGLSL } from './atmosphereShaders';

type Vector = number[];
const dot = (a: Vector, b: Vector) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const srgb = (v: number) => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;
const radius = 6378.137, top = radius + 100;

// Independent equatorial reference. Both view and solar paths are direct quadrature,
// with no production LUT, interpolation, transport helper or shader height routine.
// In the equatorial plane WGS84's surface is exactly this circle.
function reference(origin: Vector, target: Vector, sun: Vector) {
  const delta = target.map((v, i) => v - origin[i]), distance = Math.hypot(...delta);
  const d = delta.map(v => v / distance), od = dot(origin, d);
  const closest = origin.map((v, i) => v - od * d[i]);
  const impact2 = dot(closest, closest), half = Math.sqrt(Math.max(0, top * top - impact2));
  const begin = Math.max(0, -od - half), end = Math.min(distance, -od + half);
  const beta = [.005802, .013558, .0331], mie = .00444, scatterMie = .003996;
  const phaseCos = dot(d, sun), pr = 3 * (1 + phaseCos ** 2) / (16 * Math.PI);
  const pm = 3 / (8 * Math.PI) * (1 - .8 ** 2) / (2 + .8 ** 2) * (1 + phaseCos ** 2) /
    (1 + .8 ** 2 - 1.6 * phaseCos) ** 1.5;
  const trans = [1, 1, 1], radiance = [0, 0, 0];
  if (end <= begin) return radiance;
  const dt = (end - begin) / 2048;
  for (let j = 0; j < 2048; j++) {
    const t = begin + (j + .5) * dt, p = origin.map((v, i) => v + t * d[i]);
    const r = Math.hypot(...p), altitude = Math.max(0, r - radius);
    const rd = Math.exp(-altitude / 8), md = Math.exp(-altitude / 1.2), sunDot = dot(p, sun);
    const sunlightVisible = sunDot >= 0 || r * r - sunDot * sunDot > radius * radius;
    const solarLength = -sunDot + Math.sqrt(Math.max(0, sunDot * sunDot + top * top - r * r));
    let columnR = 0, columnM = 0;
    if (sunlightVisible) {
      const ds = solarLength / 256;
      for (let k = 0; k < 256; k++) {
        const s = (k + .5) * ds;
        const h = Math.max(0, Math.sqrt(r * r + s * (s + 2 * sunDot)) - radius);
        columnR += Math.exp(-h / 8) * ds;
        columnM += Math.exp(-h / 1.2) * ds;
      }
    }
    for (let c = 0; c < 3; c++) {
      const extinction = beta[c] * rd + mie * md;
      const source = sunlightVisible ? Math.exp(-beta[c] * columnR - mie * columnM) *
        (beta[c] * rd * pr + scatterMie * md * pm) : 0;
      radiance[c] += trans[c] * source * -Math.expm1(-extinction * dt) / extinction;
      trans[c] *= Math.exp(-extinction * dt);
    }
  }
  return radiance;
}

describe.skipIf(process.env.ATMOSPHERE_GPU_TEST !== '1')('atmosphere limb continuity [production GLSL, Mesa EGL]', () => {
  // protects: numerical boundary jumps stay below the existing 1/255 banding bar
  // fails_when: a nearest lookup, discontinuous march or quantized path exceeds the continuous-reference change
  // no_claim: every possible ray, high-frequency cloud/terrain contrast, or observed atmospheric accuracy
  it('separates physical limb gradients from numerical jumps and checks day/night in-scatter', async () => {
    const metadata = JSON.parse(readFileSync('public/data/atmosphere-table.json', 'utf8'));
    const table = await decodeAtmosphereTable(metadata, Uint8Array.from(readFileSync('public/data/atmosphere-table.f16')).buffer);
    const origin = [0, 0, radius + 15000];
    const limb = (height: number) => {
      const sx = (radius + height) / origin[2], cz = Math.sqrt(1 - sx * sx);
      const distance = 2 * origin[2] * cz;
      return [sx * distance, 0, origin[2] - cz * distance];
    };
    const rows = [1, 8, 16, 32, 64, 96, 120];
    const sweep = rows.flatMap(row => [-.001, .001].map(delta => ({
      row, heightKm: 100 * (row / 127) ** 2 + delta,
      sphere: origin, position: limb(100 * (row / 127) ** 2 + delta), normal: [0, 0, 1], height: 0,
    })));
    const cases = [
      ...sweep,
      { sphere: origin, position: [0, 0, radius], normal: [0, 0, 1], height: 0 },
      { sphere: origin, position: limb(5), normal: [0, 0, 1], height: 0 },
      { sphere: origin, position: limb(5), normal: [0, 0, -1], height: 0 },
      // Sun opposite the tangent point's radial direction: the entire ray is shadowed.
      { sphere: origin, position: limb(5), normal: [-1, 0, 0], height: 0 },
    ];
    const halfFloats = Array.from({ length: table.width * table.height }, (_, i) =>
      [table.values[2 * i], table.values[2 * i + 1], 0, 0]).flat();
    const request = {
      defines: '', shader: `varying vec3 vSpherePosition; varying vec3 vPosition; varying vec3 vNormal; varying float vHeight;
      ${atmosphereGLSL}
      void main() {
        AtmosphereTransport air = atmosphereSegment(vSpherePosition, vPosition, normalize(vNormal));
        gl_FragColor = vec4(air.radiance, 1.0 + vHeight);
      }`, cases,
      uniforms: { uAtmosphereReady: 1, uAtmosphereExposure: 1, uAtmosphereLutSize: [table.width, table.height] },
      textures: { uAtmosphereLut: { width: table.width, height: table.height, halfFloats } },
    };
    const gpu = renderFragments(request);
    const cpu = cases.map(c => reference(c.sphere, c.position, c.normal));
    const measurements = rows.map((row, index) => {
      const a = index * 2, b = a + 1;
      const residualRGB = [0, 1, 2].map(channel => Math.abs(
        (srgb(gpu.colours[b][channel]) - srgb(gpu.colours[a][channel])) -
        (srgb(cpu[b][channel]) - srgb(cpu[a][channel]))));
      return { row, heightKm: 100 * (row / 127) ** 2, residualRGB,
        gpuRadiance: [gpu.colours[a].slice(0, 3), gpu.colours[b].slice(0, 3)], cpuRadiance: [cpu[a], cpu[b]] };
    });
    const [centre, litLimb, twilight, darkLimb] = gpu.colours.slice(-4).map((v: number[]) => v.slice(0, 3));
    const evidence = { renderer: gpu.renderer, method: 'display-sRGB change across +/-1m impact height minus continuous CPU change',
      viewSamples: 2048, solarSamples: 256, threshold: 1 / 255, measurements, centre, litLimb, twilight, darkLimb,
      noClaim: 'Bounded numerical continuity check, not all rays or observational sky validation.' };
    if (process.env.ATMOSPHERE_EVIDENCE) writeFileSync(process.env.ATMOSPHERE_EVIDENCE, JSON.stringify(evidence, null, 2) + '\n');
    for (const measure of measurements) expect(Math.max(...measure.residualRGB)).toBeLessThanOrEqual(1 / 255);
    expect(litLimb[2]).toBeGreaterThan(centre[2]);
    expect(darkLimb).toEqual([0, 0, 0]);
    console.log('Atmosphere continuity max residual /255:', Math.max(...measurements.flatMap(m => m.residualRGB)) * 255);
  }, 120000);
});
