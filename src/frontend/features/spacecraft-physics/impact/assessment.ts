import { dot, zoneAreasM2, type Hull, type HullElement } from '../hull/hull';
import { buildOccluder } from '../hull/occlusion';
import { ballisticLimitCm } from './ballisticLimit';
import { populationFluxPerM2Yr } from './environment';
import type { ThreatTable } from './threat';

/**
 * How often each part of a hull is hit and how often its shield is beaten,
 * the way NASA's Bumper code does it: every piece of wall, against every
 * beam of the threat it can see, with its own shield's ballistic limit at
 * that beam's speed and angle.
 */

/** Which beams' directions each wall piece can see: one byte for each (element, direction). */
export interface Exposure {
  directionCount: number;
  /** 1 where the sky in that direction is open from the element, 0 where something stands in the way. */
  open: Uint8Array;
}

/** Start of a shadow ray, off the wall by this much, m, so that it does not meet its own piece. */
const LIFT_M = 1e-3;

/**
 * Finds what each wall piece can see. A particle travelling along a
 * direction reaches a piece only if nothing lies up-range of it, so the ray
 * is cast from the piece back along the direction of travel.
 */
export function exposure(hull: Hull, threat: ThreatTable, shadowing = true): Exposure {
  const directionCount = threat.directions.length;
  const open = new Uint8Array(hull.elements.length * directionCount);
  const occluder = shadowing ? buildOccluder(hull.blockers) : null;
  hull.elements.forEach((element, e) => {
    const origin: [number, number, number] = [
      element.centroid[0] + element.normal[0] * LIFT_M,
      element.centroid[1] + element.normal[1] * LIFT_M,
      element.centroid[2] + element.normal[2] * LIFT_M
    ];
    for (let d = 0; d < directionCount; d += 1) {
      const travel = threat.directions[d];
      if (dot(element.normal, travel) >= 0) continue;
      if (occluder && occluder.blocked(origin, [-travel[0], -travel[1], -travel[2]])) continue;
      open[e * directionCount + d] = 1;
    }
  });
  return { directionCount, open };
}

/**
 * For one shield and one facing, what each beam contributes per m² per year
 * when it is in view: impacts of at least `countFromCm`, and impacts that
 * beat the shield. Walls that share a shield and a facing share this.
 */
interface BeamRates {
  impacts: Float64Array;
  defeats: Float64Array;
}

function beamRates(hull: Hull, threat: ThreatTable, element: HullElement, countFromCm: number): BeamRates {
  const shield = hull.shields[hull.zones[element.zone].shieldId];
  const impacts = new Float64Array(threat.beams.length);
  const defeats = new Float64Array(threat.beams.length);
  threat.beams.forEach((beam, b) => {
    const cos = -dot(element.normal, threat.directions[beam.direction]);
    if (cos <= 0) return;
    const population = threat.populations[beam.population];
    const through = 4 * beam.share * cos;
    impacts[b] = through * populationFluxPerM2Yr(population, countFromCm);
    let beaten = 0;
    for (const band of population.bands) {
      const limit = ballisticLimitCm(shield, { speedKmS: beam.speedKmS, angleRad: Math.acos(Math.min(1, cos)), densityGcm3: band.densityGcm3 });
      beaten += band.fluxPerM2Yr(limit);
    }
    defeats[b] = through * beaten;
  });
  return { impacts, defeats };
}

/** Per m² per year for each wall piece, with the beam tables it was summed from. */
export interface ElementRates {
  countFromCm: number;
  /** Impacts of at least `countFromCm` per year on each element (already times its area). */
  impactsPerYr: Float64Array;
  /** Impacts that beat the shield, per year, on each element. */
  defeatsPerYr: Float64Array;
  /** The same, split by population: [population][element]. */
  defeatsPerYrByPopulation: Float64Array[];
  /** For drawing one impact: the per-beam tables, by element. */
  tableOf: (element: number) => BeamRates;
}

