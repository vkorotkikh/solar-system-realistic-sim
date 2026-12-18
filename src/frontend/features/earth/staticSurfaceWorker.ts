// Immutable sea-level and inland-water reference. No scenario or simulation state.
import { requestTerrain, TerrainChanged, TerrainMissing } from './terrainProbe';

export interface SurfaceData {
  heights: Uint16Array<ArrayBuffer>;
  inland: Uint8Array<ArrayBuffer>;
}
export type SurfaceReply = SurfaceData | 'progress' | 'downloaded' | 'missing' | 'error' | 'changed';

const WIDTH = 8192, HEIGHT = 4096;
const SIZE = WIDTH * HEIGHT * 8, RANGE = 8 * 1024 ** 2;
// NOAA ETOPO / Natural Earth inputs pinned by the offline staging command.
const FIELD_HASH = '2956e6113a9ae3c6ed1947492234908bcdd776b8211ae6e94ea6a859825f413c';
const MASK_HASH = 'f4c4a70a270371992124f390636c6df9fd243afefd170aa05e75c0d456b642c7';

export function validateMetadata(bytes: ArrayBuffer) {
  const meta = JSON.parse(new TextDecoder().decode(bytes));
  if (meta?.schemaVersion !== 2 || meta.width !== WIDTH || meta.height !== HEIGHT
      || meta.bytes !== SIZE || meta.file !== 'heights.f16' || meta.dtype !== 'float16-le'
      || meta.sha256 !== FIELD_HASH || !meta.inlandWater || meta.iceMinM !== 54
      || !Array.isArray(meta.channels) || meta.channels.join(',') !== 'bed,top,spillTop,spillBed') {
    throw new Error('Incompatible water and ice reference');
  }
}

async function verify(bytes: ArrayBuffer, expected: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== expected) {
    throw new Error('Incorrect reference data');
  }
}

/** Row zero is north. Keep only the mask channel and avoid a second full RGBA copy. */
async function decodeMask(bytes: ArrayBuffer) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none' });
  try {
    if (bitmap.width !== WIDTH || bitmap.height !== HEIGHT) throw new Error('Invalid inland mask size');
    const context = new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Cannot decode inland mask');
    context.drawImage(bitmap, 0, 0);
    const inland = new Uint8Array(WIDTH * HEIGHT);
    for (let y = 0; y < HEIGHT; y += 128) {
      const rgba = context.getImageData(0, y, WIDTH, 128).data;
      for (let k = 0, dest = y * WIDTH; k < rgba.length; k += 4) inland[dest++] = rgba[k];
    }
    return inland;
  } finally { bitmap.close(); }
}

export async function readStaticSurface(url: string, pack: string, notify: (message: SurfaceReply) => void) {
  validateMetadata((await requestTerrain(url + 'heights.json', pack)).body);
  notify('progress');
  // Check the small mask before reserving space for the 256 MiB field.
  const mask = (await requestTerrain(url + 'earth_inland_water_8192.png', pack)).body;
  await verify(mask, MASK_HASH);
  notify('progress');
  const field = new Uint8Array(SIZE);
  for (let start = 0; start < SIZE; start += RANGE) {
    const { body } = await requestTerrain(url + 'heights.f16', pack, { start, end: start + RANGE - 1, total: SIZE });
    field.set(new Uint8Array(body), start);
    notify('progress');
  }
  // Base streaming can use both read slots while this worker hashes and decodes.
  notify('downloaded');
  await verify(field.buffer, FIELD_HASH);
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    // The half-float file is little-endian. WebGL uploads take native words.
    for (let i = 0; i < field.length; i += 2) {
      const lo = field[i];
      field[i] = field[i + 1];
      field[i + 1] = lo;
    }
  }
  return { heights: new Uint16Array(field.buffer), inland: await decodeMask(mask) };
}

if (typeof self !== 'undefined') self.onmessage = async ({ data }) => {
  if (data.close) { close(); return; }
  try {
    const maps = await readStaticSurface(data.url, data.pack, message => postMessage(message));
    postMessage(maps, { transfer: [maps.heights.buffer, maps.inland.buffer] });
  } catch (error) {
    postMessage(error instanceof TerrainChanged ? 'changed' : error instanceof TerrainMissing ? 'missing' : 'error');
  }
};
