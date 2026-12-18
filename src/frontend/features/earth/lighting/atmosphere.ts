import { DataTexture, DataUtils, HalfFloatType, LinearFilter, NoColorSpace, RGFormat, Vector2 } from 'three';
import { sha256Hex } from '../../../../sim/sha256';
import { WGS84, geodetic } from '../terrain/shape';

export const ATMOSPHERE = Object.freeze({
  topKm: 100, referenceRadiusKm: 6378.137, rayleighScaleHeightKm: 8, mieScaleHeightKm: 1.2,
  rayleighScatteringPerKm: [0.005802, 0.013558, 0.0331] as readonly number[],
  mieScatteringPerKm: 0.003996, mieExtinctionPerKm: 0.00444, miePhaseG: 0.8,
});
// Pinned with public/data/atmosphere-table.json. A self-consistent table from a
// different build still has to match this shader's grid and optical model.
const TABLE_DIGEST = 'c66c9e1ef1e077b31b88d84e512f24ec9ac00a22acec66eccd486c777fbb2d6f';
type V3 = readonly number[];
export interface AtmosphereTransport { transmittance: number[]; radiance: number[] }

/** Constant-coefficient radiative transfer, also used by the CPU reference renderer. */
export function homogeneousSegment(extinction: V3, source: V3, lengthKm: number): AtmosphereTransport {
  const transmittance = extinction.map(sigma => Math.exp(-sigma * lengthKm));
  return { transmittance, radiance: extinction.map((sigma, i) => source[i] *
    (sigma > 0 ? -Math.expm1(-sigma * lengthKm) / sigma : lengthKm)) };
}

export function rayleighPhase(mu: number) { return 3 * (1 + mu * mu) / (16 * Math.PI); }
/** Cornette-Shanks phase, with g=0.8 as in Bruneton's reference Earth parameters. */
export function miePhase(mu: number) {
  const g = ATMOSPHERE.miePhaseG;
  return 3 / (8 * Math.PI) * (1 - g * g) / (2 + g * g) *
    (1 + mu * mu) / Math.pow(1 + g * g - 2 * g * mu, 1.5);
}

export function ellipsoidInterval(origin: V3, direction: V3, altitudeKm: number): [number, number] | null {
  const axes = [WGS84.equatorialKm + altitudeKm, WGS84.polarKm + altitudeKm, WGS84.equatorialKm + altitudeKm];
  const q = origin.map((v, i) => v / axes[i]);
  const d = direction.map((v, i) => v / axes[i]);
  const aa = d.reduce((sum, v) => sum + v * v, 0);
  if (!(aa > 0)) return null;
  const centre = -q.reduce((sum, v, i) => sum + v * d[i], 0) / aa;
  const miss2 = q.reduce((sum, v, i) => sum + (v + centre * d[i]) ** 2, 0);
  if (miss2 > 1) return null;
  const half = Math.sqrt(Math.max(0, 1 - miss2) / aa);
  return [centre - half, centre + half];
}

/** Direction must be a unit vector; length and positions are body-frame kilometres. */
export function atmosphereInterval(origin: V3, direction: V3, maxDistanceKm: number): [number, number] | null {
  const hit = ellipsoidInterval(origin, direction, ATMOSPHERE.topKm);
  if (!hit || !(maxDistanceKm > 0)) return null;
  const start = Math.max(0, hit[0]), end = Math.min(maxDistanceKm, hit[1]);
  return end > start ? [start, end] : null;
}

export function sunVisible(position: V3, sunDirection: V3) {
  const hit = ellipsoidInterval(position, sunDirection, 0);
  return !hit || hit[1] <= 1e-5 || hit[0] < -1e-5 && hit[1] < 1e-5;
}

export interface AtmosphereTable {
  width: number; height: number; data: Uint16Array; values: Float32Array;
}

