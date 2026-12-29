import { elementsAfterDeltaV } from './control/maneuver';
import { MeanElementPropagator, type MeanElements } from './physics/averaged';
import { type SpaceWeather } from './physics/atmosphere';
import { DAY_SECONDS, EARTH_EQUATORIAL_RADIUS_KM } from './physics/constants';
import { createForceModel, type ForceModel, type SpacecraftProperties } from './physics/forceModel';
import { createNrlmsise00Atmosphere } from './physics/nrlmsise00Atmosphere';

/** One satellite handed to the drift engine: its mean elements at the start time and what the forces act on. */
export interface DriftSatellite {
  elements: MeanElements;
  spacecraft: SpacecraftProperties;
}

export interface DriftEngineOptions {
  weather: SpaceWeather;
  /** Milliseconds on a steady clock. Default: performance.now. */
  now?: () => number;
  /** Elements are handed back no more often than this per satellite, ms of wall time. Default 250. */
  reportEveryMs?: number;
}

export interface DriftStatus {
  /** Mean elements at the time the engine has reached (their `epochJd`). */
  elements: MeanElements;
  decayed: boolean;
  /** Days of sim time the satellite still has to be carried to reach the clock. */
  lagDays: number;
}

/** Drag is left out for orbits whose perigee stays above this height, km: the air there is too thin to matter. */
const DRAG_CEILING_PERIGEE_KM = 1_500;
/** Longest stretch of work on one satellite before the next gets a turn, steps of the propagator. */
const STEPS_PER_TURN = 6;

interface Entry {
  seed: DriftSatellite;
  propagator: MeanElementPropagator;
  withDrag: boolean;
  reportedJd: number;
  reportedAtMs: number;
}

/**
 * Carries a set of satellites forward under natural forces alone, from the
 * moment it is created: no station-keeping, no reboosts. Each satellite's mean
 * elements drift under Earth's gravity field to degree and order 4, the Sun's
 * and Moon's pull, sunlight pressure with Earth's shadow, and drag in an
 * NRLMSISE-00 atmosphere (see physics/averaged.ts).
 *
 * The work is sliced: `advance` spends a few milliseconds a frame, the
 * satellite furthest behind first, so a fast clock or a long jump shows as lag
 * rather than a frozen page. Before the start time the engine holds every
 * satellite at its start elements.
 */
export class SatelliteDriftEngine {
  readonly startJd: number;
  private readonly entries: Entry[];
  private readonly now: () => number;
  private readonly reportEveryMs: number;
  private dragModel: ForceModel;
  private vacuumModel: ForceModel;
  private weatherNow: SpaceWeather;

  constructor(startJd: number, satellites: readonly DriftSatellite[], options: DriftEngineOptions) {
    this.startJd = startJd;
    this.now = options.now ?? (() => globalThis.performance.now());
    this.reportEveryMs = options.reportEveryMs ?? 250;
    this.weatherNow = options.weather;
    [this.dragModel, this.vacuumModel] = forceModels(options.weather);
    // The start elements are what the caller already shows, so they are not news.
    this.entries = satellites.map((seed) => ({ ...this.entry(seed, seed.elements), reportedJd: seed.elements.epochJd }));
  }

  get count(): number {
    return this.entries.length;
  }

  get weather(): SpaceWeather {
    return this.weatherNow;
  }

  /** Change the solar and geomagnetic activity from here on; each orbit carries on from where it is. */
  setWeather(weather: SpaceWeather): void {
    this.weatherNow = weather;
    [this.dragModel, this.vacuumModel] = forceModels(weather);
    for (const [index, entry] of this.entries.entries()) {
      if (entry.propagator.decayed) continue;
      this.entries[index] = { ...this.entry(entry.seed, entry.propagator.elements()), reportedJd: entry.reportedJd, reportedAtMs: entry.reportedAtMs };
    }
  }

  private entry(seed: DriftSatellite, elements: MeanElements): Entry {
    const perigeeKm = elements.aKm * (1 - elements.e) - EARTH_EQUATORIAL_RADIUS_KM;
    const withDrag = perigeeKm < DRAG_CEILING_PERIGEE_KM;
    return {
      seed,
      withDrag,
      propagator: new MeanElementPropagator(withDrag ? this.dragModel : this.vacuumModel, seed.spacecraft, elements),
      reportedJd: Number.NaN,
      reportedAtMs: Number.NEGATIVE_INFINITY
    };
  }

