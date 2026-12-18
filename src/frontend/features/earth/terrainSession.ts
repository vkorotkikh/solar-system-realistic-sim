import { Mesh, Scene, type WebGLRenderer } from 'three';
import { warmupRenderer } from '../../app/rendererWarmup';
import type { PlanetQuadtree } from './quadtreeLOD';
import { BaseHeights, BUDGET_BYTES, FADE_MS, workerFetcher, type Fetcher } from './terrain/baseHeights';
import { ColourFaces, ColourUnavailable } from './terrain/colourFaces';
import { NO_HEIGHTS } from './terrain/heightSource';
import { geodetic } from './terrain/shape';
import { StaticSurface } from './staticSurface';
import { probeTerrain, TerrainChanged, TerrainMissing } from './terrainProbe';

type StartFineTerrain = (
  renderer: WebGLRenderer, tree: PlanetQuadtree, base: BaseHeights,
  canvas: HTMLCanvasElement, signal: AbortSignal, pack: string,
) => { update(frameMs: number, remainingBytes: number): void; dispose(): void };

interface Host {
  renderer: WebGLRenderer;
  tree: PlanetQuadtree;
  canvas: HTMLCanvasElement;
  status: HTMLElement;
  retry: HTMLButtonElement;
  startFine?: StartFineTerrain;
}

// Compile with the same material, geometry and host shader hooks as the quadtree.
// warmupRenderer synchronously submits compilation, then polls link completion.
// Restore the visible variant before the next solar draw, even if compilation failed.
function warmSurface(host: Host, base: BaseHeights, water: boolean, signal: AbortSignal) {
  const { tree, renderer } = host;
  const draw = tree.group.children.find(child => child instanceof Mesh && child.material === tree.material);
  if (!(draw instanceof Mesh)) throw new Error('Earth surface is unavailable');
  const scene = new Scene().add(new Mesh(draw.geometry, tree.material));
  const saved = tree.material.defines;
  tree.material.defines = { ...saved, TERRAIN_HEIGHTS: 1 };
  if (base.coarse.some(Boolean)) tree.material.defines.TERRAIN_COARSE = 1;
  if (water) tree.material.defines.PLANET_EARTH_HEIGHTS = 1;
  // Three retains old programs, including failed optional lighting variants.
  // Limit the link check to the candidate selected by this compile() call.
  const candidate = {
    compile: renderer.compile.bind(renderer),
    getContext: () => renderer.getContext(),
    get info() {
      const { currentProgram } = renderer.properties.get(tree.material) as { currentProgram?: { program: WebGLProgram } };
      if (!currentProgram?.program) throw new Error('Missing Earth program');
      return Object.assign(Object.create(renderer.info), { programs: [currentProgram] });
    },
  };
  try { return warmupRenderer(candidate, scene, tree.camera, { signal }); }
  finally { tree.material.defines = saved; tree.material.needsUpdate = true; }
}

class TerrainAttempt {
  private readonly lifetime = new AbortController();
  private readonly downloads = new AbortController();
  private readonly signal = this.lifetime.signal;
  private readonly water = new StaticSurface();
  private readonly position = new Float64Array(3);
  private readonly local = geodetic(this.position);
  private readonly root = new URL('terrain/', new URL(import.meta.env.BASE_URL, location.href)).href;
  private pack = '';
  private source?: BaseHeights;
  private attached = false;
  private warm: 'waiting' | 'compiling' | 'ready' = 'waiting';
  private colour?: ColourFaces;
  private colourState = 'waiting';
  private visibleColour?: ColourFaces;
  private lastFrame = 0;
  private lastLayerTime = 0;
  private lastLayers = 0;
  private fine?: ReturnType<StartFineTerrain>;
  private fineFailed = false;
  remainingBytes = 0;

  constructor(private readonly host: Host) {}

  get base() { return this.attached ? this.source : undefined; }

