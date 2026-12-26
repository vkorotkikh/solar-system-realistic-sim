import type { Ts05Drivers } from '../geomagnetism/tsyganenko05';

export interface SolarWind {
  /** Interplanetary field across the wind, GSM nT. */
  readonly by: number;
  readonly bz: number;
  /** km/s */
  readonly speed: number;
  /** Protons per cm³ */
  readonly density: number;
}

/** Ram pressure in nPa, with 4% helium by number as in the fit of TS05. */
export const windPressure = ({ speed, density }: SolarWind) => 1.937e-6 * density * speed * speed;

/** Tsyganenko and Sitnov (2005): decay per hour, then the powers of density, speed and southward field. */
const FEEDS = [
  [0.39, 0.39, 0.80, 0.87], [0.70, 0.46, 0.18, 0.67], [0.031, 0.39, 2.32, 1.32],
  [0.58, 0.42, 1.25, 1.29], [1.15, 0.41, 1.60, 0.69], [0.88, 1.29, 2.40, 0.53],
] as const;
export const RING_CURRENT_FACTOR = 1.5;

/**
 * What the storm field needs at each step: the six fed currents and the ring current.
 * The ring current follows O'Brien and McPherron (2000), doi 10.1029/1998JA000437.
 */
export function stormHistory(wind: readonly SolarWind[], stepHours: number): Ts05Drivers[] {
  const w = [0, 0, 0, 0, 0, 0];
  let ring = 0;
  return wind.map(now => {
    const south = Math.max(0, -now.bz), pressure = windPressure(now);
    FEEDS.forEach(([decay, density, speed, field], i) => {
      const feed = (now.density / 5) ** density * (now.speed / 400) ** speed * (south / 5) ** field;
      w[i] = w[i] * Math.exp(-decay * stepHours) + decay * stepHours * feed;
    });
    const electric = south * now.speed / 1000; // mV/m
    const hours = 2.4 * Math.exp(9.74 / (4.69 + electric));
    ring = ring * Math.exp(-stepHours / hours) - 4.4 * Math.max(0, electric - 0.49) * stepHours;
    return { pressure, dst: RING_CURRENT_FACTOR * ring + 7.26 * Math.sqrt(pressure) - 11, by: now.by, bz: now.bz, w: [...w] };
  });
}

export interface StormWind {
  /** The wind and what it has fed at this time, or undefined when this storm's file does not cover it. */
  at(unixMs: number): { readonly step: number; readonly drivers: Ts05Drivers } | undefined;
}

export function decodeStormWind(file: {
  start: string; stepMinutes: number; by: number[]; bz: number[]; speed: number[]; density: number[];
}): StormWind {
  const startMs = Date.parse(file.start), stepMs = file.stepMinutes * 60_000, { by, bz, speed, density } = file;
  if (!Number.isFinite(startMs) || !(stepMs > 0) || !by.length || [bz, speed, density].some(column => column.length !== by.length)) {
    throw new Error('Solar wind file does not match its description');
  }
  const wind = by.map((value, i) => ({ by: value / 10, bz: bz[i] / 10, speed: speed[i], density: density[i] / 10 }));
  const drivers = stormHistory(wind, file.stepMinutes / 60);
  return {
    at(unixMs) {
      const step = Math.floor((unixMs - startMs) / stepMs);
      return drivers[step] && { step, drivers: drivers[step] };
    },
  };
}

/** Five-minute solar wind for May 10 to 12, 2024, an 11 kB file. */
export async function loadStormWind(signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<StormWind> {
  const response = await fetcher(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}data/solar-wind-2024-05.json`, { signal });
  if (!response.ok) throw new Error('Solar wind file unavailable');
  return decodeStormWind(await response.json());
}
