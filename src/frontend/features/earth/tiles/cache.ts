import type { Texture, WebGLRenderer } from 'three';
import { HeightArray, TextureRefused, UploadFence, arrayBytes, withUnpack } from '../terrain/heightTextures';
import { TILE_SIZE, type DecodedTile } from './decoder';
import { TerrainPackError, type TileKey, type TileReader } from './reader';
import { WORKER_COUNT } from './tileStore';

const MIPS = 4;
const spec = { size: TILE_SIZE, levels: MIPS, layers: 1 };
export const TILE_BYTES = arrayBytes({ ...spec, bytesPerSample: 2 }) + arrayBytes({ ...spec, bytesPerSample: 1 });
export const TILE_BUDGET = 16 * 1024 ** 2;
export const FADE_MS = 300;
const MAX_PAIRS = 4;
const MAX_BYTES = 2 * 1024 ** 3;

export interface Slot { pair: number; layer: number }
interface Copy { slot: Slot; data: DecodedTile }
interface Fence { poll(): boolean; dispose(): void }
export interface TileStore {
  readonly pairs: readonly { heights: Texture; flags: Texture; layers: number }[];
  grow(): boolean;
  upload(copies: readonly Copy[]): void;
  fence(): Fence;
  dispose(): void;
}

/** Grow on real demand only. WebGL has no portable free-memory query. A refused
 * allocation reduces the requested depth, without touching the previous pairs. */
export class TileArrays implements TileStore {
  readonly pairs: { heights: Texture; flags: Texture; layers: number }[] = [];
  private readonly arrays: { heights: HeightArray; flags: HeightArray }[] = [];
  private readonly gl: WebGL2RenderingContext;
  private used = 0;
  private limit: number;

  constructor(private readonly renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.limit = Math.min(2048, this.gl.getParameter(this.gl.MAX_ARRAY_TEXTURE_LAYERS));
  }

  grow() {
    if (this.pairs.length >= MAX_PAIRS) return false;
    this.limit = Math.min(this.limit, Math.floor((MAX_BYTES - this.used) / TILE_BYTES));
    while (this.limit >= 1) {
      const layers = this.limit;
      let heights: HeightArray | undefined;
      try {
        heights = new HeightArray(this.renderer, { ...spec, layers, bytesPerSample: 2 });
        const flags = new HeightArray(this.renderer, { ...spec, layers, bytesPerSample: 1 });
        this.arrays.push({ heights, flags });
        this.pairs.push({ heights: heights.texture, flags: flags.texture, layers });
        this.used += layers * TILE_BYTES;
        return true;
      } catch (error) {
        heights?.dispose();
        if (!(error instanceof TextureRefused) || this.gl.isContextLost()) throw error;
        this.limit = Math.floor(layers / 2);
      }
    }
    if (!this.pairs.length) throw new TextureRefused('No GPU storage available for fine terrain');
    return false;
  }

  upload(copies: readonly Copy[]) {
    withUnpack(this.gl, () => {
      for (const { slot: { pair, layer }, data } of copies) {
        const arrays = this.arrays[pair];
        for (let level = 0; level < MIPS; level++) {
          const size = TILE_SIZE >> level;
          arrays.heights.upload(level, layer, 0, size, data.heights[level]);
          arrays.flags.upload(level, layer, 0, size, data.flags[level]);
        }
      }
    });
  }

  fence() {
    const fence = new UploadFence(this.gl);
    fence.submit();
    return fence;
  }

  dispose() {
    for (const { heights, flags } of this.arrays) { heights.dispose(); flags.dispose(); }
    this.arrays.length = this.pairs.length = 0;
    this.used = 0;
  }
}

// Unique for all six gnomonic faces and levels 0..9.
export const nodeId = (face: number, level: number, x: number, y: number) =>
  ((level * 6 + face) * 512 + y) * 512 + x;
export const tileId = (key: TileKey) => nodeId(key.face, key.level, key.x, key.y);
export const parentOf = ({ face, x, y }: TileKey): TileKey => ({ face, level: 8, x: x >> 1, y: y >> 1 });

export interface Demand { key: TileKey; priority: number; near: boolean }
export interface Resident {
  key: TileKey;
  slot: Slot;
  lowest: number;
  highest: number;
  fadeStart: number;
}
export interface Samples { heights: Uint16Array; flags: Uint8Array }
type Transfer = Copy & { key: TileKey };

export class TileCache {
  // Map iteration order = least recently selected first.
  private readonly residents = new Map<number, Resident>();
  private readonly samples = new Map<number, Samples>();
  private readonly free: Slot[] = [];
  private readonly pending = new Map<number, AbortController>();
  private readonly decoded = new Map<number, DecodedTile>();
  private readonly failed = new Set<number>();
  private batch?: { fence: Fence; retired: Slot[]; copies: Transfer[] };
  private disposed = false;
  private demand = new Map<number, Demand>();
  private fatal?: Error;
  private now = 0;
  capacity = 0;
  supplied = 0;
  get count() { return this.residents.size; }
  get failures() { return this.failed.size; }
  get wanted() { return this.demand.size; }
  get inFlight() { return this.pending.size; }
  get pairs() { return this.store.pairs; }

  constructor(
    private readonly reader: Pick<TileReader, 'read' | 'has' | 'dispose'>,
    private readonly store: TileStore,
    private readonly changed: (key: TileKey) => void = () => {},
  ) {}

  get(id: number) { return this.residents.get(id); }
  cpu(id: number) { return this.samples.get(id); }
  has(key: TileKey) { return this.reader.has(key); }

