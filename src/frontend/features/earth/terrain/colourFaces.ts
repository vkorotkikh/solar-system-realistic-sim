// BC1 colour on the same bordered cube faces as the base heights. One sampler per draw, six
// independent textures, bounded worker reads and uploads; no uncompressed full-resolution GPU copy.
import type { ExternalTexture, Texture, WebGLRenderer } from 'three';
import { BUDGET_BYTES, MAX_RANGE, TerrainHTTPError, TerrainPackChanged, UploadQueue, layerOrder, message, terrainManifest, twoReaders, type Fetcher } from './baseHeights';
import { allocateTexture, MAX_TEXTURE_BYTES } from './heightTextures';

export interface ColourManifest {
  format: 1; size: number; border: number; levels: number; encoding: 'BC1_RGB';
  files: { name: string; bytes: number; sha256: string }[];
}
export interface ColourPiece { level: number; row: number; rows: number; start: number; bytes: number }
export const colourNames = () => Array.from({ length: 6 }, (_, f) => `f${f}.bc1`);
export const bc1Bytes = (size: number) => Math.ceil(size / 4) ** 2 * 8;
export const colourBytes = (size: number, levels: number) => Array.from({ length: levels }, (_, k) => bc1Bytes(Math.max(1, size >> k))).reduce((a, b) => a + b, 0);

/** Coarsest first; every read ends on a BC1 block row, including the final 1- and 2-pixel mips. */
export function colourPlan(size: number, levels: number, maxRange = MAX_RANGE): ColourPiece[] {
  const pieces: ColourPiece[] = [];
  let start = 0;
  for (let level = levels - 1; level >= 0; level--) {
    const width = Math.max(1, size >> level), rowBytes = Math.ceil(width / 4) * 8;
    if (!(maxRange >= rowBytes && maxRange <= MAX_RANGE)) throw new Error('colour range cannot hold one compressed block row');
    const blockRows = Math.max(1, Math.floor(maxRange / rowBytes)), totalRows = Math.ceil(width / 4);
    for (let block = 0; block < totalRows; block += blockRows) {
      const count = Math.min(blockRows, totalRows - block), bytes = count * rowBytes;
      pieces.push({ level, row: block * 4, rows: Math.min(count * 4, width - block * 4), start, bytes });
      start += bytes;
    }
  }
  return pieces;
}

export function readColourManifest(json: unknown): ColourManifest {
  const m = json as ColourManifest;
  if (m?.format !== 1 || m.encoding !== 'BC1_RGB' || !Number.isInteger(m.size) || m.size < 4 || m.size > 16384
    || !Number.isInteger(Math.log2(m.size)) || m.levels !== Math.log2(m.size) + 1
    || !Number.isInteger(m.border) || m.border < 0 || 2 * m.border >= m.size) throw new Error('colour.json has a layout or encoding this page does not read');
  const names = colourNames(), bytes = colourBytes(m.size, m.levels);
  if (!Array.isArray(m.files) || m.files.length !== 6 || m.files.some((f, k) => f?.name !== names[k] || f.bytes !== bytes || !/^[a-f0-9]{64}$/.test(f.sha256))) {
    throw new Error('colour.json must list the six BC1 faces, in order, with their exact mip sizes and SHA-256 pins');
  }
  return m;
}

export class ColourUnavailable extends Error {
  constructor(readonly state: 'not-installed' | 'unsupported' | 'unavailable', message: string) { super(message); }
}

export interface ColourSource {
  readonly manifest: Pick<ColourManifest, 'size' | 'border'>;
  texture(face: number): Texture | undefined;
}

export class ColourFaces implements ColourSource {
  state: 'waiting' | 'loading' | 'ready' | 'partial' = 'waiting';
  readonly problems: string[] = [];
  onChange: () => void = () => {};
  private readonly faces = new Map<number, ExternalTexture>();
  private readonly ready = new Set<number>();
  private readonly queue: UploadQueue;
  private started?: Promise<void>;
  private disposed = false;

  private constructor(private readonly gl: WebGL2RenderingContext, readonly manifest: ColourManifest,
    private readonly format: number, fetcher: Fetcher, pack: string, private readonly url: string,
    readonly maxRange: number, timeoutMs: number) {
    this.queue = new UploadQueue(gl, fetcher, pack, maxRange, timeoutMs);
  }

