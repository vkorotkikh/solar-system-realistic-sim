import type { ThermalEvent, ThermalWindow } from '../../../src/frontend/features/solar/solarThermalClient';

/** Match the backend window even in tests that expect a quiet Sun. */
export function thermalWindow(url: URL, events: ThermalEvent[] = []): ThermalWindow {
  const jd = Number(url.searchParams.get('jd_tdb'));
  if (!Number.isFinite(jd) || jd < 2447892.5 || jd > 2469807.5) {
    throw new Error(`Invalid thermal request date in ${url.href}`);
  }
  const start = Math.max(2447892.5, jd - 2);
  const end = Math.min(2469807.5, jd + 2);
  return {
    model: 'synthetic-thermal-eruptions-v1',
    start_jd_tdb: start,
    end_jd_tdb: end,
    events: events.filter(event => event.start_jd_tdb <= end
      && event.start_jd_tdb + event.samples.at(-1)!.age_s / 86_400 >= start),
  };
}
