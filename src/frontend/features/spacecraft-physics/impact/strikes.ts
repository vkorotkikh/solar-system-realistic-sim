import { cross, dot, subtract, unit, type Hull, type ReadonlyVec3, type Vec3 } from '../hull/hull';
import { buildOccluder, type Occluder } from '../hull/occlusion';
import type { ElementRates, Exposure } from './assessment';
import type { Impact } from './ballisticLimit';
import { impulseNs, shieldDamage, type ShieldDamage } from './damage';
import { diameterAtFluxCm } from './environment';
import type { ThreatTable } from './threat';

/** One particle that met a wall: where, what it was, and what it did. */
export interface Strike {
  /** Index of the wall piece. */
  element: number;
  zoneId: string;
  compartmentId: string;
  /** Where on the wall, body frame, m. */
  pointM: Vec3;
  /** The way the particle was travelling, body frame. */
  travel: Vec3;
  impact: Impact;
  damage: ShieldDamage;
  /** Push on the spacecraft, N·s, body frame. */
  impulseNs: Vec3;
  /** Turning push about the centre of mass, N·m·s; zero vector when the hull gives no centre of mass. */
  angularImpulseNms: Vec3;
  /** Years into the run, for a strike drawn from an environment. */
  atYr?: number;
  populationId?: string;
}

export interface Particle {
  diameterCm: number;
  speedKmS: number;
  densityGcm3: number;
  /** The way it travels, body frame. Need not be a unit vector. */
  travel: ReadonlyVec3;
}

function strikeOn(hull: Hull, element: number, pointM: Vec3, particle: Particle): Strike {
  const wall = hull.elements[element];
  const zone = hull.zones[wall.zone];
  const travel = unit(particle.travel);
  const impact: Impact = {
    diameterCm: particle.diameterCm, speedKmS: particle.speedKmS, densityGcm3: particle.densityGcm3,
    angleRad: Math.acos(Math.min(1, Math.max(0, -dot(wall.normal, travel))))
  };
  const damage = shieldDamage(hull.shields[zone.shieldId], impact);
  const size = impulseNs(impact, damage.wall === 'holed');
  // The extra from material thrown back out acts along the surface normal; the particle's own momentum along its travel.
  const own = impulseNs(impact, true);
  const push: Vec3 = [
    own * travel[0] - (size - own) * wall.normal[0],
    own * travel[1] - (size - own) * wall.normal[1],
    own * travel[2] - (size - own) * wall.normal[2]
  ];
  const angular: Vec3 = hull.centreOfMassM ? cross(subtract(pointM, hull.centreOfMassM), push) : [0, 0, 0];
  return {
    element, zoneId: zone.id, compartmentId: zone.compartmentId, pointM, travel, impact, damage,
    impulseNs: push, angularImpulseNms: angular
  };
}

/** How far along a ray a wall piece is met from outside, m, or null. */
function distanceTo(hull: Hull, element: number, origin: ReadonlyVec3, direction: ReadonlyVec3): number | null {
  const { a, b, c, normal } = hull.elements[element];
  const facing = dot(normal, direction);
  if (facing >= -1e-9) return null;
  const distance = dot(subtract(a, origin), normal) / facing;
  if (distance <= 0) return null;
  const point: Vec3 = [origin[0] + direction[0] * distance, origin[1] + direction[1] * distance, origin[2] + direction[2] * distance];
  for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
    if (dot(cross(subtract(q, p), subtract(point, p)), normal) < -1e-9) return null;
  }
  return distance;
}

/** Fires chosen particles at a hull. Build one and reuse it: it sorts the hull's triangles once. */
export class Range {
  private readonly occluder: Occluder;

  constructor(readonly hull: Hull) {
    this.occluder = buildOccluder(hull.blockers);
  }

