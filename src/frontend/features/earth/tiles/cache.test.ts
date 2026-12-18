import { Texture, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TILE_BUDGET, TILE_BYTES, TileArrays, TileCache, tileId, type Demand, type TileStore } from './cache';
import type { DecodedTile } from './decoder';
import { TerrainPackError, type TileKey } from './reader';

const key = (x: number): TileKey => ({ face: 0, level: 8, x, y: 0 });
const id = (x: number) => tileId(key(x));
const want = (...entries: number[]) => new Map<number, Demand>(
  entries.map((x, i) => [id(x), { key: key(x), priority: 1 / (i + 1), near: false }]),
);
const tile: DecodedTile = { lowest: -1, highest: 1, heights: [], flags: [] };

function fixture(layers = 4, read: (key: TileKey, signal: AbortSignal) => Promise<DecodedTile> = async () => tile) {
  const pairs: TileStore['pairs'][number][] = [];
  const storage = {
    pairs,
    ready: true,
    grow() {
      if (pairs.length) return false;
      pairs.push({ heights: new Texture(), flags: new Texture(), layers });
      return true;
    },
    upload: vi.fn<TileStore['upload']>(),
    fence: () => ({ poll: () => storage.ready, dispose: release }),
    dispose: vi.fn(),
  };
  const release = vi.fn();
  const reader = { read, has: () => true, dispose: vi.fn() };
  const cache = new TileCache(reader, storage);
  const frame = async (time: number, requested: number[], budget = TILE_BUDGET) => {
    cache.beginFrame(time);
    cache.select(want(...requested), budget);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { cache, storage, reader, frame, release };
}

describe('fine terrain cache', () => {
  it('prioritizes four reads, honors the shared cap and publishes only after the upload fence', async () => {
    const read = vi.fn(async () => tile);
    const { cache, storage, frame } = fixture(4, read);
    const entries = [3, 2, 1, 0, 4];
    await frame(0, entries);
    expect(read).toHaveBeenCalledTimes(4);
    expect(read).toHaveBeenNthCalledWith(1, key(3), expect.any(AbortSignal));
    await frame(1, entries, TILE_BYTES - 1);
    expect(storage.upload).not.toHaveBeenCalled();
    storage.ready = false;
    await frame(2, entries, TILE_BYTES);
    expect(storage.upload.mock.calls[0][0]).toHaveLength(1);
    await frame(3, entries);
    expect(storage.upload).toHaveBeenCalledTimes(1);
    expect(cache.count).toBe(0);
    storage.ready = true;
    await frame(4, entries);
    expect(cache.get(id(3))?.slot.layer).toBe(0);
    expect(storage.upload.mock.calls[1][0]).toHaveLength(3);
    await frame(5, entries);
    expect(cache.count).toBe(4);
    expect(cache.get(id(4))).toBeUndefined();
  });

  it('pins fading references, retires the least recently selected safe slot, then waits for the draw fence', async () => {
    const { cache, frame, storage } = fixture(2);
    await frame(0, [1, 2]);
    await frame(1, [1, 2]);
    await frame(2, [1, 2]);
    const slot = cache.get(id(2))!.slot;
    await frame(3, [1, 3]);
    await frame(301, [1, 3]);
    expect(cache.get(id(2))).toBeDefined();
    storage.ready = false;
    await frame(302, [1, 3]);
    expect(cache.get(id(2))).toBeUndefined();
    expect(cache.get(id(1))).toBeDefined();
    await frame(500, [1, 3]);
    expect(storage.upload).toHaveBeenCalledTimes(1);
    storage.ready = true;
    await frame(501, [1, 3]);
    expect(cache.get(id(3))).toBeUndefined();
    await frame(502, [1, 3]);
    expect(cache.get(id(3))?.slot).toBe(slot);
  });

  it('discards a late reply even when its key is wanted again and releases in-flight resources once', async () => {
    const waiting: { signal: AbortSignal; resolve: (tile: DecodedTile) => void }[] = [];
    const { cache, storage, reader, frame, release } = fixture(1, (_, signal) =>
      new Promise(resolve => waiting.push({ signal, resolve })));
    await frame(0, [1]);
    await frame(1, [2]);
    await frame(2, [1]);
    expect(waiting.map(row => row.signal.aborted)).toEqual([true, true, false]);
    waiting[0].resolve(tile);
    await frame(3, [1]);
    await frame(4, [1]);
    expect(storage.upload).not.toHaveBeenCalled();
    waiting[2].resolve({ ...tile, highest: 20 });
    await frame(5, [1]);
    await frame(6, [1]);
    expect(storage.upload.mock.calls[0][0][0].data.highest).toBe(20);
    cache.dispose();
    cache.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(storage.dispose).toHaveBeenCalledOnce();
    expect(reader.dispose).toHaveBeenCalledOnce();
    expect(cache.count).toBe(0);
  });

  it('records exhausted local failures once and stops the entire stream on a changed pack', async () => {
    const read = vi.fn(async (k: TileKey) => {
      if (k.x === 2) throw new TerrainPackError('pack changed');
      throw new Error('corrupt');
    });
    const { cache, frame } = fixture(1, read);
    await frame(0, [1]);
    await frame(1, [1]);
    expect(cache.failures).toBe(1);
    expect(read).toHaveBeenCalledOnce();
    await frame(2, [1, 2]);
    expect(() => cache.beginFrame(3)).toThrow(TerrainPackError);
  });

  it('never replaces active slots across 100,000 deterministic randomized selections', async () => {
    const { cache, frame, storage } = fixture(8);
    let seed = 823;
    const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) >>> 16;
    let entries: number[] = [];
    for (let i = 0; i < 100_000; i++) {
      if (i % 4 === 0) entries = Array.from({ length: 1 + random() % 11 }, () => random() % 14);
      const pinned = entries.map(x => cache.get(id(x)));
      await frame(i * 120, entries);
      if (pinned.some((tile, j) => tile && cache.get(id(entries[j])) !== tile)) throw new Error('evicted active tile');
      const live = new Set<number>();
      for (let x = 0; x < 14; x++) {
        const tile = cache.get(id(x));
        if (tile) live.add(tile.slot.layer);
      }
      if (cache.count > 8 || live.size !== cache.count || cache.inFlight > 4) throw new Error('invalid residency');
      storage.upload.mockClear();
    }
    expect(cache.supplied).toBeGreaterThan(10_000);
  }, 30_000);
});

