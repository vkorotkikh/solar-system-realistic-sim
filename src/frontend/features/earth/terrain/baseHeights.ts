// Progressive format-2 GEBCO heights. An endpoint becomes visible only after its whole upload batch is verified.
import type { Texture, WebGLRenderer } from 'three';
import layout from '../shared/cube-faces.json' with { type: 'json' };
import { HEIGHT_DECODE, type HeightSource, type PatchRead } from './heightSource';
import { directionToFace } from '../sim/cubeFaces';
import { HeightArray, TextureRefused, UploadFence, withUnpack, arrayBytes, type ArraySpec } from './heightTextures';
import { SURFACE_SAMPLING } from './surfaceSampling';
import { coverageReader, readSurfaceBounds, TerrainBoundsUnavailable, verifySurfaceSupport, type SurfaceBoundsDescriptor } from './surfaceBounds';

export const MAX_RANGE = 8 * 1024 * 1024;
export const LAYERS_PER_FACE = 4;
export const PER_ARRAY = 7;
export const USABLE_SIZE = 2048;
export const FADE_MS = 300;
export const BUDGET_BYTES = 64 * 1024 * 1024;
const QUEUE_LIMIT = 4 * MAX_RANGE; // includes in-flight responses
const MAX_LEVEL = 9;

export type TerrainState = 'loading' | 'usable' | 'faces' | 'sharp';

export interface BaseLayout {
  interior: number; border: number; layer: number; face: number; quality: number; boundsLevels: number;
  faceLevels: number; qualityLevels: number;
}

export interface BaseManifest { layout: BaseLayout; bytes: Map<string, number>; surfaceBounds: SurfaceBoundsDescriptor; identityPayload: string; reviewedIceSurface: boolean }

/** Check declared provenance separately from output identity. The offline verifier also
 * hashes the raw inputs and the complete payloads that the browser streams by range. */
export function declaresReviewedIceSurface(json: unknown) {
  const m = json as { product?: string; citation?: string; inputs?: Record<string, { sha256?: string; bytes?: number }> };
  const surface = m?.inputs?.surface, tid = m?.inputs?.tid;
  return m?.product === 'GEBCO_2026 Grid, ice surface elevation, 15 arc-second'
    && typeof m.citation === 'string' && m.citation.endsWith('doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa')
    && surface?.sha256 === 'c775a342fd003214db96a977d28f3ec1c2e07cb5d2db10b37c53dfa745c1c7d4' && surface.bytes === 4641674238
    && tid?.sha256 === '20d195cb55ca62f03e059dda7b0fa9522f8f8d550c7bc59fa7e0bdfc451f9501' && tid.bytes === 221788664;
}

/** The manifest the build writes (scripts/build_terrain_base.py), checked before anything is fetched. */
export function readManifest(json: unknown): BaseManifest {
  const m = json as { format?: number; encoding?: Record<string, number>; layout?: Record<string, number>; outputs?: { name: string; bytes: number; sha256: string }[]; surfaceBounds?: unknown };
  if (m?.format !== 2) throw new TerrainBoundsUnavailable(`terrain-base.json has format ${m?.format}; this page requires format 2`);
  const e = m.encoding ?? {};
  if (e.offsetMetres !== -11000 || e.rangeMetres !== 20000 || e.steps !== 32767) throw new Error('terrain-base.json has a height encoding this page does not read');
  const l = m.layout ?? {};
  const base: BaseLayout = {
    interior: l.interior, border: l.border, layer: l.layer, face: l.face, quality: l.quality, boundsLevels: l.boundsLevels,
    faceLevels: Math.log2(l.face) + 1, qualityLevels: Math.log2(l.quality) + 1,
  };
  if (!(base.layer === base.interior + 2 * base.border && base.face === 2 * base.interior + 2 * base.border && base.quality === base.face / 2
    && Number.isInteger(base.faceLevels) && base.boundsLevels === MAX_LEVEL + 1
    && base.border === 4 && base.face <= 16384 && base.interior > 0)) {
    throw new Error('terrain-base.json describes a layout this page does not read');
  }
  const bytes = new Map((m.outputs ?? []).map((o) => [o.name, o.bytes] as const));
  for (const name of fileNames()) if (!bytes.has(name)) throw new Error(`terrain-base.json does not list ${name}`);
  const records = new Map((m.outputs ?? []).map((o) => [o.name, o] as const));
  if (records.size !== m.outputs?.length) throw new TerrainBoundsUnavailable('duplicate output names');
  const sum = (size: number, levels: number) => Array.from({ length: levels }, (_, k) => (size >> k) ** 2).reduce((a, b) => a + b, 0);
  for (const name of fileNames()) {
    const expected = name === 'bounds.i16' ? 4 * 6 * (4 ** base.boundsLevels - 1) / 3
      : name === 'quality.u8' ? 6 * sum(base.quality, base.qualityLevels)
        : name.startsWith('faces/') ? 2 * sum(base.face, base.faceLevels) : 2 * base.layer ** 2;
    if (records.get(name)?.bytes !== expected || !/^[0-9a-f]{64}$/.test(records.get(name)?.sha256 ?? '')) throw new TerrainBoundsUnavailable(`invalid source record ${name}`);
  }
  const identityPayload = JSON.stringify([SURFACE_SAMPLING,
    [base.interior, base.border, base.layer, base.face, base.quality, base.boundsLevels],
    fileNames().filter((n) => n !== 'bounds.i16').sort().map((n) => [n, records.get(n)!.bytes, records.get(n)!.sha256])]);
  return { layout: base, bytes, identityPayload, reviewedIceSurface: declaresReviewedIceSurface(json),
    surfaceBounds: readSurfaceBounds(m.surfaceBounds, base.boundsLevels, records) };
}

