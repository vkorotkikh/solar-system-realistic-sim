import { sha256Hex } from '../../../../sim/sha256';
import { SURFACE_BOUNDS, SURFACE_SAMPLING } from './surfaceSampling';

export interface BoundsFile { file: string; bytes: number; sha256: string }
export interface SurfaceBoundsDescriptor {
  contract: typeof SURFACE_BOUNDS; sampling: typeof SURFACE_SAMPLING;
  floatAllowanceMetres: number; coordinateAllowanceTexels: number; usableFaceSize: number;
  sourceIdentity: string;
  solid: BoundsFile; proxy: BoundsFile; noPackedSeaSupport: BoundsFile;
}
export class TerrainBoundsUnavailable extends Error {
  constructor(detail: string) { super(`Terrain bounds unavailable. ${detail}. Stage a verified format-2 terrain pack and reload.`); }
}
export const nodeCount = (levels: number) => 6 * (4 ** levels - 1) / 3;

const isSha256 = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export function readSurfaceBounds(value: unknown, levels: number, outputs: ReadonlyMap<string, { bytes: number; sha256: string }>): SurfaceBoundsDescriptor {
  const d = value as SurfaceBoundsDescriptor;
  if (d?.contract !== SURFACE_BOUNDS || d.sampling !== SURFACE_SAMPLING || d.floatAllowanceMetres !== 0.25
    || d.coordinateAllowanceTexels !== 1 / 16 || d.usableFaceSize !== 2048 || !isSha256(d.sourceIdentity)) throw new TerrainBoundsUnavailable('missing or incompatible surface-support contract');
  for (const field of ['solid', 'proxy', 'noPackedSeaSupport'] as const) {
    const f = d[field], prefix = field === 'noPackedSeaSupport' ? 'coverage-no-packed-sea' : `bounds-${field}`;
    const suffix = field === 'noPackedSeaSupport' ? 'u8' : 'i16';
    if (!f || !isSha256(f.sha256) || f.file !== `${prefix}-${f.sha256}.${suffix}`
      || f.bytes !== nodeCount(levels) * (suffix === 'u8' ? 1 : 4)
      || outputs.get(f.file)?.bytes !== f.bytes || outputs.get(f.file)?.sha256 !== f.sha256) {
      throw new TerrainBoundsUnavailable(`invalid ${field} descriptor`);
    }
  }
  return d;
}

export async function verifyBoundsHash(data: ArrayBuffer, descriptor: BoundsFile) {
  const hex = await sha256Hex(data);
  if (data.byteLength !== descriptor.bytes || hex !== descriptor.sha256) throw new TerrainBoundsUnavailable(`${descriptor.file} has corrupt or mismatched bytes`);
}

/** The worker and the main thread verify the same three files before any terrain is drawn. */
export async function verifySurfaceSupport(buffers: readonly ArrayBuffer[], identity: string,
  descriptor: SurfaceBoundsDescriptor, levels: number): Promise<void> {
  const files = [descriptor.solid, descriptor.proxy, descriptor.noPackedSeaSupport];
  if (buffers.length !== files.length) throw new TerrainBoundsUnavailable('expected solid, proxy and coverage data');
  const encoded = new TextEncoder().encode(identity);
  await verifyBoundsHash(encoded.buffer, { file: 'source identity', bytes: encoded.byteLength, sha256: descriptor.sourceIdentity });
  for (let i = 0; i < files.length; i++) await verifyBoundsHash(buffers[i], files[i]);
  validateSurfaceBounds(new Int16Array(buffers[0]), new Int16Array(buffers[1]), new Uint8Array(buffers[2]), levels);
}

/** Reject invalid ranges and broken parent closure before any displaced source is registered. */
export function validateSurfaceBounds(solid: Int16Array, proxy: Int16Array, clear: Uint8Array, levels: number) {
  const count = nodeCount(levels);
  if (solid.length !== 2 * count || proxy.length !== 2 * count || clear.length !== count) throw new TerrainBoundsUnavailable('incorrect derived data length');
  for (let i = 0; i < count; i++) {
    if (solid[2 * i] > solid[2 * i + 1] || proxy[2 * i] > proxy[2 * i + 1] || clear[i] > 1
      || (clear[i] === 1 && (solid[2 * i] !== proxy[2 * i] || solid[2 * i + 1] !== proxy[2 * i + 1]))) {
      throw new TerrainBoundsUnavailable('invalid range or coverage record');
    }
  }
  let parentStart = 0;
  for (let level = 0; level < levels - 1; level++) {
    const n = 2 ** level, childStart = parentStart + 6 * n * n;
    for (let face = 0; face < 6; face++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const p = parentStart + (face * n + y) * n + x;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const c = childStart + (face * 2 * n + 2 * y + dy) * 2 * n + 2 * x + dx;
        for (const values of [solid, proxy]) if (values[2 * p] > values[2 * c] || values[2 * p + 1] < values[2 * c + 1]) throw new TerrainBoundsUnavailable('parent does not enclose child');
        if (clear[p] && !clear[c]) throw new TerrainBoundsUnavailable('parent coverage does not include child');
      }
    }
    parentStart = childStart;
  }
}

export function coverageReader(data: Uint8Array, levels: number) {
  return (face: number, level: number, x: number, y: number) => {
    const deepest = Math.min(level, levels - 1), shift = level - deepest, n = 2 ** deepest;
    const k = nodeCount(deepest) + (face * n + (y >> shift)) * n + (x >> shift);
    return data[k] === 1;
  };
}
