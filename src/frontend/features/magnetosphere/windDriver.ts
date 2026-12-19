import type { Wind } from './boundary';

export type WindMode = 'model' | 'quiet' | 'storm';

function usableSpeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 280 && value <= 900;
}

/** Upstream bulk kinetic energy per proton. Thermal spread is excluded. */
export function windProtonEnergyKeV(speedKmS: number): number {
  if (!usableSpeed(speedKmS)) throw new RangeError('Expected a bulk wind speed of 280–900 km/s');
  // CODATA 2022, https://physics.nist.gov/cuu/Constants/Table/allascii.txt
  const protonChargePerKg = 9.578833143e7;
  // ½ m_p v² / e in eV, with v in m/s. Convert eV to keV.
  return 0.5 * (speedKmS * 1e3) ** 2 / protonChargePerKg / 1e3;
}

/**
 * The Sun controller admits the synthetic frame first. Check the separate
 * speed metadata against its arms, including the backend's empirical fallback.
 * See SolarCoronaPhysicsModel._build_parker_spiral. No real-time blends.
 */
export function parkerMeanSpeedKmS(spiral: unknown): number | null {
  if (!spiral || typeof spiral !== 'object' || Array.isArray(spiral)) return null;
  const data = spiral as Record<string, unknown>;
  const { lines, wind_speed_kms: mean, wind_speed_sources: sources } = data;
  if (data.propagation_model !== 'constant_speed_parker_visualization' || !usableSpeed(mean)
      || !Array.isArray(lines) || !lines.length || data.line_count !== lines.length
      || !Array.isArray(sources)) return null;

  const wsa = 'wsa_inspired_v1';
  const empirical = 'empirical_ch_bimodal';
  let total = 0;
  let wsaCount = 0;
  for (const line of lines) {
    const speed = line?.wind_speed_kms;
    const source = line?.wind_speed_source;
    const reasons = line?.wind_speed_quality_reasons;
    // The backend can assign an individual arm a speed below the boundary model's range.
    if (!Number.isFinite(speed) || speed < 265 || speed > 860 || !Array.isArray(reasons)) return null;
    if (source === wsa) {
      if (line.wsa_available !== true || reasons.length !== 0) return null;
      wsaCount++;
    } else if (source !== empirical || line.wsa_available !== false || reasons.length !== 2
        || !reasons.includes('wsa_unavailable_at_source_surface')
        || !reasons.includes('empirical_visualization_fallback')) return null;
    total += speed;
  }
  const expectedSources = [];
  if (wsaCount < lines.length) expectedSources.push(empirical);
  if (wsaCount > 0) expectedSources.push(wsa);
  const model = expectedSources.length === 1 ? expectedSources[0] : 'mixed_wsa_inspired_v1_empirical_ch_bimodal';
  if (data.wind_speed_model !== model || data.wsa_available_fraction !== wsaCount / lines.length
      || sources.length !== expectedSources.length
      || expectedSources.some((source, index) => sources[index] !== source)) return null;
  // Allow only summation roundoff across Python and JavaScript.
  return Math.abs(mean - total / lines.length) < 1e-9 ? mean : null;
}

/**
 * Illustrative upstream conditions at 1 AU. Only speed comes from the Sun model.
 * Its mean spans all arms, with no Earth targeting or Sun-to-Earth time delay.
 * The examples use NASA reference ranges for typical and disturbed solar wind.
 * https://hdrl.gsfc.nasa.gov/LWS_Space_Weather/ACE_description.html
 * https://www.nasa.gov/wp-content/uploads/static/history/columbia/reports/CAIBreportv2.pdf#page=137
 */
export function resolveWind(mode: WindMode, modelSpeedKmS: number | null): Wind & { source: string } {
  if (mode === 'quiet') return { speedKmS: 350, densityCm3: 5, bzNt: 3, source: 'Quiet preset' };
  if (mode === 'storm') return { speedKmS: 700, densityCm3: 20, bzNt: -15, source: 'Storm preset' };
  if (mode === 'model' && usableSpeed(modelSpeedKmS)) {
    return { speedKmS: modelSpeedKmS, densityCm3: 5, bzNt: 0, source: 'Parker mean · density and Bz assumed' };
  }
  return { speedKmS: 400, densityCm3: 5, bzNt: 0, source: 'Model unavailable · typical wind' };
}