export function fileNames() {
  const names = ['bounds.i16', 'quality.u8'];
  for (let f = 0; f < 6; f++) names.push(`faces/f${f}.u16`);
  for (let g = 0; g < 6 * 16; g++) names.push(layerName(g));
  return names;
}
export const layerName = (g: number) => `460/f${Math.floor(g / 16)}-${(g >> 2) & 3}-${g & 3}.u16`;

export interface Piece { level: number; layer: number; row: number; rows: number; start: number; bytes: number }

/** A file of square levels, coarsest first, each holding `layers` layers, cut into reads of whole rows of at most MAX_RANGE. */
export function plan(size: number, levels: number, layers: number, bytesPerSample: number, maxRange = MAX_RANGE): Piece[] {
  const pieces: Piece[] = [];
  if (!(maxRange >= size * bytesPerSample && maxRange <= MAX_RANGE)) throw new Error('A terrain range must hold a whole row and fit within 8 MiB');
  let start = 0;
  for (let level = levels - 1; level >= 0; level--) {
    const width = Math.max(1, size >> level), rowBytes = width * bytesPerSample, per = Math.max(1, Math.floor(maxRange / rowBytes));
    for (let layer = 0; layer < layers; layer++) {
      for (let row = 0; row < width; row += per) {
        const rows = Math.min(per, width - row);
        pieces.push({ level, layer, row, rows, start, bytes: rows * rowBytes });
        start += rows * rowBytes;
      }
    }
  }
  return pieces;
}

/** The node's lowest and highest height in km from bounds.i16 (levels 0 up, faces, y, x; metres). */
export function boundsReader(data: Int16Array, levels: number) {
  const offsets: number[] = [];
  for (let level = 0, at = 0; level < levels; at += 6 * 4 ** level * 2, level++) offsets.push(at);
  return (face: number, level: number, x: number, y: number, out: { [index: number]: number }) => {
    const deepest = Math.min(level, levels - 1), shift = level - deepest, n = 2 ** deepest;
    const k = offsets[deepest] + ((face * n + (y >> shift)) * n + (x >> shift)) * 2;
    out[0] = data[k] / 1000;
    out[1] = data[k + 1] / 1000;
  };
}

const FACES = layout.faces;
function centre(face: number, s: number, t: number): [number, number, number] {
  const f = FACES[face], p = [0, 1, 2].map((c) => f.origin[c] + s * f.u[c] + t * f.v[c]), l = Math.hypot(p[0], p[1], p[2]);
  return [p[0] / l, p[1] / l, p[2] / l];
}
const LAYER_CENTRES = Array.from({ length: 96 }, (_, g) => centre(Math.floor(g / 16), -0.5 + ((g & 3) + 0.5) / 4, -0.5 + (((g >> 2) & 3) + 0.5) / 4));

/** Layers (face * 16 + row * 4 + col) by the angle between their centre and a direction, nearest first. */
export function layerOrder(direction: ArrayLike<number>, layers: Iterable<number> = LAYER_CENTRES.keys()) {
  const l = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const along = (g: number) => (LAYER_CENTRES[g][0] * direction[0] + LAYER_CENTRES[g][1] * direction[1] + LAYER_CENTRES[g][2] * direction[2]) / l;
  return [...layers].sort((a, b) => along(b) - along(a));
}

