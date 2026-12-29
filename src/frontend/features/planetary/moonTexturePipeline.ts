import { type MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three';
import { createMoonRelief } from './moonRelief';
import { moonTextureCatalogEntryForBody, moonTextureKey } from './moonTextureCatalog';

interface MoonBody {
  parentId: string | null;
  isMajor?: boolean;
  name?: string;
  id: string;
}

type CatalogEntry = NonNullable<ReturnType<typeof moonTextureCatalogEntryForBody>>;

interface PipelineOptions {
  textureLoader?: TextureLoader | null;
  configureTexture?: ((texture: Texture) => void) | null;
}

function defaultConfigureTexture(texture: Texture): void {
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
}

// Only these 1024 × 512 USGS mosaics have black gaps. The bounds enclose
// their unobserved polar areas, with neutral fills near the adjacent brightness.
const polarGaps: Record<string, { northRows: number; southRows: number; grey: number }> = {
  'neptune:triton': { northRows: 256, southRows: 0, grey: 112 },
  'jupiter:callisto': { northRows: 20, southRows: 72, grey: 60 },
  'jupiter:europa': { northRows: 0, southRows: 40, grey: 140 },
  'jupiter:ganymede': { northRows: 40, southRows: 32, grey: 86 },
};

// The five VTAD Uranian maps use large flat grey areas for missing northern
// coverage. Only replace the contiguous grey placeholder from the pole, never
// interpolate over the observed part of the image. Values are display colours.
const northernBlanks: Record<string, [placeholder: number, brightness: number]> = {
  'uranus:ariel': [127, 94], 'uranus:miranda': [104, 119], 'uranus:oberon': [127, 86],
  'uranus:titania': [127, 85], 'uranus:umbriel': [104, 127],
};

function illustrateNorth(pixels: ImageData, key: string) {
  const [grey, brightness] = northernBlanks[key];
  const { map, bumpMap } = createMoonRelief(key);
  const { width, height, data } = pixels;
  const source = map.image;
  let baseline = 0;
  for (let i = 1; i < source.data!.length; i += 4) baseline += source.data![i];
  baseline /= source.width * source.height;
  for (let x = 0; x < width; x++) {
    const sx = Math.floor(x * source.width / width);
    for (let y = 0; y < height; y++) {
      const i = (y * width + x) * 4;
      const blank = data[i] === grey && data[i + 1] === grey && data[i + 2] === grey;
      // Umbriel's very first rows contain a few non-gray pixels.
      if (!blank && y < 5) continue;
      if (!blank) break;
      const sy = source.height - 1 - Math.floor(y * source.height / height);
      const sample = 4 * (sy * source.width + sx);
      // Only carry low-contrast relief across the blank cap. The generated
      // map has its own palette, so remove that baseline before adding detail.
      const detail = source.data![sample + 1] - baseline;
      data[i] = data[i + 1] = data[i + 2] = brightness + 0.6 * detail;
    }
  }
  map.dispose();
  bumpMap.dispose();
}

function fillPolarGaps(texture: Texture, key: string) {
  const gaps = polarGaps[key];
  const image = texture.image as HTMLImageElement;
  if ((!gaps && !northernBlanks[key]) || !image?.width || typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.drawImage(image, 0, 0);
  if (northernBlanks[key]) {
    const pixels = ctx.getImageData(0, 0, image.width, image.height);
    illustrateNorth(pixels, key);
    ctx.putImageData(pixels, 0, 0);
    texture.image = canvas;
    return;
  }

  function fill(cap: ImageData) {
    for (let x = 0; x < cap.width; x++) {
      for (let y = 0; y < cap.height; y++) {
        const i = (y * cap.width + x) * 4;
        const value = Math.max(cap.data[i], cap.data[i + 1], cap.data[i + 2]);
        // Triton's gap is contiguous from the north pole. The others include
        // isolated patches with black pixels and a little JPEG noise.
        if (key === 'neptune:triton' && value > 40) break;
        if (key !== 'neptune:triton' && value > 15) continue;
        cap.data[i] = cap.data[i + 1] = cap.data[i + 2] = gaps.grey;
      }
    }
    return cap;
  }

  if (gaps.northRows) ctx.putImageData(fill(ctx.getImageData(0, 0, image.width, gaps.northRows)), 0, 0);
  if (gaps.southRows) {
    const y = image.height - gaps.southRows;
    ctx.putImageData(fill(ctx.getImageData(0, y, image.width, gaps.southRows)), 0, y);
  }
  texture.image = canvas;
}

export class MoonTexturePipeline {
  textureLoader: TextureLoader | null;
  configureTexture: (texture: Texture) => void;
  cache: Map<string, Texture>;
  inFlight: Map<string, Promise<Texture | null>>;
  failedKeys: Set<string>;
  private readonly lifetime = new AbortController();
  private readonly generated = new Map<MeshStandardMaterial, () => void>();
  private readonly minorMoons = new Set<MeshStandardMaterial>();

  constructor({ textureLoader = null, configureTexture = null }: PipelineOptions = {}) {
    this.textureLoader = textureLoader ?? null;
    this.configureTexture = typeof configureTexture === 'function' ? configureTexture : defaultConfigureTexture;
    this.cache = new Map();
    this.inFlight = new Map();
    this.failedKeys = new Set();
  }

  sourceForBody(body: MoonBody): CatalogEntry | null {
    return body?.parentId ? moonTextureCatalogEntryForBody({ id: body.id, name: body.name, parentId: body.parentId }) : null;
  }

  attributionForBody(body: MoonBody): CatalogEntry['source'] | null {
    return this.sourceForBody(body)?.source ?? null;
  }

  hasCuratedSource(body: MoonBody): boolean {
    return Boolean(this.sourceForBody(body));
  }

  requestTexture(
    body: MoonBody,
    onReady: ((texture: Texture, source: CatalogEntry) => void) | null = null,
    signal: AbortSignal | null = null
  ): Texture | null {
    return this.load(body, onReady && ((texture, source) => {
      if (texture) onReady(texture, source);
    }), signal) ?? null;
  }

  // An undefined result means a load is pending. A null result has no map.
  private load(
    body: MoonBody,
    onReady: ((texture: Texture | null, source: CatalogEntry) => void) | null,
    signal: AbortSignal | null,
  ): Texture | null | undefined {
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
          import.meta.env.BASE_URL.replace(/\/?$/, '/') + source.publicPath.replace(/^\//, ''),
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
            if (!owner.aborted) {
              fillPolarGaps(texture, source.key);
              texture.name = `moon:${source.key}:curated`;
              texture.wrapS = RepeatWrapping;
              configureFn(texture);
            }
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
        if (callback) {
          callback(texture, source);
        }
      });
    }

    return undefined;
  }

  /** Each moon has a dedicated material. Startup and focus can both request it. */
  applyToMaterial(body: MoonBody, material: MeshStandardMaterial, signal: AbortSignal | null = null): void {
    if (this.lifetime.signal.aborted || signal?.aborted) return;
    if (this.minorMoons.delete(material)) this.minorMoons.add(material);
    if (material.map) return;

    const apply = (texture: Texture | null) => {
      if (material.map || this.lifetime.signal.aborted || signal?.aborted) return;
      material.map = texture ?? this.generate(body, material);
      material.color.set(0xffffff);
      material.needsUpdate = true;
    };
    const cached = this.load(body, apply, signal);
    if (cached !== undefined) apply(cached);
  }

  private generate(body: MoonBody, material: MeshStandardMaterial) {
    const key = moonTextureKey(body.parentId ?? '', body.name ?? body.id);
    const { map, bumpMap } = createMoonRelief(key);
    map.name = `moon:${key}:procedural`;
    const original = material.color.clone();
    this.generated.set(material, () => {
      material.map = material.bumpMap = null;
      material.color.copy(original);
      material.needsUpdate = true;
      map.dispose();
      bumpMap.dispose();
    });
    // Keep major moons visible in the system view. Hundreds of small
    // satellites share a four-entry working set as focus moves between them.
    if (!body.isMajor) {
      this.minorMoons.add(material);
      if (this.minorMoons.size > 4) {
        const oldest = this.minorMoons.values().next().value!;
        this.generated.get(oldest)!();
        this.generated.delete(oldest);
        this.minorMoons.delete(oldest);
      }
    }
    material.bumpMap = bumpMap;
    return map;
  }

  /** Consumer cancellation leaves a shared load intact. Page shutdown retires the whole cache. */
  dispose(): void {
    if (this.lifetime.signal.aborted) return;
    this.lifetime.abort();
    for (const texture of this.cache.values()) texture.dispose();
    for (const release of this.generated.values()) release();
    this.generated.clear();
    this.minorMoons.clear();
    this.cache.clear();
    this.inFlight.clear();
    this.failedKeys.clear();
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
