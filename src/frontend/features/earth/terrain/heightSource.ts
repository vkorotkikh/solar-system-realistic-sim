import type { Texture } from 'three';
import type { PatchSelection } from './patches';

/** What a source answers for one patch; the tree packs it into the instance record (patches.ts). */
export interface PatchRead {
  /** Index into `textures`: patches reading the same texture are drawn in one instanced call. */
  texture: number;
  layer: number;
  /** The patch's own coordinates (each -0.5 to 0.5) to the texture's: uv = xy * scale + offset. */
  scaleU: number; scaleV: number; offsetU: number; offsetV: number;
  /** Texture level whose samples are as far apart as the patch's vertices. */
  level: number;
  /** For a draw with a coarse texture: how much of this texture shows over the coarse one, 0 to 1 (a 460 m layer fades in as it arrives). */
  fade: number;
  /** The loaded ancestor used while a finer tile arrives. Its rectangle is square. */
  ancestor?: PatchRead;
}

export interface HeightSource {
  /** Versioned identity of immutable source outputs plus derived support, when certified. */
  readonly surfaceIdentity?: string;
  /** Every face has the loaded endpoints required by localized support metadata. */
  readonly surfaceSupportReady?: boolean;
  /** The deepest mesh level worth drawing over this data. */
  readonly maxLevel: number;
  /** Limit subdivision over gaps in the coverage map. */
  canSplit?(face: number, level: number, x: number, y: number): boolean;
  /** Prioritize the actual visible leaves before packing this frame's draws. */
  selected?(selection: PatchSelection, camera: ArrayLike<number>): void;
  /** The lowest and highest height, km, anywhere inside node (face, level, x, y): out[0] and out[1]. */
  bounds(face: number, level: number, x: number, y: number, out: { [index: number]: number }): void;
  /** Km between height samples under a place (degrees). */
  spacing(latDeg: number, lonDeg: number): number;
  /** One instanced draw each; a texture may appear in more than one entry. None: the shader reads no heights. */
  readonly textures: readonly Texture[];
  /** Copernicus flags for draws that use a tile at either endpoint. */
  readonly flags?: readonly (Texture | undefined)[];
  readonly coarseFlags?: readonly (Texture | undefined)[];
  /** Optional face id per draw. Omit for sources whose draws span faces; those keep the global colour map. */
  readonly drawFaces?: readonly number[];
  /**
   * Optional, one entry per `textures` entry: the coarser texture that draw's patches morph and fade toward
   * (the whole face under its 460 m layers). Read at level 0 via `coarseMap` unless a patch supplies its own ancestor.
   */
  readonly coarse?: readonly (Texture | undefined)[];
  /** A face's (s + 0.5, t + 0.5) to the coarse textures' uv: uv = st * [0, 1] + [2, 3]. */
  readonly coarseMap?: readonly [number, number, number, number];
  /** The finest loaded level and the coarsest level of each `textures` entry, for exact reads of the sea bit; [0, 0] if absent. */
  levels?(texture: number): readonly [finest: number, coarsest: number];
  /** Loaded endpoints of the coarse texture, if present. */
  coarseLevels?(texture: number): readonly [finest: number, coarsest: number];
  /** Optional raw solid range, retaining negative bathymetry; distinct from displayed proxy bounds. */
  solidBounds?: HeightSource['bounds'];
  /** True certifies no packed GEBCO sea flag in this node's complete render support.
   * This flag alone cannot identify land or exclude inland water. */
  noPackedSeaSupport?(face: number, level: number, x: number, y: number): boolean;
  /** A texture sample to km: sample * decode[0] + decode[1]. */
  readonly decode: readonly [number, number];
  /** Which texture, layer, rectangle and level node (face, level, x, y) reads. */
  patch(face: number, level: number, x: number, y: number, out: PatchRead): void;
}

/** Smooth WGS84 ellipsoid drawn whenever measured terrain is unavailable. */
export const NO_HEIGHTS: HeightSource = {
  maxLevel: 7,
  bounds(_face, _level, _x, _y, out) { out[0] = 0; out[1] = 0; },
  spacing: () => Infinity,
  textures: [],
  decode: [0, 0],
  patch(_face, _level, _x, _y, out) {
    out.texture = 0; out.layer = 0; out.scaleU = 0; out.scaleV = 0; out.offsetU = 0; out.offsetV = 0; out.level = 0; out.fade = 1;
  },
};

/** R16 encoding before normalization: (round((metres + 11000) / 20000 * 32767) << 1) | sea. */
export const HEIGHT_DECODE: readonly [number, number] = [(65535 / 2 / 32767) * 20, -11];
