/**
 * Standalone idealized solar wind diagnostics. The renderer takes arm speeds
 * and fluxes from backend Parker snapshots. These functions do not drive it.
 * Invalid physical inputs throw RangeError.
 */
import { auPerDayToKmPerSec } from '../../../constants';

// Sidereal Carrington rotation as in the backend's Parker model.
// https://fits.gsfc.nasa.gov/wcs/coordinates.pdf#page=3
const OMEGA_AU_KMS = auPerDayToKmPerSec(2 * Math.PI / 25.38);

// Midpoints of the original 350–450 and 650–800 km/s bands. Ulysses observed
// slow streamer and fast polar wind near minimum. The blend is illustrative.
// https://doi.org/10.1029/2001GL014471
const SLOW_KMS = 400;
const FAST_KMS = 725;

// Set the total equatorial field to 5 nT at 1 AU for a 400 km/s wind
// (Laitinen et al., Eq. 2.2). Keep radial flux independent of speed and latitude.
// https://inspirehep.net/files/2fc69c73c240ee83c4f0f3ff5e13abd4#page=3
// https://ntrs.nasa.gov/citations/20050000191
const RADIAL_FIELD_1AU_NT = 5 / Math.hypot(1, OMEGA_AU_KMS / SLOW_KMS);

function checkLatitude(latRad: number): void {
  if (!Number.isFinite(latRad) || Math.abs(latRad) > Math.PI / 2) {
    throw new RangeError('Latitude must be in radians between −π/2 and π/2');
  }
}

function checkActivity(activity: number): void {
  if (!Number.isFinite(activity) || activity < 0 || activity > 1) {
    throw new RangeError('Solar activity must be between 0 and 1');
  }
}

// tan ψ = Ω r cos(latitude) / v, the magnitude of Bφ / Br.
function spiralTangent(rAu: number, latRad: number, speedKms: number): number {
  checkLatitude(latRad);
  if (!Number.isFinite(rAu) || !Number.isFinite(speedKms) || rAu <= 0 || speedKms <= 0) {
    throw new RangeError('Parker distance and speed must be positive and finite');
  }
  if (Math.abs(latRad) === Math.PI / 2) return 0;
  return OMEGA_AU_KMS * rAu * Math.cos(latRad) / speedKms;
}

/** Unsigned angle from the radial direction in radians. */
export function parkerSpiralAngle(rAu: number, latRad: number, speedKms: number): number {
  return Math.atan(spiralTangent(rAu, latRad, speedKms));
}

/** Representative wind speed in km/s. Fast polar wind recedes with activity. */
export function solarWindSpeed(latRad: number, activity: number): number {
  checkLatitude(latRad);
  checkActivity(activity);
  const transitionLat = 0.35 + activity * 0.5;
  const latMix = Math.min(1, Math.max(0, (Math.abs(latRad) - transitionLat + 0.1) / 0.2));
  const fastFraction = latMix * (1 - activity * 0.7);
  return SLOW_KMS + (FAST_KMS - SLOW_KMS) * fastFraction;
}

/** Parker field components and magnitude in nT for one outward-polarity sector. */
export function interplanetaryMagneticField(
  rAu: number,
  latRad: number,
  speedKms: number
): { Br: number; Bphi: number; Bmag: number } {
  const tangent = spiralTangent(rAu, latRad, speedKms);
  const Br = RADIAL_FIELD_1AU_NT / (rAu * rAu);
  const Bphi = tangent === 0 ? 0 : -Br * tangent;
  const Bmag = Math.hypot(Br, Bphi);
  if (!Number.isFinite(Bmag) || Br === 0) throw new RangeError('Field outside numeric range');
  return { Br, Bphi, Bmag };
}

/**
 * Latitude profile at 1 AU. The density is dimensionless, normalized to one
 * for slow wind, with constant number flux across bands. Angles are radians.
 */
export function generateWindProfile(
  activity: number,
  numBands = 12
): Array<{ latRad: number; speed: number; density: number; spiralAngle: number }> {
  checkActivity(activity);
  // Bound the allocation for this in-memory profile.
  if (!Number.isInteger(numBands) || numBands < 0 || numBands > 65_536) {
    throw new RangeError('Latitude band count must be an integer from 0 through 65536');
  }
  return Array.from({ length: numBands }, (_, i) => {
    const latRad = numBands === 1 ? 0 : (i / (numBands - 1) - 0.5) * Math.PI;
    const speed = solarWindSpeed(latRad, activity);
    return { latRad, speed, density: SLOW_KMS / speed, spiralAngle: parkerSpiralAngle(1, latRad, speed) };
  });
}

/**
 * Proton-only momentum flux ρv² in nPa. The OMNI flow-pressure convention
 * also allows alpha particles, which are omitted in this two-input helper.
 * https://omniweb.gsfc.nasa.gov/html/ow_data.html (field 29)
 * https://physics.nist.gov/cgi-bin/cuu/Value?mp (CODATA 2022)
 */
export function windDynamicPressure(densityCm3: number, speedKms: number): number {
  if (!Number.isFinite(densityCm3) || !Number.isFinite(speedKms) || densityCm3 < 0 || speedKms < 0) {
    throw new RangeError('Proton density and wind speed must be finite and nonnegative');
  }
  const protonMassKg = 1.67262192595e-27;
  const pressure = protonMassKg * 1e6 * densityCm3 * (speedKms * 1000) ** 2 * 1e9;
  if (!Number.isFinite(pressure)) throw new RangeError('Pressure outside numeric range');
  return pressure;
}

/** Latitude-only coronal-hole proxy in km/s. No longitude or topology is inferred. */
export function solarWindSpeedWithHoles(
  latRad: number,
  activity: number,
  coronalHoles: Array<{ center_lat_rad: number; extent_lat_rad: number }> | null
): number {
  if (!coronalHoles?.length) return solarWindSpeed(latRad, activity);
  checkLatitude(latRad);
  checkActivity(activity);
  let inside = false;
  for (const hole of coronalHoles) {
    checkLatitude(hole?.center_lat_rad);
    const extent = hole.extent_lat_rad;
    if (!Number.isFinite(extent) || extent <= 0 || extent > Math.PI) {
      throw new RangeError('Coronal hole latitude extent must be in (0, π]');
    }
    if (Math.abs(latRad - hole.center_lat_rad) < extent) inside = true;
  }
  return inside ? FAST_KMS : SLOW_KMS;
}
