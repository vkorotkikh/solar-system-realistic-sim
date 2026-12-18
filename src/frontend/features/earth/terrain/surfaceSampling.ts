/** Heights are in km. The packed sea bit controls the water proxy and cannot
 * distinguish individual water bodies, land or ice. */
export const SURFACE_SAMPLING = 'solid-water-proxy-v1';
export const SURFACE_BOUNDS = 'surface-support-v1';
export type SurfaceSample = readonly [solidKm: number, waterProxyKm: number, seaCoverage: number];
export interface PackedLevel { width: number; height: number; words: ArrayLike<number> }

export function decodeSurface(word: number): SurfaceSample {
  const sea = word & 1, solid = (word >>> 1) * (20 / 32767) - 11;
  return [solid, sea ? 0 : solid, sea];
}
export function blendSurface(a: SurfaceSample, b: SurfaceSample, amount: number): SurfaceSample {
  if (amount <= 0) return a;
  if (amount >= 1) return b;
  return [a[0] * (1 - amount) + b[0] * amount, a[1] * (1 - amount) + b[1] * amount, a[2] * (1 - amount) + b[2] * amount];
}
/** Exact texel reads, clamp-to-edge, bilinear at uv*size-.5; trilinear between loaded integer levels. */
export function sampleSurface(levels: readonly PackedLevel[], u: number, v: number, lod: number, finest = 0, coarsest = levels.length - 1): SurfaceSample {
  if (!Number.isInteger(finest) || !Number.isInteger(coarsest) || finest < 0 || coarsest < finest || coarsest >= levels.length || !Number.isFinite(lod + u + v)) throw new RangeError('Invalid surface sampling state');
  const atLevel = (level: number) => {
    const { width, height, words } = levels[level];
    const x = u * width - 0.5, y = v * height - 0.5, x0 = Math.floor(x), y0 = Math.floor(y);
    const at = (dx: number, dy: number) => decodeSurface(words[Math.max(0, Math.min(height - 1, y0 + dy)) * width + Math.max(0, Math.min(width - 1, x0 + dx))]);
    return blendSurface(blendSurface(at(0, 0), at(1, 0), x - x0), blendSurface(at(0, 1), at(1, 1), x - x0), y - y0);
  };
  const level = Math.max(finest, Math.min(coarsest, lod)), lo = Math.floor(level), hi = Math.min(coarsest, lo + 1);
  return blendSurface(atLevel(lo), atLevel(hi), level - lo);
}

/** The same triple, filter and endpoint branches used by production geometry, normals and GPU probes. */
export const surfaceSamplingGLSL = /* glsl */`
vec3 decodeSurface(float normalizedWord) {
    float word = floor(normalizedWord * 65535.0 + 0.5);
    float sea = mod(word, 2.0);
    float solid = floor(word * 0.5) * (20.0 / 32767.0) - 11.0;
    return vec3(solid, sea > 0.5 ? 0.0 : solid, sea);
}
vec3 blendSurface(vec3 a, vec3 b, float amount) {
    if (amount <= 0.0) return a;
    if (amount >= 1.0) return b;
    return mix(a, b, amount);
}
vec3 surfaceLevel(highp sampler2DArray source, vec3 uv, int level) {
    ivec2 size = textureSize(source, level).xy;
    vec2 at = uv.xy * vec2(size) - 0.5;
    ivec2 lo = ivec2(floor(at));
    vec2 f = fract(at);
    int layer = int(uv.z + 0.5);
    vec3 a = decodeSurface(texelFetch(source, ivec3(clamp(lo, ivec2(0), size - 1), layer), level).r);
    vec3 b = decodeSurface(texelFetch(source, ivec3(clamp(lo + ivec2(1, 0), ivec2(0), size - 1), layer), level).r);
    vec3 c = decodeSurface(texelFetch(source, ivec3(clamp(lo + ivec2(0, 1), ivec2(0), size - 1), layer), level).r);
    vec3 d = decodeSurface(texelFetch(source, ivec3(clamp(lo + ivec2(1), ivec2(0), size - 1), layer), level).r);
    return blendSurface(blendSurface(a, b, f.x), blendSurface(c, d, f.x), f.y);
}
vec3 sampleSurface(highp sampler2DArray source, vec3 uv, float lod, vec2 loaded) {
    float level = clamp(lod, loaded.x, loaded.y);
    int lo = int(floor(level)), hi = min(int(loaded.y), lo + 1);
    vec3 a = surfaceLevel(source, uv, lo);
    if (lo == hi || fract(level) == 0.0) return a;
    return blendSurface(a, surfaceLevel(source, uv, hi), fract(level));
}
`;
