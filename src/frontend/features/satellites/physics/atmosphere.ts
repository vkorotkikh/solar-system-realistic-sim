import { geodeticAltitudeKm } from './frames';
import { type ReadonlyVec3 } from './vec';

/** Solar and geomagnetic activity as thermosphere models take it. */
export interface SpaceWeather {
  /** 10.7 cm solar radio flux of the previous day, in solar flux units. */
  f107: number;
  /** Its 81-day centred average. */
  f107A: number;
  /** Daily planetary geomagnetic index Ap. */
  ap: number;
}

/**
 * Low, moderate and high long-term activity, the reference index levels of the
 * ECSS space environment standard (ECSS-E-ST-10-04C, annex on the atmosphere).
 */
export const SPACE_WEATHER_LOW: SpaceWeather = { f107: 65, f107A: 65, ap: 0 };
export const SPACE_WEATHER_MODERATE: SpaceWeather = { f107: 140, f107A: 140, ap: 15 };
export const SPACE_WEATHER_HIGH: SpaceWeather = { f107: 250, f107A: 250, ap: 45 };

export interface AtmosphereModel {
  readonly name: string;
  /**
   * Total mass density, kg/m³, at a geocentric position in the equatorial
   * J2000 frame (km). The Sun's position in the same frame sets local solar time.
   */
  densityKgM3(jd: number, rEciKm: ReadonlyVec3, sunEciKm: ReadonlyVec3, weather: SpaceWeather): number;
}

/**
 * Piecewise-exponential density, rho = rho0 * exp(-(h - h0) / H), from CIRA-72
 * as tabulated by Vallado, "Fundamentals of Astrodynamics and Applications",
 * table 8-4: base altitude (km), nominal density (kg/m³), scale height (km).
 * Digits checked on 2026-12-25 against the copy of that table in Kumar et al.,
 * arXiv:1610.02156, table 1, which cites Vallado (2004). That copy prints
 * 2.784e-10 at 200 km; the value here, 2.789e-10, is the one that continues
 * the 180 km band (5.464e-10 * exp(-20 / 29.740)) and is Vallado's.
 */
export const EXPONENTIAL_ATMOSPHERE_TABLE: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1.225, 7.249],
  [25, 3.899e-2, 6.349],
  [30, 1.774e-2, 6.682],
  [40, 3.972e-3, 7.554],
  [50, 1.057e-3, 8.382],
  [60, 3.206e-4, 7.714],
  [70, 8.770e-5, 6.549],
  [80, 1.905e-5, 5.799],
  [90, 3.396e-6, 5.382],
  [100, 5.297e-7, 5.877],
  [110, 9.661e-8, 7.263],
  [120, 2.438e-8, 9.473],
  [130, 8.484e-9, 12.636],
  [140, 3.845e-9, 16.149],
  [150, 2.070e-9, 22.523],
  [180, 5.464e-10, 29.740],
  [200, 2.789e-10, 37.105],
  [250, 7.248e-11, 45.546],
  [300, 2.418e-11, 53.628],
  [350, 9.518e-12, 53.298],
  [400, 3.725e-12, 58.515],
  [450, 1.585e-12, 60.828],
  [500, 6.967e-13, 63.822],
  [600, 1.454e-13, 71.835],
  [700, 3.614e-14, 88.667],
  [800, 1.170e-14, 124.64],
  [900, 5.245e-15, 181.05],
  [1000, 3.019e-15, 268.00]
];

/** Density of the static table at a height above the ellipsoid; the top band continues upward. */
export function exponentialDensityKgM3(altitudeKm: number): number {
  const table = EXPONENTIAL_ATMOSPHERE_TABLE;
  const height = Math.max(0, altitudeKm);
  let low = 0;
  let high = table.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (table[mid][0] <= height) low = mid;
    else high = mid - 1;
  }
  const [base, density, scaleHeight] = table[low];
  return density * Math.exp(-(height - base) / scaleHeight);
}

/**
 * The static table as a model: no solar-activity, day-night or seasonal
 * variation. A baseline for tests and the fallback when no better model loads.
 */
export const EXPONENTIAL_ATMOSPHERE: AtmosphereModel = {
  name: 'CIRA-72 exponential (static)',
  densityKgM3: (_jd, rEciKm) => exponentialDensityKgM3(geodeticAltitudeKm(rEciKm))
};

/** A uniform density everywhere: only for analytic checks of the drag equations. */
export function constantAtmosphere(densityKgM3: number): AtmosphereModel {
  return { name: `constant ${densityKgM3} kg/m3`, densityKgM3: () => densityKgM3 };
}