  /** Open only the manifest. Fine imagery is optional, independent of elevation support. */
  static async open(renderer: WebGLRenderer, {
    url = '/terrain/colour/', fetcher = (u, i) => fetch(u, i), maxRange = MAX_RANGE, refuseS3tc = false, timeoutMs = 15000,
  }: { url?: string; fetcher?: Fetcher; maxRange?: number; refuseS3tc?: boolean; timeoutMs?: number } = {}) {
    const { manifest, pack } = await terrainManifest(fetcher, url + 'colour.json', readColourManifest).catch((error) => {
      if (error instanceof TerrainHTTPError && error.status === 404) throw new ColourUnavailable('not-installed', 'Local colour is not installed');
      if (error instanceof TerrainPackChanged) throw error;
      throw new ColourUnavailable('unavailable', `colour.json: ${message(error)}`);
    });
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const s3tc = refuseS3tc ? null : gl.getExtension('WEBGL_compressed_texture_s3tc');
    if (!s3tc) throw new ColourUnavailable('unsupported', 'Local colour requires S3TC compression');
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < manifest.size || colourBytes(manifest.size, manifest.levels) > MAX_TEXTURE_BYTES) {
      throw new ColourUnavailable('unsupported', `Local colour requires ${manifest.size}-pixel textures`);
    }
    return new ColourFaces(gl, manifest, s3tc.COMPRESSED_RGB_S3TC_DXT1_EXT, fetcher, pack, url, maxRange, timeoutMs);
  }

  /** Only complete, verified faces override the global map. */
  texture(face: number) { return this.ready.has(face) ? this.faces.get(face) : undefined; }
  get bytes() { return this.faces.size * colourBytes(this.manifest.size, this.manifest.levels); }
  get loadedFaces() { return this.ready.size; }

  update(budget = BUDGET_BYTES) {
    try { return this.queue.update(Math.min(budget, BUDGET_BYTES)); }
    catch (error) {
      this.queue.dispose();
      this.problems.push(message(error));
      for (const index of this.faces.keys()) if (!this.ready.has(index)) this.release(index);
      return budget;
    }
  }

  load(direction: ArrayLike<number> = [0, 0, 1]) { return this.started ??= this.loadAll(direction); }

  private async loadAll(direction: ArrayLike<number>) {
    if (this.disposed) return;
    this.state = 'loading';
    this.onChange();
    // Prioritize the visible hemisphere. Never starve the far side when the camera is still.
    const order = [...new Set(layerOrder(direction).map((layer) => Math.floor(layer / 16)))];
    await twoReaders(() => this.queue.closed ? undefined : order.shift(), (index) => this.read(index));
    await this.queue.idle();
    if (!this.disposed) {
      this.state = this.ready.size === 6 ? 'ready' : 'partial';
      this.onChange();
    }
  }

  private async read(index: number) {
    const gl = this.gl, { size, levels, files } = this.manifest, file = files[index];
    try {
      const texture = allocateTexture(gl, gl.TEXTURE_2D, () => {
        gl.texStorage2D(gl.TEXTURE_2D, levels, this.format, size, size);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      });
      this.faces.set(index, texture);
      const pieces = colourPlan(size, levels, this.maxRange);
      await this.queue.file(this.url + file.name, file.bytes, pieces, (piece, data) => {
        const width = size >> piece.level;
        const rows = Math.ceil(piece.rows / 4), rowBytes = piece.bytes / rows;
        return {
          rows, rowBytes,
          upload: (row, count) => {
            if (!this.faces.has(index)) return; // a subsequent read on this face failed
            gl.bindTexture(gl.TEXTURE_2D, texture.sourceTexture as WebGLTexture);
            gl.compressedTexSubImage2D(gl.TEXTURE_2D, piece.level, 0, piece.row + 4 * row, width, Math.min(4 * count, width),
              this.format, data.subarray(row * rowBytes, (row + count) * rowBytes));
          },
          publish: piece === pieces.at(-1) ? () => { this.ready.add(index); this.onChange(); } : undefined,
        };
      });
    } catch (error) {
      if (this.queue.closed) return;
      this.release(index);
      this.problems.push(`${file.name}: ${message(error)}. This face uses the global image.`);
      if (error instanceof TerrainPackChanged) this.queue.dispose();
      this.onChange();
    }
  }

  private release(index: number) {
    const face = this.faces.get(index);
    if (!face) return;
    this.faces.delete(index);
    this.ready.delete(index);
    this.gl.deleteTexture(face.sourceTexture as WebGLTexture);
    face.dispose();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.queue.dispose();
    for (const index of this.faces.keys()) this.release(index);
  }
}
