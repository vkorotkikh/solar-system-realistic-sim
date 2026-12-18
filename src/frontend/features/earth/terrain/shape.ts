/** The radii of an ellipsoid of revolution, in km. */
export interface Radii { equatorialKm: number; polarKm: number }
export const WGS84: Radii = { equatorialKm: 6_378.137, polarKm: 6_356.752 };
type Vec3Out = { [index: number]: number };

/**
 * The unit direction `n` in the body frame (+Y north) is the local vertical. The result is the
 * point on the ellipsoid whose surface normal is `n`, raised by `heightKm` along `n`.
 * With equal radii it is a sphere. Latitude is taken from `n`, never from the result: the two differ
 * by up to 0.19 degrees (21 km). The GLSL twin is `shapeGLSL` below.
 * Pass `out` to write into a reused array.
 */
export function surfacePoint<T extends Vec3Out = [number, number, number]>(
  n: ArrayLike<number>, heightKm = 0, radii: Radii = WGS84, out: T = [0, 0, 0] as unknown as T): T {
  const a2 = radii.equatorialKm ** 2, b2 = radii.polarKm ** 2;
  const x = n[0], y = n[1], z = n[2];
  const q = Math.sqrt(x * x * a2 + y * y * b2 + z * z * a2);
  out[0] = x * (a2 / q + heightKm); out[1] = y * (b2 / q + heightKm); out[2] = z * (a2 / q + heightKm);
  return out;
}

/**
 * The inverse of `surfacePoint`: the local vertical through a position and the height along it
 * (Bowring's method, one step: under a millimetre from -11 to +9 km). For points near the surface;
 * far out in space it is approximate. Pass `out` to write into a reused object.
 */
export function geodetic(p: ArrayLike<number>, radii: Radii = WGS84,
  out: { n: Vec3Out; heightKm: number } = { n: [0, 0, 0], heightKm: 0 }): { n: [number, number, number]; heightKm: number } {
  const a = radii.equatorialKm, b = radii.polarKm;
  const e2 = 1 - (b * b) / (a * a), ep2 = (a * a) / (b * b) - 1;
  const r = Math.hypot(p[0], p[2]); // distance from the axis
  const theta = Math.atan2(p[1] * a, r * b);
  const lat = Math.atan2(p[1] + ep2 * b * Math.sin(theta) ** 3, r - e2 * a * Math.cos(theta) ** 3);
  const sin = Math.sin(lat), cos = Math.cos(lat);
  out.heightKm = r * cos + p[1] * sin - a * Math.sqrt(1 - e2 * sin * sin);
  if (r === 0) { out.n[0] = 0; out.n[1] = Math.sign(p[1]) || 1; out.n[2] = 0; }
  else { out.n[0] = (cos * p[0]) / r; out.n[1] = sin; out.n[2] = (cos * p[2]) / r; }
  return out as { n: [number, number, number]; heightKm: number };
}

const a2 = WGS84.equatorialKm ** 2, b2 = WGS84.polarKm ** 2;
/**
 * The GLSL twin of `surfacePoint`, written from the same radii. `surfaceStep` gives
 * surfacePoint(n0 + delta) - surfacePoint(n0) from small terms only, so a vertex can be placed
 * relative to its patch centre in single precision (0.19 mm at mesh level 13, against 1.1 m when two
 * large positions are subtracted).
 */
export const shapeGLSL = /* glsl */`
const vec3 SHAPE_D = vec3(${a2}, ${b2}, ${a2}); // diag(a^2, b^2, a^2), km^2
vec3 surfacePoint(vec3 n, float heightKm) {
    return SHAPE_D * n * inversesqrt(dot(n, SHAPE_D * n)) + heightKm * n;
}
// q^2 - q0^2 = (n + n0) . D delta, with q = sqrt(n . D n): no difference of two large numbers.
vec3 surfaceStep(vec3 n0, vec3 delta) {
    vec3 n = n0 + delta;
    float q0 = sqrt(dot(n0, SHAPE_D * n0));
    float q = sqrt(dot(n, SHAPE_D * n));
    float dq2 = dot(n + n0, SHAPE_D * delta);
    return SHAPE_D * delta / q - SHAPE_D * n0 * (dq2 / (q * q0 * (q + q0)));
}
`;