  /**
   * Fires one particle from `originM` along its travel. Null when it misses
   * every assessed wall or something unassessed (a truss, an array drive)
   * stops it first.
   */
  fire(originM: ReadonlyVec3, particle: Particle): Strike | null {
    const direction = unit(particle.travel);
    let best = Infinity;
    let hit = -1;
    for (let e = 0; e < this.hull.elements.length; e += 1) {
      const distance = distanceTo(this.hull, e, originM, direction);
      if (distance !== null && distance < best) { best = distance; hit = e; }
    }
    if (hit < 0 || this.occluder.blocked(originM, direction, best - 1e-4)) return null;
    return strikeOn(this.hull, hit, [
      originM[0] + direction[0] * best, originM[1] + direction[1] * best, originM[2] + direction[2] * best
    ], particle);
  }

  /** Fires one particle so that it passes through `targetM`, from `rangeM` up-range. */
  fireAt(targetM: ReadonlyVec3, particle: Particle, rangeM = 200): Strike | null {
    const direction = unit(particle.travel);
    return this.fire([
      targetM[0] - direction[0] * rangeM, targetM[1] - direction[1] * rangeM, targetM[2] - direction[2] * rangeM
    ], particle);
  }
}

/** A repeatable stream of numbers in [0, 1) (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(cumulative: Float64Array, value: number): number {
  let low = 0;
  let high = cumulative.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (cumulative[mid] > value) high = mid;
    else low = mid + 1;
  }
  return low;
}

export interface CampaignOptions {
  years: number;
  seed?: number;
  /** Stops a run whose count of strikes would be more than this. Default 200,000. */
  maxStrikes?: number;
}

/**
 * Draws the strikes of a stretch of time from the threat: when each comes,
 * where it lands, from which beam and how big it is, each with the chance the
 * rates give it. Particles smaller than the rates' `countFromCm` are left out.
 * The same seed gives the same strikes.
 */
export function campaign(hull: Hull, threat: ThreatTable, seen: Exposure, rates: ElementRates, options: CampaignOptions): Strike[] {
  const random = seededRandom(options.seed ?? 1);
  const cumulative = new Float64Array(hull.elements.length);
  let total = 0;
  for (let e = 0; e < cumulative.length; e += 1) { total += rates.impactsPerYr[e]; cumulative[e] = total; }
  const strikes: Strike[] = [];
  if (total === 0) return strikes;
  const limit = options.maxStrikes ?? 200_000;
  if (total * options.years > limit) {
    throw new Error(`About ${Math.round(total * options.years)} strikes: count from a larger size or raise maxStrikes.`);
  }
  // Waiting times between strikes of a steady rate are exponential.
  for (let atYr = -Math.log(1 - random()) / total; atYr < options.years; atYr += -Math.log(1 - random()) / total) {
    const e = pick(cumulative, random() * total);
    const wall = hull.elements[e];
    const table = rates.tableOf(e);
    let chosen = random() * (rates.impactsPerYr[e] / wall.areaM2);
    let b = -1;
    for (let k = 0; k < threat.beams.length; k += 1) {
      if (table.impacts[k] === 0 || !seen.open[e * seen.directionCount + threat.beams[k].direction]) continue;
      b = k;
      chosen -= table.impacts[k];
      if (chosen <= 0) break;
    }
    const beam = threat.beams[b];
    const population = threat.populations[beam.population];
    // The band and the size, from the population's own count of at least a size.
    let share = random() * population.bands.reduce((sum, band) => sum + band.fluxPerM2Yr(rates.countFromCm), 0);
    let band = population.bands[0];
    for (const candidate of population.bands) {
      band = candidate;
      share -= candidate.fluxPerM2Yr(rates.countFromCm);
      if (share <= 0) break;
    }
    const diameterCm = Math.max(
      rates.countFromCm, diameterAtFluxCm(band, (1 - random()) * band.fluxPerM2Yr(rates.countFromCm), rates.countFromCm)
    );
    // An even point in the triangle.
    let u = random();
    let v = random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const point = [0, 1, 2].map((k) => wall.a[k] + u * (wall.b[k] - wall.a[k]) + v * (wall.c[k] - wall.a[k])) as Vec3;
    const strike = strikeOn(hull, e, point, {
      diameterCm, speedKmS: beam.speedKmS, densityGcm3: band.densityGcm3, travel: threat.directions[beam.direction]
    });
    strikes.push({ ...strike, atYr, populationId: population.id });
  }
  return strikes;
}
