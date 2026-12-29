import { DAY_SECONDS, lerp } from '../../../constants';
import type { ThermalEvent, ThermalSample } from './solarThermalClient';

export type ActiveThermalEvent = { event: ThermalEvent; sample: ThermalSample };

/** Sample a validated curve at the Sun's emission time, including its cooling tail. */
export function sampleThermalEvent(event: ThermalEvent, jdTdb: number): ThermalSample | null {
  const { start_jd_tdb: start, samples } = event;
  if (!Number.isFinite(jdTdb) || !Number.isFinite(start) || jdTdb < start || samples.length < 2
    || jdTdb > start + samples[samples.length - 1].age_s / DAY_SECONDS) return null;

  // Compare knots in TDB. Converting a peak or endpoint back to seconds can
  // put it a few microseconds on the wrong side of the supplied age.
  let low = 0;
  let high = samples.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    const knot = samples[middle];
    const knotJd = start + knot.age_s / DAY_SECONDS;
    if (jdTdb === knotJd) return { ...knot };
    if (jdTdb < knotJd) high = middle - 1;
    else low = middle + 1;
  }

  const a = samples[low - 1];
  const b = samples[low];
  const age = (jdTdb - start) * DAY_SECONDS;
  const t = (age - a.age_s) / (b.age_s - a.age_s);
  return {
    age_s: age,
    temperature_k: lerp(a.temperature_k, b.temperature_k, t),
    thermal_excess_j: lerp(a.thermal_excess_j, b.thermal_excess_j, t),
    xray_w: lerp(a.xray_w, b.xray_w, t),
    euv_w: lerp(a.euv_w, b.euv_w, t),
  };
}
