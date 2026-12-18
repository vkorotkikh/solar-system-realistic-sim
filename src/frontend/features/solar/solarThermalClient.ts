import { DAY_SECONDS } from '../../../constants';
import { resolveBackendOrigin } from '../../app/runtimeConfig';
import { readSolarJson } from './solarPhysicsClient';
import { SOLAR_ROTATION_COEFFICIENTS_DEG_DAY } from './solarRotation';

const MODEL = 'synthetic-thermal-eruptions-v1';
const PULSE_SECONDS = 200;
const BACKGROUND_K = 1e6;
const TIMEOUT_MS = 10_000;
// Both latitude terms are negative, so the poles and equator bound the rotation rate.
const [equatorial, sin2, sin4] = SOLAR_ROTATION_COEFFICIENTS_DEG_DAY;
const MIN_ROTATION = (equatorial + sin2 + sin4) * (Math.PI / 180);
const MAX_ROTATION = equatorial * (Math.PI / 180);

// The inclusive request limits mirror backend/sim/epoch_contract.py.
export const THERMAL_MIN_JD_TDB = 2_447_892.5;
export const THERMAL_MAX_JD_TDB = 2_469_807.5;
export const THERMAL_WINDOW_RADIUS_DAYS = 2;

export interface ThermalSample {
  age_s: number;
  temperature_k: number;
  thermal_excess_j: number;
  xray_w: number;
  euv_w: number;
}

export interface ThermalEvent {
  event_id: string;
  start_jd_tdb: number;
  duration_s: number;
  energy_j: number;
  /** Unit directions in the solar equatorial frame at the start of heating. */
  negative: [number, number, number];
  positive: [number, number, number];
  rotation_rad_day: number;
  samples: ThermalSample[];
}

export interface ThermalWindow {
  model: typeof MODEL;
  start_jd_tdb: number;
  end_jd_tdb: number;
  events: ThermalEvent[];
}

export interface SolarThermalClient {
  load(jdTdb: number, signal: AbortSignal): Promise<ThermalWindow>;
}

const EVENT_FIELDS = [
  'event_id', 'start_jd_tdb', 'duration_s', 'energy_j',
  'negative', 'positive', 'rotation_rad_day', 'samples',
];
const SAMPLE_FIELDS = ['age_s', 'temperature_k', 'thermal_excess_j', 'xray_w', 'euv_w'];

