import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { solarFrameToEclipticMatrix } from './solarFrame';
import { thermalViewAtOnset, THERMAL_DEMO_JD_TDB } from './solarThermalView';
import type { ThermalEvent } from './solarThermalClient';

describe('solar replay camera', () => {
  it.each([0.00465, 0.246])('frames both polarities at radius %f AU without moving the Sun', radius => {
    const center = new Vector3(1, 2, -3);
    const event: ThermalEvent = {
      event_id: 'ar-036@2460560.618778007', start_jd_tdb: THERMAL_DEMO_JD_TDB,
      duration_s: 200, energy_j: 1, rotation_rad_day: 0.25, samples: [],
      negative: [Math.cos(0.08), -Math.sin(0.08), 0],
      positive: [Math.cos(0.08), Math.sin(0.08), 0],
    };
    const { eye, target } = thermalViewAtOnset(event, center, radius);
    expect(center.toArray()).toEqual([1, 2, -3]);
    expect(target.distanceTo(center)).toBeCloseTo(radius, 10);
    expect(eye.distanceTo(target)).toBeGreaterThan(1.1 * radius);
    const frame = solarFrameToEclipticMatrix('SOLAR_EQUATORIAL_J2000', event.start_jd_tdb);
    for (const direction of [event.negative, event.positive]) {
      const normal = new Vector3(...direction).transformDirection(frame);
      const foot = center.clone().addScaledVector(normal, radius);
      expect(eye.clone().sub(foot).dot(normal)).toBeGreaterThan(0);
      expect(foot.sub(eye).angleTo(target.clone().sub(eye))).toBeLessThan(0.1);
    }
  });
});
