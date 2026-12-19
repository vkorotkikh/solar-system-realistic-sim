import { afterEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3, type Points, type PointsMaterial } from 'three';
import captured from '../../../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import { AU_KM, DAY_SECONDS, J2000_JD } from '../../../constants';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { createSolarWindLayer, updateSolarWindLayer } from './sunVisuals';

const JD = captured.epoch_jd_tdb;
const spiral = captured.heliosphere.parker_spiral;
const SOURCE_AU = spiral.source_surface_radii * captured.solar_radius_au;
const OUTER_AU = spiral.max_extent_au;
const layers: Points[] = [];

function layer(count = 120) {
  const points = createSolarWindLayer(count);
  layers.push(points);
  return points;
}

afterEach(() => {
  for (const points of layers.splice(0)) {
    const material = points.material as PointsMaterial;
    material.alphaMap?.dispose();
    material.dispose();
    points.geometry.dispose();
  }
});

function sample(points: Points, index: number, attribute = 'position') {
  return new Vector3().fromBufferAttribute(points.geometry.getAttribute(attribute), index);
}

function state(kms: number, start = [2.5, 0, 0]) {
  return {
    epoch_jd_tdb: J2000_JD,
    solar_radius_au: captured.solar_radius_au,
    heliosphere: { parker_spiral: {
      source_surface_radii: 2.5, omega_sun_rad_day: spiral.omega_sun_rad_day,
      lines: [{ wind_speed_kms: kms, arc: [start, [600, 0, 0]] }]
    } }
  };
}