  async start() {
    const { renderer } = this.host;
    this.show('loading', 'Checking for Earth terrain…');
    try {
      const pack = await probeTerrain(this.root + 'base/terrain-base.json', this.signal);
      if (this.signal.aborted) return;
      this.pack = pack;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.texStorage3D || !gl.getExtension('EXT_texture_norm16') || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 16384
          || gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < 7 || !navigator.locks) {
        this.fail('This browser or graphics card cannot load detailed Earth terrain. Showing global imagery.');
        return;
      }
      // Hold the origin-wide lock for the lifetime of the GPU allocations, including
      // background tabs. Waiting requests are cancelled on page teardown or retry.
      const busy = setTimeout(() => {
        if (!this.signal.aborted) this.show('busy', 'Earth terrain is in use in another window. Waiting for it to close.');
      }, 250);
      try {
        await navigator.locks.request('solar-earth-terrain', { signal: this.signal }, () => {
          clearTimeout(busy);
          return this.load();
        });
      } finally { clearTimeout(busy); }
    } catch (error) {
      if (this.signal.aborted) return;
      if (error instanceof TerrainChanged) this.changed();
      else if (error instanceof TerrainMissing) this.fail('Earth terrain is not installed. Showing global imagery.', 'none');
      else this.fail('Could not load Earth terrain. Showing global imagery.');
    }
  }

  private async load() {
    const { renderer } = this.host;
    if (this.signal.aborted) return;
    this.show('loading', 'Loading Earth water and ice maps…');
    await this.water.download(this.root + 'static/', this.pack, this.signal);
    if (this.signal.aborted) return;
    this.show('loading', 'Loading Earth terrain…');
    const worker = new Worker(new URL('./terrain/fetchWorker.ts', import.meta.url), { type: 'module' });
    const fetcher = workerFetcher(worker, this.downloads.signal, this.pack, () => this.changed());
    const source = await BaseHeights.open(renderer, {
      url: this.root + 'base/', fetcher, cancelled: () => this.signal.aborted,
      afterFaces: () => this.loadColour(fetcher),
    });
    if (this.signal.aborted) { source.dispose(); return; }
    this.source = source;
    await new Promise<void>(resolve => this.signal.addEventListener('abort', () => resolve(), { once: true }));
  }

  private changed() {
    this.fail('The Earth terrain installation changed. Retry to load the new data.');
  }

  private async loadColour(fetcher: Fetcher) {
    if (this.signal.aborted || !this.source?.surfaceSupportReady) return;
    const url = this.root + 'colour/';
    try {
      await probeTerrain(url + 'colour.json', this.signal, this.pack);
      if (this.signal.aborted) return;
      const colour = await ColourFaces.open(this.host.renderer, { url, fetcher });
      if (this.signal.aborted) { colour.dispose(); return; }
      this.colour = colour;
      await colour.load(this.local.n);
    } catch (error) {
      if (this.signal.aborted) return;
      if (error instanceof TerrainChanged) { this.changed(); return; }
      this.colourState = error instanceof TerrainMissing ? 'not-installed'
        : error instanceof ColourUnavailable ? error.state : 'unavailable';
    }
  }

  update(frameMs: number) {
    const base = this.source, { renderer, tree, canvas, startFine } = this.host;
    this.remainingBytes = 0;
    if (this.signal.aborted || document.hidden) return;
    const elapsed = frameMs - this.lastFrame;
    this.lastFrame = frameMs;
    let budget = elapsed > 33 ? BUDGET_BYTES / 4 : elapsed > 20 ? BUDGET_BYTES / 2 : BUDGET_BYTES;
    budget -= this.water.update(renderer, budget);
    if (!base) return;
    try {
      geodetic(tree.cameraLocalPosition.toArray(this.position), undefined, this.local);
      budget -= base.update(frameMs, this.local.n, budget);
      budget -= this.colour?.update(budget) ?? 0;
      this.remainingBytes = Math.max(0, budget);
      if (base.loadedLayers !== this.lastLayers) {
        this.lastLayers = base.loadedLayers;
        this.lastLayerTime = frameMs;
      }
      if (base.finished && !this.downloads.signal.aborted) this.downloads.abort();
      if (!base.surfaceSupportReady && (base.finished || this.attached)) {
        this.fail('Earth terrain is incomplete. Showing global imagery.');
        return;
      }
      if (base.surfaceSupportReady && this.water.state !== 'loading' && this.warm === 'waiting') {
        this.warm = 'compiling';
        void warmSurface(this.host, base, !!this.water.data, this.signal).then(
          () => { this.warm = 'ready'; },
          () => this.fail('Could not prepare the Earth terrain shader. Showing global imagery.'),
        );
      }
      // Commit the source and reference maps together before camera safety and patch selection.
      if (this.warm === 'ready' && !this.attached) {
        this.attached = true;
        tree.setHeightSource(base);
        tree.bindHeightMaps(this.water.data);
      }
      if (this.attached && this.colour !== this.visibleColour) {
        this.visibleColour = this.colour;
        tree.setColourSource(this.visibleColour);
      }
      if (this.attached && base.finished && startFine && !this.fineFailed) {
        try {
          this.fine ??= startFine(renderer, tree, base, canvas, this.signal, this.pack);
          this.fine.update(frameMs, this.remainingBytes);
        } catch {
          this.fineFailed = true;
          this.fine?.dispose();
          this.fine = undefined;
          if (tree.heightSource !== base) tree.setHeightSource(base);
        }
      }
      this.report(base, frameMs);
    } catch {
      this.fail('The graphics card could not display Earth terrain. Showing global imagery.');
    }
  }

  private report(base: BaseHeights, frameMs: number) {
    const colour = this.colour?.state ?? this.colourState;
    const failed = !!base.refused || !!base.problems.length || this.fineFailed;
    const proxy = this.water.state === 'missing' || this.water.state === 'error';
    const global = !['waiting', 'loading', 'ready'].includes(colour);
    const fading = frameMs - this.lastLayerTime < FADE_MS;
    const stage = !this.attached ? 'loading' : base.state === 'sharp' && fading ? 'faces' : base.state;
    const [x, y, z] = this.local.n;
    const spacing = this.attached && this.host.tree.heightSource.spacing(
      Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI, Math.atan2(x, z) * 180 / Math.PI);
    const heights = spacing ? `Earth height samples below camera · ${Math.round(spacing * 1000)} m.` : 'Loading Earth terrain…';
    const water = proxy ? 'Water and ice are approximate.' : this.water.data ? 'Water reference ready.' : 'Loading water reference…';
    const imagery = global ? 'Using global imagery where close colour is unavailable.'
      : colour === 'ready' ? 'Close colour ready.' : 'Loading close colour…';
    const { fineTerrain, fineTerrainStatus } = this.host.canvas.dataset;
    const note = failed ? 'Some terrain detail could not load.' : fineTerrainStatus;
    this.show(stage, [heights, water, imagery, note].join(' ').trim(),
      failed || proxy || global || fineTerrain === 'error');
  }

  private show(stage: string, message: string, canRetry = false) {
    const { canvas, status, retry } = this.host, source = this.source;
    const data = {
      terrain: stage,
      terrainPack: this.pack,
      terrainAttached: String(this.attached),
      terrainMips: source?.finestLevels.join(',') ?? '',
      terrainLayers: String(source?.loadedLayers ?? 0),
      terrainQuality: source?.qualityReady ? 'ready' : source?.finished || this.signal.aborted ? 'unavailable' : 'loading',
      terrainFinished: String(!!source?.finished),
      colour: this.colour?.state ?? (this.signal.aborted ? 'unavailable' : this.colourState),
      colourFaces: String(this.colour?.loadedFaces ?? 0),
      heights: this.signal.aborted ? 'missing' : this.water.state,
    };
    for (const [key, value] of Object.entries(data)) {
      if (canvas.dataset[key] !== value) canvas.dataset[key] = value;
    }
    if (status.textContent !== message) status.textContent = message;
    if (retry.hidden === canRetry) retry.hidden = !canRetry;
  }

  private fail(message: string, stage = 'error') {
    if (this.signal.aborted) return;
    this.dispose();
    this.show(stage, message, true);
  }

  dispose() {
    if (this.signal.aborted) return;
    this.lifetime.abort();
    this.fine?.dispose();
    if (this.attached) {
      this.host.tree.setColourSource(undefined);
      this.host.tree.bindHeightMaps(undefined);
      this.host.tree.setHeightSource(NO_HEIGHTS);
      this.attached = false;
    }
    this.colour?.dispose();
    this.source?.dispose();
    this.downloads.abort();
    this.water.dispose();
    this.source = this.colour = this.visibleColour = this.fine = undefined;
    this.remainingBytes = 0;
  }
}

