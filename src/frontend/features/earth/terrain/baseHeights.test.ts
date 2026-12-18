/// <reference types="node" />
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { WebGLRenderer } from 'three';
import { BaseHeights, boundsReader, facePatch, fileNames, layerName, layerOf, layerOrder,
  MAX_RANGE, plan, readManifest, type Fetcher } from './baseHeights';
import { HeightMaps } from './heightTextures';
import { faceDirection as direction } from '../sim/cubeFaces';
import type { PatchRead } from './heightSource';

const REAL = { interior: 8188, border: 4, layer: 8196, face: 16384, quality: 8192, boundsLevels: 10 };
const SMALL = { interior: 124, border: 4, layer: 132, face: 256, quality: 128, boundsLevels: 10 };
const derived = (() => {
  const count = 6 * (4 ** 10 - 1) / 3;
  const descriptor = (kind: string, bytes: number, fill = 0) => {
    const sha256 = createHash('sha256').update(new Uint8Array(bytes).fill(fill)).digest('hex');
    return { file: `${kind}-${sha256}.${kind === 'coverage-no-packed-sea' ? 'u8' : 'i16'}`, bytes, sha256 };
  };
  return { contract: 'surface-support-v1', sampling: 'solid-water-proxy-v1', floatAllowanceMetres: 0.25,
    coordinateAllowanceTexels: 1 / 16, usableFaceSize: 2048,
    solid: descriptor('bounds-solid', count * 4), proxy: descriptor('bounds-proxy', count * 4),
    noPackedSeaSupport: descriptor('coverage-no-packed-sea', count, 1) };
})();
const derivedFiles = [derived.solid, derived.proxy, derived.noPackedSeaSupport];
const manifest = (layout: typeof REAL, sizes: (name: string) => number = SIZES(layout)) => ({
  format: 2, encoding: { offsetMetres: -11000, rangeMetres: 20000, steps: 32767 }, layout, surfaceBounds: { ...derived, sourceIdentity: createHash('sha256').update(JSON.stringify(['solid-water-proxy-v1', [layout.interior, layout.border, layout.layer, layout.face, layout.quality, layout.boundsLevels], fileNames().filter((n) => n !== 'bounds.i16').sort().map((n) => [n, sizes(n), '0'.repeat(64)])])).digest('hex') },
  outputs: [...fileNames().map((name) => ({ name, bytes: sizes(name), sha256: '0'.repeat(64) })),
    ...derivedFiles.map((d) => ({ name: d.file, bytes: d.bytes, sha256: d.sha256 }))],
});
const read = (): PatchRead => ({ texture: -9, layer: -9, scaleU: 0, scaleV: 0, offsetU: 0, offsetV: 0, level: -9, fade: -9 });
const sum = (n: number, levels: number) => Array.from({ length: levels }, (_, k) => Math.max(1, n >> k) ** 2).reduce((a, b) => a + b, 0);
const SIZES = (l: typeof REAL) => (name: string) =>
  name === 'bounds.i16' ? 4 * 6 * (4 ** 10 - 1) / 3 : name === 'quality.u8' ? 6 * sum(l.quality, Math.log2(l.quality) + 1)
    : name.startsWith('faces/') ? 2 * sum(l.face, Math.log2(l.face) + 1) : 2 * l.layer ** 2;

