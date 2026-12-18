// The CPU and generated GLSL both use shared/cube-faces.json. Face-local coordinates s, t run from
// -0.5 to 0.5. A texel (i, j) of a face of size n has its centre at
// s = (i + 0.5) / n - 0.5, t = (j + 0.5) / n - 0.5.
import layout from '../shared/cube-faces.json' with { type: 'json' };
import { surfaceUv } from '../surfaceUv';
import { surfacePoint, type Radii } from '../terrain/shape';

type V3 = readonly [number, number, number];
export interface Texel { face: number; i: number; j: number }
const DEG = Math.PI / 180;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

type Layout = typeof layout;
/**
 * Throws unless the layout is the one every reader assumes: version 1, gnomonic, six faces in id order, the atlas
 * six faces wide and one high, and each face's u and v unit and square with its origin at half u x v (the outward
 * axis, so no face is mirrored). The readers use these fields only through this check.
 */
export function checkLayout(l: Layout) {
  const fail = (why: string) => { throw new Error(`shared/cube-faces.json: ${why}`); };
  if (l.version !== 1 || l.mapping !== 'gnomonic') fail(`version ${l.version}, mapping ${l.mapping}: this reader knows version 1, gnomonic`);
  if (l.faces.length !== 6 || l.faces.some((f, k) => f.id !== k)) fail('the six faces must be listed in id order 0 to 5');
  if (l.atlas.width !== 6 * l.faceSize || l.atlas.height !== l.faceSize) fail('the atlas must be six faces wide and one face high');
  for (const f of l.faces) {
    const [o, u, v] = [f.origin, f.u, f.v] as unknown as V3[];
    const axis: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (dot(u, u) !== 1 || dot(v, v) !== 1 || dot(u, v) !== 0 || axis.some((a, c) => a / 2 !== o[c])) fail(`face ${f.id}: u, v and origin are not a right-handed unit frame`);
  }
}
checkLayout(layout);

export const FACE_SIZE = layout.faceSize;
const faces = layout.faces.map((f) => ({ origin: f.origin as unknown as V3, u: f.u as unknown as V3, v: f.v as unknown as V3 }));

/** The unit direction of face-local coordinates; s and t may lie outside the face. */
export function faceDirection(face: number, s: number, t: number): [number, number, number] {
  const { origin: o, u, v } = faces[face];
  const x = o[0] + s * u[0] + t * v[0], y = o[1] + s * u[1] + t * v[1], z = o[2] + s * u[2] + t * v[2];
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/** The unit direction of a texel's centre. */
export function direction(face: number, i: number, j: number, n = FACE_SIZE) {
  return faceDirection(face, (i + 0.5) / n - 0.5, (j + 0.5) / n - 0.5);
}

/** The face a direction falls on, the one whose axis it is most along (on an edge, the lower id), and its s, t. */
export function directionToFace(d: V3): { face: number; s: number; t: number } {
  let face = 0, along = -Infinity;
  faces.forEach((f, k) => { const a = 2 * dot(d, f.origin); if (a > along) { along = a; face = k; } });
  const { origin: o, u, v } = faces[face];
  const k = 0.5 / along, c: V3 = [d[0] * k - o[0], d[1] * k - o[1], d[2] * k - o[2]];
  return { face, s: dot(c, u), t: dot(c, v) };
}

const index = (x: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor((x + 0.5) * n)));
const locateDirection = (d: V3, n: number): Texel => { const { face, s, t } = directionToFace(d); return { face, i: index(s, n), j: index(t, n) }; };

/** Longitude brought into (-180, 180]: 180 and -180, or 0 and 360, are one meridian and must give one texel. */
export function wrapLongitude(lonDeg: number) {
  const l = lonDeg % 360;
  return l > 180 ? l - 360 : l <= -180 ? l + 360 : l;
}

