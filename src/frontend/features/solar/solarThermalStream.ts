import { clamp } from '../../../constants';
import {
  THERMAL_MAX_JD_TDB, THERMAL_MIN_JD_TDB, THERMAL_WINDOW_RADIUS_DAYS,
  type SolarThermalClient, type ThermalEvent, type ThermalWindow,
} from './solarThermalClient';
import { sampleThermalEvent, type ActiveThermalEvent } from './solarThermalSampling';

export type ThermalFrame = {
  status: 'loading' | 'ready' | 'unavailable';
  active: ActiveThermalEvent[];
  replay: ThermalEvent | null;
};

const REQUEST_INTERVAL_MS = 800; // 75/min sustained, leaving headroom below the server's 90/min.
const RETRY_MS = 10_000;
const PREFETCH_SECONDS = 0.8;

function supported(jd: number): boolean {
  return jd >= THERMAL_MIN_JD_TDB && jd <= THERMAL_MAX_JD_TDB;
}

function adjacentCenter(edge: number, rate: number): number {
  return clamp(edge + Math.sign(rate) * THERMAL_WINDOW_RADIUS_DAYS, THERMAL_MIN_JD_TDB, THERMAL_MAX_JD_TDB);
}

// Adjacent windows share an inclusive edge. Check for coverage beyond it in
// case a previous seek or reversal already loaded an overlapping interval.
function prefetch(cache: ThermalWindow[], current: ThermalWindow, jd: number, rate: number): number | null {
  if (!rate) return null;
  const edge = rate > 0 ? current.end_jd_tdb : current.start_jd_tdb;
  if (Math.abs(edge - jd) > Math.abs(rate) * PREFETCH_SECONDS) return null;
  const target = adjacentCenter(edge, rate);
  if (target === edge || cache.some(w => rate > 0
    ? w.start_jd_tdb <= edge && edge < w.end_jd_tdb
    : w.start_jd_tdb < edge && edge <= w.end_jd_tdb)) return null;
  return target;
}

function frameAt(
  jd: number, from: number, cache: ThermalWindow[], current: ThermalWindow | undefined, failed: boolean,
): ThermalFrame {
  const active: ActiveThermalEvent[] = [];
  let heating: ThermalEvent | null = null;
  let nearest: ThermalEvent | null = null;
  // Sample a single covering window. Neighboring windows can contain the same
  // event's cooling tail, or a known pulse with no coverage of the present.
  for (const event of current?.events ?? []) {
    const sample = sampleThermalEvent(event, jd);
    if (sample) active.push({ event, sample });
    if (!supported(event.start_jd_tdb)) continue;
    if (sample && sample.age_s <= event.duration_s) heating = event;
    if (!nearest || Math.abs(event.start_jd_tdb - jd) < Math.abs(nearest.start_jd_tdb - jd)) nearest = event;
  }

  // Search back to the last seek/turn, including replies received after the
  // clock passed a whole pulse. Keep a crossing whose onset has coverage
  // so replay can start immediately, even during a delivery outage.
  const low = Math.min(from, jd);
  const high = Math.max(from, jd);
  let crossed: ThermalEvent | null = null;
  for (const window of cache) {
    const first = Math.max(low, window.start_jd_tdb);
    for (const event of window.events) {
      const start = event.start_jd_tdb;
      if (start < first || start > high) continue;
      if (!crossed || Math.abs(start - jd) < Math.abs(crossed.start_jd_tdb - jd)) crossed = event;
    }
  }
  return {
    status: current ? 'ready' : failed ? 'unavailable' : 'loading',
    active,
    replay: heating ?? crossed ?? nearest,
  };
}

/** One stream per simulation clock. Only delivery scheduling uses wall time. */
export function createSolarThermalStream({ client }: { client: SolarThermalClient }) {
  const cache: ThermalWindow[] = [];
  let cursor: { jd: number; from: number; direction: number; nowMs: number } | undefined;
  let request: { owner: AbortController; jd: number } | undefined;
  let nextSlotMs = -Infinity;
  let retryMs = -Infinity;
  let disposed = false;

  function cancel() {
    request?.owner.abort();
    request = undefined;
  }

  async function load(jd: number, nowMs: number) {
    const owner = new AbortController();
    request = { owner, jd };
    try {
      const window = await client.load(jd, owner.signal);
      if (owner.signal.aborted) return;
      cache.unshift(window);
      if (cache.length > 3) cache.pop();
    } catch (error) {
      if (owner.signal.aborted) return;
      const delay = error instanceof Error && 'retryAfterMs' in error ? error.retryAfterMs : null;
      retryMs = (cursor?.nowMs ?? nowMs) + (typeof delay === 'number' && Number.isFinite(delay)
        ? Math.max(RETRY_MS, delay) : RETRY_MS);
    } finally {
      if (request?.owner === owner) request = undefined;
    }
  }

  function update(jd: number, rateDaysSec: number, nowMs: number): ThermalFrame {
    if (disposed || !supported(jd) || !Number.isFinite(nowMs)) {
      cancel();
      cursor = undefined;
      return { status: 'unavailable', active: [], replay: null };
    }

    const rate = Number.isFinite(rateDaysSec) ? rateDaysSec : 0;
    const direction = Math.sign(rate) || cursor?.direction || 0;
    const previous = cursor?.jd ?? jd;
    const delta = jd - previous;
    // Server snapshots can be batched (down to 5 Hz). A step inconsistent
    // with playback starts a new replay history, as does turning around.
    const elapsed = cursor ? (nowMs - cursor.nowMs) / 1000 : 0;
    const seek = delta !== 0 && (Math.sign(delta) !== Math.sign(rate) || Math.abs(delta) > Math.abs(rate) * (elapsed + 0.25));
    const turn = cursor && direction !== cursor.direction;
    const from = !cursor || seek ? jd : turn ? previous : cursor.from;
    cursor = { jd, from, direction, nowMs };

    const index = cache.findIndex(w => w.start_jd_tdb <= jd && jd <= w.end_jd_tdb);
    if (index > 0) cache.unshift(...cache.splice(index, 1));
    const current = index < 0 ? undefined : cache[0];
    if (request && (seek || turn || (!rate && !current)) && Math.abs(request.jd - jd) > THERMAL_WINDOW_RADIUS_DAYS) {
      cancel();
    }

    // Reserve extra slots for a seek or pause. Ordinary playback can borrow
    // one interval to prime the next window, even at the default 4 days/s.
    const burst = seek || turn || !rate ? 3 : 1;
    if (!request && nowMs >= retryMs && nowMs + burst * REQUEST_INTERVAL_MS >= nextSlotMs) {
      // If delivery lagged past the edge, use all four days ahead. A centered
      // window could otherwise arrive expired every time at 4 days/s.
      const catchUp = cache.length > 0 && !seek && !turn;
      const target = current ? prefetch(cache, current, jd, rate) : catchUp ? adjacentCenter(jd, rate) : jd;
      if (target !== null) {
        nextSlotMs = Math.max(nowMs, nextSlotMs) + REQUEST_INTERVAL_MS;
        void load(target, nowMs);
      }
    }
    return frameAt(jd, from, cache, current, nowMs < retryMs);
  }

  return {
    update,
    dispose() {
      disposed = true;
      cancel();
      cache.length = 0;
      cursor = undefined;
    },
  };
}