describe('the base manifest', () => {
  it('only admits the reviewed GEBCO 2026 ice surface', () => {
    const metadata = {
      product: 'GEBCO_2026 Grid, ice surface elevation, 15 arc-second',
      citation: 'GEBCO doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa',
      inputs: {
        surface: { sha256: 'c775a342fd003214db96a977d28f3ec1c2e07cb5d2db10b37c53dfa745c1c7d4', bytes: 4641674238 },
        tid: { sha256: '20d195cb55ca62f03e059dda7b0fa9522f8f8d550c7bc59fa7e0bdfc451f9501', bytes: 221788664 },
      },
    };
    const terrain = { ...manifest(REAL), ...metadata };
    expect(readManifest(terrain).reviewedIceSurface).toBe(true);
    for (const changed of [{ product: metadata.product.replace('2026', '2025') },
      { product: metadata.product.replace('ice surface', 'under ice') }, { citation: '' }, { inputs: {} },
      { inputs: { ...metadata.inputs, tid: { ...metadata.inputs.tid, sha256: '0'.repeat(64) } } }]) {
      expect(readManifest({ ...terrain, ...changed }).reviewedIceSurface).toBe(false);
    }
  });
  it('reads the build\'s layout and refuses any other format, encoding, layout or a missing file', () => {
    const base = readManifest(manifest(REAL)).layout;
    expect([base.faceLevels, base.qualityLevels]).toEqual([15, 14]);
    expect(() => readManifest({ ...manifest(REAL), format: 1 })).toThrow(/requires format 2/);
    expect(() => readManifest({ ...manifest(REAL), encoding: { offsetMetres: -11000, rangeMetres: 20000, steps: 32768 } })).toThrow(/encoding/);
    expect(() => readManifest({ ...manifest(REAL), layout: { ...REAL, layer: 8192 } })).toThrow(/layout/);
    const missing = manifest(REAL);
    missing.outputs = missing.outputs.filter((o) => o.name !== layerName(37));
    expect(() => readManifest(missing)).toThrow(new RegExp(layerName(37)));
  });
});

describe('reads', () => {
  it('cut every file into whole rows of at most 8 MB that cover it once, coarsest level first', () => {
    expect(MAX_RANGE).toBe(8 * 2 ** 20);
    const cases = [[REAL.face, 15, 1, 2, 715_827_882, 96], [REAL.layer, 1, 1, 2, 134_348_832, 17], [REAL.quality, 14, 6, 1, 536_870_910, 0]] as const;
    for (const [size, levels, layers, bytesPerSample, total, count] of cases) {
      const pieces = plan(size, levels, layers, bytesPerSample);
      let at = 0;
      for (const p of pieces) {
        expect(p.start).toBe(at);
        expect(p.bytes).toBeLessThanOrEqual(MAX_RANGE);
        expect(p.bytes).toBe(p.rows * Math.max(1, size >> p.level) * bytesPerSample);
        at += p.bytes;
      }
      expect(at).toBe(total);
      if (count) expect(pieces.length).toBe(count);
      expect(pieces[0].level).toBe(levels - 1);
      expect(pieces.at(-1)!.level).toBe(0);
    }
  });
});

describe('bounds and order', () => {
  it('read each node\'s range in km, and a node deeper than the file from its ancestor', () => {
    const levels = 3, data = new Int16Array(4 * 6 * (4 ** levels - 1) / 3);
    let at = 0;
    for (let level = 0; level < levels; level++) for (let f = 0; f < 6; f++) for (let y = 0; y < 2 ** level; y++) for (let x = 0; x < 2 ** level; x++) {
      data[at++] = level * 1000 + f * 100 + y * 10 + x; data[at++] = -(level * 1000 + f * 100 + y * 10 + x);
    }
    const bounds = boundsReader(data, levels), out = [0, 0];
    bounds(4, 2, 3, 1, out);
    expect(out).toEqual([2.413, -2.413]);
    bounds(5, 4, 13, 6, out); // level 4 is past the file: its level-2 ancestor (3, 1)
    expect(out).toEqual([2.513, -2.513]);
  });

  it('loads the layers nearest the camera first', () => {
    const g = 37, face = Math.floor(g / 16);
    // Above layer 37's middle: its own direction (patch at level 9 centre of that layer).
    const node = { x: (g & 3) * 128 + 64, y: ((g >> 2) & 3) * 128 + 64 };
    const order = layerOrder(direction(face, (node.x + 0.5) / 512 - 0.5, (node.y + 0.5) / 512 - 0.5));
    expect(order[0]).toBe(g);
    expect(new Set(order).size).toBe(96);
    const far = layerOrder(direction(face, (node.x + 0.5) / 512 - 0.5, (node.y + 0.5) / 512 - 0.5).map((c) => -c));
    expect(far.at(-1)).toBe(g);
    expect(layerOf(face, 9, node.x, node.y)).toBe(g);
  });
});