/** The texel a place falls in. Longitude may be written any way (-180, 180 and 540 are one meridian). */
export function locate(latDeg: number, lonDeg: number, n = FACE_SIZE): Texel {
  // Unwrapped, sin(180 deg) and sin(-180 deg) differ in sign by 1e-16, and with an even n the 0, 90 and 180 deg
  // meridians lie on texel boundaries, so the two spellings landed one texel apart.
  const lat = latDeg * DEG, lon = wrapLongitude(lonDeg) * DEG;
  return locateDirection([Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)], n);
}

/** Latitude and longitude, degrees, of a texel's centre. */
export function latLon(face: number, i: number, j: number, n = FACE_SIZE): [number, number] {
  const [u, v] = surfaceUv(...direction(face, i, j, n));
  return [(v - 0.5) * 180, (u - 0.5) * 360];
}

/** Position in a field file: the atlas in row-major order, faces side by side, row 0 at t = -0.5. */
export function atlasIndex(face: number, i: number, j: number, n = FACE_SIZE) {
  return j * 6 * n + face * n + i;
}

/** The texel at (i, j) of a face where (i, j) may be one step outside it: found from the geometry, never a table. */
export function neighbour(face: number, i: number, j: number, n = FACE_SIZE): Texel {
  return locateDirection(direction(face, i, j, n), n);
}

/** Solid angle of a texel, steradians (the same on every face). */
export function cellSteradians(_face: number, i: number, j: number, n = FACE_SIZE) {
  const F = (a: number, b: number) => Math.atan((a * b) / Math.sqrt(1 + a * a + b * b));   // the face plane scaled to distance 1
  const a0 = 2 * (i / n - 0.5), a1 = 2 * ((i + 1) / n - 0.5), b0 = 2 * (j / n - 0.5), b1 = 2 * ((j + 1) / n - 0.5);
  return F(a1, b1) - F(a0, b1) - F(a1, b0) + F(a0, b0);
}

// Three-point Gauss-Legendre on [-1, 1], and a central difference for the derivatives of the surface.
const GAUSS = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]] as const;
const H = 1e-6;
function derivative(face: number, s: number, t: number, ds: number, dt: number, radii?: Radii): V3 {
  const p = surfacePoint(faceDirection(face, s + ds, t + dt), 0, radii), q = surfacePoint(faceDirection(face, s - ds, t - dt), 0, radii);
  return [(p[0] - q[0]) / (2 * H), (p[1] - q[1]) / (2 * H), (p[2] - q[2]) / (2 * H)];
}

/** Area of a texel on the ellipsoid (WGS84 unless other radii are given), km2. */
export function cellKm2(face: number, i: number, j: number, n = FACE_SIZE, radii?: Radii) {
  const h = 1 / n, s0 = i / n - 0.5, t0 = j / n - 0.5;
  let sum = 0;
  for (const [x, wx] of GAUSS) for (const [y, wy] of GAUSS) {
    const s = s0 + (h * (x + 1)) / 2, t = t0 + (h * (y + 1)) / 2;
    const a = derivative(face, s, t, H, 0, radii), b = derivative(face, s, t, 0, H, radii);
    sum += wx * wy * Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  }
  return (sum * h * h) / 4;
}

/** Lengths of a texel's four edges on the ellipsoid, km: left (low s), right, bottom (low t), top. */
export function edgeKm(face: number, i: number, j: number, n = FACE_SIZE, radii?: Radii): [number, number, number, number] {
  const h = 1 / n, s0 = i / n - 0.5, s1 = (i + 1) / n - 0.5, t0 = j / n - 0.5, t1 = (j + 1) / n - 0.5;
  const alongT = (s: number) => GAUSS.reduce((sum, [x, w]) => sum + w * Math.hypot(...derivative(face, s, t0 + (h * (x + 1)) / 2, 0, H, radii)), 0) * h / 2;
  const alongS = (t: number) => GAUSS.reduce((sum, [x, w]) => sum + w * Math.hypot(...derivative(face, s0 + (h * (x + 1)) / 2, t, H, 0, radii)), 0) * h / 2;
  return [alongT(s0), alongT(s1), alongS(t0), alongS(t1)];
}
