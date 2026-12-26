/**
 * How many particles there are, how big and how fast: the published
 * closed-form models of the meteoroid and orbital debris environment.
 *
 * Every flux here is the engineering one: impacts per square metre per year
 * on a flat plate that tumbles at random, counting particles of at least the
 * size given. A beam of particles that crosses one square metre set square to
 * it J times a year gives such a plate J/4 impacts per square metre of its
 * surface, so the flux through a surface set square to the beam is four
 * times the tumbling-plate figure.
 */

export const EARTH_RADIUS_KM = 6378;
/** Height of the atmosphere that stops meteoroids, km (the value the shielding formula uses). */
export const ATMOSPHERE_KM = 100;
const SECONDS_PER_YEAR = 3.15576e7;

// ── Meteoroids ────────────────────────────────────────────────────────────────

/**
 * Grün, Zook, Fechtig and Giese (1985): meteoroids of mass `massG` grams or
 * more, far from any planet at the Earth's distance from the Sun, per m² per
 * year on a tumbling plate. Valid from 1e-18 g to about 1 g; larger masses
 * are the same curve carried on.
 */
export function grunFluxPerM2Yr(massG: number): number {
  const m = massG;
  const large = (2.2e3 * m ** 0.306 + 15) ** -4.38;
  const middle = 1.3e-9 * (m + 1e11 * m ** 2 + 1e27 * m ** 4) ** -0.36;
  const small = 1.3e-16 * (m + 1e6 * m ** 2) ** -0.85;
  return SECONDS_PER_YEAR * (large + middle + small);
}

/**
 * Density of a meteoroid by its mass, g/cm³: 2 below a microgram, 1 up to
 * 0.01 g, 0.5 above (NASA SSP 30425, as given in the handbook JSC-64399 and
 * the SPENVIS notes).
 */
export function meteoroidDensityGcm3(massG: number): number {
  if (massG < 1e-6) return 2.0;
  if (massG <= 1e-2) return 1.0;
  return 0.5;
}

/** Mass of a sphere, g, from its diameter in cm and density in g/cm³. */
export function sphereMassG(diameterCm: number, densityGcm3: number): number {
  return (Math.PI / 6) * densityGcm3 * diameterCm ** 3;
}

/**
 * Speed of meteoroids against the Earth, km/s, as a probability density per
 * km/s (the NASA SSP 30425 distribution: flat from 11.1 to 16.3, a steep
 * power law to 55, a low tail to 72.2; mean about 17 km/s).
 */
export function meteoroidSpeedDensity(speedKmS: number): number {
  const v = speedKmS;
  if (v < 11.1 || v > 72.2) return 0;
  if (v < 16.3) return 0.112;
  if (v < 55) return 3.328e5 * v ** -5.34;
  return 1.695e-4;
}

/** How far the Earth's pull concentrates meteoroids at a height, as a factor on the flux. */
export function earthFocusing(altitudeKm: number): number {
  return 1 + (EARTH_RADIUS_KM + ATMOSPHERE_KM) / (EARTH_RADIUS_KM + altitudeKm);
}

/** Half-angle of the cone the Earth and its atmosphere block, seen from a height, rad. */
export function earthBlockedHalfAngleRad(altitudeKm: number): number {
  return Math.asin(Math.min(1, (EARTH_RADIUS_KM + ATMOSPHERE_KM) / (EARTH_RADIUS_KM + altitudeKm)));
}

// ── Orbital debris ────────────────────────────────────────────────────────────

export interface DebrisConditions {
  altitudeKm: number;
  inclinationDeg: number;
  /** Calendar year with its fraction, as 2026.98. */
  year: number;
  /** 13-month smoothed 10.7 cm solar radio flux of the year before, in solar flux units. */
  solarFluxF107: number;
}

const PSI: ReadonlyArray<readonly [number, number]> = [
  [28.5, 0.91], [30, 0.92], [40, 0.96], [50, 1.02], [60, 1.09], [70, 1.26], [80, 1.71], [90, 1.37], [100, 1.78], [120, 1.18]
];

function inclinationFactor(inclinationDeg: number): number {
  if (inclinationDeg <= PSI[0][0]) return PSI[0][1];
  for (let k = 1; k < PSI.length; k += 1) {
    if (inclinationDeg <= PSI[k][0]) {
      const [x0, y0] = PSI[k - 1];
      const [x1, y1] = PSI[k];
      return y0 + ((y1 - y0) * (inclinationDeg - x0)) / (x1 - x0);
    }
  }
  return PSI[PSI.length - 1][1];
}

