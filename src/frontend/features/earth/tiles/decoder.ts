// T20 format 1, S-34 and S-35. Reference: Earth 261f7dd, scripts/build_terrain_tiles.py.
export const TILE_SIZE = 264;
const SAMPLES = TILE_SIZE ** 2;
const INTERIOR = 256;
const BORDER = 4;

export interface TileRecord {
  level: 8 | 9;
  offset: number;
  heightsLength: number;
  flagsLength: number;
  lowest: number;
  highest: number;
  filled: number;
  adjusted: number;
}

export interface DecodedTile {
  /** Levels 264, 132, 66 and 33. Low bit is Copernicus ocean, not GEBCO non-land. */
  heights: Uint16Array[];
  /** Bit 0 inland water, bit 1 filled and bit 2 shore adjustment. */
  flags: Uint8Array[];
  /** Conservative solid bounds in metres, including the four-sample border. */
  lowest: number;
  highest: number;
}

/** Read exactly the expected output and stop on overflow. Feed compressed bytes in small
 * chunks so a single transform cannot queue the entire output of a corrupt stream. */
async function inflate(bytes: Uint8Array, expected: number, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  let sent = 0;
  const compressed = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (sent === bytes.length) return controller.close();
      const chunk = bytes.slice(sent, sent + 1024);
      sent += chunk.length;
      controller.enqueue(chunk);
    },
  });
  return readExact(compressed.pipeThrough(new DecompressionStream('deflate-raw'), { signal }), expected);
}

export async function readExact(stream: ReadableStream<Uint8Array>, expected: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const out = new Uint8Array(expected);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > expected) throw new Error('Oversized terrain tile stream');
      out.set(value, used);
      used += value.length;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (used !== expected) throw new Error('Short terrain tile stream');
  return out;
}

// For each bit independently, at least two of the four bits must be set.
function majority(a: number, b: number, c: number, d: number): number {
  return (a & b) | (c & d) | ((a | b) & (c | d));
}

function reduce(tile: DecodedTile, width: number) {
  const heights = tile.heights.at(-1)!, flags = tile.flags.at(-1)!;
  const h = new Uint16Array(width * width / 4);
  const f = new Uint8Array(h.length);
  let dst = 0;
  for (let y = 0; y < width; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = y * width + x, j = i + width;
      const a = heights[i], b = heights[i + 1], c = heights[j], d = heights[j + 1];
      const sum = (a >> 1) + (b >> 1) + (c >> 1) + (d >> 1);
      h[dst] = (((sum + 2) >> 2) << 1) | (majority(a, b, c, d) & 1);
      f[dst++] = majority(flags[i], flags[i + 1], flags[j], flags[j + 1]);
    }
  }
  tile.heights.push(h);
  tile.flags.push(f);
}

const metres = (code: number) => code * (20000 / 32767) - 11000;

/** Undo the two unsigned differences, then certify the index against the actual samples.
 * The builder computes bounds across all samples and flag statistics on the interior only. */
export async function decodeTile(bytes: Uint8Array, record: TileRecord, signal?: AbortSignal): Promise<DecodedTile> {
  const { heightsLength, flagsLength, lowest, highest } = record;
  if (bytes.length !== heightsLength + flagsLength) throw new Error('Wrong terrain tile record length');
  const raw = await inflate(bytes.subarray(0, heightsLength), 2 * SAMPLES, signal);
  const flags = await inflate(bytes.subarray(heightsLength), SAMPLES, signal);
  const view = new DataView(raw.buffer);
  const words = new Uint16Array(SAMPLES);
  // Assignment to uint16 implements addition modulo 65536, first down columns, then along rows.
  for (let i = 0; i < SAMPLES; i++) {
    words[i] = view.getUint16(2 * i, true) + (i >= TILE_SIZE ? words[i - TILE_SIZE] : 0);
  }
  let min = 32767, max = 0, adjusted = 0, filled = 0;
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const i = y * TILE_SIZE + x;
      if (x > 0) words[i] += words[i - 1];
      const code = words[i] >> 1;
      min = Math.min(min, code);
      max = Math.max(max, code);
      if (flags[i] > 7) throw new Error('Unknown terrain tile flag');
      // Averaging a mixed shoreline at level 8 may produce a positive ocean sample.
      if (record.level === 9 && (words[i] & 1) && (metres(code) >= 0 || (flags[i] & 1))) {
        throw new Error('Invalid level 9 ocean sample');
      }
      if (x >= BORDER && x < TILE_SIZE - BORDER && y >= BORDER && y < TILE_SIZE - BORDER) {
        adjusted += (flags[i] >> 2) & 1;
        filled += (flags[i] >> 1) & 1;
      }
    }
  }
  if (lowest !== Math.floor(metres(min) - 1) || highest !== Math.ceil(metres(max) + 1)) {
    throw new Error('Terrain tile bounds disagree with samples');
  }
  // The index stores a fraction rounded to four decimal places, ties to even.
  if (record.adjusted !== adjusted || Math.abs(filled / INTERIOR ** 2 - record.filled) > 0.00005 + Number.EPSILON) {
    throw new Error('Terrain tile flags disagree with index');
  }
  const tile = { heights: [words], flags: [flags], lowest, highest };
  for (let width = TILE_SIZE; width > 33; width /= 2) reduce(tile, width);
  return tile;
}
