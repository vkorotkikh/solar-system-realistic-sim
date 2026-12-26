import { cross, dot, unit, type ReadonlyVec3, type Vec3 } from '../hull/hull';
import {
  circularSpeedKmS, debrisPopulation, debrisSpeedDensityUnscaled, earthBlockedHalfAngleRad, meteoroidPopulation, meteoroidSpeedDensity,
  type DebrisConditions, type Population
} from './environment';

/**
 * Where particles come from and how fast, as the spacecraft sees it: a table
 * of beams. Each beam is a direction of travel in the body frame, a closing
 * speed, and a share of its population. A wall with outward normal n takes
 * from a beam travelling along u
 *
 *   4 × (tumbling-plate flux of the population) × share × max(0, −n·u)
 *
 * impacts per m² per year (the 4 turns a tumbling-plate flux into the flux
 * through a surface set square to the beam).
 */
export interface Beam {
  /** Index into the table's populations. */
  population: number;
  /** Index into the table's directions: the unit vector the particles travel along, body frame. */
  direction: number;
  speedKmS: number;
  share: number;
}

export interface ThreatTable {
  populations: readonly Population[];
  directions: readonly Vec3[];
  beams: readonly Beam[];
  /** The assumptions behind the table, for whoever reads a result made with it. */
  notes: readonly string[];
}

/** Points spread evenly over a sphere (a Fibonacci spiral). */
export function sphereDirections(count: number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const out: Vec3[] = [];
  for (let k = 0; k < count; k += 1) {
    const z = 1 - (2 * (k + 0.5)) / count;
    const r = Math.sqrt(1 - z * z);
    out.push([r * Math.cos(golden * k), r * Math.sin(golden * k), z]);
  }
  return out;
}

function nearest(directions: readonly Vec3[], to: ReadonlyVec3): number {
  let best = 0;
  let bestDot = -Infinity;
  for (let k = 0; k < directions.length; k += 1) {
    const value = dot(directions[k], to);
    if (value > bestDot) { bestDot = value; best = k; }
  }
  return best;
}

/** Edges of the speed bins meteoroids are sorted into against the Earth, km/s. */
const METEOROID_SPEED_EDGES = [11.1, 12.5, 14, 16.3, 18, 20, 23, 27, 32, 40, 55, 72.2];
/** Width of the bins the closing speed of a meteoroid is gathered into, km/s. */
const CLOSING_BIN_KM_S = 3;

function meteoroidSpeedBins(): Array<{ speed: number; share: number }> {
  const bins: Array<{ speed: number; share: number }> = [];
  let total = 0;
  for (let k = 0; k + 1 < METEOROID_SPEED_EDGES.length; k += 1) {
    const from = METEOROID_SPEED_EDGES[k];
    const to = METEOROID_SPEED_EDGES[k + 1];
    const steps = 40;
    let share = 0;
    let moment = 0;
    for (let s = 0; s < steps; s += 1) {
      const v = from + ((s + 0.5) * (to - from)) / steps;
      const weight = (meteoroidSpeedDensity(v) * (to - from)) / steps;
      share += weight;
      moment += weight * v;
    }
    bins.push({ speed: moment / share, share });
    total += share;
  }
  for (const bin of bins) bin.share /= total;
  return bins;
}

export interface AttitudeInOrbit {
  /** The way the spacecraft flies, body frame. */
  ram: ReadonlyVec3;
  /** Toward the Earth's centre, body frame. Square to `ram`. */
  nadir: ReadonlyVec3;
}

export interface LowEarthOrbitThreat extends DebrisConditions, AttitudeInOrbit {
  /** Directions the sky is cut into for meteoroids and for shadowing. Default 160: 120 and 320 give the station the same result to 0.1 %. */
  skyDirections?: number;
  /** Another debris population in place of the built-in 1990 model, such as a table from ORDEM. */
  debris?: Population;
}

/**
 * The threat in a circular low Earth orbit, for a spacecraft that holds its
 * attitude against the flight direction and the Earth.
 *
 * Debris: every piece is taken to be in a circular orbit at the same height,
 * so it arrives in the local horizontal plane. Two such orbits meet at a
 * closing speed v = 2 v_orbit cos α, where α is the angle of arrival off the
 * flight direction, so each closing speed has its angle, half from the left
 * and half from the right. The split left and right is assumed even.
 *
 * Meteoroids: even over the sky and with the SSP 30425 speeds against the
 * Earth; the spacecraft's own speed is then taken off each, which bunches
 * them toward the front. Directions hidden by the Earth and its atmosphere
 * are left out.
 */