/** Validate the model as well as the hash: bytes from a different LUT are not interchangeable. */
export async function decodeAtmosphereTable(metadata: unknown, buffer: ArrayBuffer): Promise<AtmosphereTable> {
  if (!metadata || typeof metadata !== 'object') throw new Error('Invalid atmosphere model metadata');
  const m = metadata as Record<string, unknown>;
  const width = m.width as number, height = m.height as number;
  const same = (key: keyof typeof ATMOSPHERE) => JSON.stringify(m[key]) === JSON.stringify(ATMOSPHERE[key]);
  if (m.schemaVersion !== 1 || m.model !== 'single-scattering-exponential-rgb-v1' ||
    m.encoding !== 'little-endian-float16' || width !== 256 || height !== 128 ||
    m.coordinates !== 'x=sqrt((mu-muHorizon)/(1-muHorizon)); y=sqrt(heightKm/topKm); endpoint grid' ||
    JSON.stringify(m.solarIrradiance) !== '[1,1,1]' ||
    !Object.keys(ATMOSPHERE).every(key => same(key as keyof typeof ATMOSPHERE)) ||
    JSON.stringify(m.channels) !== JSON.stringify(['rayleighOpticalLengthKm', 'mieOpticalLengthKm'])) {
    throw new Error('Incompatible atmosphere model or grid');
  }
  if (buffer.byteLength !== width * height * 4 || m.bytes !== buffer.byteLength) {
    throw new Error('Atmosphere table length mismatch');
  }
  const digest = await sha256Hex(buffer);
  if (digest !== TABLE_DIGEST || digest !== m.sha256) throw new Error('Atmosphere table digest mismatch');
  const view = new DataView(buffer), data = new Uint16Array(width * height * 2);
  const values = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    data[i] = view.getUint16(i * 2, true);
    values[i] = DataUtils.fromHalfFloat(data[i]);
    if (!Number.isFinite(values[i]) || values[i] < 0 || values[i] > 2000) {
      throw new Error('Invalid atmosphere optical length');
    }
  }
  return { width, height, data, values };
}

