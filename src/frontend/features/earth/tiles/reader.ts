import type { DecodedTile } from './decoder';
import type { TileRequest, TileReply } from './tileWorker';
import {
  bundleId, covers, loadInventory, TerrainPackError, TransientError, WORKER_COUNT,
  type Bundle, type TileJob, type TileKey,
} from './tileStore';

export type { DecodedTile, TileKey };
export { TerrainPackError };

/** One deadline covers the index, record and inflate together. Abort from the
 * camera or session always wins over a timeout or an in-flight reply. */
async function retry<T>(signal: AbortSignal, run: (attempt: AbortSignal) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(new TransientError('Terrain tile timed out')), 10_000);
    try {
      const result = await run(AbortSignal.any([signal, deadline.signal]));
      signal.throwIfAborted();
      deadline.signal.throwIfAborted();
      return result;
    } catch (error) {
      signal.throwIfAborted();
      const cause = deadline.signal.aborted ? deadline.signal.reason : error;
      if (!(cause instanceof TransientError) || attempt === 2) throw cause;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The patch selector owns the priority queue. This reader services up to four live
 * requests and never queues camera positions that may already be obsolete. */
export class TileReader {
  private readonly workers = new Set<Worker>();
  private readonly idle: Worker[] = [];
  private readonly lifetime = new AbortController();
  private nextId = 0;

  private constructor(
    private readonly root: string,
    private readonly pack: string,
    private readonly bundles: Map<number, Bundle>,
    private readonly signal: AbortSignal,
  ) {
    signal.addEventListener('abort', this.dispose, { once: true });
  }

  static async open(root: string, signal: AbortSignal, pack: string): Promise<TileReader> {
    signal.throwIfAborted();
    if (!globalThis.crypto?.subtle || typeof Worker !== 'function') throw new Error('Terrain tile workers unavailable');
    try { new DecompressionStream('deflate-raw'); }
    catch { throw new Error('Fine terrain requires raw deflate support'); }
    const bundles = await retry(signal, attempt => loadInventory(root, pack, attempt));
    signal.throwIfAborted();
    return new TileReader(root, pack, bundles, signal);
  }

  has(key: TileKey): boolean {
    return covers(this.bundles.get(bundleId(key)), key);
  }

  async read(key: TileKey, signal: AbortSignal): Promise<DecodedTile> {
    const live = AbortSignal.any([signal, this.lifetime.signal]);
    live.throwIfAborted();
    const bundle = this.bundles.get(bundleId(key));
    if (!bundle || !covers(bundle, key)) throw new Error('No terrain tile coverage');
    const job: TileJob = { root: this.root, pack: this.pack, bundle, key: { ...key } };
    return retry(live, attempt => this.dispatch(job, attempt));
  }

  private acquire() {
    const idle = this.idle.pop();
    if (idle) return idle;
    if (this.workers.size === WORKER_COUNT) throw new Error('All terrain tile workers are busy');
    try {
      const worker = new Worker(new URL('./tileWorker.ts', import.meta.url), { type: 'module' });
      this.workers.add(worker);
      return worker;
    } catch {
      throw new TerrainPackError('Terrain tile worker unavailable');
    }
  }

  private dispatch(job: TileJob, signal: AbortSignal): Promise<DecodedTile> {
    const worker = this.acquire();
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const release = (terminate = false) => {
        signal.removeEventListener('abort', cancel);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (terminate) {
          this.workers.delete(worker);
          worker.terminate();
        } else this.idle.push(worker);
      };
      const cancel = () => {
        const terminate = signal.reason instanceof TransientError || this.lifetime.signal.aborted;
        if (!terminate) worker.postMessage({ id } satisfies TileRequest);
        release(terminate);
        reject(signal.reason);
      };
      signal.addEventListener('abort', cancel, { once: true });
      worker.onmessage = ({ data }: MessageEvent<TileReply>) => {
        if (data.id !== id) return;
        release();
        if ('tile' in data) resolve(data.tile);
        else if (data.failure === 'transient') reject(new TransientError(data.message));
        else if (data.failure === 'pack') reject(new TerrainPackError(data.message));
        else reject(new Error(data.message));
      };
      worker.onerror = worker.onmessageerror = () => {
        release(true);
        reject(new TerrainPackError('Terrain tile worker failed'));
      };
      try { worker.postMessage({ id, job } satisfies TileRequest); }
      catch (error) { release(true); reject(error); }
    });
  }

  dispose = () => {
    this.signal.removeEventListener('abort', this.dispose);
    this.lifetime.abort();
    for (const worker of this.workers) worker.terminate();
    this.workers.clear();
    this.idle.length = 0;
    this.bundles.clear();
  };
}
