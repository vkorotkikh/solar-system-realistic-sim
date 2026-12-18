// Immutable WebGL storage shared with Three via ExternalTexture. Three never owns the raw handles.
import { ExternalTexture, type WebGLRenderer } from 'three';

export const MAX_TEXTURE_BYTES = 2 ** 30;
export const HEIGHT_BAND_BYTES = 4 * 1024 ** 2;

export interface ArraySpec {
  size: number;
  layers: number;
  levels: number;
  /** R16 normalized elevations, or R8 quality. */
  bytesPerSample: 1 | 2;
}

export class TextureRefused extends Error {}

export function arrayBytes({ size, layers, levels, bytesPerSample }: ArraySpec) {
  let samples = 0;
  for (let k = 0; k < levels; k++) samples += Math.max(1, size >> k) ** 2;
  return samples * layers * bytesPerSample;
}

export function checkGL(gl: WebGL2RenderingContext, operation: string) {
  if (gl.isContextLost()) throw new TextureRefused('The graphics context was lost');
  const code = gl.getError();
  if (code) throw new TextureRefused(`${operation} failed (GL error 0x${code.toString(16)})`);
}

/** Leave Three's cached bindings and render target valid, even when allocation or upload fails. */
export function withUnpack(gl: WebGL2RenderingContext, submit: () => void) {
  const texture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const array = gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
  const buffer = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
  const settings = [gl.UNPACK_ALIGNMENT, gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,
    gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES];
  const previous = settings.map((key) => gl.getParameter(key));
  try {
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    settings.forEach((key, index) => gl.pixelStorei(key, index === 0 ? 1 : 0));
    submit();
  } finally {
    settings.forEach((key, index) => gl.pixelStorei(key, previous[index]));
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buffer);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
}

/** The caller must wait for poll() before publishing the submitted batch. */
export class UploadFence {
  private sync?: WebGLSync;
  private started = 0;
  constructor(private readonly gl: WebGL2RenderingContext, private readonly timeoutMs = 15000) {}
  get pending() { return !!this.sync; }

  submit() {
    const gl = this.gl;
    if (this.sync) throw new Error('Upload already pending');
    checkGL(gl, 'Terrain upload');
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) throw new TextureRefused('The graphics card could not track terrain uploads');
    this.sync = sync;
    this.started = performance.now();
    gl.flush();
  }

  poll() {
    if (!this.sync) return true;
    const gl = this.gl;
    const status = gl.clientWaitSync(this.sync, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED && !gl.isContextLost() && performance.now() - this.started <= this.timeoutMs) return false;
    this.dispose();
    if (status === gl.TIMEOUT_EXPIRED) throw new TextureRefused('GPU terrain upload timed out');
    if (status !== gl.ALREADY_SIGNALED && status !== gl.CONDITION_SATISFIED) {
      throw new TextureRefused('The graphics card could not complete terrain uploads');
    }
    checkGL(gl, 'Terrain upload completion');
    return true;
  }

  dispose() {
    if (this.sync) this.gl.deleteSync(this.sync);
    this.sync = undefined;
  }
}

export function allocateTexture(gl: WebGL2RenderingContext, target: number, init: () => void) {
  const handle = gl.createTexture();
  if (!handle) throw new TextureRefused('The graphics card refused a terrain texture');
  try {
    withUnpack(gl, () => {
      gl.bindTexture(target, handle);
      init();
    });
    checkGL(gl, 'Terrain storage');
    return new ExternalTexture(handle);
  } catch (error) {
    gl.deleteTexture(handle);
    throw error;
  }
}

export class HeightArray {
  readonly texture: ExternalTexture;
  readonly handle: WebGLTexture;
  /** Finest complete mip across all layers. Until the first upload this is one past the last mip. */
  finest: number;
  private readonly gl: WebGL2RenderingContext;
  private readonly type: number;
  private disposed = false;

