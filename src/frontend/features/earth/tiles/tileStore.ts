import { decodeTile, readExact, type DecodedTile, type TileRecord } from './decoder';

export interface TileKey { face: number; level: 8 | 9; x: number; y: number }
interface Member { bytes: number; sha256: string }
interface BundleFiles { bundle: Member; index: Member }
interface Manifest {
  format: number;
  encoding: { steps: number; rangeMetres: number; offsetMetres: number };
  layout: { tile: number; interior: number; border: number; levels: number[]; bundleLevel: number };
  base: { file: string; sha256: string };
  coverage: Member;
  counts: { bundles: number; tiles: { 8: number; 9: number } };
  bundles: Record<string, BundleFiles>;
}

export interface Bundle extends BundleFiles {
  id: number;
  name: string;
  /** Coverage of each of this level 5 node's 8 × 8 level 8 descendants. */
  nodes: Uint8Array;
}
export interface TileJob { root: string; pack: string; key: TileKey; bundle: Bundle }

export class TerrainPackError extends Error {}
export class TransientError extends Error {}

const COVERAGE_BYTES = 6 * 256 * 256 * 2;
// This hash names the original manifest whose 104 records staging matches to the migrated base.
const ORIGINAL_BASE = '0d5f2ac640696d4f3d4231e4c1c70f2e11af478a38d6906b5cbb1f62ea25a40b';
const SHA256 = /^[a-f0-9]{64}$/;
const COLUMNS = ['level', 'x', 'y', 'offset', 'heightsLength', 'flagsLength', 'lowest', 'highest', 'filled', 'adjusted'];

async function response(url: string, pack: string, init: RequestInit) {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: 'no-store', redirect: 'error', mode: 'same-origin' });
  } catch {
    init.signal?.throwIfAborted();
    throw new TransientError('Terrain request interrupted');
  }
  if (init.method === 'HEAD' && res.status === 204) throw new Error('Fine terrain not installed');
  if (res.ok && res.headers.get('X-Terrain-Pack') === pack) {
    const mime = url.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    if (res.headers.get('Content-Type')?.split(';')[0] === mime && !res.headers.has('Content-Encoding')) return res;
    void res.body?.cancel().catch(() => {});
    throw new Error('Invalid terrain response type or encoding');
  }
  void res.body?.cancel().catch(() => {});
  if ([408, 429, 500, 502, 503, 504].includes(res.status)) throw new TransientError(`Terrain HTTP ${res.status}`);
  if (res.ok || res.status === 409 || res.status === 404) throw new TerrainPackError('Terrain pack changed or missing');
  throw new Error(`Terrain HTTP ${res.status}`);
}

async function fetchBytes(url: string, pack: string, signal: AbortSignal, size: number, row?: TileRecord) {
  const length = row ? row.heightsLength + row.flagsLength : size;
  const range = row && `${row.offset}-${row.offset + length - 1}`;
  const res = await response(url, pack, { signal, headers: range ? { Range: `bytes=${range}` } : {} });
  if (!res.body || res.status !== (range ? 206 : 200) || res.headers.get('Content-Length') !== String(length)
    || (range && res.headers.get('Content-Range') !== `bytes ${range}/${size}`)) {
    void res.body?.cancel().catch(() => {});
    throw new Error('Invalid terrain response size or byte range');
  }
  try {
    return await readExact(res.body, length);
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof TypeError) throw new TransientError('Terrain connection lost');
    throw error;
  }
}

function validFile(file: Member, cap: number) {
  return Number.isSafeInteger(file.bytes) && file.bytes > 0 && file.bytes <= cap && SHA256.test(file.sha256);
}

async function verified(url: string, pack: string, signal: AbortSignal, member: Member) {
  const bytes = await fetchBytes(url, pack, signal, member.bytes);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const actual = Array.from(hash, x => x.toString(16).padStart(2, '0')).join('');
  if (actual !== member.sha256) throw new TerrainPackError('Terrain file failed integrity check');
  return bytes;
}

function parseManifest(bytes: Uint8Array): Manifest {
  const m: Manifest = JSON.parse(new TextDecoder().decode(bytes));
  const { layout: l, encoding: e } = m;
  if (m.format !== 1 || l.tile !== 264 || l.interior !== 256 || l.border !== 4 || l.bundleLevel !== 5
    || !Array.isArray(l.levels) || l.levels.length !== 2 || l.levels[0] !== 8 || l.levels[1] !== 9
    || e.offsetMetres !== -11000 || e.rangeMetres !== 20000 || e.steps !== 32767
    || m.base.file !== 'base/terrain-base.json' || m.base.sha256 !== ORIGINAL_BASE
    || m.coverage.bytes !== COVERAGE_BYTES || !validFile(m.coverage, COVERAGE_BYTES)) {
    throw new Error('Unsupported terrain tile format or base');
  }
  return m;
}

export function bundleName({ face, level, x, y }: TileKey) {
  return `L5-${face}-${x >> (level - 5)}-${y >> (level - 5)}`;
}

// Avoid building path strings during per-frame quadtree selection.
export function bundleId({ face, level, x, y }: TileKey) {
  const shift = level - 5;
  return (face << 10) | ((y >> shift) << 5) | (x >> shift);
}

function validKey({ face, level, x, y }: TileKey) {
  return Number.isInteger(face) && face >= 0 && face < 6 && (level === 8 || level === 9)
    && Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < 2 ** level && y < 2 ** level;
}

function node({ level, x, y }: TileKey) {
  return (((y >> (level - 8)) & 7) << 3) | ((x >> (level - 8)) & 7);
}

