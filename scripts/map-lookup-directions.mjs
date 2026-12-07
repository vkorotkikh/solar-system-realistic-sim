// The directions whose map place the shader's surfaceUv must find, for the EGL test
// (planetShaderFragment.test.mjs). Ported from solar-system-realistic-earth (its task T15).
// Body-fixed frame of planetShaders.ts: +Y north, longitude 0 on +Z, east toward +X.

const DEG = Math.PI / 180;
const at = (latDeg, lonDeg) => [Math.cos(latDeg * DEG) * Math.sin(lonDeg * DEG), Math.sin(latDeg * DEG), Math.cos(latDeg * DEG) * Math.cos(lonDeg * DEG)];

/** 10,000 single-precision unit vectors from a fixed seed: the poles, places 0.001 and 0.1 degrees from
 * them, both sides of the 180 degree meridian, the band near 70 degrees where asin was worst on the
 * headless GPU, and the rest spread evenly over the sphere. */
export function mapLookupDirections() {
  const out = [[0, 1, 0], [0, -1, 0]];
  for (let k = 0; k < 12; k++) for (const lat of [89.999, -89.999, 89.9, -89.9, 70, -70]) out.push(at(lat, k * 30 - 165));
  for (const lon of [180, 179.999, -179.999, 179.9, -179.9]) for (const lat of [-60, -30, 0, 30, 60]) out.push(at(lat, lon));
  let seed = 20261206;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  while (out.length < 10_000) {
    const y = random() * 2 - 1, lon = (random() * 2 - 1) * Math.PI, r = Math.sqrt(1 - y * y);
    out.push([r * Math.sin(lon), y, r * Math.cos(lon)]);
  }
  return out.map((d) => d.map(Math.fround));
}

/** Worst error, in radians, of map coordinates [u, v] against the exact latitude and longitude of each
 * direction, worked out in double precision (latitude with asin, a different formula from the
 * shader's). Longitude is not scored where it is undefined (exactly at a pole). */
export function worstMapError(directions, uvs) {
  let latitude = 0, longitude = 0, worstAt = null;
  directions.forEach(([x, y, z], i) => {
    const [u, v] = uvs[i];
    const lat = Math.asin(y / Math.hypot(x, y, z)), lon = Math.atan2(x, z);
    const dLat = Math.abs((v - 0.5) * Math.PI - lat);
    if (dLat > latitude) { latitude = dLat; worstAt = [x, y, z]; }
    if (x !== 0 || z !== 0) {
      const d = (u - 0.5) * 2 * Math.PI - lon;
      longitude = Math.max(longitude, Math.abs(d - 2 * Math.PI * Math.round(d / (2 * Math.PI))));
    }
  });
  return { latitude, longitude, worstLatitudeAt: worstAt };
}
