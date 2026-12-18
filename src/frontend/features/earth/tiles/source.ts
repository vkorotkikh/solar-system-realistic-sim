import type { Texture } from 'three';
import { directionToFace, locate, wrapLongitude } from '../sim/cubeFaces';
import type { HeightSource, PatchRead } from '../terrain/heightSource';
import { LEAF, type PatchSelection } from '../terrain/patches';
import { geodetic } from '../terrain/shape';
import { decodeSurface } from '../terrain/surfaceSampling';
import { FADE_MS, TileCache, nodeId, parentOf, tileId, type Demand, type Resident, type Samples, type TileStore } from './cache';
import { tileCoast } from './coast';
import { TILE_SIZE } from './decoder';
import type { TileKey, TileReader } from './reader';

const INTERIOR = 256, BORDER = 4;
const TILE_LEVELS = [0, 3] as const;
const FINE_SPACING_KM = 0.098; // conservative face-centre spacing on WGS84
const tileAt = (value: number) => Math.min(511, Math.max(0, Math.floor((value + 0.5) * 512)));
type Range = { [index: number]: number };

export function demandFor(selection: PatchSelection, camera: ArrayLike<number>, has: (key: TileKey) => boolean) {
  const demand = new Map<number, Demand>();
  const add = (key: TileKey, priority: number, near = false) => {
    const id = tileId(key), previous = demand.get(id);
    if (previous) {
      previous.priority = Math.max(previous.priority, priority);
      previous.near ||= near;
    } else if (has(key)) demand.set(id, { key, priority, near });
  };
  const leaves = selection.leaves;
  for (let i = 0; i < selection.count * LEAF; i += LEAF) {
    const level = leaves[i + 3];
    if (level < 8) continue;
    const face = leaves[i], x = leaves[i + 1], y = leaves[i + 2];
    const distance = Math.hypot(leaves[i + 5] - camera[0], leaves[i + 6] - camera[1], leaves[i + 7] - camera[2]);
    // Angular size of an unavailable sample. The common focal-length factor
    // cancels when comparing leaves in one view. Parent supplies up to 4 children.
    const priority = leaves[i + 8] * 2 ** (level - 9) / Math.max(0.001, distance);
    add({ face, level: 8, x: x >> (level - 8), y: y >> (level - 8) }, priority * 2);
    if (level >= 9) add({ face, level: 9, x: x >> (level - 9), y: y >> (level - 9) }, priority);
  }
  const eye = geodetic(camera);
  if (eye.heightKm > 100) return demand;
  // The navigation guard tests 3x3 nodes, each certified against its own 3x3.
  // A further one-tile ring lets the camera cross an edge without losing that
  // support while workers catch up. At most 49 mip-zero copies (9.8 MiB).
  const { face, s, t } = directionToFace(eye.n);
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const x = tileAt(s) + dx, y = tileAt(t) + dy;
    if (x < 0 || x >= 512 || y < 0 || y >= 512) continue;
    const key: TileKey = { face, level: 9, x, y };
    const priority = 1 / (1 + Math.hypot(dx, dy));
    add(parentOf(key), 2 * priority);
    add(key, priority, true);
  }
  return demand;
}

function setRect(tile: Resident, level: number, x: number, y: number, out: PatchRead) {
  const size = 2 ** (tile.key.level - level);
  out.scaleU = out.scaleV = size * INTERIOR / TILE_SIZE;
  out.offsetU = (BORDER + ((x + 0.5) * size - tile.key.x) * INTERIOR) / TILE_SIZE;
  out.offsetV = (BORDER + ((y + 0.5) * size - tile.key.y) * INTERIOR) / TILE_SIZE;
  out.layer = tile.slot.layer;
  // An L11 patch on L8 has lod -1. Clamping after adding mesh morph keeps
  // it at mip zero all the way back to L10.
  out.level = tile.key.level + 2 - level;
}

function bordersAgree(a: Samples, b: Samples, horizontal: boolean) {
  const step = horizontal ? 1 : TILE_SIZE;
  for (let i = 0; i < TILE_SIZE; i++) for (let j = 0; j < 2 * BORDER; j++) {
    const right = (horizontal ? i * TILE_SIZE : i) + j * step, left = right + INTERIOR * step;
    if (a.heights[left] !== b.heights[right] || a.flags[left] !== b.flags[right]) return false;
  }
  return true;
}

export class FineHeightSource implements HeightSource {
  readonly maxLevel = 11;
  readonly cache: TileCache;
  readonly textures: Texture[];
  readonly flags: (Texture | undefined)[] = [];
  readonly drawFaces: number[];
  readonly coarse: (Texture | undefined)[];
  readonly coarseFlags: (Texture | undefined)[] = [];
  readonly coarseMap;
  readonly decode;
  private readonly ancestor: PatchRead = { texture: 0, layer: 0, level: 0, offsetU: 0, offsetV: 0, scaleU: 0, scaleV: 0, fade: 1 };
  private readonly subtree = new Map<number, [number, number]>();
  private readonly seams = new WeakMap<Samples, WeakSet<Samples>>();
  private now = 0;
  private remainingBytes = 0;
  private disposed = false;
  private error?: Error;
  get surfaceSupportReady() { return !this.disposed && !this.error && this.base.surfaceSupportReady; }