  constructor(private readonly renderer: WebGLRenderer, readonly spec: ArraySpec) {
    if (arrayBytes(spec) > MAX_TEXTURE_BYTES) throw new TextureRefused('Terrain texture exceeds 1 GiB');
    const gl = this.gl = renderer.getContext() as WebGL2RenderingContext;
    const format = spec.bytesPerSample === 2 ? gl.getExtension('EXT_texture_norm16')?.R16_EXT : gl.R8;
    if (format == null) throw new TextureRefused('16-bit textures require EXT_texture_norm16');
    this.type = spec.bytesPerSample === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_BYTE;
    this.finest = spec.levels;
    const target = gl.TEXTURE_2D_ARRAY;
    this.texture = allocateTexture(gl, target, () => {
      gl.texStorage3D(target, spec.levels, format, spec.size, spec.size, spec.layers);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, spec.levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    this.handle = this.texture.sourceTexture as WebGLTexture;
  }

  get bytes() { return arrayBytes(this.spec); }

  /** Call inside withUnpack for a batch of contiguous rows. */
  upload(level: number, layer: number, row: number, rows: number, data: Uint16Array | Uint8Array) {
    const gl = this.gl, width = Math.max(1, this.spec.size >> level);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.handle);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, row, layer, width, rows, 1, gl.RED, this.type, data);
  }

  /** The shader clamps texelFetch to these explicit integer endpoints. */
  loaded(level: number) { this.finest = Math.min(this.finest, level); }

  done() { this.renderer.resetState(); }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.gl.deleteTexture(this.handle);
    this.texture.dispose();
  }
}

/** Static north-first reference heights and their matching inland water mask. */
export class HeightMaps {
  readonly heights: ExternalTexture;
  readonly inland: ExternalTexture;
  private readonly gl: WebGL2RenderingContext;
  private readonly fence: UploadFence;
  private row = 0;
  private disposed = false;
  ready = false;

  constructor(renderer: WebGLRenderer, private readonly width: number, private readonly height: number) {
    const gl = this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.fence = new UploadFence(gl);
    if (width * height * 8 > MAX_TEXTURE_BYTES) throw new TextureRefused('Heights exceed the 1 GiB texture limit');
    const allocate = (format: number) => allocateTexture(gl, gl.TEXTURE_2D, () => {
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    this.heights = allocate(gl.RGBA16F);
    try { this.inland = allocate(gl.R8); }
    catch (error) {
      gl.deleteTexture(this.heights.sourceTexture as WebGLTexture);
      this.heights.dispose();
      throw error;
    }
  }

  upload(maps: { heights: Uint16Array; inland: Uint8Array }, budget: number) {
    if (this.disposed || this.ready) return 0;
    try {
      if (!this.fence.poll()) return 0;
      if (this.row === 2 * this.height) { this.ready = true; return 0; }
      const gl = this.gl, mask = this.row >= this.height, y = this.row % this.height;
      const stride = this.width * (mask ? 1 : 4), rowBytes = stride * (mask ? 1 : 2);
      const rows = Math.min(this.height - y, Math.floor(Math.min(budget, HEIGHT_BAND_BYTES) / rowBytes));
      if (!(rows >= 1)) return 0;
      withUnpack(gl, () => {
        const target = mask ? this.inland : this.heights;
        const data = (mask ? maps.inland : maps.heights).subarray(y * stride, (y + rows) * stride);
        gl.bindTexture(gl.TEXTURE_2D, target.sourceTexture as WebGLTexture);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, this.width, rows, mask ? gl.RED : gl.RGBA, mask ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT, data);
      });
      this.fence.submit();
      this.row += rows;
      return rows * rowBytes;
    } catch (error) { this.dispose(); throw error; }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.ready = false;
    this.fence.dispose();
    for (const map of [this.heights, this.inland]) {
      this.gl.deleteTexture(map.sourceTexture as WebGLTexture);
      map.dispose();
    }
  }
}
