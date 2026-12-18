import { describe, expect, it } from 'vitest';
import {
  generateWindProfile,
  interplanetaryMagneticField,
  parkerSpiralAngle,
  solarWindSpeed,
  solarWindSpeedWithHoles,
  windDynamicPressure
} from './solarWind';

describe('standalone solar wind diagnostics', () => {
  it('returns proton momentum flux in nPa for density in cm⁻³ and speed in km/s', () => {
    const pressure = windDynamicPressure(5, 400);
    expect(pressure).toBeCloseTo(1.33809754076, 10);
    expect(windDynamicPressure(10, 400)).toBeCloseTo(2 * pressure, 12);
    expect(windDynamicPressure(5, 800)).toBeCloseTo(4 * pressure, 12);
    expect(windDynamicPressure(0, 400)).toBe(0);
    expect(windDynamicPressure(5, 0)).toBe(0);
  });

  it('normalizes the total field at 1 AU in a 400 km/s equatorial wind', () => {
    const { Br, Bphi, Bmag } = interplanetaryMagneticField(1, 0, 400);
    expect(Bmag).toBeCloseTo(5, 12);
    expect(Br).toBeCloseTo(3.4112692083, 9);
    expect(Bphi).toBeCloseTo(-3.6555768886, 9);
    const angle = parkerSpiralAngle(1, 0, 400);
    expect(angle * 180 / Math.PI).toBeCloseTo(46.97998178, 7);
    expect(Math.atan2(-Bphi, Br)).toBeCloseTo(angle, 12);
    expect(parkerSpiralAngle(1, 0, 800) * 180 / Math.PI).toBeCloseTo(28.18280265, 7);
  });

  it('conserves radial flux while the azimuthal field scales with cos(latitude)/(r v)', () => {
    const reference = interplanetaryMagneticField(1, 0, 400);
    for (const lat of [Math.PI / 3, -Math.PI / 3]) {
      const { Br, Bphi, Bmag } = interplanetaryMagneticField(2, lat, 800);
      expect(Br).toBeCloseTo(reference.Br / 4, 12);
      expect(Bphi).toBeCloseTo(reference.Bphi / 8, 12);
      expect(Bmag).toBeCloseTo(Math.hypot(Br, Bphi), 12);
    }
    expect(parkerSpiralAngle(1, Math.PI / 2, 400)).toBe(0);
    expect(interplanetaryMagneticField(1, -Math.PI / 2, 400).Bphi).toBe(0);
  });

  it('returns repeatable latitude profiles with constant relative particle flux at 1 AU', () => {
    const profile = generateWindProfile(0);
    expect(profile).toHaveLength(12);
    expect(generateWindProfile(0)).toEqual(profile);
    expect(profile[0].speed).toBe(725);
    expect(profile.at(-1)?.speed).toBe(725);
    expect(solarWindSpeed(Math.PI / 2, 1)).toBeLessThan(profile[0].speed);
    for (const { density, speed, latRad, spiralAngle } of profile) {
      expect(density * speed).toBeCloseTo(400, 12);
      expect(spiralAngle).toBe(parkerSpiralAngle(1, latRad, speed));
    }
    expect(generateWindProfile(0, 1)).toEqual([{
      latRad: 0, speed: 400, density: 1, spiralAngle: parkerSpiralAngle(1, 0, 400)
    }]);
  });

  it('uses latitude bands for holes and falls back when descriptors are absent', () => {
    const holes = [{ center_lat_rad: 0, extent_lat_rad: 0.2 }];
    expect(solarWindSpeedWithHoles(0, 0, holes)).toBe(725);
    expect(solarWindSpeedWithHoles(1, 0, holes)).toBe(400);
    expect(solarWindSpeedWithHoles(1, 0, [])).toBe(solarWindSpeed(1, 0));
    expect(solarWindSpeedWithHoles(0, 0, null)).toBe(solarWindSpeed(0, 0));
  });

  it('rejects undefined geometry, invalid profile parameters and negative flow inputs', () => {
    for (const invalid of [NaN, Infinity, -1]) {
      expect(() => windDynamicPressure(invalid, 400)).toThrow(RangeError);
      expect(() => windDynamicPressure(5, invalid)).toThrow(RangeError);
      expect(() => parkerSpiralAngle(1, 0, invalid)).toThrow(RangeError);
      expect(() => interplanetaryMagneticField(invalid, 0, 400)).toThrow(RangeError);
      expect(() => generateWindProfile(invalid)).toThrow(RangeError);
      expect(() => generateWindProfile(0, invalid)).toThrow(RangeError);
    }
    expect(() => interplanetaryMagneticField(0, 0, 400)).toThrow(RangeError);
    expect(() => parkerSpiralAngle(1, 0, 0)).toThrow(RangeError);
    expect(() => parkerSpiralAngle(1, Math.PI, 400)).toThrow(RangeError);
    expect(() => solarWindSpeed(-Math.PI, 0)).toThrow(RangeError);
    expect(() => generateWindProfile(0, 1.5)).toThrow(RangeError);
    expect(() => generateWindProfile(0, Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
    const hole = { center_lat_rad: 0, extent_lat_rad: -1 };
    expect(() => solarWindSpeedWithHoles(0, 0, [hole])).toThrow(RangeError);
    expect(() => solarWindSpeedWithHoles(0, 1.1, [])).toThrow(RangeError);
  });
});
