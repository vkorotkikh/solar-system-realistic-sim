import type { WebGLRenderer } from 'three';
import type { PlanetQuadtree } from './quadtreeLOD';
import type { BaseHeights } from './terrain/baseHeights';
import { TILE_BYTES, TileArrays } from './tiles/cache';
import { TileReader } from './tiles/reader';
import { FineHeightSource } from './tiles/source';

/** One optional extension of the terrain session shared by the solar and Earth
 * views. Opening the inventory allocates no tile textures or decode workers. */
export function startFineTerrain(renderer: WebGLRenderer, tree: PlanetQuadtree, base: BaseHeights,
  canvas: HTMLCanvasElement, signal: AbortSignal, pack: string) {
  const lifetime = new AbortController();
  let source: FineHeightSource | undefined;
  let closed = false;
  const report = (state: string, message: string) => {
    if (canvas.dataset.fineTerrain !== state) canvas.dataset.fineTerrain = state;
    if (canvas.dataset.fineTerrainStatus !== message) canvas.dataset.fineTerrainStatus = message;
  };
  const clearCounters = () => {
    for (const field of ['tileCapacity', 'tileBytes', 'tileResident', 'tileWanted', 'tileSupplied', 'tileFailed', 'tileInFlight']) {
      delete canvas.dataset[field];
    }
  };
  const detach = () => {
    lifetime.abort();
    if (source && tree.heightSource === source) tree.setHeightSource(base);
    source?.dispose();
    source = undefined;
    clearCounters();
  };
  const dispose = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', dispose);
    detach();
    delete canvas.dataset.fineTerrain;
    delete canvas.dataset.fineTerrainStatus;
  };
  const fail = (error: unknown) => {
    if (closed) return;
    detach();
    if (error instanceof Error && error.message === 'Fine terrain not installed') {
      report('not-installed', 'Fine terrain is not installed.');
    } else {
      report('error', 'Fine terrain is unavailable. Showing base heights.');
    }
  };

  if (signal.aborted) dispose();
  else {
    signal.addEventListener('abort', dispose, { once: true });
    report('loading', 'Checking fine terrain…');
    const root = new URL('terrain/tiles/', new URL(import.meta.env.BASE_URL, location.href)).href;
    void TileReader.open(root, lifetime.signal, pack).then(reader => {
      if (closed) { reader.dispose(); return; }
      source = new FineHeightSource(base, reader, new TileArrays(renderer));
    }).catch(fail);
  }

  return {
    update(frameMs: number, remainingBytes: number) {
      if (!source || closed) return;
      try {
        if (!base.surfaceSupportReady) throw new Error('The base pack is no longer available');
        const changed = source.beginFrame(frameMs, remainingBytes);
        if (changed || tree.heightSource === base) tree.setHeightSource(source);
        const cache = source.cache;
        const counters = {
          tileCapacity: cache.capacity, tileBytes: cache.capacity * TILE_BYTES, tileResident: cache.count,
          tileWanted: cache.wanted, tileSupplied: cache.supplied, tileFailed: cache.failures, tileInFlight: cache.inFlight,
        };
        for (const [name, value] of Object.entries(counters)) {
          if (canvas.dataset[name] !== String(value)) canvas.dataset[name] = String(value);
        }
        if (cache.failures) report('error', `${cache.failures} terrain tiles could not load. Using coarser heights there.`);
        else report('ready', cache.wanted ? 'Fine terrain active.' : 'Fine terrain available.');
      } catch (error) { fail(error); }
    },
    dispose,
  };
}