export function elementRates(hull: Hull, threat: ThreatTable, seen: Exposure, countFromCm = 0.1): ElementRates {
  const cache = new Map<string, BeamRates>();
  const tableOf = (e: number): BeamRates => {
    const element = hull.elements[e];
    const key = `${hull.zones[element.zone].shieldId}|${element.normal.map((value) => value.toFixed(5)).join(',')}`;
    let table = cache.get(key);
    if (!table) {
      table = beamRates(hull, threat, element, countFromCm);
      cache.set(key, table);
    }
    return table;
  };
  const count = hull.elements.length;
  const impactsPerYr = new Float64Array(count);
  const defeatsPerYr = new Float64Array(count);
  const defeatsPerYrByPopulation = threat.populations.map(() => new Float64Array(count));
  for (let e = 0; e < count; e += 1) {
    const table = tableOf(e);
    const area = hull.elements[e].areaM2;
    for (let b = 0; b < threat.beams.length; b += 1) {
      if (table.impacts[b] === 0) continue;
      if (!seen.open[e * seen.directionCount + threat.beams[b].direction]) continue;
      impactsPerYr[e] += area * table.impacts[b];
      defeatsPerYr[e] += area * table.defeats[b];
      defeatsPerYrByPopulation[threat.beams[b].population][e] += area * table.defeats[b];
    }
  }
  return { countFromCm, impactsPerYr, defeatsPerYr, defeatsPerYrByPopulation, tableOf };
}

export interface ZoneRisk {
  zoneId: string;
  name: string;
  compartmentId: string;
  shieldId: string;
  areaM2: number;
  /** Share of the zone's wall, by area, that sees any open sky. */
  exposedShare: number;
  /** The smallest aluminium sphere that beats the shield square on at 7 km/s, cm. */
  limitAt7KmSCm: number;
  impactsPerYr: number;
  defeatsPerYr: number;
  defeatsPerYrByPopulation: Record<string, number>;
}

export interface HullRisk {
  hullId: string;
  countFromCm: number;
  zones: ZoneRisk[];
  impactsPerYr: number;
  defeatsPerYr: number;
  defeatsPerYrByPopulation: Record<string, number>;
  notes: readonly string[];
}

/** Chance of no shield being beaten over a time, from an expected number a year (Poisson). */
export function chanceOfNone(perYear: number, years: number): number {
  return Math.exp(-perYear * years);
}

/** Sums the element rates into zones and the whole hull. */
export function assess(hull: Hull, threat: ThreatTable, seen: Exposure, rates: ElementRates): HullRisk {
  const areas = zoneAreasM2(hull);
  const zones: ZoneRisk[] = hull.zones.map((zone, index) => ({
    zoneId: zone.id, name: zone.name, compartmentId: zone.compartmentId, shieldId: zone.shieldId,
    areaM2: areas[index], exposedShare: 0,
    limitAt7KmSCm: ballisticLimitCm(hull.shields[zone.shieldId], { speedKmS: 7, angleRad: 0, densityGcm3: 2.796 }),
    impactsPerYr: 0, defeatsPerYr: 0,
    defeatsPerYrByPopulation: Object.fromEntries(threat.populations.map((population) => [population.id, 0]))
  }));
  const total: Record<string, number> = Object.fromEntries(threat.populations.map((population) => [population.id, 0]));
  hull.elements.forEach((element, e) => {
    const zone = zones[element.zone];
    zone.impactsPerYr += rates.impactsPerYr[e];
    zone.defeatsPerYr += rates.defeatsPerYr[e];
    threat.populations.forEach((population, p) => {
      zone.defeatsPerYrByPopulation[population.id] += rates.defeatsPerYrByPopulation[p][e];
      total[population.id] += rates.defeatsPerYrByPopulation[p][e];
    });
    let sees = false;
    for (let d = 0; d < seen.directionCount && !sees; d += 1) sees = seen.open[e * seen.directionCount + d] === 1;
    if (sees) zone.exposedShare += element.areaM2 / zone.areaM2;
  });
  return {
    hullId: hull.id, countFromCm: rates.countFromCm, zones,
    impactsPerYr: zones.reduce((sum, zone) => sum + zone.impactsPerYr, 0),
    defeatsPerYr: zones.reduce((sum, zone) => sum + zone.defeatsPerYr, 0),
    defeatsPerYrByPopulation: total,
    notes: [
      ...threat.notes,
      ...Object.values(hull.shields).flatMap((shield) => (shield.note ? [`${shield.name}: ${shield.note}`] : []))
    ]
  };
}

/** The whole assessment in one call. */
export function assessHull(hull: Hull, threat: ThreatTable, options: { shadowing?: boolean; countFromCm?: number } = {}): HullRisk {
  const seen = exposure(hull, threat, options.shadowing ?? true);
  return assess(hull, threat, seen, elementRates(hull, threat, seen, options.countFromCm));
}