  /**
   * Work toward the clock time for about `budgetMs`, the `first` satellite
   * ahead of the rest. At least one step is always taken, so a zero budget
   * still makes progress. Returns the satellites whose elements are newer than
   * the ones last returned for them.
   */
  advance(jd: number, budgetMs: number, first = -1): number[] {
    const target = Math.max(jd, this.startJd);
    const stopAtMs = this.now() + budgetMs;
    let stepsTaken = 0;
    const order = this.entries.map((_, index) => index)
      .sort((a, b) => this.lag(b, target) - this.lag(a, target));
    if (first >= 0 && first < this.entries.length) {
      order.splice(order.indexOf(first), 1);
      order.unshift(first);
    }
    for (const index of order) {
      let entry = this.entries[index];
      if (entry.propagator.decayed && target < entry.propagator.jd) {
        // Back before the re-entry: start over from the seed and come forward again.
        entry = this.entries[index] = this.entry(entry.seed, entry.seed.elements);
      }
      if (this.lag(index, target) === 0) continue;
      let turn = 0;
      entry.propagator.advanceTo(target, {
        deadline: () => {
          const out = turn >= STEPS_PER_TURN || (stepsTaken > 0 && this.now() >= stopAtMs);
          if (!out) {
            turn += 1;
            stepsTaken += 1;
          }
          return out;
        }
      });
      if (stepsTaken > 0 && this.now() >= stopAtMs) break;
    }

    const changed: number[] = [];
    const nowMs = this.now();
    this.entries.forEach((entry, index) => {
      if (entry.propagator.jd === entry.reportedJd) return;
      const caughtUp = this.lag(index, target) === 0;
      if (!caughtUp && nowMs - entry.reportedAtMs < this.reportEveryMs) return;
      entry.reportedJd = entry.propagator.jd;
      entry.reportedAtMs = nowMs;
      changed.push(index);
    });
    return changed;
  }

  /**
   * Give a satellite a push from its thrusters: `deltaVMS` in m/s, equatorial
   * J2000, applied in one piece where the satellite is at the time the engine
   * has reached. Its orbit is carried on from the new elements. The mean
   * elements are taken as the orbit's own for this, which misplaces the
   * change in the semi-major axis by about a part in a thousand.
   */
  applyDeltaV(index: number, deltaVMS: readonly [number, number, number]): void {
    const entry = this.entries[index];
    if (!entry || entry.propagator.decayed) return;
    const before = entry.propagator.elements();
    const after = { ...elementsAfterDeltaV(before, deltaVMS), epochJd: before.epochJd };
    this.entries[index] = { ...this.entry(entry.seed, after), reportedJd: Number.NaN, reportedAtMs: Number.NEGATIVE_INFINITY };
  }

  private lag(index: number, target: number): number {
    const propagator = this.entries[index].propagator;
    if (propagator.decayed && target >= propagator.jd) return 0;
    const days = Math.abs(target - propagator.jd);
    return days < 1e-9 ? 0 : days;
  }

  status(index: number, jd: number): DriftStatus {
    const propagator = this.entries[index].propagator;
    return {
      elements: propagator.elements(),
      decayed: propagator.decayed,
      lagDays: this.lag(index, Math.max(jd, this.startJd))
    };
  }

  /** The largest lag of any satellite behind the clock, days. */
  worstLagDays(jd: number): number {
    const target = Math.max(jd, this.startJd);
    let worst = 0;
    for (let index = 0; index < this.entries.length; index += 1) worst = Math.max(worst, this.lag(index, target));
    return worst;
  }

  /** Mean rate of change of the semi-major axis now, km a day (negative while decaying). */
  axisRateKmPerDay(index: number): number {
    const propagator = this.entries[index].propagator;
    return propagator.decayed ? 0 : propagator.rates().aKmS * DAY_SECONDS;
  }

  /** True when drag is part of this satellite's force model. */
  feelsDrag(index: number): boolean {
    return this.entries[index].withDrag;
  }
}

function forceModels(weather: SpaceWeather): [ForceModel, ForceModel] {
  return [
    createForceModel({ weather, atmosphere: createNrlmsise00Atmosphere(), drag: true }),
    createForceModel({ weather, drag: false })
  ];
}