/**
 * Orbital debris of diameter `diameterCm` or more, per m² per year on a
 * tumbling plate: the NASA 1990 engineering model (Kessler, Reynolds and
 * Anz-Meador 1989, NASA TM-100471, as revised in SSP 30425 by Anderson 1991).
 *
 *   F = H(d) Φ(h, S) Ψ(i) [ F1(d) g1(t) + F2(d) g2(t) ]
 *   H = sqrt(10^exp(-(log10 d - 0.78)² / 0.637²))
 *   Φ = Φ1 / (1 + Φ1),  Φ1 = 10^(h/200 - S/140 - 1.5)
 *   F1 = 1.22e-5 d^-2.5,  F2 = 8.1e10 (d + 700)^-6
 *   g1 = (1 + q)^(t - 1988),  g2 = 1 + p (t - 1988),  p = 0.05,  q = 0.02 to 2011 and 0.04 after
 *
 * It is the only published model in closed form, and it is old: it grows the
 * 1988 population at fixed rates, so in 2026 it is a 38-year extrapolation.
 * NASA's current model, ORDEM 3.2, is a program that this code cannot run.
 * `tabulatedDebris` takes its output, or any other, in place of this.
 */
export function debrisFluxPerM2Yr(diameterCm: number, conditions: DebrisConditions): number {
  const d = diameterCm;
  const { altitudeKm: h, inclinationDeg, year: t, solarFluxF107: s } = conditions;
  const sizeTerm = Math.sqrt(10 ** Math.exp(-((Math.log10(d) - 0.78) ** 2) / 0.637 ** 2));
  const phi1 = 10 ** (h / 200 - s / 140 - 1.5);
  const fragments = 1.22e-5 * d ** -2.5;
  const intact = 8.1e10 * (d + 700) ** -6;
  const fragmentGrowth = t <= 2011 ? 1.02 ** (t - 1988) : 1.02 ** (2011 - 1988) * 1.04 ** (t - 2011);
  const intactGrowth = 1 + 0.05 * (t - 1988);
  return sizeTerm * (phi1 / (1 + phi1)) * inclinationFactor(inclinationDeg) * (fragments * fragmentGrowth + intact * intactGrowth);
}

/** Density of debris, g/cm³: aluminium, as NASA's shield tests and assessments take it. */
export const DEBRIS_DENSITY_GCM3 = 2.8;

/** Speed of a circular orbit at a height, km/s (631.7 / sqrt(R + h), the model's own constant). */
export function circularSpeedKmS(altitudeKm: number): number {
  return 631.7 / Math.sqrt(EARTH_RADIUS_KM + altitudeKm);
}

/**
 * How fast debris closes on a spacecraft, as a density per km/s that is not
 * yet scaled to sum to one (the model's collision-velocity fit). Negative
 * values of the fit are zero, as the model says.
 */
export function debrisSpeedDensityUnscaled(speedKmS: number, inclinationDeg: number, altitudeKm: number): number {
  const i = inclinationDeg;
  const v = speedKmS;
  const v0 = circularSpeedKmS(altitudeKm) * (i < 60 ? (7.25 + 0.015 * (i - 30)) / 7.7 : 1);
  const g1 = i < 60 ? 18.7 : i < 80 ? 18.7 + 0.0298 * (i - 60) ** 3 : 250;
  const g2 = i < 60 ? 0.5 : i < 80 ? 0.5 - 0.01 * (i - 60) : 0.3;
  const g3 = i < 50 ? 0.3 + 0.0008 * (i - 50) ** 2 : i < 80 ? 0.3 - 0.01 * (i - 50) : 0;
  const g4 = 1.3 - 0.01 * (i - 30);
  const g5 = 0.55 + 0.005 * (i - 30);
  const g6 = (i < 100 ? 0.0125 : 0.0125 + 0.00125 * (i - 100)) * (1 - 0.0000757 * (i - 60) ** 2);
  const value = v * (2 * v0 - v) * (
    g1 * Math.exp(-(((v - 2.5 * v0) / (g2 * v0)) ** 2)) + g3 * Math.exp(-(((v - g4 * v0) / (g5 * v0)) ** 2))
  ) + g6 * v * (4 * v0 - v);
  return Math.max(0, value);
}

// ── Populations: what a hull is assessed against ─────────────────────────────

