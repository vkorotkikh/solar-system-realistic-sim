import { RepeatWrapping, Texture, TextureLoader } from 'three';
import { moonTextureCatalogEntryForBody } from './moonTextureCatalog';

interface MoonBody {
  parentId: string;
  name?: string;
  id: string;
}

interface CatalogEntry {
  key: string;
  publicPath: string;
  source: {
    provider: string;
    dataset: string;
    productPage: string;
    credit: string;
    license: string;
  };
  [key: string]: unknown;
}

interface PipelineOptions {
  textureLoader?: TextureLoader | null;
  configureTexture?: ((texture: Texture) => void) | null;
}

function defaultConfigureTexture(texture: Texture): void {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
}

export class MoonTexturePipeline {
  private readonly lifetime = new AbortController();
  textureLoader: TextureLoader | null;
  configureTexture: (texture: Texture) => void;
  cache: Map<string, Texture>;
  inFlight: Map<string, Promise<Texture | null>>;
  failedKeys: Set<string>;

  constructor({ textureLoader = null, configureTexture = null }: PipelineOptions = {}) {
    this.textureLoader = textureLoader ?? null;
    this.configureTexture = typeof configureTexture === 'function' ? configureTexture : defaultConfigureTexture;
    this.cache = new Map();
    this.inFlight = new Map();
    this.failedKeys = new Set();
  }

  sourceForBody(body: MoonBody): CatalogEntry | null {
    return moonTextureCatalogEntryForBody(body) as CatalogEntry | null;
  }

  attributionForBody(body: MoonBody): CatalogEntry['source'] | null {
    return this.sourceForBody(body)?.source ?? null;
  }

  hasCuratedSource(body: MoonBody): boolean {
    return Boolean(this.sourceForBody(body));
  }

  /** Consumer cancellation leaves a shared load intact. Page shutdown retires the whole cache. */
  dispose(): void {
    if (this.lifetime.signal.aborted) return;
    this.lifetime.abort();
    for (const texture of this.cache.values()) texture.dispose();
    this.cache.clear();
    this.inFlight.clear();
    this.failedKeys.clear();
  }

  requestTexture(
    body: MoonBody,
    onReady: ((texture: Texture, source: CatalogEntry) => void) | null = null,
    signal: AbortSignal | null = null
  ): Texture | null {
    const owner = this.lifetime.signal;
    if (owner.aborted || signal?.aborted) return null;

    const source = this.sourceForBody(body);
    if (!source || !source.publicPath || !this.textureLoader) {
      return null;
    }

    if (this.cache.has(source.key)) {
      return this.cache.get(source.key)!;
    }

    if (this.failedKeys.has(source.key)) {
      return null;
    }

    if (!this.inFlight.has(source.key)) {
      const loader = this.textureLoader;
      const configureFn = this.configureTexture;
      let cancel!: () => void;
      const loadPromise = new Promise<Texture | null>((resolve, reject) => {
        // Three's TextureLoader cannot abort the transfer. Release waiters now
        // and dispose the texture if its callback arrives after shutdown.
        cancel = () => resolve(null);
        owner.addEventListener('abort', cancel, { once: true });
        loader.load(
          source.publicPath,
          (texture: Texture) => {
            if (owner.aborted) texture.dispose();
            else resolve(texture);
          },
          undefined,
          reject
        );
      })
        .then((texture) => {
          if (!texture) return null;
          try {
            if (!owner.aborted) configureFn(texture);
          } catch (error) {
            texture.dispose();
            throw error;
          }
          // Shutdown can also happen between load and this promise reaction.
          if (owner.aborted) { texture.dispose(); return null; }
          this.cache.set(source.key, texture);
          return texture;
        })
        .catch((): null => {
          if (!owner.aborted) this.failedKeys.add(source.key);
          return null;
        })
        .finally(() => {
          owner.removeEventListener('abort', cancel);
          this.inFlight.delete(source.key);
        });

      if (owner.aborted) return null;
      this.inFlight.set(source.key, loadPromise);
    }

    if (typeof onReady === 'function') {
      const release = () => {
        onReady = null;
        signal?.removeEventListener('abort', release);
      };
      signal?.addEventListener('abort', release, { once: true });
      // Loader setup can synchronously retire this consumer before subscription.
      if (signal?.aborted) release();

      this.inFlight.get(source.key)!.then((texture) => {
        const callback = owner.aborted || signal?.aborted ? null : onReady;
        // Release the captured callback and listener before calling user code.
        release();
        if (texture && callback) {
          callback(texture, source);
        }
      });
    }

    return null;
  }

  async preloadForBodies(bodies: MoonBody[]): Promise<void> {
    if (!Array.isArray(bodies) || bodies.length === 0) return;
    const promises: Promise<Texture | null>[] = [];
    for (const body of bodies) {
      const source = this.sourceForBody(body);
      if (!source || this.cache.has(source.key) || this.failedKeys.has(source.key)) continue;
      this.requestTexture(body);
      const pending = this.inFlight.get(source.key);
      if (pending) promises.push(pending);
    }
    await Promise.allSettled(promises);
  }
}
