// Opt-in offline checks only. Read the same records as the worker without a browser or server.
import { open, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decodeTile, type DecodedTile } from './decoder';
import type { TileKey } from './reader';

export async function readLocalTile(key: TileKey): Promise<DecodedTile> {
  const root = process.env.TILE_TEST_DIR;
  if (!root) throw new Error('Point TILE_TEST_DIR at the directory containing tiles.json');
  const { face, level, x, y } = key;
  const name = `L5-${face}-${x >> (level - 5)}-${y >> (level - 5)}`;
  const { tiles } = JSON.parse(await readFile(join(root, name + '.index.json'), 'utf8'));
  const row = tiles.find((r: number[]) => r[0] === level && r[1] === x && r[2] === y);
  if (!row) throw new Error(`No tile ${level}/${x}/${y} in ${name}`);
  const [, , , offset, heightsLength, flagsLength, lowest, highest, filled, adjusted] = row;
  const file = await open(join(root, name + '.bundle'));
  const bytes = new Uint8Array(heightsLength + flagsLength);
  try {
    const { bytesRead } = await file.read(bytes, 0, bytes.length, offset);
    if (bytesRead !== bytes.length) throw new Error('Incomplete local tile');
  } finally {
    await file.close();
  }
  return decodeTile(bytes, { level, offset, heightsLength, flagsLength, lowest, highest, filled, adjusted });
}
