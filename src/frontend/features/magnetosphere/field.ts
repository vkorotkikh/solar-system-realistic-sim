import { Vector3 } from 'three';

// IGRF-14 at 2025.0, fixed degree-one Gauss coefficients in nT.
// https://www.ngdc.noaa.gov/IAGA/vmod/coeffs/igrf14coeffs.txt
const G10 = -29350.0;
const G11 = -1410.3;
const H11 = 4545.5;

export const EARTH_RADIUS_KM = 6371.2;
export const EQUATORIAL_FIELD_NT = Math.hypot(G10, G11, H11);

/**
 * Geocentric north geomagnetic pole in the Earth mesh's local frame.
 * Both planet shaders put Greenwich on +Z, 90° E on +X and geographic
 * north on +Y. The moment therefore follows (h11, g10, g11) and points
 * south. Apply the mesh spin and parent tilt to get the world direction.
 */
export function northInBodyFrame(): Vector3 {
  return new Vector3(-H11, -G10, -G11).divideScalar(EQUATORIAL_FIELD_NT);
}

/**
 * Centered dipole field in nT, with position in Earth radii and unit north
 * in the same frame. Taking -grad V for degree one in IGRF-14, Eq. (1),
 * gives B = B_eq [north - 3 (north · r̂) r̂] / r³.
 * https://doi.org/10.1186/s40623-025-02360-0
 */
export function dipoleFieldNt(positionRe: Vector3, north: Vector3, out = new Vector3()): Vector3 {
  const r2 = positionRe.lengthSq();
  const scale = EQUATORIAL_FIELD_NT / r2 / Math.sqrt(r2);
  // The polar strength is twice the equatorial strength at the same radius.
  if (scale <= 0 || !Number.isFinite(2 * scale)) {
    throw new RangeError('Dipole field requires a finite, nonzero radius within numerical range');
  }
  const north2 = north.lengthSq();
  if (!Number.isFinite(north2) || Math.abs(north2 - 1) > 1e-6) {
    throw new RangeError('Geomagnetic north must be a finite unit vector');
  }

  const radial = 3 * north.dot(positionRe) / r2;
  return out.set(
    (north.x - radial * positionRe.x) * scale,
    (north.y - radial * positionRe.y) * scale,
    (north.z - radial * positionRe.z) * scale,
  );
}
