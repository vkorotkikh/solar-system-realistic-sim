import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebGLRenderer } from 'three';
import { StaticSurface } from './staticSurface';
import { validateMetadata, type SurfaceReply } from './staticSurfaceWorker';
import { probeTerrain, requestTerrain, TerrainChanged, TerrainMissing } from './terrainProbe';

const pack = 'a'.repeat(64);
const root = 'http://localhost/sol/terrain/static/';
const metadata = {
  schemaVersion: 2, width: 8192, height: 4096, bytes: 268435456, dtype: 'float16-le',
  file: 'heights.f16', inlandWater: {}, iceMinM: 54, channels: ['bed', 'top', 'spillTop', 'spillBed'],
  sha256: '2956e6113a9ae3c6ed1947492234908bcdd776b8211ae6e94ea6a859825f413c',
};
const range = { start: 8, end: 11, total: 16 };
const headers = {
  'Content-Type': 'application/octet-stream', 'Content-Length': '4',
  'Content-Range': 'bytes 8-11/16', 'X-Terrain-Pack': pack,
};
function manifest() {
  return new Response(null, { headers: { 'Content-Type': 'application/json', 'Content-Length': '2', 'X-Terrain-Pack': pack } });
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('static reference validation', () => {
  it('requires pinned little-endian half-floats, grid dimensions, threshold and channel order', () => {
    const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
    expect(() => validateMetadata(encode(metadata))).not.toThrow();
    for (const change of [{ width: 32768 }, { channels: [...metadata.channels].reverse() }, { iceMinM: NaN },
      { dtype: 'float16-be' }, { sha256: pack }, { inlandWater: undefined }]) {
      expect(() => validateMetadata(encode({ ...metadata, ...change }))).toThrow();
    }
  });

  it('sends a no-store HEAD probe and accepts the no-installation response without parsing a body', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('<html>', { headers: { 'Content-Type': 'text/html' } }));
    vi.stubGlobal('fetch', fetch);
    for (let i = 0; i < 2; i++) {
      await expect(probeTerrain(root + 'heights.json', new AbortController().signal)).rejects.toThrow(TerrainMissing);
    }
    const init = fetch.mock.calls[0][1]!;
    expect(init).toMatchObject({ mode: 'same-origin', cache: 'no-store', method: 'HEAD', redirect: 'error' });
    expect(new Headers(init.headers).get('X-Terrain-Probe')).toBe('1');
  });

  it('retries a transient transport failure once and rejects malformed or stale ranges without retrying', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new TypeError())
      .mockResolvedValueOnce(new Response('abcd', { status: 206, headers }));
    vi.stubGlobal('fetch', fetch);
    const read = () => requestTerrain(root + 'heights.f16', pack, range);
    expect(new TextDecoder().decode((await read()).body)).toBe('abcd');
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('Range')).toBe('bytes=8-11');
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const response of [
      new Response('abcd', { headers }),
      new Response('abc', { status: 206, headers }),
      new Response('abcd', { status: 206, headers: { ...headers, 'Content-Range': 'bytes 8-11/17' } }),
      new Response('abcd', { status: 206, headers: { ...headers, 'Content-Encoding': 'gzip' } }),
      new Response('abcd', { status: 206, headers: { ...headers, 'Content-Length': '8388609' } }),
    ]) {
      fetch.mockClear().mockResolvedValueOnce(response);
      await expect(read()).rejects.toThrow();
      expect(fetch).toHaveBeenCalledTimes(1);
    }
    fetch.mockResolvedValueOnce(new Response('abcd', { status: 206, headers: { ...headers, 'X-Terrain-Pack': 'b'.repeat(64) } }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }));
    await expect(read()).rejects.toThrow(TerrainChanged);
    await expect(read()).rejects.toThrow(TerrainChanged);
  });
});

const upload = vi.hoisted(() => ({ dispose: vi.fn(), ready: false }));
vi.mock('./terrain/heightTextures', () => ({
  HeightMaps: class {
    heights = {};
    inland = {};
    dispose = upload.dispose;
    get ready() { return upload.ready; }
    upload() { return upload.ready ? 0 : 65536; }
  },
}));

function workerFixture() {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(manifest()));
  const worker = { onmessage: null as null | ((event: { data: SurfaceReply }) => void), terminate: vi.fn(), postMessage: vi.fn() };
  vi.stubGlobal('Worker', class { constructor() { return worker; } });
  const surface = new StaticSurface();
  const download = surface.download(root, pack, new AbortController().signal);
  return { surface, worker, download };
}

describe('reference texture pair', () => {
  it('decodes after releasing network slots, then publishes and returns both buffers together after the fence', async () => {
    const { surface, worker, download } = workerFixture();
    await vi.waitFor(() => expect(worker.onmessage).toBeTypeOf('function'));
    worker.onmessage!({ data: 'downloaded' });
    await download;
    expect(surface.data).toBeUndefined();
    const maps = { heights: new Uint16Array(4), inland: new Uint8Array(1) };
    worker.onmessage!({ data: maps });
    const renderer = {} as WebGLRenderer;
    expect(surface.update(renderer, 1024)).toBe(0);
    expect(surface.update(renderer, 65536)).toBe(65536);
    expect(surface.data).toBeUndefined();
    upload.ready = true;
    expect(surface.update(renderer, 65536)).toBe(0);
    expect(surface.state).toBe('ready');
    expect(surface.data).toMatchObject({ heights: {}, inland: {} });
    expect(worker.postMessage).toHaveBeenLastCalledWith({ close: true }, [maps.heights.buffer, maps.inland.buffer]);
    surface.dispose(); surface.dispose();
    expect(upload.dispose).toHaveBeenCalledTimes(1);
  });

  it('releases the read slot and uses the approximate proxy if a worker stalls', async () => {
    vi.useFakeTimers();
    const { surface, worker, download } = workerFixture();
    await vi.advanceTimersByTimeAsync(45_001);
    await download;
    expect(surface.state).toBe('error');
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(surface.data).toBeUndefined();
  });

  it('invalidates the entire session on a pack change, even while only static files are streaming', async () => {
    const { surface, worker, download } = workerFixture();
    await vi.waitFor(() => expect(worker.onmessage).toBeTypeOf('function'));
    worker.onmessage!({ data: 'changed' });
    await expect(download).rejects.toThrow(TerrainChanged);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(surface.data).toBeUndefined();
  });
});
