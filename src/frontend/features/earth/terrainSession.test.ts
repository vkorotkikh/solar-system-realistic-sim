import { PerspectiveCamera, Texture, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanetQuadtree } from './quadtreeLOD';
import { StaticSurface } from './staticSurface';
import { BaseHeights, BUDGET_BYTES, TerrainPackChanged } from './terrain/baseHeights';
import { ColourFaces, ColourUnavailable } from './terrain/colourFaces';
import { NO_HEIGHTS } from './terrain/heightSource';
import { surfacePoint } from './terrain/shape';
import { startEarthTerrain } from './terrainSession';

const pack = 'a'.repeat(64);

class Element extends EventTarget {
  dataset: Record<string, string> = {};
  id = '';
  textContent = '';
  hidden = false;
  children: Element[] = [];
  remove = vi.fn();
  setAttribute = vi.fn();
  append(...nodes: Element[]) { this.children.push(...nodes); }
}

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function fixture(status = 200, fine?: Parameters<typeof startEarthTerrain>[4]) {
  const head = () => new Response(null, { status, headers: {
    'Content-Type': 'application/json', 'Content-Length': '2048', 'X-Terrain-Pack': pack,
  } });
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => head());
  const panel = new Element();
  const doc = { createElement: () => new Element(), getElementById: () => panel, hidden: false };
  const locks = { request: vi.fn((_name: string, _options: unknown, run: () => Promise<void>) => run()) };
  const terminate = vi.fn();
  vi.stubGlobal('location', { href: 'http://localhost/?workspace=solar' });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('Worker', class {
    terminate = terminate;
    onmessage?: (e: unknown) => void;
    postMessage({ id }: { id: number }) {
      this.onmessage?.({ data: { id, status: 409, headers: [], body: new ArrayBuffer(0) } });
    }
  });
  const canvas = new Element();
  const tree = new PlanetQuadtree('earth', 1, new PerspectiveCamera(), 'earth');
  tree.cameraLocalPosition.fromArray(surfacePoint([0, Math.SQRT1_2, Math.SQRT1_2], 2));
  const program = {};
  const gl = {
    getExtension: (name: string) => name === 'EXT_texture_norm16' ? {} : null,
    texStorage3D() {}, getParameter: vi.fn().mockReturnValue(16384),
    isContextLost: () => false,
    getProgramParameter: vi.fn(handle => handle === program),
    getProgramInfoLog: () => 'link failed',
  };
  const compile = vi.fn(() => ({ ...tree.material.defines }));
  const renderer = {
    getContext: () => gl, compile,
    // This other, retired program did not link. Validate only the current candidate.
    info: { programs: [{ program: {} }] },
    properties: { get: () => ({ currentProgram: { program } }) },
  } as unknown as WebGLRenderer;
  const base = {
    state: 'usable', surfaceSupportReady: false, finished: false, problems: [], qualityReady: false,
    finestLevels: [3, 3, 3, 3, 3, 3], loadedLayers: 0, textures: [new Texture()], coarse: [new Texture()],
    decode: [1, 0], spacing: vi.fn(() => 0.46), update: vi.fn(() => 128), dispose: vi.fn(),
  };
  const open = vi.spyOn(BaseHeights, 'open').mockResolvedValue(base as unknown as BaseHeights);
  const water = vi.spyOn(StaticSurface.prototype, 'download').mockImplementation(async function(this: StaticSurface) {
    this.state = 'missing';
  });
  const lifetime = new AbortController();
  const session = startEarthTerrain(renderer, tree, canvas as unknown as HTMLCanvasElement, lifetime.signal, fine);
  const controls = panel.children[0];
  const [message, retry] = controls.children;
  stops.push(() => { session.dispose(); tree.dispose(); });
  return { gl, canvas, compile, tree, status: canvas.dataset, controls, message, retry,
    session, lifetime, locks, doc, base, open, fetch, water, terminate };
}

async function load(f: ReturnType<typeof fixture>) {
  await vi.waitFor(() => expect(f.open).toHaveBeenCalledTimes(1));
  f.base.surfaceSupportReady = true;
  f.session.update(16);
  await Promise.resolve();
  f.session.update(32);
}