/** Patch reading its whole face (mesh levels 0 to 8, and level 9 until its layer arrives). */
export function facePatch(face: number, level: number, x: number, y: number, base: BaseLayout, out: PatchRead) {
  const size = 2 ** -level, s = (x + 0.5) * size - 0.5, t = (y + 0.5) * size - 0.5, inner = base.face - 2 * base.border;
  out.texture = face; out.layer = 0;
  out.scaleU = out.scaleV = (size * inner) / base.face;
  out.offsetU = ((s + 0.5) * inner + base.border) / base.face;
  out.offsetV = ((t + 0.5) * inner + base.border) / base.face;
  out.level = Math.max(0, Math.log2((size / 64) * inner));
  out.fade = 1;
}

/** Patch reading its 460 m layer through draw `entry` (array and face). */
export function layerPatch(face: number, level: number, x: number, y: number, base: BaseLayout, entry: number, fade: number, out: PatchRead) {
  const size = 2 ** -level, s = (x + 0.5) * size - 0.5, t = (y + 0.5) * size - 0.5, step = 1 / (LAYERS_PER_FACE * base.interior);
  const col = Math.min(3, Math.floor((s + 0.5) * 4)), row = Math.min(3, Math.floor((t + 0.5) * 4));
  const g = face * 16 + row * 4 + col;
  out.texture = entry; out.layer = g % PER_ARRAY;
  out.scaleU = out.scaleV = size / step / base.layer;
  out.offsetU = ((s - (-0.5 + col / 4)) / step + base.border) / base.layer;
  out.offsetV = ((t - (-0.5 + row / 4)) / step + base.border) / base.layer;
  out.level = Math.max(0, Math.log2(size / 64 / step));
  out.fade = fade;
}

/** The layer holding a level-9 node. */
export function layerOf(face: number, level: number, x: number, y: number) {
  const size = 2 ** -level;
  return face * 16 + Math.min(3, Math.floor((y + 0.5) * size * 4)) * 4 + Math.min(3, Math.floor((x + 0.5) * size * 4));
}

type Reply = Pick<Response, 'ok' | 'status' | 'headers' | 'arrayBuffer' | 'json'> & { discard?: () => void };
export interface Fetcher {
  (url: string, init: RequestInit): Promise<Reply>;
  verifySupport?(buffers: ArrayBuffer[], identity: string, descriptor: SurfaceBoundsDescriptor, levels: number): Promise<ArrayBuffer[]>;
}

export class TerrainMissing extends Error {}
export class TerrainPackChanged extends Error {}
export class TerrainHTTPError extends Error {
  constructor(readonly status: number) { super(`HTTP ${status}`); }
}

interface WorkerResult { id: number; error?: string; status: number; headers: [string, string][]; body: ArrayBuffer; buffers: ArrayBuffer[] }

