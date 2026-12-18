import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TerrainPackError, TileReader, type DecodedTile, type TileKey } from './reader';
import { bundleId, bundleName, loadInventory, parseIndex, WorkerTileStore, WORKER_COUNT, type TileJob } from './tileStore';
import type { TileReply, TileRequest } from './tileWorker';

const root = '/sol/terrain/tiles/';
const pack = 'a'.repeat(64);
const signal = new AbortController().signal;
const parent = (x5 = 0): TileKey => ({ face: 3, level: 8, x: x5 * 8 + 2, y: 214 });
const child: TileKey = { face: 3, level: 9, x: 5, y: 429 };
const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const member = (bytes: Uint8Array) => ({ bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });

// One covered node (and its four children) per synthetic bundle. The all-zero height code
// gives -11000 metres and the compressed record easily fits a tiny bundle.
const heights = deflateRawSync(new Uint8Array(2 * 264 ** 2));
const flags = deflateRawSync(new Uint8Array(264 ** 2));
const record = Buffer.concat([heights, flags]);
const bundle = Uint8Array.from(Buffer.concat(Array(5).fill(record)));
function makeIndex(key: TileKey) {
  return {
    format: 1, bundle: bundleName(key) + '.bundle', bytes: bundle.length,
    columns: ['level', 'x', 'y', 'offset', 'heightsLength', 'flagsLength', 'lowest', 'highest', 'filled', 'adjusted'],
    tiles: Array.from({ length: 5 }, (_, i) => [
      ...(i === 0 ? [8, key.x, key.y] : [9, 2 * key.x + (i - 1) % 2, 2 * key.y + ((i - 1) >> 1)]),
      i * record.length, heights.length, flags.length, -11001, -10999, 0, 0,
    ]),
  };
}

class StubWorker {
  static instances: StubWorker[] = [];
  onmessage?: (event: { data: TileReply }) => void;
  requests: TileRequest[] = [];
  terminated = false;
  constructor() { StubWorker.instances.push(this); }
  postMessage(message: TileRequest) { this.requests.push(message); }
  reply(data: TileReply) { this.onmessage?.({ data }); }
  terminate() { this.terminated = true; }
}

function setup(count = 1) {
  const coverage = new Uint8Array(6 * 256 * 256 * 2);
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const bundles: Record<string, object> = {};
  for (let i = 0; i < count; i++) {
    const key = parent(i), name = bundleName(key), index = json(makeIndex(key));
    coverage[2 * ((key.face * 256 + key.y) * 256 + key.x)] = 9;
    files.set(name + '.index.json', index);
    files.set(name + '.bundle', bundle);
    bundles[name] = { index: member(index), bundle: member(bundle) };
  }
  const manifest = {
    format: 1,
    layout: { tile: 264, border: 4, interior: 256, levels: [8, 9], bundleLevel: 5 },
    encoding: { steps: 32767, offsetMetres: -11000, rangeMetres: 20000 },
    base: { file: 'base/terrain-base.json', sha256: '0d5f2ac640696d4f3d4231e4c1c70f2e11af478a38d6906b5cbb1f62ea25a40b' },
    counts: { bundles: count, tiles: { 8: count, 9: 4 * count } },
    coverage: member(coverage), bundles,
  };
  files.set('coverage.bin', coverage);
  const server = vi.fn(async (url: string, init: RequestInit) => {
    if (!url.startsWith(root)) throw new Error('Wrong base URL');
    const file = url.slice(root.length);
    const bytes = file === 'tiles.json' ? json(manifest) : files.get(file)!;
    const range = new Headers(init.headers).get('Range');
    const mime = url.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    const headers = new Headers({ 'X-Terrain-Pack': pack, 'Content-Length': String(bytes.length), 'Content-Type': mime });
    if (range) {
      const [start, end] = range.slice(6).split('-').map(Number);
      headers.set('Content-Range', `bytes ${start}-${end}/${bytes.length}`);
      headers.set('Content-Length', String(end - start + 1));
      return new Response(bytes.subarray(start, end + 1), { status: 206, headers });
    }
    return new Response(init.method === 'HEAD' ? null : bytes, { headers });
  });
  vi.stubGlobal('fetch', server);
  vi.stubGlobal('Worker', StubWorker);
  return { server, manifest, coverage, files };
}