describe('each patch\'s answer', () => {
  it('maps a whole face\'s patches onto the face texture, border included, at the level of their vertex spacing', () => {
    const base = readManifest(manifest(REAL)).layout, out = read();
    facePatch(2, 0, 0, 0, base, out);
    expect(out.offsetU - 0.5 * out.scaleU).toBeCloseTo(4 / 16384, 12);     // s = -0.5: the first interior sample's edge
    expect(out.offsetU + 0.5 * out.scaleU).toBeCloseTo(16380 / 16384, 12); // s = 0.5
    expect([out.texture, out.layer, out.fade]).toEqual([2, 0, 1]);
    for (const [level, expected] of [[8, 0], [7, 1], [5, 3], [0, 8]]) {
      facePatch(1, level, 0, 0, base, out);
      expect(out.level).toBeCloseTo(expected, 2);
    }
  });

});

const pack = 'f'.repeat(64);
function testFiles(layout = SMALL, fail = '') {
  const reads: string[] = [], released: string[] = [];
  const sizes = SIZES(layout);
  const fetcher: Fetcher = async (url, init) => {
    const name = url.replace('/terrain/base/', '');
    const range = new Headers(init.headers).get('Range');
    const header = new Headers({ 'x-terrain-pack': pack, 'content-type': 'application/octet-stream' });
    const derivedFile = derivedFiles.find((d) => d.file === name);
    reads.push(name);
    if (name === fail) return new Response(null, { status: 404 });
    let body: ArrayBuffer;
    if (name === 'terrain-base.json') {
      header.set('content-type', 'application/json');
      body = new TextEncoder().encode(JSON.stringify(manifest(layout))).buffer;
    } else if (derivedFile) {
      body = new Uint8Array(derivedFile.bytes).fill(name === derived.noPackedSeaSupport.file ? 1 : 0).buffer;
    } else if (range) {
      const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(range)!.map(Number);
      // The real-size test deliberately stops after all six 2048-sample prefixes.
      if (layout === REAL && a >= 2 * (4 ** 12 - 1) / 3) throw new Error('End of prefix fixture');
      header.set('content-range', `bytes ${a}-${b}/${sizes(name)}`);
      body = new ArrayBuffer(b - a + 1);
    } else body = new ArrayBuffer(sizes(name));
    header.set('content-length', String(body.byteLength));
    return { ok: true, status: range ? 206 : 200, headers: header,
      arrayBuffer: async () => body, json: async () => JSON.parse(new TextDecoder().decode(body)),
      discard: () => {
        if (body.byteLength === 0) throw new Error('Double release');
        released.push(name);
        structuredClone(body, { transfer: [body] });
      },
    };
  };
  return { fetcher, reads, released };
}

function fakeGPU() {
  const gpu = {
    created: 0, deleted: 0, fences: 0, retired: 0, errors: 0, failUpload: false,
    wait: 'CONDITION_SATISFIED', uploaded: 0, writes: 0, lost: false,
    settings: new Map<string, unknown>(),
  };
  const gl = new Proxy({}, { get: (_, key: string) => {
    if (key === 'isContextLost') return () => gpu.lost;
    if (key === 'getError') return () => { const code = gpu.errors; gpu.errors = 0; return code; };
    if (key === 'getExtension') return () => ({ R16_EXT: 0x822a });
    if (key === 'getParameter') return (parameter: string) => gpu.settings.get(parameter) ?? 16384;
    if (key === 'pixelStorei') return (parameter: string, value: unknown) => gpu.settings.set(parameter, value);
    if (key === 'createTexture') return () => ({ id: ++gpu.created });
    if (key === 'deleteTexture') return () => gpu.deleted++;
    if (key === 'fenceSync') return () => ({ id: ++gpu.fences });
    if (key === 'deleteSync') return () => gpu.retired++;
    if (key === 'clientWaitSync') return () => gpu.wait;
    if (key === 'texSubImage3D' || key === 'texSubImage2D') return (...args: ArrayBufferView[]) => {
      gpu.writes++;
      gpu.uploaded += args.at(-1)!.byteLength;
      if (gpu.failUpload) gpu.errors = 0x0505;
    };
    if (/^[A-Z0-9_]+$/.test(key)) return key;
    return () => {};
  } });
  return { gpu, renderer: { getContext: () => gl } as unknown as WebGLRenderer };
}
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
async function frames(source: BaseHeights, end: () => boolean, budget = 65536) {
  let now = 0;
  while (!end() && now < 16000) {
    await tick();
    const used = source.update(now += 16, [0, 0, 1], budget);
    expect(used).toBeLessThanOrEqual(budget);
  }
  expect(end()).toBe(true);
  return now;
}