describe('ballistic solar wind in simulation time', () => {
  it.each([1, 20])('measures radial grid velocities near and far from the Sun at %d simulated s/s', rate => {
    const wind = layer(1024);
    // Distinct test speeds by hemisphere let us identify each parcel's source
    // independently of its assigned slot, launch time and rotating longitude.
    const grid = { rows: 2, columns: 1, cells: [[400, 8], [750, 8]] };
    const snapshot = { ...captured, heliosphere: { parker_spiral: { ...spiral, wind_grid: grid } } };
    const wallSeconds = 30;
    const elapsed = wallSeconds * rate;
    updateSolarWindLayer(wind, snapshot, SOLAR_RADIUS_AU, 0, null, JD);
    const starts = Array.from({ length: wind.geometry.drawRange.count }, (_, i) => sample(wind, i));
    updateSolarWindLayer(wind, snapshot, SOLAR_RADIUS_AU, wallSeconds, null, JD + elapsed / DAY_SECONDS);

    const near = new Set<number>();
    const far = new Set<number>();
    starts.forEach((before, i) => {
      const kms = before.z < 0 ? 400 : 750;
      const endRadius = before.length() + kms * elapsed / AU_KM;
      if (endRadius >= OUTER_AU) return; // A new parcel occupies this slot.
      if (before.length() < 0.1) near.add(kms);
      if (before.length() > 2.8) far.add(kms);
      const velocity = sample(wind, i).sub(before).multiplyScalar(AU_KM / elapsed);
      const expected = before.clone().setLength(kms);
      // Two Float32 position reads lose up to one part in 2^23 of the radius.
      // JD rounding contributes less than 0.02 km over this interval.
      const tolerance = (endRadius * AU_KM * 2 ** -23 + 0.02) / elapsed;
      expect(velocity.distanceTo(expected)).toBeLessThan(tolerance);
    });
    expect(near).toEqual(new Set([400, 750]));
    expect(far).toEqual(near);
  });

  it('launches at the source latitude and retarded longitude and moves radially at each arm speed', () => {
    const wind = layer();
    updateSolarWindLayer(wind, captured, SOLAR_RADIUS_AU, 0, null, JD);
    expect(wind.visible).toBe(true);
    const starts = spiral.lines.map(({ arc, wind_speed_kms }, i) => {
      const source = new Vector3(...arc[0]).normalize();
      const position = sample(wind, i);
      const travelDays = (position.length() - SOURCE_AU) * AU_KM / (wind_speed_kms * DAY_SECONDS);
      source.applyAxisAngle(new Vector3(0, 0, 1), -spiral.omega_sun_rad_day * travelDays);
      expect(source.distanceTo(position.clone().normalize())).toBeLessThan(3e-7);
      return position;
    });

    updateSolarWindLayer(wind, captured, SOLAR_RADIUS_AU, 0, null, JD + 0.125);
    starts.forEach((before, i) => {
      const step = spiral.lines[i].wind_speed_kms * 0.125 * DAY_SECONDS / AU_KM;
      const expected = before.setLength(before.length() + step);
      expect(sample(wind, i).distanceTo(expected)).toBeLessThan(3e-7);
    });
  });

  it('keeps a fixed domain through zoom, scale changes and decorative time, masking the enlarged disk', () => {
    const wind = layer(1024);
    const camera = new PerspectiveCamera();
    camera.position.z = 0.05;
    updateSolarWindLayer(wind, captured, SOLAR_RADIUS_AU, 0, camera, JD);
    const positions = wind.geometry.getAttribute('position').array.slice();
    const radii = Array.from({ length: wind.geometry.drawRange.count }, (_, i) => sample(wind, i).length());
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(SOURCE_AU);
    expect(Math.min(...radii)).toBeLessThan(0.1);
    expect(Math.max(...radii)).toBeGreaterThan(2.8);
    expect(Math.max(...radii)).toBeLessThanOrEqual(OUTER_AU);
    camera.position.z = 60;
    updateSolarWindLayer(wind, captured, 0.25, 500, camera, JD);
    expect(wind.geometry.getAttribute('position').array).toEqual(positions);
    radii.forEach((r, i) => {
      if (r < 0.25 * 1.05) expect(sample(wind, i, 'color').length()).toBe(0);
      if (r > 1 && r < 2) expect(sample(wind, i, 'color').length()).toBeGreaterThan(0);
    });
  });

  it('replays the same snapshot after reverse, many wraps and arm withdrawal', () => {
    const direct = layer();
    const replay = layer();
    updateSolarWindLayer(direct, captured, SOLAR_RADIUS_AU, 0, null, JD);
    const expected = direct.geometry.getAttribute('position').array;
    for (const seek of [JD + 0.125, JD - 3500, JD + 18_000]) {
      updateSolarWindLayer(replay, captured, SOLAR_RADIUS_AU, 1, null, seek);
      updateSolarWindLayer(replay, captured, SOLAR_RADIUS_AU, 2, null, JD);
      expect(replay.geometry.getAttribute('position').array).toEqual(expected);
    }
    updateSolarWindLayer(replay, null, SOLAR_RADIUS_AU, 3, null, JD);
    expect(replay.visible).toBe(false);
    updateSolarWindLayer(replay, captured, SOLAR_RADIUS_AU, 4, null, JD + 1);
    updateSolarWindLayer(direct, captured, SOLAR_RADIUS_AU, 1, null, JD + 1);
    expect(replay.visible).toBe(true);
    expect(replay.geometry.getAttribute('position').array).toEqual(direct.geometry.getAttribute('position').array);
  });

  it('keeps launch conditions through a backend poll and takes the latest arm on the next flight', () => {
    const wind = layer(1);
    const revised = state(800, [0, 0, -2.5]);
    updateSolarWindLayer(wind, state(400), SOLAR_RADIUS_AU, 0, null, J2000_JD);
    const before = sample(wind, 0);
    updateSolarWindLayer(wind, revised, SOLAR_RADIUS_AU, 1, null, J2000_JD);
    expect(sample(wind, 0)).toEqual(before);
    updateSolarWindLayer(wind, revised, SOLAR_RADIUS_AU, 1, null, J2000_JD + 0.5);
    expect(sample(wind, 0).length() - before.length()).toBeCloseTo(400 * DAY_SECONDS * 0.5 / AU_KM, 6);
    const remaining = (OUTER_AU - before.length()) * AU_KM / (400 * DAY_SECONDS);
    updateSolarWindLayer(wind, revised, SOLAR_RADIUS_AU, 1, null, J2000_JD + remaining + 0.25);
    expect(sample(wind, 0).z).toBeCloseTo(-(SOURCE_AU + 800 * DAY_SECONDS * 0.25 / AU_KM), 6);
  });

  it('changes active count with proton density, with varied sizes and no reshuffle of current flights', () => {
    const wind = layer(2048);
    function density(cm3: number) {
      const source = state(400);
      Object.assign(source.heliosphere.parker_spiral.lines[0], {
        proton_density_1au_cm3: cm3, proton_flux_1au_m2_s: cm3 * 1e6 * 400_000
      });
      updateSolarWindLayer(wind, source, SOLAR_RADIUS_AU, 0, null, J2000_JD);
      return wind.geometry.drawRange.count;
    }
    const count = density(3);
    expect(count).toBeGreaterThan(0);
    const positions = wind.geometry.getAttribute('position').array.slice(0, count * 3);
    const fuller = density(9);
    expect(fuller).toBeGreaterThan(count);
    expect(fuller).toBeLessThanOrEqual(2048);
    expect(wind.geometry.getAttribute('position').array.slice(0, count * 3)).toEqual(positions);
    expect(wind.userData.solarWind.count).toBe(fuller);
    const sizes = wind.geometry.getAttribute('windSize').array.slice(0, fuller);
    expect(Math.min(...sizes)).toBeGreaterThan(0);
    expect(Math.max(...sizes)).toBeGreaterThan(Math.min(...sizes));
    expect(density(3)).toBe(count);
  });

  it('refreshes the spread and sizes on new launches and restores them on reverse', () => {
    const wind = layer();
    const source = state(400);
    const duration = (OUTER_AU - SOURCE_AU) * AU_KM / (400 * DAY_SECONDS);
    const observe = (jd: number) => {
      updateSolarWindLayer(wind, source, SOLAR_RADIUS_AU, 0, null, jd);
      const p = sample(wind, 1);
      return { r: p.length(), sinLat: p.normalize().z, size: wind.geometry.getAttribute('windSize').getX(1) };
    };
    const before = observe(J2000_JD);
    const after = observe(J2000_JD + duration);
    expect(after.r).toBeCloseTo(before.r, 6);
    expect(after.sinLat).not.toEqual(before.sinLat);
    expect(after.size).not.toEqual(before.size);
    expect(observe(J2000_JD)).toEqual(before);
  });

  it.each([-100, 100])('reconstructs a replacement snapshot on a %s-day seek', days => {
    const direct = layer();
    const replay = layer();
    updateSolarWindLayer(replay, state(400), SOLAR_RADIUS_AU, 0, null, JD);
    for (const wind of [direct, replay]) {
      updateSolarWindLayer(wind, captured, SOLAR_RADIUS_AU, 0, null, JD + days);
    }
    const n = direct.geometry.drawRange.count;
    const xyz = (wind: Points) => wind.geometry.getAttribute('position').array.slice(0, n * 3);
    expect(xyz(replay)).toEqual(xyz(direct));
  });

  it('hides malformed data without poisoning later positions', () => {
    const wind = layer();
    for (const invalid of [
      state(0), state(NaN), state(1e308), state(400, [0, 0, 0]), state(400, [1, 0, NaN]),
      { ...state(400), epoch_jd_tdb: Infinity }, { ...state(400), solar_radius_au: -1 }
    ]) {
      updateSolarWindLayer(wind, invalid, SOLAR_RADIUS_AU, 0, null, JD);
      expect(wind.visible).toBe(false);
    }
    updateSolarWindLayer(wind, captured, SOLAR_RADIUS_AU, 0, null, NaN);
    expect(wind.visible).toBe(false);
    updateSolarWindLayer(wind, captured, NaN, 0, null, JD);
    expect(wind.visible).toBe(false);
    updateSolarWindLayer(wind, captured, SOLAR_RADIUS_AU, 0, null, JD);
    expect(wind.visible).toBe(true);
    expect(wind.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
  });
});
