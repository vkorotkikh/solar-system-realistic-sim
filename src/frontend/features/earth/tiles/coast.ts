import { blendSurface, decodeSurface, type SurfaceSample } from '../terrain/surfaceSampling';
import type { DecodedTile } from './decoder';

/** Present-day T22. The two coverage channels are independent of elevation.
 * For example, a lake below sea level stays below sea level and reflects the Sun. */
export type CoastSample = readonly [heightKm: number, wet: number, ocean: number];
export interface CoastReference { bed: number; top: number; spillTop: number; lake: number }

/** GEBCO's low bit also occurs on ice and dry depressions. Only the approximate
 * fallback uses it directly. Reference values are metres, north-first. */
export function baseCoast([solid, proxy, flag]: SurfaceSample, reference?: CoastReference): CoastSample {
  if (!reference) return [proxy, flag, flag];
  if (reference.spillTop < 0) return [0, 1, 1];
  if (reference.top > reference.bed) return [solid, 0, 0];
  return reference.lake > 0.5 ? [proxy, 1, 0] : [solid, 0, 0];
}

/** T20 uses the height bit for ocean only. Inland water retains the measured
 * elevation. Fill and shore adjustment are quality metadata. Union the two
 * water bits BEFORE interpolation: independent 2-of-4 ties can set both. */
export function tileCoast([, height, ocean]: SurfaceSample, flags: number): CoastSample {
  return [height, ocean | (flags & 1), ocean];
}

export function sampleTileCoast(tile: Pick<DecodedTile, 'heights' | 'flags'>, u: number, v: number, lod = 0): CoastSample {
  const atLevel = (k: number) => {
    const words = tile.heights[k], flags = tile.flags[k], n = Math.sqrt(words.length);
    const x = u * n - 0.5, y = v * n - 0.5, i = Math.floor(x), j = Math.floor(y);
    const clamp = (p: number) => Math.min(n - 1, Math.max(0, p));
    const at = (dx: number, dy: number) => {
      const index = clamp(j + dy) * n + clamp(i + dx);
      return tileCoast(decodeSurface(words[index]), flags[index]);
    };
    return blendSurface(blendSurface(at(0, 0), at(1, 0), x - i), blendSurface(at(0, 1), at(1, 1), x - i), y - j);
  };
  const level = Math.max(0, Math.min(lod, tile.heights.length - 1)), lo = Math.floor(level);
  return level === lo ? atLevel(lo) : blendSurface(atLevel(lo), atLevel(lo + 1), level - lo);
}

/** The reference is sampled only for the GEBCO endpoint. Each endpoint has
 * its own water rule, including during a GEBCO -> L8 -> L9 transition. */
export const coastGLSL = /* glsl */`
vec3 tileCoast(highp sampler2DArray heights, highp sampler2DArray flags, ivec3 p, int level) {
    vec3 s = decodeSurface(texelFetch(heights, p, level).r);
    float inland = mod(floor(texelFetch(flags, p, level).r * 255.0 + 0.5), 2.0);
    return vec3(s.y, max(s.z, inland), s.z);
}
vec3 tileCoastLevel(highp sampler2DArray heights, highp sampler2DArray flags, vec3 uv, int level) {
    ivec2 size = textureSize(heights, level).xy;
    vec2 at = uv.xy * vec2(size) - 0.5;
    ivec2 lo = ivec2(floor(at));
    ivec2 p = clamp(lo, ivec2(0), size - 1), q = clamp(lo + 1, ivec2(0), size - 1);
    int layer = int(uv.z + 0.5);
    vec3 a = tileCoast(heights, flags, ivec3(p, layer), level);
    vec3 b = tileCoast(heights, flags, ivec3(q.x, p.y, layer), level);
    vec3 c = tileCoast(heights, flags, ivec3(p.x, q.y, layer), level);
    vec3 d = tileCoast(heights, flags, ivec3(q, layer), level);
    vec2 f = fract(at);
    return blendSurface(blendSurface(a, b, f.x), blendSurface(c, d, f.x), f.y);
}
vec3 coastEndpoint(highp sampler2DArray heights, highp sampler2DArray flags, float hasFlags,
                   vec3 uv, float lod, vec2 loaded, vec3 direction) {
    if (hasFlags > 0.5) {
        float level = clamp(lod, loaded.x, loaded.y);
        int lo = int(floor(level));
        vec3 a = tileCoastLevel(heights, flags, uv, lo);
        if (fract(level) == 0.0) return a;
        return blendSurface(a, tileCoastLevel(heights, flags, uv, lo + 1), fract(level));
    }
    vec3 s = sampleSurface(heights, uv, lod, loaded);
#ifdef PLANET_EARTH_HEIGHTS
    vec2 mapCoord = surfaceUv(direction);
    vec4 grid = sampleHeights(uEarthHeights, mapCoord);
    bool sea = isSea(grid);
    float lake = grid.g > grid.r ? 0.0 : sampleLake(uInlandWater, mapCoord);
    return vec3(drawnHeightKm(s, sea, lake), sea || lake > 0.5 ? 1.0 : 0.0, sea ? 1.0 : 0.0);
#else
    return s.yzz;
#endif
}
vec3 drawCoast(vec3 direction, vec3 uv, vec3 ancestorUv, vec2 state, float ancestorLod) {
    vec3 fine = coastEndpoint(uHeights, uTileFlags, uHasTileFlags, uv, state.x, uSeaLevels, direction);
#ifdef TERRAIN_COARSE
    if (uUseCoarse > 0.5 && state.y < 1.0) {
        vec3 parent = coastEndpoint(uCoarseHeights, uCoarseFlags, uHasCoarseFlags, ancestorUv,
                                    ancestorLod, uCoarseLevels, direction);
        return blendSurface(parent, fine, state.y);
    }
#endif
    return fine;
}
`;
