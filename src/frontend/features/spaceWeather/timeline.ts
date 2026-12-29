import { DAY_MILLISECONDS, julianDateFromUnixMs, tdbJulianDateToUtc, unixMsFromJulianDate, utcJulianDateToTdb } from '../../../constants';

/** ap for Kp in thirds, 0o to 9o. ap is linear in the disturbance and Kp is not, so averages use ap. */
export const AP_BY_KP_THIRD = [
  0, 2, 3, 4, 5, 6, 7, 9, 12, 15, 18, 22, 27, 32, 39, 48, 56, 67, 80, 94, 111, 132, 154, 179, 207, 236, 300, 400,
] as const;
const THREE_HOURS_MS = DAY_MILLISECONDS / 8;
const DAY_BYTES = 10;
/** Days averaged for F10.7A, centered. */
const MEAN_DAYS = 81;
/** Six measured minima from 1964 to 2019 are 11.0 years apart on average. */
const CYCLE_DAYS = 4_018;
/** How fast an estimate leaves the last measured level. See docs/space-weather-and-magnetic-field.md for the test. */
const MEMORY_DAYS = 500;

/**
 * Conditions at one instant. `f107`, `f107A` and `ap` are the inputs NRLMSISE-00 names,
 * so the whole sample can be passed where only those three are expected.
 */
export interface SpaceWeatherSample {
  /** `typical` outside the record: a level from past solar cycles that contains no storms. */
  readonly source: 'measured' | 'typical';
  /** Planetary index of this three-hour interval, 0 to 9 in thirds. */
  readonly kp: number;
  /** The same interval as an equivalent amplitude, 0 to 400. */
  readonly ap3h: number;
  /** Daily mean of ap for the UTC day. */
  readonly ap: number;
  /** Observed 10.7 cm flux of the previous day, in solar flux units. */
  readonly f107: number;
  /** Mean observed flux over 81 days centered on this day. */
  readonly f107A: number;
  /**
   * The seven-value ap history of NRLMSISE-00: the daily mean, then ap now and 3, 6 and 9 hours ago,
   * then the means of the eight values from 12 to 33 and from 36 to 57 hours ago.
   */
  readonly apHistory: readonly number[];
}

export interface SpaceWeatherTimeline {
  /** The record's first and last days, as UTC milliseconds at 0 h. */
  readonly firstDayMs: number;
  readonly lastDayMs: number;
  at(jdTdb: number): SpaceWeatherSample;
  /** Kp of the three-hour interval holding this time, or undefined outside the record. */
  kpAt(unixMs: number): number | undefined;
}

export function unixMsFromTdb(jdTdb: number): number {
  // A Julian date near today resolves 40 microseconds, so 0 h can land just before midnight.
  return Math.round(unixMsFromJulianDate(tdbJulianDateToUtc(jdTdb)));
}
export function tdbFromUnixMs(unixMs: number): number {
  return utcJulianDateToTdb(julianDateFromUnixMs(unixMs));
}

function average(count: number, value: (index: number) => number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) sum += value(i);
  return sum / count;
}

