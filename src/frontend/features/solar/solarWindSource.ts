import { clampUnit, finiteOrNull, type SolarPhysicsStateLike } from './solarFeatureBlending';

// Display choices. Each arm represents an equal solid angle. A full buffer
// corresponds to 16 protons/cm³ at 1 AU, above the synthetic model's range.
const FULL_BUFFER_DENSITY_CM3 = 16;
const CONE_COS = Math.cos(10 * Math.PI / 180);

interface WindArm {
  lon: number;
  sinLat: number;
  cosLat: number;
  kms: number;
  density: number;
  cumulativeDensity: number;
}

// Hash independent channels by slot so a different draw count preserves the
// previous prefix. None of this scatter alters an arm's physical wind speed.
function unitSample(key: number): number {
  let x = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000;
}

function armDensity(line: Record<string, unknown>, kms: number): number | null {
  const flux = line.proton_flux_1au_m2_s;
  const density = line.proton_density_1au_cm3;
  // Legacy snapshots predate flux metadata. Use equal launch weights there,
  // with a display reference of 6 protons/cm³ at 400 km/s.
  if (flux === undefined && density === undefined) return 6 * 400 / kms;
  const n = finiteOrNull(density);
  const f = finiteOrNull(flux);
  if (n === null || f === null || n <= 0 || f <= 0) return null;
  // n [cm⁻³] = F [m⁻² s⁻¹] / v [km/s] × 10⁻⁹.
  const inferred = f / kms * 1e-9;
  return Math.abs(inferred - n) <= 1e-6 * n ? n : null;
}

/**
 * Sample directions at the snapshot epoch. For a fixed radial span a parcel
 * spends time proportional to 1/v in the scene. Weight the population by
 * F/v (density), so the steady crossing rate is proportional to proton flux F.
 * Sizes, brightnesses and angular width are illustrative.
 */
export function createSolarWindSource(physicsState: SolarPhysicsStateLike | null | undefined, capacity: number) {
  const lines = physicsState?.heliosphere?.parker_spiral?.lines;
  if (!Array.isArray(lines) || !Number.isSafeInteger(capacity) || capacity < 1) return null;
  const arms: WindArm[] = [];
  let totalDensity = 0;
  const grid = physicsState?.heliosphere?.parker_spiral?.wind_grid;
  let rows = 0;
  let columns = 0;
  if (grid !== undefined) {
    if (!grid || typeof grid !== 'object') return null;
    const spec = grid as Record<string, unknown>;
    if (typeof spec.rows !== 'number' || typeof spec.columns !== 'number') return null;
    rows = spec.rows;
    columns = spec.columns;
    if (!Number.isSafeInteger(rows) || !Number.isSafeInteger(columns) || rows < 1 || columns < 1
      || rows * columns > 4096 || !Array.isArray(spec.cells) || spec.cells.length !== rows * columns) return null;
    for (const [index, cell] of spec.cells.entries()) {
      if (cell === null) continue; // No supported magnetic trace in this solid angle.
      if (!Array.isArray(cell) || cell.length !== 2) return null;
      const [kms, density] = cell;
      if (!Number.isFinite(kms) || kms < 265 || kms > 850
        || !Number.isFinite(density) || density <= 0 || density > FULL_BUFFER_DENSITY_CM3) return null;
      totalDensity += density;
      arms.push({
        lon: (index % columns) * 2 * Math.PI / columns,
        sinLat: -1 + 2 * Math.floor(index / columns) / rows,
        cosLat: 0, kms, density, cumulativeDensity: totalDensity
      });
    }
  } else {
    // An older server, or a source with no usable grid, supplies only Parker arms.
    for (const line of lines) {
      const start = Array.isArray(line?.arc) ? line.arc[0] : null;
      const kms = finiteOrNull(line?.wind_speed_kms);
      // Same range as the backend's synthetic and blended Parker arms.
      if (kms === null || kms < 265 || kms > 900) continue;
      if (!Array.isArray(start) || start.length !== 3 || !start.every(Number.isFinite)) continue;
      const [x, y, z] = start;
      const radius = Math.hypot(x, y, z);
      if (!Number.isFinite(radius) || radius <= 0) continue;
      const density = armDensity(line, kms);
      if (density === null) continue;
      totalDensity += density;
      arms.push({
        lon: Math.atan2(y, x), sinLat: z / radius, cosLat: Math.hypot(x, y) / radius, kms, density,
        cumulativeDensity: totalDensity
      });
    }
  }
  if (!arms.length || !Number.isFinite(totalDensity)) return null;
  // Missing grid cells stay unrepresented. Do not redistribute their
  // statistical weight to the remaining cells.
  const fraction = totalDensity / (rows ? rows * columns : arms.length) / FULL_BUFFER_DENSITY_CM3;
  const count = Math.max(1, Math.min(capacity, Math.round(capacity * fraction)));

  function armFor(index: number): WindArm {
    // Anchor one tracer per arm on its exact axis, then distribute the rest
    // by a low-discrepancy sequence independent of the buffer length.
    if (!rows && index < arms.length) return arms[index];
    const target = ((index * Math.SQRT1_2) % 1) * totalDensity;
    let i = 0;
    let high = arms.length - 1;
    while (i < high) {
      const mid = (i + high) >>> 1;
      if (target >= arms[mid].cumulativeDensity) i = mid + 1;
      else high = mid;
    }
    return arms[i];
  }

  function sample(index: number, launchDay = 0) {
    const arm = armFor(index);
    const key = 4 * index + 1 + Math.imul(launchDay, 0x9e3779b9);
    const appearance = {
      kms: arm.kms,
      // Denser wind gets larger marks (4–7 CSS px). Faster wind gets
      // brighter tint on the same 300–860 km/s scale as the Parker lines.
      size: 4 + 1.5 * clampUnit(arm.density / 10) + 1.5 * unitSample(key + 2),
      brightness: 0.55 + 0.25 * clampUnit((arm.kms - 300) / 560) + 0.2 * unitSample(key + 3)
    };
    if (rows) {
      // Longitude and sin(latitude) are uniform in solid angle, even at poles.
      return {
        ...appearance,
        lon: arm.lon + unitSample(key) * 2 * Math.PI / columns,
        sinLat: arm.sinLat + unitSample(key + 1) * 2 / rows
      };
    }
    // Uniform solid angle in a narrow cone. Rotate in the local tangent
    // plane so high-latitude arms have the same width as equatorial arms.
    const cosAngle = index < arms.length ? 1 : 1 - unitSample(key) * (1 - CONE_COS);
    const sinAngle = Math.sqrt(1 - cosAngle * cosAngle);
    const azimuth = 2 * Math.PI * unitSample(key + 1);
    const north = sinAngle * Math.cos(azimuth);
    const east = sinAngle * Math.sin(azimuth);
    const sinLat = arm.sinLat * cosAngle + arm.cosLat * north;
    const offset = Math.atan2(east, arm.cosLat * cosAngle - arm.sinLat * north);
    return {
      lon: arm.lon + offset,
      sinLat: Math.max(-1, Math.min(1, sinLat)),
      ...appearance
    };
  }

  return { count, sample, speedKms: (index: number) => armFor(index).kms };
}
