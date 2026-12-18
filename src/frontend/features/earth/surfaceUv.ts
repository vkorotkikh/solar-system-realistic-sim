/**
 * The CPU twin of the shader's `surfaceUv` (planetShaders.ts): a body-fixed direction of any length
 * (+Y north, longitude 0 on +Z, east toward +X) to its place on the equirectangular maps, u from
 * longitude and v from latitude, both 0 to 1. The one TypeScript implementation of "direction to
 * latitude and longitude": other modules import it rather than write it again.
 * Latitude comes from atan, not asin, so it keeps its precision near the poles.
 */
export function surfaceUv(x: number, y: number, z: number): [u: number, v: number] {
  return [Math.atan2(x, z) / (2 * Math.PI) + 0.5, Math.atan2(y, Math.hypot(x, z)) / Math.PI + 0.5];
}