/** Transfer response bodies back to the worker exactly once. Cancel both the request and our wait. */
export function workerFetcher(worker: Worker, lifetime?: AbortSignal, pack?: string, onPackChanged?: (error: TerrainPackChanged) => void): Fetcher {
  const calls = new Map<number, (message: WorkerResult | Error) => void>();
  let next = 0, closed: Error | undefined;
  const cancel = () => stop(new Error('Terrain downloads stopped'));
  function stop(error: Error) {
    if (closed) return;
    closed = error;
    lifetime?.removeEventListener('abort', cancel);
    worker.terminate();
    for (const finish of calls.values()) finish(error);
  }
  if (lifetime?.aborted) cancel();
  else lifetime?.addEventListener('abort', cancel, { once: true });
  worker.onerror = () => stop(new Error('Terrain download worker failed'));
  worker.onmessageerror = () => stop(new Error('Terrain response could not be decoded'));
  worker.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
    const finish = calls.get(data.id);
    if (finish) finish(data.error !== undefined ? new Error(data.error) : data);
    else if (data.body && !closed) worker.postMessage({}, [data.body]);
  };
  const call = (message: object, transfer: ArrayBuffer[], signal?: AbortSignal | null) => new Promise<WorkerResult>((resolve, reject) => {
    if (closed || signal?.aborted) { reject(closed ?? signal?.reason); return; }
    const id = next++;
    const abort = () => {
      worker.postMessage({ id, cancel: true });
      finish(new Error('Terrain request cancelled'));
    };
    // Guard against a stopped worker in addition to the two bounded network attempts.
    const timer = setTimeout(() => stop(new Error('Terrain worker timed out')), 32_000);
    function finish(data: WorkerResult | Error) {
      clearTimeout(timer);
      calls.delete(id);
      signal?.removeEventListener('abort', abort);
      if (data instanceof Error) reject(data);
      else resolve(data);
    }
    calls.set(id, finish);
    signal?.addEventListener('abort', abort, { once: true });
    try { worker.postMessage({ id, ...message }, transfer); }
    catch (error) { finish(new Error(String(error))); }
  });
  const read: Fetcher = async (url, { signal, ...init }) => {
    const { status, headers: pairs, body } = await call({ url, init }, [], signal);
    const headers = new Headers(pairs), ok = status >= 200 && status < 300;
    const actual = headers.get('x-terrain-pack');
    if (ok && actual && !pack) pack = actual;
    if (status === 409 || ((actual || ok) && pack && pack !== actual)) {
      const error = new TerrainPackChanged('Terrain pack changed during loading. Reload the terrain.');
      stop(error);
      onPackChanged?.(error);
      throw error;
    }
    let spent = false;
    return { ok, status, headers, arrayBuffer: async () => body,
      discard: () => { if (!spent && !closed) worker.postMessage({}, [body]); spent = true; },
      json: async () => JSON.parse(new TextDecoder().decode(body)) };
  };
  read.verifySupport = async (buffers, identity, descriptor, levels) =>
    (await call({ support: { buffers, identity, descriptor, levels } }, buffers)).buffers;
  return read;
}

interface Span { start: number; bytes: number }
type Body = { bytes: ArrayBuffer; pack: string; discard?: () => void };

/** Validate status, type, pack identity and both the declared and actual body lengths. */
export async function terrainRead(fetcher: Fetcher, url: string, pack?: string, total?: number, span?: Span, signal?: AbortSignal): Promise<Body> {
  const end = span ? span.start + span.bytes - 1 : 0;
  const headers = span ? { Range: `bytes=${span.start}-${end}` } : undefined;
  const reply = await fetcher(url, { cache: 'no-store', headers, signal });
  try {
    if (reply.status === 409) throw new TerrainPackChanged('Terrain pack was invalidated');
    if (!reply.ok) throw new TerrainHTTPError(reply.status);
    const id = reply.headers.get('x-terrain-pack') ?? '';
    if (!/^[a-f0-9]{64}$/.test(id) || (pack && id !== pack)) throw new TerrainPackChanged('Terrain pack identity missing or changed');
    const type = total === undefined ? 'application/json' : 'application/octet-stream';
    if (reply.headers.get('content-type')?.split(';')[0].trim() !== type) throw new Error('Unexpected terrain content type');
    if (reply.status !== (span ? 206 : 200)
      || (span && reply.headers.get('content-range') !== `bytes ${span.start}-${end}/${total}`)) throw new Error('Incorrect terrain byte range');
    const length = Number(reply.headers.get('content-length'));
    if (!(length > 0 && length <= MAX_RANGE) || (total !== undefined && length !== (span?.bytes ?? total))) throw new Error('Incorrect terrain length');
    const bytes = await reply.arrayBuffer();
    if (length !== bytes.byteLength) throw new Error('Truncated terrain data');
    return { bytes, pack: id, discard: reply.discard };
  } catch (error) { reply.discard?.(); throw error; }
}

export async function terrainManifest<T>(fetcher: Fetcher, url: string, parse: (raw: unknown) => T) {
  const reply = await terrainRead(fetcher, url);
  try { return { manifest: parse(JSON.parse(new TextDecoder().decode(reply.bytes))), pack: reply.pack }; }
  finally { reply.discard?.(); }
}

interface Job {
  rows: number;
  rowBytes: number;
  upload: (row: number, rows: number) => void;
  publish?: () => void;
  release?: () => void;
}

/** Base and colour run sequentially. Two producers reserve bytes before reading, so even replies
 * still in flight fit alongside the queued jobs. A row here can also be one BC1 block row. */
export class UploadQueue {
  private readonly jobs: Job[] = [];
  private readonly complete: (() => void)[] = [];
  private readonly waiting: (() => void)[] = [];
  private readonly fence: UploadFence;
  private readonly reads = new AbortController();
  private used = 0;
  private row = 0;
  private drained?: () => void;
  get closed() { return this.reads.signal.aborted; }