/** Create once, immediately after the first successful solar draw. Both views
 * share the attempt, GPU memory and transfers until teardown or explicit retry. */
export function startEarthTerrain(renderer: WebGLRenderer, tree: PlanetQuadtree, canvas: HTMLCanvasElement,
    signal: AbortSignal, startFine?: StartFineTerrain) {
  const controls = document.createElement('div');
  controls.id = 'earth-terrain-controls';
  controls.className = 'field-stack';
  const status = document.createElement('p');
  status.id = 'earth-terrain-status';
  status.className = 'control-help';
  status.setAttribute('role', 'status');
  status.tabIndex = -1;
  const retry = document.createElement('button');
  retry.id = 'earth-terrain-retry';
  retry.type = 'button';
  retry.className = 'button button--secondary';
  retry.textContent = 'Retry Earth terrain';
  controls.append(status, retry);
  let attempt: TerrainAttempt | undefined;
  let stopped = signal.aborted;

  function restart() {
    if (stopped) return;
    if (document.activeElement === retry) status.focus();
    attempt?.dispose();
    attempt = new TerrainAttempt({ renderer, tree, canvas, status, retry, startFine });
    void attempt.start();
  }

  function dispose() {
    if (stopped) return;
    stopped = true;
    signal.removeEventListener('abort', dispose);
    canvas.removeEventListener('webglcontextlost', dispose);
    retry.removeEventListener('click', restart);
    attempt?.dispose();
    attempt = undefined;
    for (const key of ['terrain', 'terrainPack', 'terrainAttached', 'terrainMips', 'terrainLayers', 'terrainQuality',
      'terrainFinished', 'colour', 'colourFaces', 'heights']) delete canvas.dataset[key];
    controls.remove();
  }

  if (!stopped) {
    document.getElementById('display-controls')?.append(controls);
    retry.addEventListener('click', restart);
    signal.addEventListener('abort', dispose, { once: true });
    canvas.addEventListener('webglcontextlost', dispose, { once: true });
    restart();
  }
  return {
    update(frameMs: number) { attempt?.update(frameMs); },
    dispose, retry: restart,
    get base() { return attempt?.base; },
    get remainingBytes() { return attempt?.remainingBytes ?? 0; },
  };
}