describe('one shared Earth terrain session', () => {
  it('probes only the manifest on a machine without a pack, then allows a manual retry', async () => {
    const f = fixture(204);
    await vi.waitFor(() => expect(f.status.terrain).toBe('none'));
    expect(f.fetch).toHaveBeenCalledExactlyOnceWith('http://localhost/terrain/base/terrain-base.json',
      expect.objectContaining({ method: 'HEAD' }));
    expect(f.message.setAttribute).toHaveBeenCalledWith('role', 'status');
    expect(f.retry.hidden).toBe(false);
    expect(f.message.textContent).toContain('not installed');
    expect(f.locks.request).not.toHaveBeenCalled();
    expect(f.water).not.toHaveBeenCalled();
    expect(f.open).not.toHaveBeenCalled();
    f.fetch.mockResolvedValueOnce(new Response(null, { status: 409 }));
    f.retry.dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(f.status.terrain).toBe('error'));
    expect(f.fetch).toHaveBeenCalledTimes(2);
    expect(f.message.textContent).toContain('changed');
  });

  it('waits without allocation while another window holds the lock and loads once on release', async () => {
    vi.useFakeTimers();
    const f = fixture();
    let release!: () => void;
    f.locks.request.mockImplementationOnce(async (_name, _options, run) => {
      await new Promise<void>(resolve => { release = resolve; });
      return run();
    });
    await vi.advanceTimersByTimeAsync(300);
    expect(f.status.terrain).toBe('busy');
    expect(f.water).not.toHaveBeenCalled();
    expect(f.open).not.toHaveBeenCalled();
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.water).toHaveBeenCalledTimes(1);
    expect(f.open).toHaveBeenCalledTimes(1);
    expect(f.status.terrain).toBe('loading');
  });

  it('keeps a smooth Earth and releases the entire allocation if coarse support never completed', async () => {
    const f = fixture();
    await vi.waitFor(() => expect(f.open).toHaveBeenCalled());
    f.base.finished = true;
    f.session.update(16);
    expect(f.compile).not.toHaveBeenCalled();
    expect(f.tree.heightSource).toBe(NO_HEIGHTS);
    expect(f.status).toMatchObject({ terrainAttached: 'false', terrain: 'error' });
    expect(f.base.dispose).toHaveBeenCalledTimes(1);
    expect(f.retry.hidden).toBe(false);
  });

  it('checks graphics limits before allocating or fetching data', async () => {
    const f = fixture();
    f.gl.getParameter.mockReturnValue(8192);
    await vi.waitFor(() => expect(f.status.terrain).toBe('error'));
    expect(f.open).not.toHaveBeenCalled();
    expect(f.water).not.toHaveBeenCalled();
    expect(f.tree.heightSource).toBe(NO_HEIGHTS);
  });

  it('waits for support and shader links, publishes on the next frame, and uses geodetic spacing', async () => {
    const f = fixture();
    await vi.waitFor(() => expect(f.open).toHaveBeenCalled());
    f.doc.hidden = true;
    f.session.update(10);
    expect(f.base.update).not.toHaveBeenCalled();
    f.doc.hidden = false;
    f.session.update(16);
    expect(f.compile).not.toHaveBeenCalled();
    f.base.surfaceSupportReady = true;
    f.session.update(32);
    expect(f.compile).toHaveReturnedWith(expect.objectContaining({ TERRAIN_HEIGHTS: 1, TERRAIN_COARSE: 1 }));
    expect(f.tree.material.defines.TERRAIN_HEIGHTS).toBeUndefined();
    await Promise.resolve();
    expect(f.tree.heightSource).toBe(NO_HEIGHTS);
    f.session.update(48);
    expect(f.session.base).toBe(f.base);
    expect(f.status).toMatchObject({ terrain: 'usable', terrainAttached: 'true', heights: 'missing', terrainPack: pack });
    expect(f.base.spacing).toHaveBeenCalledWith(expect.closeTo(45, 5), 0);
    expect(f.message.textContent).toContain('approximate');
    expect(f.session.remainingBytes).toBe(BUDGET_BYTES - 128);
    f.session.update(100);
    expect(f.session.remainingBytes).toBe(BUDGET_BYTES / 4 - 128);
    expect(f.locks.request).toHaveBeenCalledTimes(1);
    expect(f.retry.hidden).toBe(false);
  });

  it('requires the last layer fade for sharpness and reports quality separately before starting the fine overlay', async () => {
    const fine = { update: vi.fn(), dispose: vi.fn() };
    const start = vi.fn(() => fine);
    const f = fixture(200, start);
    await load(f);
    Object.assign(f.base, { state: 'sharp', loadedLayers: 96, finestLevels: [0, 0, 0, 0, 0, 0] });
    f.session.update(48);
    expect(f.status.terrain).toBe('faces');
    f.session.update(348);
    expect(f.status).toMatchObject({ terrain: 'sharp', terrainLayers: '96', terrainMips: '0,0,0,0,0,0', terrainQuality: 'loading' });
    expect(start).not.toHaveBeenCalled();
    f.base.finished = f.base.qualityReady = true;
    f.session.update(364); f.session.update(380);
    expect(f.status).toMatchObject({ terrainQuality: 'ready', terrainFinished: 'true' });
    expect(start).toHaveBeenCalledTimes(1);
    expect(fine.update).toHaveBeenLastCalledWith(380, f.session.remainingBytes);
    f.canvas.dispatchEvent(new Event('webglcontextlost'));
    f.lifetime.abort();
    expect(fine.dispose).toHaveBeenCalledTimes(1);
    expect(f.base.dispose).toHaveBeenCalledTimes(1);
    expect(f.terminate).toHaveBeenCalledTimes(1);
    expect(f.tree.heightSource).toBe(NO_HEIGHTS);
    expect(f.controls.remove).toHaveBeenCalledTimes(1);
    expect(f.status.terrainAttached).toBeUndefined();
  });

  it('retains the terrain if only compressed colour is unavailable', async () => {
    const f = fixture();
    await load(f);
    vi.spyOn(ColourFaces, 'open').mockRejectedValue(new ColourUnavailable('unsupported', 'no S3TC'));
    await f.open.mock.calls[0][1]?.afterFaces?.();
    f.session.update(48);
    expect(f.status).toMatchObject({ terrainAttached: 'true', colour: 'unsupported' });
    expect(f.message.textContent).toContain('global imagery');
  });

  it('does not attach terrain if the candidate shader fails to link', async () => {
    const f = fixture();
    f.gl.getProgramParameter.mockReturnValue(false);
    await load(f);
    expect(f.status).toMatchObject({ terrain: 'error', terrainAttached: 'false' });
    expect(f.tree.heightSource).toBe(NO_HEIGHTS);
    expect(f.base.dispose).toHaveBeenCalledTimes(1);
    expect(f.message.textContent).toContain('shader');
  });

  it('detaches a previously published base on changed pack identity', async () => {
    const f = fixture();
    await load(f);
    const fetch = f.open.mock.calls[0][1]!.fetcher!;
    await expect(fetch('http://localhost/terrain/base/faces/f0.u16', {})).rejects.toThrow(TerrainPackChanged);
    expect(f.tree.heightSource).toBe(NO_HEIGHTS);
    expect(f.base.dispose).toHaveBeenCalledTimes(1);
    expect(f.status).toMatchObject({ terrain: 'error', terrainAttached: 'false' });
  });

  it('releases a delayed opening exactly once after teardown without writing stale status', async () => {
    const f = fixture();
    let finish!: (source: BaseHeights) => void;
    f.open.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await vi.waitFor(() => expect(f.open).toHaveBeenCalled());
    f.lifetime.abort();
    finish(f.base as unknown as BaseHeights);
    await Promise.resolve();
    expect(f.status.terrain).toBeUndefined();
    expect(f.base.dispose).toHaveBeenCalledTimes(1);
    expect(f.terminate).toHaveBeenCalledTimes(1);
  });
});