  constructor(private readonly gl: WebGL2RenderingContext, private readonly fetcher: Fetcher,
    private readonly pack: string, private readonly maxRange: number, timeoutMs?: number) {
    this.fence = new UploadFence(gl, timeoutMs);
  }

  async file<T extends Span>(url: string, total: number, pieces: T[], job: (piece: T, data: Uint8Array) => Job) {
    const whole = total <= this.maxRange;
    for (const piece of pieces) {
      const size = whole ? total : piece.bytes;
      while (!this.closed && this.used + size > QUEUE_LIMIT) await new Promise<void>((resolve) => this.waiting.push(resolve));
      if (this.closed) return;
      this.used += size;
      let body: Body | undefined;
      const release = () => {
        body?.discard?.();
        this.used -= size;
        this.waiting.splice(0).forEach((wake) => wake());
      };
      try {
        body = await terrainRead(this.fetcher, url, this.pack, total, whole ? undefined : piece, this.reads.signal);
        if (this.closed) { release(); return; }
        if (whole) {
          const jobs = pieces.map((p) => job(p, new Uint8Array(body!.bytes, p.start, p.bytes)));
          jobs[jobs.length - 1].release = release;
          this.jobs.push(...jobs);
          return;
        }
        this.jobs.push({ ...job(piece, new Uint8Array(body.bytes)), release });
      } catch (error) { release(); throw error; }
    }
  }

  update(budget: number) {
    if (this.closed || !this.fence.poll()) return 0;
    for (const publish of this.complete.splice(0)) if (!this.closed) publish();
    if (!this.jobs.length) { this.drained?.(); this.drained = undefined; return 0; }
    if (!(budget >= this.jobs[0].rowBytes)) return 0;
    let bytes = 0;
    withUnpack(this.gl, () => {
      while (this.jobs.length) {
        const job = this.jobs[0];
        const rows = Math.min(job.rows - this.row, Math.floor((budget - bytes) / job.rowBytes));
        if (rows < 1) break;
        job.upload(this.row, rows);
        bytes += rows * job.rowBytes;
        this.row += rows;
        if (this.row === job.rows) {
          this.row = 0;
          this.jobs.shift();
          job.release?.();
          if (job.publish) this.complete.push(job.publish);
        }
      }
    });
    this.fence.submit();
    return bytes;
  }

  async idle() {
    if (!this.closed && (this.jobs.length || this.fence.pending)) await new Promise<void>((resolve) => { this.drained = resolve; });
  }

  dispose() {
    if (this.closed) return;
    this.reads.abort();
    this.fence.dispose();
    this.complete.length = 0;
    this.jobs.splice(0).forEach((job) => job.release?.());
    this.waiting.splice(0).forEach((wake) => wake());
    this.drained?.();
    this.drained = undefined;
  }
}

export class BaseHeights implements HeightSource {
  readonly maxLevel = MAX_LEVEL;
  readonly surfaceIdentity: string;
  private supportReady = false;
  get surfaceSupportReady() { return this.supportReady; }
  readonly decode = HEIGHT_DECODE;
  readonly textures: Texture[] = [];
  readonly drawFaces: number[] = [];
  readonly coarse: (Texture | undefined)[] = [];
  readonly coarseMap: [number, number, number, number];
  readonly bounds: HeightSource['bounds'];
  readonly solidBounds: HeightSource['bounds'];
  readonly noPackedSeaSupport: NonNullable<HeightSource['noPackedSeaSupport']>;
  state: TerrainState = 'loading';
  /** Files that could not be loaded, by name and reason; their regions stay on the whole face. */
  readonly problems: string[] = [];
  /** Set when the card refused part of the base: the whole faces are kept if they fit. */
  refused?: string;
  onChange: () => void = () => {};
  /** When each layer arrived (performance.now() at its last upload); undefined until then. */
  private readonly arrival: (number | undefined)[] = Array.from({ length: 96 }, () => undefined); // no holes: every() must see each
  private readonly entry = new Map<string, number>(); // `${array}:${face}` -> draw entry
  private readonly faces: HeightArray[] = [];
  private readonly arrays: HeightArray[] = [];
  private quality?: HeightArray;
  private readonly queue: UploadQueue;
  private readonly allocate: (spec: ArraySpec) => HeightArray;
  private now = 0;
  private direction: ArrayLike<number> = [0, 0, 1];
  private disposed = false;
  finished = false;
  get finestLevels() { return this.faces.map((face) => face.finest); }
  get loadedLayers() { return this.arrival.filter((time) => time !== undefined).length; }
  get qualityReady() { return !this.disposed && this.quality?.finest === 0; }

