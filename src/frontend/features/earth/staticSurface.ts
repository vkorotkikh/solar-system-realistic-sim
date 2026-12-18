import type { WebGLRenderer } from 'three';
import { HeightMaps } from './terrain/heightTextures';
import { probeTerrain, TerrainChanged, TerrainMissing } from './terrainProbe';
import type { SurfaceData, SurfaceReply } from './staticSurfaceWorker';

/** A single immutable pair. Neither texture is published until both are fenced. */
export class StaticSurface {
  state: 'loading' | 'missing' | 'error' | 'ready' = 'loading';
  private worker?: Worker;
  private pending?: SurfaceData;
  private textures?: HeightMaps;
  private resume?: () => void;
  private watchdog?: ReturnType<typeof setTimeout>;

  get data() { return this.state === 'ready' ? this.textures : undefined; }

  /** Resolve as soon as the worker releases the last read slot, before decoding. */
  async download(url: string, pack: string, signal: AbortSignal) {
    try {
      await probeTerrain(url + 'heights.json', signal, pack);
      if (signal.aborted) return;
      const worker = this.worker = new Worker(new URL('./staticSurfaceWorker.ts', import.meta.url), { type: 'module' });
      await new Promise<void>((resolve, reject) => {
        this.resume = resolve;
        // Allow two 15-second attempts plus some scheduling slack per response.
        const arm = () => {
          clearTimeout(this.watchdog);
          this.watchdog = setTimeout(() => this.fail(), 45_000);
        };
        worker.onerror = event => { event.preventDefault(); this.fail(); };
        worker.onmessageerror = () => this.fail();
        worker.onmessage = ({ data }: MessageEvent<SurfaceReply>) => {
          if (worker !== this.worker) return;
          if (data === 'changed') { reject(new TerrainChanged()); return; }
          if (data === 'error' || data === 'missing') { this.fail(data === 'missing'); return; }
          if (data === 'progress') { arm(); return; }
          if (data === 'downloaded') { arm(); resolve(); return; }
          clearTimeout(this.watchdog);
          this.pending = data;
          resolve();
        };
        arm();
        worker.postMessage({ url, pack });
      });
    } catch (error) {
      this.fail(error instanceof TerrainMissing);
      if (error instanceof TerrainChanged) throw error;
    }
  }

  update(renderer: WebGLRenderer, budget: number) {
    if (!this.pending || (!this.textures && budget < 8192 * 8)) return 0;
    try {
      this.textures ??= new HeightMaps(renderer, 8192, 4096);
      const used = this.textures.upload(this.pending, budget);
      if (this.textures.ready) {
        this.state = 'ready';
        this.release();
      }
      return used;
    } catch {
      this.fail();
      // A rejected upload may already have consumed part of this allowance.
      return budget;
    }
  }

  private release() {
    clearTimeout(this.watchdog);
    this.resume?.();
    this.resume = undefined;
    const worker = this.worker, maps = this.pending;
    this.worker = this.pending = undefined;
    if (!worker) return;
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    if (maps) {
      // Transfer CPU storage back for reclamation off the rendering thread.
      try { worker.postMessage({ close: true }, [maps.heights.buffer, maps.inland.buffer]); return; }
      catch { /* worker already failed */ }
    }
    worker.terminate();
  }

  private fail(missing = false) {
    this.state = missing ? 'missing' : 'error';
    this.dispose();
  }

  dispose() {
    this.release();
    this.textures?.dispose();
    this.textures = undefined;
  }
}