export function decodeTimeline(metadata: { firstDay: string; days: number }, bytes: ArrayBuffer): SpaceWeatherTimeline {
  const { days } = metadata;
  const firstDayMs = Date.parse(`${metadata.firstDay}T00:00:00Z`);
  if (!Number.isFinite(firstDayMs) || !(days > MEAN_DAYS) || bytes.byteLength !== days * DAY_BYTES) {
    throw new Error('Space weather record does not match its description');
  }
  const view = new DataView(bytes);
  const flux = Float64Array.from({ length: days }, (_, day) => view.getUint16(day * DAY_BYTES + 8, true) / 10);
  const third = (slot: number) => view.getUint8(Math.floor(slot / 8) * DAY_BYTES + slot % 8);
  for (let slot = 0; slot < days * 8; slot++) {
    if (third(slot) >= AP_BY_KP_THIRD.length) throw new Error('Space weather record holds an invalid Kp');
  }
  const dailyAp = Float64Array.from({ length: days }, (_, day) => average(8, i => AP_BY_KP_THIRD[third(day * 8 + i)]));

  /** An estimate for any day outside the record, continuous with it at both ends. */
  function estimator(daily: Float64Array) {
    const sums = new Float64Array(days + 1);
    for (let day = 0; day < days; day++) sums[day + 1] = sums[day] + daily[day];
    const smooth = (day: number) => {
      const from = Math.max(0, day - (MEAN_DAYS - 1) / 2), to = Math.min(days, day + (MEAN_DAYS + 1) / 2);
      return (sums[to] - sums[from]) / (to - from);
    };
    /** The same phase in every cycle on record, averaged. */
    const cycle = (day: number) => {
      const phase = ((day % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS;
      let sum = 0, count = 0;
      for (let d = phase; d < days; d += CYCLE_DAYS, count++) sum += smooth(d);
      return sum / count;
    };
    const first = (sums[MEAN_DAYS] - sums[0]) / MEAN_DAYS - cycle(0);
    const last = (sums[days] - sums[days - MEAN_DAYS]) / MEAN_DAYS - cycle(days - 1);
    return (day: number) => day < 0
      ? cycle(day) + first * Math.exp(day / MEMORY_DAYS)
      : cycle(day) + last * Math.exp((days - 1 - day) / MEMORY_DAYS);
  }
  const typicalFlux = estimator(flux), typicalAp = estimator(dailyAp);
  const recorded = (day: number) => day >= 0 && day < days;
  const fluxOn = (day: number) => recorded(day) ? flux[day] : typicalFlux(day);
  const apOn = (day: number) => recorded(day) ? dailyAp[day] : typicalAp(day);
  const apIn = (slot: number) => {
    const day = Math.floor(slot / 8);
    return recorded(day) ? AP_BY_KP_THIRD[third(slot)] : typicalAp(day);
  };
  const kpIn = (slot: number) => {
    const day = Math.floor(slot / 8);
    if (recorded(day)) return third(slot) / 3;
    const ap = typicalAp(day);
    let nearest = 0;
    AP_BY_KP_THIRD.forEach((value, i) => { if (Math.abs(value - ap) < Math.abs(AP_BY_KP_THIRD[nearest] - ap)) nearest = i; });
    return nearest / 3;
  };

  let lastSlot = NaN, sample: SpaceWeatherSample | undefined;
  return {
    firstDayMs,
    lastDayMs: firstDayMs + (days - 1) * DAY_MILLISECONDS,
    at(jdTdb) {
      const slot = Math.floor((unixMsFromTdb(jdTdb) - firstDayMs) / THREE_HOURS_MS);
      if (!Number.isFinite(slot)) throw new RangeError('Expected a finite Julian date');
      if (sample && slot === lastSlot) return sample;
      const day = Math.floor(slot / 8);
      const ap = apOn(day), ap3h = apIn(slot);
      lastSlot = slot;
      return sample = {
        source: recorded(day) ? 'measured' : 'typical',
        kp: kpIn(slot), ap3h, ap,
        f107: fluxOn(day - 1),
        f107A: average(MEAN_DAYS, i => fluxOn(day + i - (MEAN_DAYS - 1) / 2)),
        apHistory: [ap, ap3h, apIn(slot - 1), apIn(slot - 2), apIn(slot - 3),
          average(8, i => apIn(slot - 4 - i)), average(8, i => apIn(slot - 12 - i))],
      };
    },
    kpAt(unixMs) {
      const slot = Math.floor((unixMs - firstDayMs) / THREE_HOURS_MS);
      return recorded(Math.floor(slot / 8)) ? kpIn(slot) : undefined;
    },
  };
}

/** Fetches the 247 KiB record. Call it once and keep the result. */
export async function loadTimeline(signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<SpaceWeatherTimeline> {
  const base = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}data/space-weather`;
  const responses = await Promise.all([fetcher(`${base}.json`, { signal }), fetcher(`${base}.bin`, { signal })]);
  if (responses.some(response => !response.ok)) throw new Error('Space weather record unavailable');
  return decodeTimeline(await responses[0].json(), await responses[1].arrayBuffer());
}
