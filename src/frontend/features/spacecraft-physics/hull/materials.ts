/**
 * Wall metals and shield fabrics, with where each number was read.
 *
 * `evidence` uses the shipyard's words (backend/shipyard/parts.py): `sourced`
 * was read in the named document, `summary` came from a summary or a slide
 * whose layout left room for doubt, `derived` was calculated from the inputs
 * named, `assumed` is our choice with no source.
 */
export type Evidence = 'sourced' | 'summary' | 'derived' | 'assumed';

export interface Sourced {
  evidence: Evidence;
  /** The document, or the working, behind the figure. */
  source: string;
}

/** NASA/TM-2009-214789, Ryan and Christiansen, "MMOD Shield Ballistic Limit Analysis Program", Table 1. */
export const RYAN_CHRISTIANSEN_2010 = 'NASA/TM-2009-214789 (Ryan and Christiansen 2010), Table 1';

export interface WallMetal extends Sourced {
  name: string;
  densityGcm3: number;
  /** Yield stress in ksi, the unit the ballistic limit equations are written in. */
  yieldKsi: number;
  /** Speed of sound, km/s. */
  soundSpeedKmS: number;
  /** Brinell hardness. */
  brinell: number;
  /** False for a metal the equations were never fitted to: results with it are an extrapolation. */
  inTestedFamily: boolean;
}

const tested = (name: string, densityGcm3: number, yieldKsi: number, soundSpeedKmS: number, brinell: number): WallMetal => ({
  name, densityGcm3, yieldKsi, soundSpeedKmS, brinell, inTestedFamily: true, evidence: 'sourced', source: RYAN_CHRISTIANSEN_2010
});

export const WALL_METALS = {
  'Al 6061-T6': tested('Al 6061-T6', 2.70, 40, 5.05, 95),
  'Al 2219-T87': tested('Al 2219-T87', 2.84, 57, 5.10, 130),
  'Al 2219-T851': tested('Al 2219-T851', 2.84, 51, 5.10, 130),
  'Al 2024-T3': tested('Al 2024-T3', 2.77, 50, 5.11, 120),
  AMg6: tested('AMg6', 2.63, 35, 5.07, 73),
  /**
   * The tank alloy of the Drover. Not in the table: density is the shipyard's
   * figure, strength and hardness are those of 2219-T87, which it replaces.
   */
  'Al-Li 2195': {
    name: 'Al-Li 2195', densityGcm3: 2.70, yieldKsi: 57, soundSpeedKmS: 5.10, brinell: 130, inTestedFamily: false,
    evidence: 'assumed', source: 'density from backend/shipyard/drover.py; strength and hardness taken as Al 2219-T87'
  },
  /**
   * The Drover's crew hulls. The equations here were fitted to aluminium
   * walls, so every result with steel is an extrapolation. Yield and hardness
   * are textbook figures for full-hard 301, recalled, not read from a source.
   */
  'Stainless 301': {
    name: 'Stainless 301', densityGcm3: 7.9, yieldKsi: 140, soundSpeedKmS: 5.85, brinell: 400, inTestedFamily: false,
    evidence: 'assumed', source: 'full-hard 301, handbook figures recalled; sound speed 5.85 km/s for steel from the SPENVIS impact-equation notes'
  }
} as const satisfies Record<string, WallMetal>;

export type WallMetalName = keyof typeof WALL_METALS;

/** Mass per area of one layer of a shield fabric, g/cm². */
export const FABRIC_AREAL_GCM2 = {
  /** Seay et al., "Next Generation Kevlar", DuPont and NASA JSC (NTRS 20230014548). */
  'Nextel AF62': 0.1,
  'Kevlar 29 style 710': 0.032,
  'Kevlar KM2 style 705': 0.0244
} as const;

/** Density of the aluminium spheres the shields are tested with (Al 2017-T4), g/cm³. */
export const TEST_SPHERE_DENSITY_GCM3 = 2.796;