  private constructor(renderer: WebGLRenderer, private readonly url: string, readonly manifest: BaseManifest,
    boundsData: { solid: Int16Array; proxy: Int16Array; clear: Uint8Array }, fetcher: Fetcher, pack: string,
    readonly budget: number, private readonly maxRange: number, limitBytes: number) {
    this.queue = new UploadQueue(renderer.getContext() as WebGL2RenderingContext, fetcher, pack, maxRange);
    const descriptor = manifest.surfaceBounds;
    this.surfaceIdentity = [descriptor.contract, descriptor.sourceIdentity, descriptor.solid.sha256, descriptor.proxy.sha256, descriptor.noPackedSeaSupport.sha256].join(':');
    const base = manifest.layout, inner = base.face - 2 * base.border;
    let made = 0;
    this.allocate = (spec: ArraySpec) => {
      if (made + arrayBytes(spec) > limitBytes) throw new TextureRefused(`over the texture limit of ${(limitBytes / 2 ** 30).toFixed(3)} GiB`);
      const array = new HeightArray(renderer, spec);
      made += array.bytes;
      return array;
    };
    this.coarseMap = [inner / base.face, inner / base.face, base.border / base.face, base.border / base.face];
    const proxy = boundsReader(boundsData.proxy, base.boundsLevels), solid = boundsReader(boundsData.solid, base.boundsLevels);
    const guarded = (read: HeightSource['bounds']): HeightSource['bounds'] => (f, l, x, y, out) => {
      // Before every face is usable, any initialized word or higher coarse mip may be drawn.
      // State transitions happen during update(), before that frame's selection and draw bindings.
      if (!this.supportReady) { out[0] = -11.001; out[1] = 9.001; }
      else read(f, l, x, y, out);
    };
    this.bounds = guarded(proxy);
    this.solidBounds = guarded(solid);
    const coverage = coverageReader(boundsData.clear, base.boundsLevels);
    this.noPackedSeaSupport = (f, l, x, y) => this.supportReady && coverage(f, l, x, y);
    try {
      for (let f = 0; f < 6; f++) {
        const array = this.allocate({ size: base.face, layers: 1, levels: base.faceLevels, bytesPerSample: 2 });
        this.faces.push(array);
        this.textures.push(array.texture);
        this.drawFaces.push(f);
        this.coarse.push(undefined);
      }
    } catch (error) { this.dispose(); throw error; }
  }

  /** Spread the large fine allocations across frames. The draw table must be final before the
   * first usable face set is attached to the tree. A refusal keeps just the six whole faces. */
  private allocateNextArray() {
    const a = this.arrays.length, first = a * PER_ARRAY;
    if (this.refused || first >= 96) return false;
    try {
      const layers = Math.min(PER_ARRAY, 96 - first);
      const array = this.allocate({ size: this.manifest.layout.layer, layers, levels: 1, bytesPerSample: 2 });
      this.arrays.push(array);
      for (let f = Math.floor(first / 16); f <= Math.floor((first + layers - 1) / 16); f++) {
        this.entry.set(`${a}:${f}`, this.textures.length);
        this.textures.push(array.texture);
        this.drawFaces.push(f);
        this.coarse.push(this.faces[f].texture);
      }
    } catch (error) {
      this.arrays.splice(0).forEach((array) => array.dispose());
      this.textures.length = this.drawFaces.length = this.coarse.length = 6;
      this.entry.clear();
      this.refused = `Fine heights unavailable (${message(error)})`;
      this.onChange();
    }
    return true;
  }