  constructor(private readonly base: HeightSource, reader: Pick<TileReader, 'has' | 'read' | 'dispose'>, store: TileStore) {
    this.cache = new TileCache(reader, store, key => this.refreshBounds(key));
    this.textures = [...base.textures];
    this.coarse = [...base.coarse ?? []];
    this.drawFaces = [...base.drawFaces ?? []];
    this.coarseMap = base.coarseMap;
    this.decode = base.decode;
  }

  /** A draw binds a fine pair, a colour face and one ancestor texture. The
   * per-instance ancestor rectangle/layer selects a patch within that array. */
  private rebuildDraws() {
    const base = this.base.textures.length, pairs = this.cache.pairs;
    this.textures.length = base;
    for (const fine of pairs) {
      const draw = (face: number, coarse: Texture, flags?: Texture) => {
        const i = this.textures.push(fine.heights) - 1;
        this.flags[i] = fine.flags;
        this.coarse[i] = coarse;
        this.coarseFlags[i] = flags;
        this.drawFaces[i] = face;
      };
      this.base.textures.forEach((texture, i) => draw(this.drawFaces[i], texture));
      for (const pair of pairs) for (let f = 0; f < 6; f++) draw(f, pair.heights, pair.flags);
    }
  }

  beginFrame(now: number, remainingBytes: number) {
    if (this.error) throw this.error;
    this.now = now;
    this.remainingBytes = remainingBytes;
    const changed = this.cache.beginFrame(now);
    if (changed) this.rebuildDraws();
    return changed;
  }

  selected(selection: PatchSelection, camera: ArrayLike<number>) {
    if (this.disposed || this.error) return;
    try {
      this.cache.select(demandFor(selection, camera, key => this.cache.has(key)), this.remainingBytes);
      this.remainingBytes = 0;
    } catch (error) {
      // Do not swap draw tables in the middle of a walk. Pack base patches
      // now, then let the session release this source before the next frame.
      this.error = error instanceof Error ? error : new Error(String(error));
    }
  }

  canSplit(face: number, level: number, x: number, y: number) {
    if (level < 9) return true;
    if (level >= 11 || this.error || this.disposed) return false;
    const key: TileKey = { face, level: 9, x: x >> (level - 9), y: y >> (level - 9) };
    return this.cache.has(key) || (level === 9 && this.cache.has(parentOf(key)));
  }

  levels(i: number) {
    return i < this.base.textures.length ? this.base.levels?.(i) ?? [0, 0] as const : TILE_LEVELS;
  }

  coarseLevels(i: number) {
    const base = this.base.textures.length;
    if (i < base) return this.base.coarseLevels?.(i) ?? [0, 0] as const;
    const ancestor = (i - base) % (base + 6 * this.cache.pairs.length);
    return ancestor < base ? this.base.levels?.(ancestor) ?? [0, 0] as const : TILE_LEVELS;
  }

  patch(face: number, level: number, x: number, y: number, out: PatchRead & { ancestor?: PatchRead }) {
    out.ancestor = undefined;
    this.base.patch(face, level, x, y, out);
    if (level < 8 || this.error || this.disposed) return;
    const parent = this.cache.get(nodeId(face, 8, x >> (level - 8), y >> (level - 8)));
    const child = level >= 9 ? this.cache.get(nodeId(face, 9, x >> (level - 9), y >> (level - 9))) : undefined;
    if (out.fade < 1) {
      // The very last 460 m layer can still be arriving when streaming
      // starts. Let that blend finish before either fine endpoint appears.
      const settled = this.now + (1 - out.fade) * FADE_MS;
      if (parent) parent.fadeStart = Math.max(parent.fadeStart, settled);
      if (child) child.fadeStart = Math.max(child.fadeStart, parent ? parent.fadeStart + FADE_MS : settled);
      return;
    }
    const tile = child && this.now >= child.fadeStart ? child : parent;
    if (!tile) return;

    const base = this.base.textures.length;
    let index = out.texture;
    if (tile === child && parent) {
      setRect(parent, level, x, y, this.ancestor);
      index = base + 6 * parent.slot.pair + face;
    } else {
      Object.assign(this.ancestor, out);
    }
    out.ancestor = this.ancestor;
    out.texture = base + tile.slot.pair * (base + this.cache.pairs.length * 6) + index;
    setRect(tile, level, x, y, out);
    out.fade = Math.min(1, Math.max(0, (this.now - tile.fadeStart) / FADE_MS));
  }