afterEach(() => {
  StubWorker.instances = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('terrain inventory', () => {
  it('opens just the manifest and coverage and addresses only the indicated face, parent and four children', async () => {
    const { server } = setup();
    const reader = await TileReader.open(root, signal, pack);
    expect(server.mock.calls.map(([url]) => url)).toEqual([root + 'tiles.json', root + 'tiles.json', root + 'coverage.bin']);
    expect(StubWorker.instances).toHaveLength(0);
    expect(reader.has(parent())).toBe(true);
    expect(reader.has(child)).toBe(true);
    expect(reader.has({ ...child, face: 4 })).toBe(false);
    expect(reader.has({ ...child, y: child.y + 1 })).toBe(false);
    expect(reader.has({ ...child, x: 4.5 })).toBe(false);
    reader.dispose();
    expect(reader.has(child)).toBe(false);
  });

  it('stays off on a missing installation, unsupported decoder, bad format or mismatched original base', async () => {
    const { server, manifest } = setup();
    server.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const open = () => TileReader.open(root, signal, pack);
    await expect(open()).rejects.toThrow(/not installed/);
    manifest.format = 2;
    await expect(open()).rejects.toThrow(/format/);
    manifest.format = 1;
    manifest.base.sha256 = 'f'.repeat(64);
    await expect(open()).rejects.toThrow(/base/);
    vi.stubGlobal('DecompressionStream', undefined);
    await expect(open()).rejects.toThrow(/deflate/);
    expect(server).toHaveBeenCalledTimes(5);
  });

  it('checks the pack, coverage digest, permitted levels and manifest counts', async () => {
    const { coverage, manifest } = setup();
    const open = () => TileReader.open(root, signal, pack);
    await expect(TileReader.open(root, signal, 'b'.repeat(64))).rejects.toThrow(TerrainPackError);
    coverage[0] = 8;
    await expect(open()).rejects.toThrow(/integrity/);
    manifest.coverage = member(coverage);
    await expect(open()).rejects.toThrow(/coverage level/);
    coverage[0] = 0;
    manifest.coverage = member(coverage);
    manifest.counts.tiles[9]++;
    await expect(open()).rejects.toThrow(/coverage disagrees/);
  });
});

describe('worker store', () => {
  async function jobFor(key: TileKey): Promise<TileJob> {
    const catalog = await loadInventory(root, pack, signal);
    return { key, root, pack, bundle: catalog.get(bundleId(key))! };
  }

  it('validates every index row, including other tiles in the same bundle', async () => {
    setup();
    const job = await jobFor(child);
    const corruptions: ((index: ReturnType<typeof makeIndex>) => void)[] = [
      i => i.format++, i => i.bytes++, i => i.columns.reverse(), i => i.tiles.pop(),
      i => i.tiles[0][0] = 7, i => i.tiles[0][1] = 12, i => i.tiles[0][2] = 0.1,
      i => i.tiles[1][3]--, i => i.tiles[1][4] = 0, i => i.tiles[0][5] = -1,
      i => i.tiles[0][6] = -11002, i => i.tiles[0][7] = -11001, i => i.tiles[0][8] = 2,
      i => i.tiles[0][9] = 65537, i => i.tiles[1][1] = i.tiles[2][1],
    ];
    for (const corrupt of corruptions) {
      const data = makeIndex(parent());
      corrupt(data);
      expect(() => parseIndex(job.bundle, json(data))).toThrow();
    }
  });

  it('accepts only a correctly identified single 206 range, even on a small bundle', async () => {
    const { server } = setup();
    const store = new WorkerTileStore(), job = await jobFor(child);
    const tile = await store.read(job, signal);
    expect(tile.lowest).toBe(-11001);
    expect(server.mock.calls.at(-1)?.[1].headers).toEqual({ Range: `bytes=${record.length * 4}-${bundle.length - 1}` });
    const headers = { 'X-Terrain-Pack': pack, 'Content-Length': String(bundle.length), 'Content-Type': 'application/octet-stream' };
    server.mockResolvedValueOnce(new Response(bundle, { headers }));
    await expect(store.read(job, signal)).rejects.toThrow(/range/);
    const wrong = { ...headers, 'Content-Length': String(record.length), 'Content-Range': 'bytes 0-3/4' };
    server.mockResolvedValueOnce(new Response(bundle, { status: 206, headers: wrong }));
    await expect(store.read(job, signal)).rejects.toThrow(/range/);
    server.mockResolvedValueOnce(new Response(null, { status: 409 }));
    await expect(store.read(job, signal)).rejects.toThrow(TerrainPackError);
  });

  it('rejects a changed index before requesting any bundle data', async () => {
    const { server, files } = setup();
    const job = await jobFor(child);
    files.get(job.bundle.name + '.index.json')![0] ^= 1;
    await expect(new WorkerTileStore().read(job, signal)).rejects.toThrow(/integrity/);
    expect(server.mock.calls.at(-1)?.[0]).toMatch(/index.json$/);
  });

  it('evicts least recently used indexes at 64 across four workers', async () => {
    const capacity = 64 / WORKER_COUNT;
    const { server } = setup(capacity + 1);
    const catalog = await loadInventory(root, pack, signal);
    const store = new WorkerTileStore();
    const read = (key: TileKey) => store.read({ root, pack, key, bundle: catalog.get(bundleId(key))! }, signal);
    const indexReads = () => server.mock.calls.filter(([url]) => url.endsWith('.index.json')).length;
    for (let i = 0; i < capacity; i++) await read(parent(i));
    await read(parent(0));
    expect(indexReads()).toBe(capacity);
    await read(parent(capacity));
    await read(parent(0));
    expect(indexReads()).toBe(capacity + 1);
    await read(parent(1));
    expect(indexReads()).toBe(capacity + 2);
  });
});

describe('reader lifecycle', () => {
  const result: DecodedTile = { heights: [], flags: [], lowest: -2, highest: 123 };
  it('cancels obsolete demand and drops a late reply when reassigning the same worker', async () => {
    setup();
    const reader = await TileReader.open(root, signal, pack);
    const camera = new AbortController();
    const old = reader.read(child, camera.signal);
    camera.abort();
    await expect(old).rejects.toMatchObject({ name: 'AbortError' });
    const next = reader.read(parent(), signal);
    const [worker] = StubWorker.instances;
    const [{ id: stale }, cancel, { id }] = worker.requests;
    expect(cancel).toEqual({ id: stale });
    worker.reply({ id: stale, tile: { ...result, lowest: -999 } });
    worker.reply({ id, tile: result });
    await expect(next).resolves.toEqual(result);
    reader.dispose();
    expect(worker.terminated).toBe(true);
  });

  it('bounds concurrency and cancels outstanding reads on session abort', async () => {
    setup();
    const session = new AbortController();
    const reader = await TileReader.open(root, session.signal, pack);
    const reads = Array.from({ length: 4 }, () => reader.read(parent(), signal));
    await expect(reader.read(child, signal)).rejects.toThrow(/busy/);
    session.abort();
    for (const read of reads) await expect(read).rejects.toMatchObject({ name: 'AbortError' });
    expect(StubWorker.instances).toHaveLength(4);
    expect(StubWorker.instances.every(w => w.terminated)).toBe(true);
    await expect(reader.read(parent(), signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('retries only transient failures, at most twice, then surfaces permanent tile and pack failures', async () => {
    setup();
    const reader = await TileReader.open(root, signal, pack);
    const read = reader.read(child, signal);
    const [worker] = StubWorker.instances;
    for (let i = 0; i < 3; i++) {
      worker.reply({ id: worker.requests[i].id, failure: 'transient', message: '503' });
      await Promise.resolve();
    }
    await expect(read).rejects.toThrow('503');
    const invalid = reader.read(child, signal);
    worker.reply({ id: worker.requests[3].id, failure: 'invalid', message: 'malformed' });
    await expect(invalid).rejects.toThrow('malformed');
    const changed = reader.read(child, signal);
    worker.reply({ id: worker.requests[4].id, failure: 'pack', message: 'changed' });
    await expect(changed).rejects.toThrow(TerrainPackError);
    expect(worker.requests).toHaveLength(5);
    reader.dispose();
  });

  it('terminates hung workers after each 10 second deadline', async () => {
    setup();
    const reader = await TileReader.open(root, signal, pack);
    vi.useFakeTimers();
    const failure = expect(reader.read(child, signal)).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(30_000);
    await failure;
    expect(StubWorker.instances).toHaveLength(3);
    expect(StubWorker.instances.every(w => w.terminated)).toBe(true);
    reader.dispose();
  });
});
