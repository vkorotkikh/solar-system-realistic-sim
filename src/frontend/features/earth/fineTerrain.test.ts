import { PerspectiveCamera, Texture, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startFineTerrain } from './fineTerrain';
import { PlanetQuadtree } from './quadtreeLOD';
import type { BaseHeights } from './terrain/baseHeights';
import { NO_HEIGHTS } from './terrain/heightSource';
import { TILE_BUDGET } from './tiles/cache';
import { TileReader } from './tiles/reader';
import { FineHeightSource } from './tiles/source';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture(error?: Error) {
  vi.stubGlobal('location', { href: 'https://example.org/?workspace=earth' });
  const abort = new AbortController();
  const canvas = { dataset: {} } as HTMLCanvasElement;
  const renderer = { getContext: () => ({ getParameter: () => 0 }) } as unknown as WebGLRenderer;
  const tree = new PlanetQuadtree('earth', 1, new PerspectiveCamera());
  const base = {
    ...NO_HEIGHTS, surfaceSupportReady: true, textures: [new Texture()], drawFaces: [0], spacing: () => 0.46,
  } as unknown as BaseHeights;
  tree.setHeightSource(base);
  const reader = { dispose: vi.fn(), has: () => true, read: async () => new Promise(() => {}) };
  const open = vi.spyOn(TileReader, 'open');
  if (error) open.mockRejectedValue(error);
  else open.mockResolvedValue(reader as unknown as TileReader);
  const session = startFineTerrain(renderer, tree, base, canvas, abort.signal, 'pack');
  stops.push(() => { session.dispose(); tree.dispose(); });
  return { open, reader, abort, tree, base, session, status: canvas.dataset };
}

describe('optional Earth terrain stream', () => {
  it.each([
    ['Fine terrain not installed', 'not-installed'],
    ['Unknown format', 'error'],
  ])('preserves base draws when opening fails with %s', async (reason, state) => {
    const { tree, base, session, status } = fixture(new Error(reason));
    await vi.waitFor(() => expect(status.fineTerrain).toBe(state));
    session.update(0, TILE_BUDGET);
    expect(tree.heightSource).toBe(base);
    session.dispose();
    expect(status).toEqual({});
  });

  it('activates once at a frame boundary and uses the base again after GPU refusal', async () => {
    const { open, reader, tree, base, session, status } = fixture();
    await Promise.resolve();
    expect(tree.heightSource).toBe(base);
    session.update(1, TILE_BUDGET);
    const source = tree.heightSource as FineHeightSource;
    expect(source).toBeInstanceOf(FineHeightSource);
    session.update(2, TILE_BUDGET);
    expect(open).toHaveBeenCalledExactlyOnceWith('https://example.org/terrain/tiles/', expect.any(AbortSignal), 'pack');
    expect(tree.heightSource).toBe(source);
    expect(status.tileCapacity).toBe('0');
    tree.selection.count = 1;
    tree.selection.leaves.set([0, 1, 2, 9, 0, 0, 0, 6300, 20]);
    source.selected(tree.selection, [0, 0, 6900]);
    session.update(3, TILE_BUDGET);
    expect(tree.heightSource).toBe(base);
    expect(reader.dispose).toHaveBeenCalledOnce();
    expect(status.fineTerrain).toBe('error');
    expect(status.tileCapacity).toBeUndefined();
  });

  it('discards an inventory resolving after teardown and ignores subsequent updates', async () => {
    const { abort, reader, tree, base, session, status } = fixture();
    abort.abort();
    await Promise.resolve();
    session.update(5, TILE_BUDGET);
    expect(tree.heightSource).toBe(base);
    expect(reader.dispose).toHaveBeenCalledOnce();
    expect(status).toEqual({});
  });
});