/** Particles of one density: how many there are of at least a size. */
export interface DensityBand {
  densityGcm3: number;
  /** Per m² per year on a tumbling plate, particles of this band of at least this diameter. */
  fluxPerM2Yr(diameterCm: number): number;
}

/**
 * A population of particles, in bands of one density each. A shield's limit
 * depends on the particle's density, so the count of particles that defeat it
 * is taken band by band.
 */
export interface Population {
  id: 'debris' | 'meteoroid';
  name: string;
  bands: readonly DensityBand[];
  /** What the model leaves out or stretches. */
  note: string;
}

/** Particles of at least a diameter over all bands, per m² per year on a tumbling plate. */
export function populationFluxPerM2Yr(population: Population, diameterCm: number): number {
  let total = 0;
  for (const band of population.bands) total += band.fluxPerM2Yr(diameterCm);
  return total;
}

export function debrisPopulation(conditions: DebrisConditions): Population {
  return {
    id: 'debris',
    name: 'Orbital debris, NASA 1990 model',
    bands: [{ densityGcm3: DEBRIS_DENSITY_GCM3, fluxPerM2Yr: (diameterCm) => debrisFluxPerM2Yr(diameterCm, conditions) }],
    note: `The 1990 model grown from 1988 to ${conditions.year.toFixed(0)}. It knows nothing of the break-ups since.`
  };
}

/** The three densities of `meteoroidDensityGcm3` with the masses each covers, g. */
const METEOROID_BANDS: ReadonlyArray<readonly [density: number, fromG: number, toG: number]> = [
  [2.0, 0, 1e-6], [1.0, 1e-6, 1e-2], [0.5, 1e-2, Infinity]
];

/**
 * Meteoroids near the Earth: the Grün flux times the Earth's focusing. The
 * part of the sky the Earth blocks is taken out by direction, in the threat
 * table, not here. With `altitudeKm` left out: deep space at 1 AU.
 */
export function meteoroidPopulation(altitudeKm?: number): Population {
  const focusing = altitudeKm === undefined ? 1 : earthFocusing(altitudeKm);
  return {
    id: 'meteoroid',
    name: altitudeKm === undefined ? 'Meteoroids at 1 AU, Grün 1985' : 'Meteoroids near the Earth, Grün 1985',
    bands: METEOROID_BANDS.map(([densityGcm3, fromG, toG]) => ({
      densityGcm3,
      fluxPerM2Yr: (diameterCm: number): number => {
        const from = Math.max(fromG, sphereMassG(diameterCm, densityGcm3));
        if (from >= toG) return 0;
        const above = Number.isFinite(toG) ? grunFluxPerM2Yr(toG) : 0;
        return focusing * Math.max(0, grunFluxPerM2Yr(from) - above);
      }
    })),
    note: 'Sporadic meteoroids taken as coming evenly from all of the sky. Showers and the true sky map (NASA\'s MEM 3) are not modelled.'
  };
}

/**
 * A population from a table of (diameter cm, flux per m² per year of at least
 * that diameter), joined by straight lines in log-log: for the output of
 * ORDEM, MASTER or MEM.
 */
export function tabulatedPopulation(
  id: Population['id'], name: string, table: ReadonlyArray<readonly [number, number]>, densityGcm3: number, note: string
): Population {
  const rows = [...table].sort((a, b) => a[0] - b[0]);
  if (rows.length < 2) throw new Error('A flux table needs at least two rows.');
  const logD = rows.map(([d]) => Math.log(d));
  const logF = rows.map(([, f]) => Math.log(f));
  const fluxPerM2Yr = (diameterCm: number): number => {
    const x = Math.log(diameterCm);
    let k = 1;
    while (k < rows.length - 1 && logD[k] < x) k += 1;
    return Math.exp(logF[k - 1] + ((logF[k] - logF[k - 1]) * (x - logD[k - 1])) / (logD[k] - logD[k - 1]));
  };
  return { id, name, note, bands: [{ densityGcm3, fluxPerM2Yr }] };
}

/** The diameter above which a band has the flux given: the inverse of its `fluxPerM2Yr`, by bisection in log size. */
export function diameterAtFluxCm(band: DensityBand, fluxPerM2Yr: number, lowCm = 1e-5, highCm = 1e3): number {
  let low = Math.log(lowCm);
  let high = Math.log(highCm);
  for (let step = 0; step < 60; step += 1) {
    const mid = (low + high) / 2;
    if (band.fluxPerM2Yr(Math.exp(mid)) > fluxPerM2Yr) low = mid;
    else high = mid;
  }
  return Math.exp((low + high) / 2);
}