  /** Propagate certified ranges to every ancestor on insertion AND eviction.
   * Include borders, both fade endpoints and the sea-level display proxy. */
  private refreshBounds(key: TileKey) {
    let { x, y } = key;
    for (let level: number = key.level; level >= 0; level--, x >>= 1, y >>= 1) {
      const id = nodeId(key.face, level, x, y), tile = this.cache.get(id);
      let low = tile ? tile.lowest / 1000 : Infinity, high = tile ? tile.highest / 1000 : -Infinity;
      if (level < 9) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const child = this.subtree.get(nodeId(key.face, level + 1, 2 * x + dx, 2 * y + dy));
        if (child) { low = Math.min(low, child[0]); high = Math.max(high, child[1]); }
      }
      if (low <= high) this.subtree.set(id, [low, high]);
      else this.subtree.delete(id);
    }
  }

  private includeTiles(face: number, level: number, x: number, y: number, out: Range) {
    const n = Math.min(9, level);
    const range = this.subtree.get(nodeId(face, n, x >> (level - n), y >> (level - n)));
    if (range) { out[0] = Math.min(0, out[0], range[0]); out[1] = Math.max(0, out[1], range[1]); }
    if (level <= 8) return;
    const parent = this.cache.get(nodeId(face, 8, x >> (level - 8), y >> (level - 8)));
    if (parent) {
      out[0] = Math.min(0, out[0], parent.lowest / 1000);
      out[1] = Math.max(0, out[1], parent.highest / 1000);
    }
  }

  bounds(face: number, level: number, x: number, y: number, out: Range) {
    this.base.bounds(face, level, x, y, out);
    this.includeTiles(face, level, x, y, out);
  }

  solidBounds(face: number, level: number, x: number, y: number, out: Range) {
    (this.base.solidBounds ?? this.base.bounds).call(this.base, face, level, x, y, out);
    this.includeTiles(face, level, x, y, out);
  }

  private matches(a: Samples, b: Samples, horizontal: boolean) {
    let known = this.seams.get(a);
    if (known?.has(b)) return true;
    if (!bordersAgree(a, b, horizontal)) return false;
    if (!known) this.seams.set(a, known = new WeakSet());
    known.add(b);
    return true;
  }

  private ready(face: number, x: number, y: number) {
    const id = nodeId(face, 9, x, y), tile = this.cache.get(id);
    return tile && this.now >= tile.fadeStart + FADE_MS ? this.cache.cpu(id) : undefined;
  }

  private certified(face: number, x: number, y: number) {
    // Face boundaries require a reprojected seam proof. Until then they
    // retain the base floor, as do incomplete coverage and mixed resolutions.
    if (!this.surfaceSupportReady || x < 1 || x > 510 || y < 1 || y > 510) return false;
    const grid: Samples[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const tile = this.ready(face, x + i, y + j);
      if (!tile || (i > -1 && !this.matches(grid[grid.length - 1], tile, true))
        || (j > -1 && !this.matches(grid[grid.length - 3], tile, false))) return false;
      grid.push(tile);
    }
    return true;
  }

  spacing(latDeg: number, lonDeg: number) {
    const { face, i, j } = locate(latDeg, lonDeg, 512);
    return this.certified(face, i, j) ? FINE_SPACING_KM : this.base.spacing(latDeg, lonDeg);
  }

  /** A certified mip-zero sample for CPU queries. The pick pass still uses
   * the actual mesh and its current interpolated surface. */
  sample(latDeg: number, lonDeg: number) {
    const lat = latDeg * Math.PI / 180, lon = wrapLongitude(lonDeg) * Math.PI / 180;
    const { face, s, t } = directionToFace([Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)]);
    const x = tileAt(s), y = tileAt(t);
    if (!this.certified(face, x, y)) return;
    const tile = this.ready(face, x, y)!;
    const u = ((s + 0.5) * 512 - x) * INTERIOR + BORDER - 0.5, v = ((t + 0.5) * 512 - y) * INTERIOR + BORDER - 0.5;
    const i = Math.floor(u), j = Math.floor(v);
    let solidKm = 0, proxyKm = 0, wet = 0, ocean = 0, inland = 0, filled = 0, adjusted = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const k = (j + dy) * TILE_SIZE + i + dx;
      const weight = (dx ? u - i : 1 - (u - i)) * (dy ? v - j : 1 - (v - j));
      const sample = decodeSurface(tile.heights[k]), flags = tile.flags[k];
      const [height, water, sea] = tileCoast(sample, flags);
      solidKm += sample[0] * weight; proxyKm += height * weight; wet += water * weight; ocean += sea * weight;
      inland += (flags & 1) * weight; filled += ((flags >> 1) & 1) * weight; adjusted += ((flags >> 2) & 1) * weight;
    }
    return { solidKm, proxyKm, wet, ocean, inland, filled, adjusted };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.cache.dispose();
    this.subtree.clear();
  }
}
