import { Matrix4, PerspectiveCamera, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { PlanetQuadtree } from '../quadtreeLOD';
import { direction, locate } from '../sim/cubeFaces';
import { HEIGHT_DECODE, NO_HEIGHTS, type HeightSource, type PatchRead } from '../terrain/heightSource';
import { LEAF, PatchSelection, RECORD, pack } from '../terrain/patches';
import { surfacePoint } from '../terrain/shape';
import { TILE_BUDGET, nodeId, tileId, type TileStore } from './cache';
import { readLocalTile } from './localTile.testSupport';
import type { DecodedTile, TileKey } from './reader';
import { demandFor, FineHeightSource } from './source';

const base: HeightSource = {
  ...NO_HEIGHTS, maxLevel: 9, surfaceSupportReady: true, decode: HEIGHT_DECODE,
  textures: [new Texture()], drawFaces: [0], spacing: () => 0.46,
  patch(_, level, x, y, out) {
    NO_HEIGHTS.patch(0, level, x, y, out);
    out.layer = 5; out.scaleU = out.scaleV = 0.02; out.offsetU = out.offsetV = 0.41;
  },
};
const data = (level: number): DecodedTile => ({
  heights: [new Uint16Array(264 ** 2).fill(40000)], flags: [new Uint8Array(264 ** 2).fill(3)],
  lowest: level === 9 ? -200 : -750, highest: level === 9 ? 8000 : 6200,
});
const patch = () => ({ texture: 0, layer: 0, level: 0, offsetU: 0, offsetV: 0, scaleU: 0, scaleV: 0, fade: 1 } as PatchRead & { ancestor?: PatchRead });

function fixture(options: { read?: (key: TileKey) => Promise<DecodedTile>; has?: (key: TileKey) => boolean; layers?: number } = {}) {
  const pairs: TileStore['pairs'][number][] = [];
  const store: TileStore = {
    pairs,
    grow() {
      if (pairs.length) return false;
      pairs.push({ heights: new Texture(), flags: new Texture(), layers: options.layers ?? 128 });
      return true;
    },
    fence: () => ({ poll: () => true, dispose() {} }),
    upload() {}, dispose() {},
  };
  const reads: Promise<DecodedTile>[] = [];
  const reader = {
    has: options.has ?? (() => true),
    read(k: TileKey) {
      const result = options.read?.(k) ?? Promise.resolve(data(k.level));
      reads.push(result);
      return result;
    },
    dispose() {},
  };
  const source = new FineHeightSource(base, reader, store);
  const selection = new PatchSelection();
  let camera: ArrayLike<number> = [0, 0, 6700];
  const view = (face: number, x: number, y: number) => {
    selection.count = 1;
    const centre = direction(face, x, y, 512);
    selection.leaves.set([face, x * 4 + 3, y * 4 + 2, 11, 0, ...surfacePoint(centre, 0), 6]);
  };
  const frame = async (ms: number) => {
    source.beginFrame(ms, TILE_BUDGET);
    source.selected(selection, camera);
    await Promise.allSettled(reads.splice(0));
  };
  const settle = async (lat: number, lon: number) => {
    const { face, i, j } = locate(lat, lon, 512);
    view(face, i, j);
    camera = surfacePoint(direction(face, i, j, 512), 15);
    for (let k = 0; k < 24; k++) await frame(k * 10);
    await frame(1000);
  };
  return { source, view, frame, settle, pairs, selection };
}

describe('visible terrain overlay', () => {
  it('orders projected sample error, shares ancestors and skips coarse patches and gaps', () => {
    const selection = new PatchSelection();
    selection.count = 4;
    selection.leaves.set([
      0, 1, 1, 7, 0, 0, 0, 6350, 100,
      0, 10, 3, 9, 0, 0, 0, 6350, 20,
      0, 11, 3, 9, 0, 0, 0, 6340, 20,
      0, 12, 3, 9, 0, 0, 0, 6310, 20,
    ]);
    const demand = demandFor(selection, [0, 0, 6800], k => k.x !== 12);
    expect(demand.size).toBe(4);
    expect(demand.get(nodeId(0, 9, 10, 3))!.priority).toBeGreaterThan(demand.get(nodeId(0, 9, 11, 3))!.priority);
    const { source } = fixture({ has: k => k.level === 8 });
    expect(source.canSplit(0, 9, 1, 1)).toBe(true);
    expect(source.canSplit(0, 10, 2, 2)).toBe(false);
  });

  it('draws base, L8 and L9 at the correct sub-rectangles with consecutive 300 ms fades and conservative bounds', async () => {
    const { source, view, frame, pairs } = fixture();
    view(0, 41, 22);
    const read = patch();
    const get = () => source.patch(0, 11, 167, 90, read);
    await frame(0);
    await frame(1);
    get();
    expect(read.layer).toBe(5);
    await frame(2);
    get();
    expect(read.fade).toBe(0);
    expect(read.ancestor).toMatchObject({ layer: 5, scaleU: 0.02, offsetU: 0.41 });
    expect(read.scaleU).toBe(32 / 264);
    expect(read.offsetU).toBe(244 / 264);
    expect(source.flags[read.texture]).toBe(pairs[0].flags);
    expect(source.coarse[read.texture]).toBe(base.textures[0]);
    await frame(152);
    get();
    expect(read.fade).toBe(0.5);
    await frame(302);
    get();
    expect(read.fade).toBe(0);
    expect(read.scaleU).toBe(64 / 264);
    expect(read.offsetU).toBe(228 / 264);
    expect(read.offsetV).toBe(164 / 264);
    expect(read.ancestor?.offsetU).toBe(244 / 264);
    expect(source.coarseFlags[read.texture]).toBe(pairs[0].flags);
    expect(source.coarseLevels(read.texture)).toEqual([0, 3]);
    expect(source.levels(read.texture)).toEqual([0, 3]);
    const range: number[] = [];
    source.bounds(0, 0, 0, 0, range);
    expect(range).toEqual([-0.75, 8]);
    source.solidBounds(0, 11, 167, 90, range);
    expect(range).toEqual([-0.75, 8]);
    await frame(452);
    get();
    expect(read.fade).toBe(0.5);
    await frame(602);
    get();
    expect(read.fade).toBe(1);
    source.patch(0, 7, 10, 5, read);
    expect(read.texture).toBe(0);
    expect(read.ancestor).toBeUndefined();
  });

  it('packs and binds the selected ancestor layer and UV across successive draws without leaking tile state', async () => {
    const { source, view, frame, pairs, selection } = fixture();
    view(0, 41, 22);
    for (const time of [0, 1, 2, 3, 4, 452]) await frame(time);
    const read = patch();
    source.patch(0, 11, 167, 90, read);
    const index = read.texture;
    selection.count = 2;
    selection.leaves.set([0, 0, 0, 7, 0, 0, 0, 6378, 25], LEAF);
    const records = source.textures.map(() => new Float32Array(RECORD));
    const counts = new Int32Array(records.length);
    pack(selection, source, new Matrix4().elements, records, counts, read);
    expect(counts[index]).toBe(1);
    expect(counts[0]).toBe(1);
    expect(records[index][15]).toBe(0.5);
    expect(records[index][16]).toBeCloseTo(32 / 264);
    expect(records[index][17]).toBeCloseTo(244 / 264);
    expect(records[index][18]).toBeCloseTo(84 / 264);
    expect(records[index][19]).toBe(source.cache.get(nodeId(0, 8, 20, 11))!.slot.layer);
    expect([...records[0].slice(16)]).toEqual([0, 0, 0, 0]);

    const tree = new PlanetQuadtree('earth', 1, new PerspectiveCamera());
    tree.setHeightSource(source);
    const mesh = tree.group.children[index];
    expect(mesh).toHaveProperty('geometry.attributes.aAncestor.offset', 16);
    const uniforms = tree.material.uniforms;
    // Three passes scene arguments that the texture-binding callback does not use.
    Reflect.apply(mesh.onBeforeRender, mesh, []);
    expect(uniforms.uTileFlags.value).toBe(pairs[0].flags);
    expect(uniforms.uCoarseFlags.value).toBe(pairs[0].flags);
    expect(uniforms.uHasCoarseFlags.value).toBe(1);
    Reflect.apply(tree.group.children[0].onBeforeRender, tree.group.children[0], []);
    expect(uniforms.uHasTileFlags.value).toBe(0);
    expect(uniforms.uHasCoarseFlags.value).toBe(0);
    tree.dispose();
    source.dispose();
  });

  it('retains the parent and contracts its ancestor bounds after a child is evicted', async () => {
    const { view, frame, source } = fixture({ layers: 2 });
    view(0, 41, 22);
    for (const time of [0, 1, 2, 3, 4, 610]) await frame(time);
    view(0, 40, 22);
    await frame(611);
    await frame(612);
    const read = patch(), range: number[] = [];
    source.patch(0, 9, 40, 22, read);
    expect(read.texture).toBeGreaterThan(0);
    expect(source.coarse[read.texture]).toBe(base.textures[0]);
    source.bounds(0, 8, 20, 11, range);
    expect(range).toEqual([-0.75, 6.2]);
    expect(source.cache.count).toBe(1);
  });

  it('keeps the camera on base spacing until fully faded, bordered samples agree, and restores it on loss', async () => {
    const { source, settle } = fixture();
    expect(source.spacing(0, 0)).toBe(0.46);
    await settle(0, 0);
    expect(source.spacing(0, 0)).toBe(0.098);
    // One tile east plus the navigation guard's outer node still has a seam proof.
    expect(source.spacing(0, 0.5)).toBe(0.098);
    expect(source.spacing(0, 1)).toBe(0.46);
    expect(source.sample(0, 0)).toMatchObject({ ocean: 0, inland: 1, filled: 1, adjusted: 0 });
    expect(source.sample(0, 0)?.solidKm).toBeCloseTo(20 * 20000 / 32767 - 11);
    source.dispose();
    expect(source.spacing(0, 0)).toBe(0.46);
    expect(source.sample(0, 0)).toBeUndefined();
  });

  it.each(['coverage', 'heights', 'flags'])('keeps base clearance for a local %s mismatch', async field => {
    const id = nodeId(0, 9, 256, 256);
    const { source, settle } = fixture({
      has: key => field !== 'coverage' || tileId(key) !== id,
      async read(key) {
        const result = data(key.level);
        if (tileId(key) === id && (field === 'flags' || field === 'heights')) result[field][0][0] = 0;
        return result;
      },
    });
    await settle(0, 0);
    expect(source.spacing(0, 0)).toBe(0.46);
    expect(source.sample(0, 0)).toBeUndefined();
  });

  it.skipIf(!process.env.TILE_TEST_DIR)('samples the T20 Everest maximum and Canyon profile from the near-eye cache', async () => {
    const everest = fixture({ read: readLocalTile });
    const lat = 27.988530442260945, lon = 86.92510828525272;
    await everest.settle(lat, lon);
    expect(everest.source.sample(lat, lon)?.solidKm).toBeCloseTo(8.718619, 5);
    const canyon = fixture({ read: readLocalTile });
    await canyon.settle(36.15, -112.1);
    const line = Array.from({ length: 3001 }, (_, i) => canyon.source.sample(36 + i / 10000, -112.10)!.solidKm);
    const river = Math.min(...line), rim = Math.max(...line.slice(0, line.indexOf(river) + 1));
    expect(Math.round((rim - river) * 1000)).toBe(1437);
  });
});