export function lowEarthOrbitThreat(conditions: LowEarthOrbitThreat): ThreatTable {
  const ram = unit(conditions.ram);
  const nadir = unit(conditions.nadir);
  if (Math.abs(dot(ram, nadir)) > 1e-6) throw new Error('The flight direction and the direction to the Earth must be square to each other.');
  const side = cross(nadir, ram);
  const orbitSpeed = circularSpeedKmS(conditions.altitudeKm);
  const grid = sphereDirections(conditions.skyDirections ?? 160);
  const directions = [...grid];
  const beams: Beam[] = [];
  const populations = [conditions.debris ?? debrisPopulation(conditions), meteoroidPopulation(conditions.altitudeKm)];

  // Debris.
  const width = 0.5;
  const cells: Array<{ speed: number; weight: number }> = [];
  let total = 0;
  for (let v = width / 2; v < 4 * orbitSpeed; v += width) {
    const weight = debrisSpeedDensityUnscaled(v, conditions.inclinationDeg, conditions.altitudeKm);
    if (weight > 0) { cells.push({ speed: v, weight }); total += weight; }
  }
  for (const { speed, weight } of cells) {
    const alpha = Math.acos(Math.min(1, speed / (2 * orbitSpeed)));
    for (const hand of [1, -1]) {
      // Arriving from α off the nose means travelling the other way.
      const travel: Vec3 = [
        -(Math.cos(alpha) * ram[0] + hand * Math.sin(alpha) * side[0]),
        -(Math.cos(alpha) * ram[1] + hand * Math.sin(alpha) * side[1]),
        -(Math.cos(alpha) * ram[2] + hand * Math.sin(alpha) * side[2])
      ];
      directions.push(travel);
      beams.push({ population: 0, direction: directions.length - 1, speedKmS: speed, share: weight / total / 2 });
    }
  }

  // Meteoroids.
  const sky = sphereDirections(600);
  const blockedCos = Math.cos(earthBlockedHalfAngleRad(conditions.altitudeKm));
  const gathered = new Map<number, { share: number; moment: number; direction: number }>();
  for (const bin of meteoroidSpeedBins()) {
    for (const travel of sky) {
      // It comes from the direction opposite to its travel; skip it when that is behind the Earth.
      if (-dot(travel, nadir) > blockedCos) continue;
      const closing: Vec3 = [
        bin.speed * travel[0] - orbitSpeed * ram[0], bin.speed * travel[1] - orbitSpeed * ram[1], bin.speed * travel[2] - orbitSpeed * ram[2]
      ];
      const speed = Math.hypot(closing[0], closing[1], closing[2]);
      // More are met when they close faster: the count goes with closing speed over own speed.
      const share = (bin.share / sky.length) * (speed / bin.speed);
      const direction = nearest(grid, [closing[0] / speed, closing[1] / speed, closing[2] / speed]);
      const key = direction * 64 + Math.min(63, Math.floor(speed / CLOSING_BIN_KM_S));
      const cell = gathered.get(key) ?? { share: 0, moment: 0, direction };
      cell.share += share;
      cell.moment += share * speed;
      gathered.set(key, cell);
    }
  }
  for (const cell of gathered.values()) {
    beams.push({ population: 1, direction: cell.direction, speedKmS: cell.moment / cell.share, share: cell.share });
  }

  return {
    populations, directions, beams,
    notes: [
      populations[0].note,
      'Debris is taken to arrive level with the horizon, evenly from left and right, from circular orbits at the same height.',
      populations[1].note,
      `Circular orbit at ${conditions.altitudeKm} km, ${orbitSpeed.toFixed(2)} km/s, attitude held to the flight direction and the Earth.`
    ]
  };
}

export interface DeepSpaceThreat {
  skyDirections?: number;
}

/**
 * Meteoroids alone, far from any planet at the Earth's distance from the Sun,
 * coming evenly from all of the sky at the SSP 30425 speeds.
 *
 * Those speeds are measured against the Earth. A ship between planets moves
 * differently, and meteoroids there are not even over the sky, so this is a
 * first figure, not a cruise assessment: NASA's MEM 3 is the tool for that.
 */
export function deepSpaceThreat(options: DeepSpaceThreat = {}): ThreatTable {
  const directions = sphereDirections(options.skyDirections ?? 160);
  const beams: Beam[] = [];
  for (const bin of meteoroidSpeedBins()) {
    for (let k = 0; k < directions.length; k += 1) {
      beams.push({ population: 0, direction: k, speedKmS: bin.speed, share: bin.share / directions.length });
    }
  }
  const population = meteoroidPopulation();
  return {
    populations: [population], directions, beams,
    notes: [population.note, 'Speeds are those measured against the Earth; a ship in transit and the true sky map need NASA\'s MEM 3.']
  };
}
