import { AU_M, DAY_SECONDS } from '../../../constants';
import { resolveBackendOrigin } from '../../app/runtimeConfig';
import { readSolarJson } from './solarPhysicsClient';

const MODEL = 'synthetic-thermal-continuum-v1';
// Reception interval from backend/sim/epoch_contract.py. Emission may precede it.
const MIN_JD_TDB = 2_447_892.5;
const MAX_JD_TDB = 2_469_807.5;
// https://ssd.jpl.nasa.gov/astro_par.html
const LIGHT_SECONDS_PER_AU = AU_M / 299_792_458;

const SOURCE_FIELDS = [
  'magnetic_j', 'injected_j', 'thermal_excess_j', 'radiated_j', 'conducted_j',
  'active_regions', 'temperature_k', 'xray_w', 'euv_w',
] as const;
type Source = Record<typeof SOURCE_FIELDS[number], number>;

interface Band {
  normal_w_m2: number;
  upper_w_m2: number;
  kind: 'upper_bound' | 'airless';
  transmission_upper: number;
}

const RECEIVER_FIELDS = ['body', 'distance_au', 'light_time_s', 'emission_jd_tdb', 'xray', 'euv'];

interface Receiver {
  body: 'earth' | 'moon' | 'mars';
  distance_au: number;
  light_time_s: number;
  emission_jd_tdb: number;
  xray: Band;
  euv: Band;
  /** Alternate full-Sun FISM2 daily scenario. Keep separate from the thermal continuum. */
  daily_euv?: Band;
}

export interface RadiationSnapshot {
  model: typeof MODEL;
  epoch_jd_tdb: number;
  mu: number;
  source: Source;
  receivers: Receiver[];
}

function hasFields(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

// Relative tolerance preserves the distinction between tiny positive bounds and zero.
function matches(actual: number, expected: number): boolean {
  return Math.abs(actual - expected) <= 1e-10 * actual;
}

function isSource(value: unknown): value is Source {
  if (!hasFields(value, SOURCE_FIELDS) || !Object.values(value).every(nonnegative)) return false;
  // All source sums and the peak temperature cover the currently living regions.
  return value.active_regions === 0
    ? Object.values(value).every(field => field === 0)
    : Number.isSafeInteger(value.active_regions) && value.temperature_k !== 0;
}

function validBand(value: unknown, airless: boolean, mu: number): value is Band {
  if (!hasFields(value, ['normal_w_m2', 'upper_w_m2', 'kind', 'transmission_upper'])) return false;
  const { normal_w_m2: normal, upper_w_m2: upper, kind, transmission_upper: transmission } = value;
  if (!nonnegative(normal) || !nonnegative(upper) || !nonnegative(transmission)) return false;
  if (airless) {
    if (kind !== 'airless' || transmission !== 1) return false;
  } else if (kind !== 'upper_bound' || transmission <= 0 || transmission >= 1) {
    return false;
  }
  if (mu <= 0 || normal === 0) return upper === 0;
  // The server rounds positive products that underflow up to the least positive double.
  const projected = normal * mu;
  return upper <= Math.max(Number.MIN_VALUE, projected)
    && matches(upper, Math.max(Number.MIN_VALUE, projected * transmission));
}

function validReceiver(value: unknown, epoch: number, mu: number): value is Receiver {
  if (!hasFields(value, RECEIVER_FIELDS) && !hasFields(value, [...RECEIVER_FIELDS, 'daily_euv'])) return false;
  const { body, distance_au: distance, light_time_s: delay, emission_jd_tdb: emission } = value;
  if (body !== 'earth' && body !== 'moon' && body !== 'mars') return false;
  // The source is evaluated at reception. Each thermal beam samples an earlier source.
  return nonnegative(distance) && distance > 0 && nonnegative(delay) && delay > 0
    && matches(delay, distance * LIGHT_SECONDS_PER_AU)
    && nonnegative(emission) && emission < epoch
    && Math.abs(emission - (epoch - delay / DAY_SECONDS)) <= Number.EPSILON * epoch
    && validBand(value.xray, body === 'moon', mu) && validBand(value.euv, body === 'moon', mu)
    && (!Object.hasOwn(value, 'daily_euv') || (validBand(value.daily_euv, body === 'moon', mu)
      && value.daily_euv.transmission_upper === value.euv.transmission_upper));
}

function validDailyEuv(receivers: Receiver[]): boolean {
  // The daily scenario has one common epoch. Undo inverse-square dilution for comparison.
  const atOneAu = receivers.map(({ daily_euv, distance_au }) =>
    daily_euv && daily_euv.normal_w_m2 * distance_au ** 2);
  const reference = atOneAu[0];
  return reference === undefined
    ? atOneAu.every(value => value === undefined)
    : atOneAu.every(value => nonnegative(value) && matches(value, reference));
}

function validate(value: unknown, epoch: number, mu: number): RadiationSnapshot {
  if (!hasFields(value, ['model', 'epoch_jd_tdb', 'mu', 'source', 'receivers'])
    || value.model !== MODEL || value.epoch_jd_tdb !== epoch || value.mu !== mu) {
    throw new Error('Solar radiation response does not match request');
  }
  const { source, receivers } = value;
  if (!isSource(source) || source.injected_j > source.magnetic_j
    || !matches(source.injected_j, source.thermal_excess_j + source.radiated_j + source.conducted_j)) {
    throw new Error('Invalid solar radiation source or energy budget');
  }
  if (!Array.isArray(receivers) || receivers.length !== 3
    || !receivers.every((item): item is Receiver => validReceiver(item, epoch, mu))
    || new Set(receivers.map(item => item.body)).size !== 3 || !validDailyEuv(receivers)) {
    throw new Error('Invalid solar radiation receivers');
  }
  return { model: MODEL, epoch_jd_tdb: epoch, mu, source, receivers };
}

/** One on-demand request. The caller owns the deadline and cancellation. */
export async function fetchSolarRadiation(
  origin: string, jdTdb: number, mu: number, signal: AbortSignal,
): Promise<RadiationSnapshot> {
  signal.throwIfAborted();
  if (!Number.isFinite(jdTdb) || jdTdb < MIN_JD_TDB || jdTdb > MAX_JD_TDB) {
    throw new RangeError('Unsupported solar radiation epoch');
  }
  if (!Number.isFinite(mu) || Math.abs(mu) > 1) throw new RangeError('Invalid solar incidence cosine');
  const base = resolveBackendOrigin(origin, globalThis.location?.origin ?? '');
  const query = new URLSearchParams({ jd_tdb: String(jdTdb), mu: String(mu) });
  const response = await fetch(`${base}/solar/radiation?${query}`, { cache: 'no-store', redirect: 'error', signal });
  if (response.status !== 200) {
    void response.body?.cancel().catch(() => {});
    throw new Error(`Solar radiation request failed with HTTP ${response.status}`);
  }
  const payload = await readSolarJson(response, signal);
  signal.throwIfAborted();
  return validate(payload, jdTdb, mu);
}