  private retain(id: number, data: DecodedTile) {
    // Keep only mip zero, and only for the camera's bounded neighbourhood.
    this.samples.set(id, { heights: data.heights[0], flags: data.flags[0] });
  }

  /** Poll before the tree measures any nodes, so their bounds include every
   * possible endpoint. A layer becomes drawable only after its entire fence. */
  beginFrame(now: number) {
    if (this.fatal) throw this.fatal;
    if (this.disposed) return false;
    this.now = now;
    if (this.batch?.fence.poll()) {
      this.free.push(...this.batch.retired);
      for (const { key, data, slot } of this.batch.copies) {
        const id = tileId(key);
        if (!this.demand.has(id)) { this.free.push(slot); continue; }
        const parent = key.level === 9 && this.get(tileId(parentOf(key)));
        // A child may be decoded before the parent's fade is complete.
        const fadeStart = parent ? Math.max(now, parent.fadeStart + FADE_MS) : now;
        this.residents.set(id, { key, slot, lowest: data.lowest, highest: data.highest, fadeStart });
        if (this.demand.get(id)?.near) this.retain(id, data);
        this.supplied++;
        this.changed(key);
      }
      this.batch = undefined;
    }
    if (this.wanted <= this.capacity || !this.store.grow()) return false;
    const pair = this.pairs.length - 1, layers = this.pairs[pair].layers;
    for (let layer = layers - 1; layer >= 0; layer--) this.free.push({ pair, layer });
    this.capacity += layers;
    return true;
  }

  private request(key: TileKey) {
    const id = tileId(key), controller = new AbortController();
    this.pending.set(id, controller);
    // Identity, not just tile id: a cancelled request may finish after the
    // same tile has been requested again. No slot is allocated at decode time.
    void this.reader.read(key, controller.signal).then((data) => {
      if (this.pending.get(id) !== controller) return;
      if (!this.get(id)) this.decoded.set(id, data);
      else if (this.demand.get(id)?.near) this.retain(id, data);
    }, (error) => {
      if (this.pending.get(id) !== controller) return;
      if (error instanceof TerrainPackError) this.fatal = error;
      else this.failed.add(id); // reader already exhausted transient retries
    }).finally(() => {
      if (this.pending.get(id) === controller) this.pending.delete(id);
    });
  }

  /** Called once for the current selected leaves. In-use slots are pinned as
   * a set before examining any candidate for replacement. */
  select(demand: Map<number, Demand>, remainingBytes: number) {
    if (this.disposed) return;
    this.demand = demand;
    for (const [id, controller] of this.pending) {
      if (demand.has(id)) continue;
      this.pending.delete(id);
      controller.abort();
    }
    for (const id of this.decoded.keys()) if (!demand.has(id)) this.decoded.delete(id);
    for (const id of this.samples.keys()) if (!demand.get(id)?.near) this.samples.delete(id);
    const pinned = new Set<number>();
    for (const [id, tile] of this.residents) {
      if (tile.fadeStart + FADE_MS <= this.now) continue;
      pinned.add(id);
      if (tile.key.level === 9) pinned.add(tileId(parentOf(tile.key)));
    }
    for (const id of demand.keys()) {
      const tile = this.get(id);
      if (!tile) continue;
      pinned.add(id);
      this.residents.delete(id);
      this.residents.set(id, tile);
    }
    const queue = [...demand.values()].sort((a, b) => b.priority - a.priority);
    const budget = Math.floor(Math.min(remainingBytes, TILE_BUDGET) / TILE_BYTES);
    const copies: Transfer[] = [], retired: Slot[] = [];
    const victims = this.residents.entries();
    for (const { key, near } of queue) {
      const id = tileId(key);
      if (this.failed.has(id) || this.pending.has(id) || this.batch?.copies.some(copy => tileId(copy.key) === id)) continue;
      if (this.get(id) && (!near || this.cpu(id))) continue;
      if (key.level === 9) {
        const parent = parentOf(key), parentId = tileId(parent);
        if (demand.has(parentId) && !this.get(parentId) && !this.failed.has(parentId)) continue;
      }
      const data = this.decoded.get(id);
      if (!data) {
        if (this.pending.size < WORKER_COUNT && this.decoded.size < WORKER_COUNT * 2) this.request(key);
        continue;
      }
      if (this.batch || copies.length + retired.length >= budget) continue;
      const slot = this.free.pop();
      if (slot) {
        copies.push({ key, slot, data });
        this.decoded.delete(id);
        continue;
      }
      // Retire now, then wait for all earlier draws to complete. Never upload
      // into this layer until a later beginFrame observes the fence.
      for (let item = victims.next(); !item.done; item = victims.next()) {
        const [victim, tile] = item.value;
        if (pinned.has(victim)) continue;
        this.residents.delete(victim);
        this.samples.delete(victim);
        this.changed(tile.key);
        retired.push(tile.slot);
        break;
      }
    }
    if (!copies.length && !retired.length) return;
    if (copies.length) this.store.upload(copies);
    this.batch = { fence: this.store.fence(), copies, retired };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const controller of this.pending.values()) controller.abort();
    this.pending.clear();
    this.batch?.fence.dispose();
    this.batch = undefined;
    this.reader.dispose();
    this.store.dispose();
    this.decoded.clear();
    this.residents.clear();
    this.samples.clear();
    this.failed.clear();
    this.demand.clear();
    this.free.length = this.capacity = 0;
  }
}