/** Bilinear CPU lookup, for numerical reports and production-shader comparison probes. */
export function solarOpticalLengths(table: AtmosphereTable, heightKm: number, mu: number) {
  const h = Math.min(ATMOSPHERE.topKm, Math.max(0, heightKm));
  const r = ATMOSPHERE.referenceRadiusKm + h;
  const horizon = -Math.sqrt(Math.max(0, 1 - (ATMOSPHERE.referenceRadiusKm / r) ** 2));
  const x = Math.sqrt(Math.min(1, Math.max(0, (mu - horizon) / (1 - horizon)))) * (table.width - 1);
  const y = Math.sqrt(h / ATMOSPHERE.topKm) * (table.height - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const get = (px: number, py: number, c: number) => table.values[(Math.min(py, table.height - 1) * table.width + Math.min(px, table.width - 1)) * 2 + c];
  return [0, 1].map(c => (1 - fy) * ((1 - fx) * get(x0, y0, c) + fx * get(x0 + 1, y0, c)) +
    fy * ((1 - fx) * get(x0, y0 + 1, c) + fx * get(x0 + 1, y0 + 1, c)));
}

/** High-sample CPU reference: independent uniform quadrature, same documented optical model. */
export function integrateAtmosphereReference(origin: V3, direction: V3, maxDistanceKm: number,
  sun: V3, table: AtmosphereTable, steps = 2048): AtmosphereTransport {
  const output = { transmittance: [1, 1, 1], radiance: [0, 0, 0] };
  const interval = atmosphereInterval(origin, direction, maxDistanceKm);
  if (!interval) return output;
  const mu = direction.reduce((sum, v, i) => sum + v * sun[i], 0);
  const pr = rayleighPhase(mu), pm = miePhase(mu), dt = (interval[1] - interval[0]) / steps;
  for (let i = 0; i < steps; i++) {
    const t = interval[0] + (i + .5) * dt;
    const p = origin.map((v, j) => v + t * direction[j]);
    const shape = geodetic(p), h = Math.max(0, shape.heightKm);
    const dr = Math.exp(-h / ATMOSPHERE.rayleighScaleHeightKm), dm = Math.exp(-h / ATMOSPHERE.mieScaleHeightKm);
    const sunMu = shape.n.reduce((sum, v, j) => sum + v * sun[j], 0);
    const lengths = solarOpticalLengths(table, h, sunMu);
    const visible = sunVisible(p, sun);
    const extinction = ATMOSPHERE.rayleighScatteringPerKm.map(beta => beta * dr + ATMOSPHERE.mieExtinctionPerKm * dm);
    const source = ATMOSPHERE.rayleighScatteringPerKm.map((beta, j) => visible ?
      Math.exp(-beta * lengths[0] - ATMOSPHERE.mieExtinctionPerKm * lengths[1]) *
      (beta * dr * pr + ATMOSPHERE.mieScatteringPerKm * dm * pm) : 0);
    const part = homogeneousSegment(extinction, source, dt);
    for (let c = 0; c < 3; c++) {
      output.radiance[c] += output.transmittance[c] * part.radiance[c];
      output.transmittance[c] *= part.transmittance[c];
    }
  }
  return output;
}

/** One small table shared by all Earth terrain and sky materials; owns cancellation and disposal. */
export class AtmosphereResources {
  private generation = 0;
  private controller?: AbortController;
  private texture?: DataTexture;
  state: 'idle' | 'loading' | 'ready' | 'error' | 'disposed' = 'idle';
  reason = '';
  readonly uniforms = {
    uAtmosphereLut: { value: null as DataTexture | null }, uAtmosphereLutSize: { value: new Vector2(1, 1) },
    uAtmosphereReady: { value: 0 }, uAtmosphereExposure: { value: 1 },
  };

  async load(base: string, signal?: AbortSignal, fetcher: typeof fetch = fetch) {
    if (this.state === 'disposed') return;
    const generation = ++this.generation;
    this.controller?.abort();
    const controller = this.controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    this.state = 'loading'; this.reason = ''; this.uniforms.uAtmosphereReady.value = 0;
    try {
      const responses = await Promise.all([
        fetcher(`${base}/atmosphere-table.json`, { signal: controller.signal }),
        fetcher(`${base}/atmosphere-table.f16`, { signal: controller.signal }),
      ]);
      if (responses.some(response => !response.ok)) throw new Error('Atmosphere table unavailable');
      const [metadata, data] = await Promise.all([responses[0].json(), responses[1].arrayBuffer()]);
      const table = await decodeAtmosphereTable(metadata, data);
      if (generation !== this.generation) return;
      if (controller.signal.aborted) throw new Error('Atmosphere loading cancelled');
      const texture = new DataTexture(table.data, table.width, table.height, RGFormat, HalfFloatType);
      texture.minFilter = texture.magFilter = LinearFilter;
      texture.generateMipmaps = false; texture.colorSpace = NoColorSpace; texture.flipY = false;
      texture.needsUpdate = true;
      this.texture?.dispose(); this.texture = texture;
      this.uniforms.uAtmosphereLut.value = texture;
      this.uniforms.uAtmosphereLutSize.value.set(table.width, table.height);
      // The owner publishes this on both materials after texture upload and shader link.
      this.state = 'ready';
    } catch (error) {
      if (generation === this.generation) {
        this.state = 'error'; this.reason = controller.signal.aborted ? 'Atmosphere loading cancelled' : String(error);
      }
    } finally { signal?.removeEventListener('abort', cancel); }
  }

  dispose() {
    this.generation++; this.controller?.abort(); this.texture?.dispose(); this.texture = undefined;
    this.uniforms.uAtmosphereLut.value = null;
    this.state = 'disposed'; this.uniforms.uAtmosphereReady.value = 0;
  }
}
