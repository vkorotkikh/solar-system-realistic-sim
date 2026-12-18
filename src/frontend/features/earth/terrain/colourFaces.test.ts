import { describe, expect, it, vi } from 'vitest';
import type { WebGLRenderer } from 'three';
import { ColourFaces, ColourUnavailable, bc1Bytes, colourBytes, colourNames, colourPlan, readColourManifest, type ColourManifest } from './colourFaces';

const manifest = (size = 64): ColourManifest => ({ format: 1, encoding: 'BC1_RGB', size, levels: Math.log2(size) + 1, border: 4,
  files: colourNames().map((name) => ({ name, bytes: colourBytes(size, Math.log2(size) + 1), sha256: 'a'.repeat(64) })) });
function fakeRenderer(s3tc = true, maxSize = 16384, completion = 'ALREADY_SIGNALED') {
  let made = 0, deleted = 0, syncs = 0, deletedSyncs = 0, errorChecks = 0, error = 0;
  const uploads: number[] = [];
  const gl = new Proxy({}, { get: (_, name: string) => {
    if (name === 'getError') return () => { errorChecks++; const code = error; error = 0; return code; };
    if (name === 'fenceSync') return () => { syncs++; return {}; };
    if (name === 'clientWaitSync') return (_sync: unknown, flags: number, timeout: number) => {
      expect([flags, timeout]).toEqual([0, 0]);
      return completion;
    };
    if (name === 'deleteSync') return () => { deletedSyncs++; };
    if (name === 'getExtension') return () => s3tc ? { COMPRESSED_RGB_S3TC_DXT1_EXT: 0x83f0 } : null;
    if (name === 'getParameter') return () => maxSize;
    if (name === 'createTexture') return () => ({ id: made++ });
    if (name === 'deleteTexture') return () => { deleted++; };
    if (name === 'compressedTexSubImage2D') return (...args: unknown[]) => uploads.push((args[7] as Uint8Array).byteLength);
    if (/^[A-Z0-9_]+$/.test(name)) return name;
    return () => {};
  } });
  return { renderer: { getContext: () => gl, resetState() {} } as unknown as WebGLRenderer, uploads, made: () => made, deleted: () => deleted,
    setWait: (status: string) => { completion = status; }, injectError: (code: number) => { error = code; },
    syncs: () => syncs, deletedSyncs: () => deletedSyncs, errorChecks: () => errorChecks };
}
function files(m: ColourManifest, missing = '', wrongRange = false) {
  const requests: string[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    const name = url.split('/').at(-1)!; requests.push(name);
    const headers = new Headers({ 'content-type': 'application/octet-stream', 'x-terrain-pack': 'a'.repeat(64) });
    if (name === 'colour.json') {
      const body = JSON.stringify(m);
      headers.set('content-type', 'application/json');
      headers.set('content-length', String(body.length));
      return new Response(body, { headers });
    }
    if (name === missing) return new Response('', { status: 404 });
    const size = m.files[0].bytes, range = new Headers(init.headers).get('Range');
    if (!range) {
      headers.set('content-length', String(size));
      return new Response(new Uint8Array(size), { headers });
    }
    const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(range)!.map(Number);
    headers.set('content-length', String(b - a + 1));
    headers.set('content-range', `bytes ${wrongRange ? a + 1 : a}-${b}/${size}`);
    return new Response(new Uint8Array(b - a + 1), { status: 206, headers });
  };
  return { fetcher, requests };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('compressed face files', () => {
  it('checks names, encoding and exact block sizes; plans all bytes once, coarsest first', () => {
    expect(bc1Bytes(1)).toBe(8); expect(bc1Bytes(2)).toBe(8); expect(bc1Bytes(4)).toBe(8);
    expect(colourBytes(16384, 15)).toBe(178956984);
    expect(6 * colourBytes(16384, 15)).toBe(1073741904);
    for (const size of [16, 64, 16384]) {
      const m = manifest(size), pieces = colourPlan(size, m.levels);
      expect(readColourManifest(m)).toEqual(m);
      let offset = 0;
      for (const p of pieces) {
        expect(p.start).toBe(offset); offset += p.bytes;
        expect(p.bytes).toBeLessThanOrEqual(8 * 2 ** 20);
        expect(p.row % 4).toBe(0);
        expect(p.rows === 1 || p.rows === 2 || p.rows % 4 === 0).toBe(true);
      }
      expect(offset).toBe(m.files[0].bytes);
      expect(pieces[0].level).toBe(m.levels - 1); expect(pieces.at(-1)!.level).toBe(0);
    }
    for (const mutate of [(m: ColourManifest) => { m.files[0].name = '../base/a'; },
      (m: ColourManifest) => { m.files[0].bytes++; }, (m: ColourManifest) => { m.files[0].sha256 = ''; },
      (m: ColourManifest) => { m.size = 16383; }, (m: ColourManifest) => { m.levels--; }]) {
      const m = manifest(); mutate(m); expect(() => readColourManifest(m)).toThrow();
    }
  });
  it('waits for its stage, respects upload budget, and leaves failed faces on the global map', async () => {
    const fake = fakeRenderer(), { fetcher, requests } = files(manifest(), 'f2.bc1');
    const colour = await ColourFaces.open(fake.renderer, { fetcher, maxRange: 512 });
    expect(fake.made()).toBe(0); expect(requests).toEqual(['colour.json']);
    expect(colour.state).toBe('waiting');
    let finished = false; const done = colour.load().then(() => { finished = true; });
    await tick(); colour.update(0); expect(fake.uploads).toEqual([]); expect(finished).toBe(false);
    for (let i = 0; i < 200 && !finished; i++) {
      expect(colour.update(373)).toBeLessThanOrEqual(373); await tick();
    }
    await done;
    expect(colour.state).toBe('partial'); expect(colour.loadedFaces).toBe(5);
    expect(colour.texture(2)).toBeUndefined(); expect(colour.texture(0)).toBeDefined();
    expect(colour.problems).toEqual(['f2.bc1: HTTP 404. This face uses the global image.']);
    expect(fake.uploads.reduce((s, bytes) => s + bytes, 0)).toBe(5 * manifest().files[0].bytes);
    expect(fake.deletedSyncs()).toBe(fake.syncs());
    colour.dispose(); expect(fake.deleted()).toBe(fake.made()); expect(colour.texture(0)).toBeUndefined();
  });
  it('names absent data and unsupported devices and rejects mismatched ranges', async () => {
    await expect(ColourFaces.open(fakeRenderer().renderer, { fetcher: async () => new Response('', { status: 404 }) })).rejects.toMatchObject({ state: 'not-installed' });
    for (const renderer of [fakeRenderer(false).renderer, fakeRenderer(true, 32).renderer]) {
      await expect(ColourFaces.open(renderer, files(manifest()))).rejects.toBeInstanceOf(ColourUnavailable);
    }
    const fake = fakeRenderer(), colour = await ColourFaces.open(fake.renderer, { ...files(manifest(), '', true), maxRange: 512 });
    await colour.load();
    expect(colour.state).toBe('partial'); expect(colour.loadedFaces).toBe(0);
    expect(colour.problems).toHaveLength(6); expect(fake.uploads).toEqual([]); colour.dispose();
  });
  it('releases queued work and resolves an interrupted stage on disposal', async () => {
    const fake = fakeRenderer(), colour = await ColourFaces.open(fake.renderer, { ...files(manifest(256)), maxRange: 512 });
    const done = colour.load(); await tick(); colour.dispose(); await done;
    expect(colour.update()).toBe(0); expect(fake.deleted()).toBe(fake.made());
  });

  it.each([0, 0x505])('publishes only after a nonblocking fence and checked completion (%i)', async (error) => {
    const fake = fakeRenderer(true, 16384, 'TIMEOUT_EXPIRED'), file = files(manifest(16));
    const colour = await ColourFaces.open(fake.renderer, file);
    const done = colour.load([0, 0, -1]);
    await tick();
    expect(file.requests[1]).toBe('f1.bc1');
    expect(colour.update()).toBeGreaterThan(0);
    expect(colour.update()).toBe(0);
    expect(colour.loadedFaces).toBe(0);
    fake.injectError(error);
    fake.setWait('ALREADY_SIGNALED');
    colour.update(0);
    await done;
    expect(colour.loadedFaces).toBe(error ? 0 : 6);
    expect(colour.state).toBe(error ? 'partial' : 'ready');
    expect(fake.syncs()).toBe(fake.deletedSyncs());
    colour.dispose();
  });

  it('abandons an overdue fence and frees all partial textures', async () => {
    const fake = fakeRenderer(true, 16384, 'TIMEOUT_EXPIRED');
    const colour = await ColourFaces.open(fake.renderer, files(manifest()));
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      const done = colour.load();
      await tick();
      colour.update(256);
      now.mockReturnValue(15001);
      colour.update(0);
      await done;
      expect(colour.problems[0]).toMatch(/timed out/);
      expect(fake.deleted()).toBe(fake.made());
      expect(fake.syncs()).toBe(fake.deletedSyncs());
    } finally { now.mockRestore(); colour.dispose(); }
  });
});