describe('verified height publication', () => {
  it('reads all six 2048 prefixes before the first finer request and waits for their fence', async () => {
    const fixture = testFiles(REAL), { renderer, gpu } = fakeGPU();
    const all = 6 * 2 * (4 ** 12 - 1) / 3;
    const source = await BaseHeights.open(renderer, { ...fixture, limitBytes: 6 * SIZES(REAL)('faces/f0.u16') });
    await frames(source, () => gpu.uploaded === all, 8 * 1024 ** 2);
    const range = [0, 0];
    source.bounds(5, 9, 100, 100, range);
    expect(range).toEqual([-11.001, 9.001]);
    expect(source.surfaceSupportReady).toBe(false);
    expect(source.problems).toEqual([]);
    gpu.wait = 'TIMEOUT_EXPIRED';
    source.update(100, [1, 0, 0]);
    expect(source.state).toBe('loading');
    gpu.wait = 'ALREADY_SIGNALED';
    source.update(116, [1, 0, 0], 0);
    expect(source.state).toBe('usable');
    expect(source.surfaceSupportReady).toBe(true);
    expect(source.finestLevels).toEqual([3, 3, 3, 3, 3, 3]);
    source.bounds(5, 9, 100, 100, range);
    expect(range).toEqual([0, 0]);
    source.dispose();
    expect(source.surfaceSupportReady).toBe(false);
    expect(gpu.deleted).toBe(gpu.created);
  });

  it('uses a strict odd byte budget, prioritizes two nearby layers, fades them and completes quality last', async () => {
    const fixture = testFiles(), { renderer, gpu } = fakeGPU();
    let stage = -1;
    const source = await BaseHeights.open(renderer, { ...fixture, maxRange: 8192, afterFaces: async () => { stage = source.loadedLayers; } });
    const now = await frames(source, () => source.loadedLayers >= 2, 65539);
    const [first] = layerOrder([0, 0, 1]);
    const patch = read();
    const sample = (time: number) => {
      source.update(time, [0, 0, 1], 0);
      source.patch(0, 9, (first & 3) * 128, ((first >> 2) & 3) * 128, patch);
      return patch.fade;
    };
    const d = direction(0, ((first & 3) + 0.5) / 4 - 0.5, ((first >> 2) + 0.5) / 4 - 0.5);
    const spacing = () => source.spacing(Math.asin(d[1]) * 180 / Math.PI, Math.atan2(d[0], d[2]) * 180 / Math.PI);
    expect(sample(now)).toBe(0);
    expect(patch.texture).toBeGreaterThanOrEqual(6);
    expect(patch.layer).toBe(first % 7);
    expect(sample(now + 150)).toBe(0.5);
    expect(spacing()).toBe(0.92);
    expect(sample(now + 301)).toBe(1);
    expect(spacing()).toBe(0.46);
    await frames(source, () => source.finished, 65539);
    expect(stage).toBe(2);
    expect(source.state).toBe('sharp');
    expect(source.loadedLayers).toBe(96);
    expect(source.qualityReady).toBe(true);
    expect(source.problems).toEqual([]);
    expect(gpu.uploaded).toBe(fileNames().filter((name) => name !== 'bounds.i16').reduce((sum, name) => sum + SIZES(SMALL)(name), 0));
    expect(fixture.released.length).toBe(fixture.reads.length - 3); // three resident bounds buffers
    source.dispose();
    expect(gpu.retired).toBe(gpu.fences);
    expect(gpu.deleted).toBe(gpu.created);
  });

  it.each(['submission', 'completion', 'WAIT_FAILED', 'lost'])('never publishes a rejected upload at %s', async (failure) => {
    const fixture = testFiles(), { renderer, gpu } = fakeGPU();
    gpu.failUpload = failure === 'submission';
    const source = await BaseHeights.open(renderer, fixture);
    await frames(source, () => gpu.writes > 0, 2 ** 21);
    if (failure === 'completion') gpu.errors = 0x0505;
    if (failure === 'WAIT_FAILED') gpu.wait = 'WAIT_FAILED';
    if (failure === 'lost') gpu.lost = true;
    await frames(source, () => source.finished);
    expect(source.problems.length).toBeGreaterThan(0);
    expect(source.surfaceSupportReady).toBe(false);
    expect(source.state).toBe('loading');
    expect(source.loadedLayers).toBe(0);
    expect(source.qualityReady).toBe(false);
    source.dispose();
    expect(gpu.created).toBe(gpu.deleted);
    expect(gpu.fences).toBe(gpu.retired);
  });

  it('rolls back incomplete fine arrays and still displays the whole faces', async () => {
    const fixture = testFiles(), { renderer, gpu } = fakeGPU();
    const sizes = SIZES(SMALL);
    const source = await BaseHeights.open(renderer, { ...fixture, limitBytes: 6 * sizes('faces/f0.u16') + 21 * sizes(layerName(0)) });
    await frames(source, () => source.finished);
    expect(source.refused).toMatch(/Fine heights/);
    expect(source.state).toBe('faces');
    expect(source.textures).toHaveLength(6);
    expect(gpu.deleted).toBe(3);
    expect(fixture.reads.some((name) => name.startsWith('460/'))).toBe(false);
    source.dispose();
  });

  it('keeps 96 fine layers if only quality is refused', async () => {
    const fixture = testFiles(), { renderer } = fakeGPU();
    const sizes = SIZES(SMALL);
    const source = await BaseHeights.open(renderer, { ...fixture, limitBytes: 6 * sizes('faces/f0.u16') + 96 * sizes(layerName(0)) });
    await frames(source, () => source.finished);
    expect(source.state).toBe('sharp');
    expect(source.loadedLayers).toBe(96);
    expect(source.qualityReady).toBe(false);
    expect(source.problems[0]).toMatch(/limit/);
    source.dispose();
  });

  it('keeps an incomplete layer on its coarser face and never reports full coverage', async () => {
    const fixture = testFiles(SMALL, layerName(41)), { renderer } = fakeGPU();
    const source = await BaseHeights.open(renderer, fixture);
    await frames(source, () => source.finished);
    expect(source.state).toBe('faces');
    expect(source.loadedLayers).toBe(95);
    const out = read();
    source.patch(2, 9, 200, 300, out);
    expect(out.texture).toBe(2);
    expect(source.problems[0]).toMatch(/404/);
    source.dispose();
  });

  it('releases submitted and queued bodies exactly once on disposal and never publishes their callbacks', async () => {
    const fixture = testFiles(), { renderer, gpu } = fakeGPU();
    const source = await BaseHeights.open(renderer, fixture);
    await frames(source, () => gpu.writes > 0);
    source.dispose();
    source.dispose();
    await tick();
    expect(source.update(0, [1, 0, 0])).toBe(0);
    expect(source.state).toBe('loading');
    expect(fixture.released).toHaveLength(7);
    expect(gpu.fences).toBe(gpu.retired);
    expect(gpu.created).toBe(gpu.deleted);
  });
});

describe('static texture pair', () => {
  it('restores pixel-store settings and waits for both fences before publication', () => {
    const { renderer, gpu } = fakeGPU();
    gpu.settings.set('UNPACK_ALIGNMENT', 8);
    const target = new HeightMaps(renderer, 16, 1);
    const maps = { heights: new Uint16Array(64), inland: new Uint8Array(16) };
    expect(target.upload(maps, 127)).toBe(0);
    expect(target.upload(maps, 128)).toBe(128);
    expect(target.upload(maps, 16)).toBe(16);
    expect(target.ready).toBe(false);
    expect(target.upload(maps, 0)).toBe(0);
    expect(target.ready).toBe(true);
    expect(gpu.settings.get('UNPACK_ALIGNMENT')).toBe(8);
    target.dispose();
    expect(gpu.created).toBe(gpu.deleted);
    expect(gpu.fences).toBe(gpu.retired);
  });
});