export function covers(bundle: Bundle | undefined, key: TileKey): boolean {
  return !!bundle && validKey(key) && bundleId(key) === bundle.id && bundle.nodes[node(key)] === 9;
}

/** The only startup requests are the optional pack probe, manifest and coverage. Generate
 * canonical bundle names from coverage rather than accepting URLs or paths from JSON. */
export async function loadInventory(root: string, pack: string, signal: AbortSignal) {
  const url = root + 'tiles.json';
  if (!SHA256.test(pack)) throw new TerrainPackError('Missing terrain pack identity');
  const head = await response(url, pack, { signal, method: 'HEAD', headers: { 'X-Terrain-Probe': '1' } });
  const length = Number(head.headers.get('Content-Length'));
  if (head.status !== 200 || !Number.isSafeInteger(length) || length < 1 || length > 2 * 1024 ** 2) {
    throw new Error('Invalid terrain tile manifest length');
  }
  const m = parseManifest(await fetchBytes(url, pack, signal, length));
  const coverage = await verified(root + 'coverage.bin', pack, signal, m.coverage);
  const bundles = new Map<number, Bundle>();
  let count = 0;
  for (let i = 0; i < coverage.length; i += 2) {
    if (coverage[i] === 0 && coverage[i + 1] === 0) continue;
    if (coverage[i] !== 9) throw new Error('Invalid terrain coverage level');
    const key = { face: i >> 17, level: 8 as const, x: (i >> 1) & 255, y: (i >> 9) & 255 };
    const id = bundleId(key);
    let bundle = bundles.get(id);
    if (!bundle) {
      const name = bundleName(key);
      const files = m.bundles[name];
      if (!files || !validFile(files.index, 512 * 1024) || !validFile(files.bundle, 128 * 1024 ** 2)) {
        throw new Error('Invalid terrain bundle descriptor');
      }
      bundle = { id, name, index: files.index, bundle: files.bundle, nodes: new Uint8Array(64) };
      bundles.set(id, bundle);
    }
    bundle.nodes[node(key)] = 9;
    count++;
  }
  if (!count || bundles.size !== m.counts.bundles || bundles.size !== Object.keys(m.bundles).length
    || count !== m.counts.tiles[8] || count * 4 !== m.counts.tiles[9]) {
    throw new Error('Terrain coverage disagrees with manifest');
  }
  return bundles;
}

function tileId({ level, x, y }: TileKey) {
  return (level << 18) | (y << 9) | x;
}

export function parseIndex(bundle: Bundle, bytes: Uint8Array) {
  const data = JSON.parse(new TextDecoder().decode(bytes));
  const expected = bundle.nodes.reduce((n, value) => n + (value === 9 ? 5 : 0), 0);
  if (data.format !== 1 || data.bundle !== bundle.name + '.bundle' || data.bytes !== bundle.bundle.bytes
    || JSON.stringify(data.columns) !== JSON.stringify(COLUMNS)
    || !Array.isArray(data.tiles) || data.tiles.length !== expected) throw new Error('Invalid terrain index');
  const face = Number(bundle.name.split('-')[1]);
  const index = new Map<number, TileRecord>();
  let next = 0;
  for (const row of data.tiles) {
    if (!Array.isArray(row) || row.length !== COLUMNS.length) throw new Error('Invalid terrain index row');
    const [level, x, y, offset, heightsLength, flagsLength, lowest, highest, filled, adjusted] = row;
    const key = { face, level, x, y };
    if (!covers(bundle, key) || index.has(tileId(key)) || offset !== next
      || !Number.isInteger(heightsLength) || heightsLength <= 0 || heightsLength > 256 * 1024
      || !Number.isInteger(flagsLength) || flagsLength <= 0 || flagsLength > 128 * 1024
      || !Number.isInteger(lowest) || !Number.isInteger(highest) || lowest < -11001 || highest > 9001 || lowest >= highest
      || !Number.isFinite(filled) || filled < 0 || filled > 1
      || !Number.isInteger(adjusted) || adjusted < 0 || adjusted > 256 ** 2) {
      throw new Error('Invalid terrain index entry');
    }
    next += heightsLength + flagsLength;
    index.set(tileId(key), { level, offset, heightsLength, flagsLength, lowest, highest, filled, adjusted });
  }
  // Unique rows covering only declared nodes, exactly one parent + four children per node.
  if (next !== data.bytes) throw new Error('Terrain index does not span bundle');
  return index;
}

export const WORKER_COUNT = 4;

/** Each dedicated worker serves one installation. Across all workers keep at most 64 indexes. */
export class WorkerTileStore {
  private readonly indexes = new Map<string, Map<number, TileRecord>>();

  async read({ root, pack, bundle, key }: TileJob, signal: AbortSignal): Promise<DecodedTile> {
    if (!covers(bundle, key)) throw new Error('No terrain tile coverage');
    const url = root + bundle.name;
    let index = this.indexes.get(bundle.name);
    if (index) this.indexes.delete(bundle.name);
    else {
      const bytes = await verified(url + '.index.json', pack, signal, bundle.index);
      signal.throwIfAborted();
      index = parseIndex(bundle, bytes);
    }
    this.indexes.set(bundle.name, index);
    if (this.indexes.size > 64 / WORKER_COUNT) this.indexes.delete(this.indexes.keys().next().value!);
    const row = index.get(tileId(key))!;
    const bytes = await fetchBytes(url + '.bundle', pack, signal, bundle.bundle.bytes, row);
    signal.throwIfAborted();
    return decodeTile(bytes, row, signal);
  }
}
