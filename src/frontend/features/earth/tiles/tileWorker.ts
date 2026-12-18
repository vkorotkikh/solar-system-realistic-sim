import type { DecodedTile } from './decoder';
import { TerrainPackError, WorkerTileStore, TransientError, type TileJob } from './tileStore';

export type TileRequest = { id: number; job?: TileJob };
export type TileReply = { id: number; tile: DecodedTile }
  | { id: number; failure: 'pack' | 'transient' | 'invalid'; message: string };

const store = new WorkerTileStore();
let active: { id: number; controller: AbortController } | undefined;

self.onmessage = async ({ data: { id, job } }: MessageEvent<TileRequest>) => {
  if (!job) {
    if (active?.id === id) active.controller.abort();
    return;
  }
  const controller = new AbortController();
  active = { id, controller };
  try {
    const tile = await store.read(job, controller.signal);
    if (controller.signal.aborted) return;
    const transfer = [...tile.heights, ...tile.flags].map(a => a.buffer);
    self.postMessage({ id, tile } satisfies TileReply, { transfer });
  } catch (error) {
    if (controller.signal.aborted) return;
    self.postMessage({
      id,
      failure: error instanceof TransientError ? 'transient' : error instanceof TerrainPackError ? 'pack' : 'invalid',
      message: error instanceof Error ? error.message : 'Terrain tile worker failed',
    } satisfies TileReply);
  } finally {
    if (active?.id === id) active = undefined;
  }
};