function hasFields(value: unknown, fields: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function unitVector(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(finite)
    && Math.abs(Math.hypot(...value) - 1) < 1e-6;
}

function validCurve(samples: unknown, onset: number, energy: number): samples is ThermalSample[] {
  if (!Array.isArray(samples) || samples.length < 2 || samples.length > 128) return false;
  let previousJd: number | undefined;
  let hasShutoff = false;
  for (const sample of samples) {
    if (!hasFields(sample, SAMPLE_FIELDS)) return false;
    const { age_s: age, temperature_k: temperature, thermal_excess_j: excess, xray_w, euv_w } = sample;
    if (!finite(age) || age > 3 * DAY_SECONDS
      || !finite(temperature) || temperature < BACKGROUND_K || !finite(excess) || excess < 0
      || !finite(xray_w) || xray_w < 0 || !finite(euv_w) || euv_w < 0) return false;
    // Distinct ages can round to the same TDB instant used by the sampler.
    const jd = onset + age / DAY_SECONDS;
    if (previousJd === undefined ? age !== 0 || temperature !== BACKGROUND_K : jd <= previousJd) return false;
    previousJd = jd;
    // The rectangular heat pulse cannot store more than the energy injected so far.
    const injected = energy * Math.min(age / PULSE_SECONDS, 1);
    if (excess > injected && excess - injected > 1e-10 * injected) return false;
    if (age === PULSE_SECONDS) hasShutoff = true;
  }
  return hasShutoff;
}

function validEvent(value: unknown, start: number, end: number): value is ThermalEvent {
  if (!hasFields(value, EVENT_FIELDS)) return false;
  const { event_id: id, start_jd_tdb: onset, duration_s, energy_j, negative, positive, rotation_rad_day, samples } = value;
  const identity = typeof id === 'string' && /^ar-\d{3}@(\d{7}(?:\.\d{1,10})?)$/.exec(id);
  if (!identity || !finite(onset) || onset > end || Number(identity[1]) >= onset
    || duration_s !== PULSE_SECONDS || !finite(energy_j) || energy_j <= 0
    || !finite(rotation_rad_day) || rotation_rad_day < MIN_ROTATION || rotation_rad_day > MAX_ROTATION
    || !unitVector(negative) || !unitVector(positive) || !validCurve(samples, onset, energy_j)) return false;
  // A coincident or antipodal pair cannot define the arcade's local frame.
  const dot = negative[0] * positive[0] + negative[1] * positive[1] + negative[2] * positive[2];
  // Earlier onsets are legitimate, even before the supported range, while cooling overlaps.
  return Math.abs(dot) < 1 - 1e-5 && onset + samples[samples.length - 1].age_s / DAY_SECONDS >= start;
}

function validate(value: unknown, jdTdb: number): ThermalWindow {
  const start = Math.max(THERMAL_MIN_JD_TDB, jdTdb - THERMAL_WINDOW_RADIUS_DAYS);
  const end = Math.min(THERMAL_MAX_JD_TDB, jdTdb + THERMAL_WINDOW_RADIUS_DAYS);
  if (!hasFields(value, ['model', 'start_jd_tdb', 'end_jd_tdb', 'events'])
    || value.model !== MODEL || value.start_jd_tdb !== start || value.end_jd_tdb !== end) {
    throw new Error('Solar eruption window does not match request');
  }
  const { events } = value;
  if (!Array.isArray(events) || events.length > 105) throw new Error('Invalid solar eruption list');
  const ids = new Set<string>();
  let previous: ThermalEvent | undefined;
  for (const event of events) {
    if (!validEvent(event, start, end) || ids.has(event.event_id)) throw new Error('Invalid solar eruption');
    if (previous && (event.start_jd_tdb < previous.start_jd_tdb
      || (event.start_jd_tdb === previous.start_jd_tdb && event.event_id < previous.event_id))) {
      throw new Error('Solar eruptions out of order');
    }
    ids.add(event.event_id);
    previous = event;
  }
  return { model: MODEL, start_jd_tdb: start, end_jd_tdb: end, events };
}

async function request(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal });
  try {
    signal.throwIfAborted();
    if (response.status !== 200) {
      const error = new Error(`Solar eruption request failed with HTTP ${response.status}`);
      const seconds = response.headers.get('Retry-After');
      if (seconds && /^\d+$/.test(seconds)) {
        throw Object.assign(error, { retryAfterMs: Math.min(120, Number(seconds)) * 1_000 });
      }
      throw error;
    }
    return await readSolarJson(response, signal);
  } finally {
    // Also discard a late response or one rejected by its Content-Length.
    if (!response.bodyUsed) void response.body?.cancel().catch(() => {});
  }
}

export function createSolarThermalClient({ baseUrl }: { baseUrl: () => string }): SolarThermalClient {
  return {
    async load(jdTdb, signal) {
      signal.throwIfAborted();
      if (!finite(jdTdb) || jdTdb < THERMAL_MIN_JD_TDB || jdTdb > THERMAL_MAX_JD_TDB) {
        throw new RangeError('Unsupported solar eruption epoch');
      }
      const base = resolveBackendOrigin(baseUrl(), globalThis.location?.origin ?? '');
      const url = `${base}/solar/eruptions?jd_tdb=${jdTdb}`;
      const deadline = new AbortController();
      const live = AbortSignal.any([signal, deadline.signal]);
      const timer = setTimeout(() => {
        deadline.abort(new DOMException('Solar eruption request timed out', 'TimeoutError'));
      }, TIMEOUT_MS);
      // Settle even if an embedding transport ignores the signal during fetch or body decoding.
      let onAbort!: () => void;
      const cancelled = new Promise<never>((_, reject) => {
        onAbort = () => reject(live.reason);
        live.addEventListener('abort', onAbort, { once: true });
      });
      try {
        const payload = await Promise.race([request(url, live), cancelled]);
        live.throwIfAborted();
        return validate(payload, jdTdb);
      } finally {
        live.removeEventListener('abort', onAbort);
        clearTimeout(timer);
      }
    },
  };
}