  static async open(renderer: WebGLRenderer, {
    url = '/terrain/base/', fetcher = (u, i) => fetch(u, i), budget = BUDGET_BYTES, maxRange = MAX_RANGE,
    limitBytes = Infinity, afterFaces, cancelled = () => false,
  }: { url?: string; fetcher?: Fetcher; budget?: number; maxRange?: number; limitBytes?: number;
    afterFaces?: () => Promise<void>; cancelled?: () => boolean } = {}) {
    const check = () => { if (cancelled()) throw new Error('Terrain opening cancelled'); };
    check();
    const { manifest, pack } = await terrainManifest(fetcher, url + 'terrain-base.json', readManifest).catch((error) => {
      if (error instanceof TerrainHTTPError && error.status === 404) throw new TerrainMissing('Close-up terrain is not installed');
      throw error;
    });
    check();
    const { surfaceBounds: descriptor, layout, identityPayload } = manifest;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl.getExtension('EXT_texture_norm16') || gl.getParameter(gl.MAX_TEXTURE_SIZE) < layout.face
      || gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < PER_ARRAY) throw new TextureRefused('This device cannot store the elevation grid');
    if (!(maxRange >= 2 * layout.face && maxRange <= MAX_RANGE && budget >= 2 * layout.face)) {
      throw new Error('The terrain budget must fit one row and each read must fit within 8 MiB');
    }
    const received: Body[] = [];
    try {
      // Retain the three verified support buffers on the CPU until the source is detached.
      for (const file of [descriptor.solid, descriptor.proxy, descriptor.noPackedSeaSupport]) {
        check();
        received.push(await terrainRead(fetcher, url + file.file, pack, file.bytes));
      }
      check();
      let buffers = received.map((body) => body.bytes);
      if (fetcher.verifySupport) buffers = await fetcher.verifySupport(buffers, identityPayload, descriptor, layout.boundsLevels);
      else await verifySurfaceSupport(buffers, identityPayload, descriptor, layout.boundsLevels);
      check();
      const bounds = { solid: new Int16Array(buffers[0]), proxy: new Int16Array(buffers[1]), clear: new Uint8Array(buffers[2]) };
      const source = new BaseHeights(renderer, url, manifest, bounds, fetcher, pack, budget, maxRange, limitBytes);
      void source.load(afterFaces);
      return source;
    } catch (error) {
      for (const body of received) if (body.bytes.byteLength) body.discard?.();
      throw error;
    }
  }

  levels(texture: number): readonly [number, number] {
    if (texture < 6) {
      const array = this.faces[texture], coarsest = array.spec.levels - 1;
      return [Math.min(array.finest, coarsest), coarsest];
    }
    return [0, 0];
  }

  coarseLevels(texture: number): readonly [number, number] {
    const coarse = this.coarse[texture];
    const face = this.faces.findIndex((array) => array.texture === coarse);
    return face < 0 ? [0, 0] : this.levels(face);
  }

  /** Keep camera clearance at the coarser spacing until the local fine layer finishes fading in. */
  spacing(latDeg: number, lonDeg: number) {
    const lat = (latDeg * Math.PI) / 180, lon = (lonDeg * Math.PI) / 180, cos = Math.cos(lat);
    const { face, s, t } = directionToFace([cos * Math.sin(lon), Math.sin(lat), cos * Math.cos(lon)]);
    const x = Math.min(511, Math.floor((s + 0.5) * 512)), y = Math.min(511, Math.floor((t + 0.5) * 512));
    const arrived = this.arrival[layerOf(face, MAX_LEVEL, x, y)];
    return arrived !== undefined && this.now - arrived >= FADE_MS ? 0.46 : 0.46 * 2 ** (1 + this.faces[face].finest);
  }

  patch(face: number, level: number, x: number, y: number, out: PatchRead) {
    const base = this.manifest.layout;
    if (level >= MAX_LEVEL) {
      const g = layerOf(face, level, x, y), arrived = this.arrival[g];
      if (arrived !== undefined) {
        const entry = this.entry.get(`${Math.floor(g / PER_ARRAY)}:${face}`)!;
        return layerPatch(face, level, x, y, base, entry, Math.min(1, Math.max(0, (this.now - arrived) / FADE_MS)), out);
      }
    }
    facePatch(face, level, x, y, base, out);
  }

  /** Run before camera safety and selection. Clock and direction are Earth-local, in ms and km. */
  update(now: number, direction: ArrayLike<number>, budget = this.budget) {
    if (this.disposed) return 0;
    this.now = now;
    this.direction = direction;
    if (this.finished || this.queue.closed || (budget > 0 && this.allocateNextArray())) return 0;
    try { return this.queue.update(Math.min(BUDGET_BYTES, this.budget, budget)); }
    catch (error) {
      this.queue.dispose();
      this.problems.push(message(error));
      this.onChange();
      return budget; // failure may have consumed any portion of this frame's allowance
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.supportReady = false;
    this.queue.dispose();
    for (const array of [...this.faces, ...this.arrays]) array.dispose();
    this.quality?.dispose();
  }

  private async read(name: string, pieces: Piece[], array: HeightArray, offset: number, publish: (piece: Piece) => void) {
    if (!pieces.length || this.queue.closed) return;
    try {
      await this.queue.file(this.url + name, this.manifest.bytes.get(name)!, pieces, (piece, data) => {
        const width = Math.max(1, array.spec.size >> piece.level);
        const values = array.spec.bytesPerSample === 2 ? new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2) : data;
        return {
          rows: piece.rows, rowBytes: piece.bytes / piece.rows,
          upload: (row, count) => array.upload(piece.level, piece.layer + offset, piece.row + row, count,
            values.subarray(row * width, (row + count) * width)),
          publish: piece.row + piece.rows === width ? () => publish(piece) : undefined,
        };
      });
    } catch (error) {
      if (!this.queue.closed) {
        this.problems.push(`${name}: ${message(error)}`);
        if (error instanceof TerrainPackChanged) this.queue.dispose();
        this.onChange();
      }
    }
  }

  private async load(afterFaces?: () => Promise<void>) {
    const base = this.manifest.layout;
    const usableLevel = Math.max(0, Math.log2(base.face / USABLE_SIZE));
    const facePieces = plan(base.face, base.faceLevels, 1, 2, this.maxRange);
    const readFaces = async (pieces: Piece[]) => {
      const faces = [0, 1, 2, 3, 4, 5];
      await twoReaders(() => faces.shift(), async (face) => {
        const array = this.faces[face];
        await this.read(`faces/f${face}.u16`, pieces, array, 0, (piece) => {
          array.loaded(piece.level);
          const finest = Math.max(...this.finestLevels);
          this.supportReady = finest <= usableLevel;
          if (this.supportReady) this.state = finest === 0 ? 'faces' : 'usable';
          this.onChange();
        });
      });
      await this.queue.idle();
    };

    try {
      // Publish a full 2048-sample cover before requesting the remaining gigabytes.
      await readFaces(facePieces.filter((piece) => piece.level >= usableLevel));
      if (!this.supportReady || this.queue.closed) return;
      if (usableLevel > 0) await readFaces(facePieces.filter((piece) => piece.level < usableLevel));
      if (this.queue.closed) return;

      const left = new Set(LAYER_CENTRES.keys());
      const layers = plan(base.layer, 1, 1, 2, this.maxRange);
      const next = () => {
        if (!left.size || this.refused || this.queue.closed) return;
        const g = layerOrder(this.direction, left)[0];
        left.delete(g);
        return g;
      };
      const readLayer = (g: number) => this.read(layerName(g), layers, this.arrays[Math.floor(g / PER_ARRAY)], g % PER_ARRAY, () => {
        this.arrival[g] = this.now;
        if (this.state === 'faces' && this.loadedLayers === 96) this.state = 'sharp';
        this.onChange();
      });

      // Two layers nearest the camera first, then the imagery stage, then all other layers.
      await twoReaders(() => left.size > 94 ? next() : undefined, readLayer);
      await this.queue.idle();
      if (this.queue.closed) return;
      if (afterFaces) {
        try { await afterFaces(); }
        catch (error) { if (!this.disposed) this.problems.push(`Colour: ${message(error)}`); }
      }
      if (this.refused || this.queue.closed) return;
      await twoReaders(next, readLayer);
      await this.queue.idle();
      if (this.queue.closed) return;

      // Quality is optional. Refusal here must preserve the completed fine relief.
      const quality = this.quality = this.allocate({ size: base.quality, layers: 6, levels: base.qualityLevels, bytesPerSample: 1 });
      await this.read('quality.u8', plan(base.quality, base.qualityLevels, 6, 1, this.maxRange), quality, 0, (piece) => {
        if (piece.layer === 5) quality.loaded(piece.level);
      });
      await this.queue.idle();
    } catch (error) {
      this.queue.dispose();
      if (!this.disposed) this.problems.push(message(error));
    } finally {
      if (!this.disposed) {
        this.finished = true;
        if (!this.supportReady) for (const array of [...this.faces, ...this.arrays]) array.dispose();
        if (!this.qualityReady) this.quality?.dispose();
        this.onChange();
      }
    }
  }
}

export function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

export async function twoReaders(next: () => number | undefined, read: (index: number) => Promise<void>) {
  const run = async () => {
    for (let index = next(); index !== undefined; index = next()) await read(index);
  };
  await Promise.all([run(), run()]);
}