describe('GPU tile storage', () => {
  it('grows at most four pairs within 2 GiB, halves refused depths and uploads all mips of both channels', () => {
    const depths: number[] = [], uploads: number[][] = [];
    let error = 0;
    const gl = {
      R8: 2, MAX_ARRAY_TEXTURE_LAYERS: 10, getParameter: (k: number) => k === 10 ? 4096 : 0,
      getExtension: () => ({ R16_EXT: 1 }), isContextLost: () => false, createTexture: () => ({}),
      bindTexture() {}, bindBuffer() {}, pixelStorei() {}, texParameteri() {}, deleteTexture: vi.fn(),
      getError() { const code = error; error = 0; return code; },
      texStorage3D(_: number, levels: number, format: number, w: number, h: number, layers: number) {
        expect(levels).toBe(4);
        expect(layers * w * h * (format === 1 ? 2 : 1) * 4 / 3).toBeLessThan(1024 ** 3);
        if (layers > 1024 && format !== 1) error = 0x505;
        depths.push(layers);
      },
      texSubImage3D(_: number, level: number, x: number, y: number, layer: number, size: number) {
        uploads.push([level, x, y, layer, size]);
      },
    };
    const arrays = new TileArrays({ getContext: () => gl } as unknown as WebGLRenderer);
    for (let i = 0; i < 4; i++) expect(arrays.grow()).toBe(true);
    expect(arrays.grow()).toBe(false);
    expect(depths.slice(0, 4)).toEqual([2048, 2048, 1024, 1024]);
    expect(arrays.pairs.reduce((sum, p) => sum + p.layers * TILE_BYTES, 0)).toBeLessThanOrEqual(2 * 1024 ** 3);
    arrays.upload([{ slot: { pair: 2, layer: 5 }, data: tile }]);
    expect(uploads).toEqual([264, 132, 66, 33].flatMap((size, level) => Array(2).fill([level, 0, 0, 5, size])));
    arrays.dispose();
    expect(gl.deleteTexture).toHaveBeenCalledTimes(10);
  });
});
