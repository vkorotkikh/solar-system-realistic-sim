import { PerspectiveCamera, TextureLoader } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import captured from '../../../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import { createSunController } from '../../../sunController';
import { magnetopause } from './boundary';
import { parkerMeanSpeedKmS, resolveWind, windProtonEnergyKeV } from './windDriver';

const parker = captured.heliosphere.parker_spiral;

describe('upstream bulk kinetic energy per proton', () => {
  it.each([
    [280, 0.40924], [350, 0.63943], [400, 0.83517], [700, 2.55772], [900, 4.22807]
  ])('converts %s km/s to %s keV', (speed, expectedKeV) => {
    expect(windProtonEnergyKeV(speed)).toBeCloseTo(expectedKeV, 5);
  });

  it.each([NaN, -Infinity, Infinity, -400, 279, 901])('rejects speeds outside the wind model (%s)', speed => {
    expect(() => windProtonEnergyKeV(speed)).toThrow(RangeError);
  });
});

describe('solar wind scenarios', () => {
  it.each([280, parker.wind_speed_kms, 900])('uses only the modeled speed at %s km/s', speed => {
    const wind = resolveWind('model', speed);
    expect(wind).toMatchObject({ speedKmS: speed, densityCm3: 5, bzNt: 0 });
    expect(wind.source).toContain('Parker');
    expect(wind.source).toContain('assumed');
    expect(magnetopause(wind).pressureNPa).toBeGreaterThan(0);
  });

  it.each([null, -Infinity, NaN, Infinity, 279.99, 900.01])('discloses a nominal fallback for %s', speed => {
    const wind = resolveWind('model', speed);
    expect(wind).toMatchObject({ speedKmS: 400, densityCm3: 5, bzNt: 0 });
    expect(wind.source).toContain('unavailable');
  });

  it('keeps preset drivers independent of the model and compresses the storm boundary', () => {
    const quiet = resolveWind('quiet', null);
    const storm = resolveWind('storm', null);
    expect(quiet).toEqual(resolveWind('quiet', 850));
    expect(storm).toEqual(resolveWind('storm', 300));
    expect(quiet).toMatchObject({ speedKmS: 350, densityCm3: 5, bzNt: 3 });
    expect(storm).toMatchObject({ speedKmS: 700, densityCm3: 20, bzNt: -15 });
    expect(magnetopause(quiet).noseRe).toBeCloseTo(11.42597, 4);
    expect(magnetopause(storm).noseRe).toBeCloseTo(5.97069, 4);
  });
});

describe('synthetic Parker speed metadata', () => {
  it('keeps the arm mean separate from the Sun renderer’s optional wind grid', () => {
    const wind_grid = { rows: 1, columns: 2, cells: [[420, 5.4], null] };
    expect(parkerMeanSpeedKmS({ ...parker, wind_grid })).toBe(parker.wind_speed_kms);
    expect(parkerMeanSpeedKmS({ ...parker, wind_grid, lines: [] })).toBeNull();
  });

  it('accepts the captured WSA-inspired mean, empirical fallback and their declared mix', () => {
    expect(parkerMeanSpeedKmS(parker)).toBe(parker.wind_speed_kms);
    const slow = { ...parker.lines[0], wind_speed_kms: 270 };
    const fallback = { ...parker.lines[1], wind_speed_kms: 430, wsa_available: false,
      wind_speed_source: 'empirical_ch_bimodal',
      wind_speed_quality_reasons: ['wsa_unavailable_at_source_surface', 'empirical_visualization_fallback'] };
    expect(parkerMeanSpeedKmS({ ...parker, lines: [fallback], line_count: 1,
      wind_speed_model: fallback.wind_speed_source, wind_speed_sources: [fallback.wind_speed_source],
      wsa_available_fraction: 0, wind_speed_kms: 430 })).toBe(430);
    expect(parkerMeanSpeedKmS({ ...parker, lines: [slow, fallback], line_count: 2,
      wind_speed_model: 'mixed_wsa_inspired_v1_empirical_ch_bimodal',
      wind_speed_sources: [fallback.wind_speed_source, slow.wind_speed_source],
      wsa_available_fraction: 0.5, wind_speed_kms: 350 })).toBe(350);
  });

  it.each([
    { propagation_model: 'unknown' }, { wind_speed_model: 'wsa_inspired_v1_realtime_blend' },
    { wind_speed_sources: ['unknown'] }, { wsa_available_fraction: 0 },
    { wind_speed_kms: 410 }, { wind_speed_kms: String(parker.wind_speed_kms) },
    { line_count: 7 }, { lines: [] }, { lines: [null], line_count: 1 },
    { lines: parker.lines.map(line => ({ ...line, wind_speed_source: 'unknown' })) },
    { lines: parker.lines.map(line => ({ ...line, wind_speed_quality_reasons: ['realtime_speed_blend'] })) },
    { lines: parker.lines.map(line => ({ ...line, wsa_available: false })) },
    { lines: parker.lines.map(line => ({ ...line, wind_speed_kms: String(line.wind_speed_kms) })) }
  ])('rejects inconsistent metadata in case %#', override => {
    expect(parkerMeanSpeedKmS({ ...parker, ...override })).toBeNull();
  });
});

describe('wind from the Sun controller', () => {
  afterEach(() => vi.unstubAllGlobals());

  function fixture() {
    const simState = { julianDate: captured.epoch_jd_tdb, timeScaleDaysPerSec: 0 };
    let response: unknown;
    vi.stubGlobal('fetch', async (url: string) => url.includes('/solar/physics')
      ? Response.json(response) : new Response('{}', { status: 503 }));
    const sun = createSunController({
      camera: new PerspectiveCamera(), simState, backendBaseUrl: () => 'http://backend.test',
      configureLoadedTexture: () => {}, observationTextureLoader: new TextureLoader(),
      getSunRadiusAu: () => captured.solar_radius_au, isMagneticFieldEnabled: () => false
    });
    async function refresh(next: unknown) {
      response = next;
      sun.maybeRefreshPhysics(Date.now(), true);
      await vi.waitFor(() => expect(sun.getSolarDeliveryStatus().physics.inFlight).toBe(false), { interval: 5 });
    }
    return { sun, simState, refresh };
  }

  it('rejects an expired epoch before the next frame, without changing the retained pause rate', async () => {
    const { sun, simState, refresh } = fixture();
    try {
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
      await refresh(captured);
      expect(sun.getSolarWindSpeedKmS()).toBe(parker.wind_speed_kms);
      simState.julianDate += 31;
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
      simState.timeScaleDaysPerSec = 4;
      expect(sun.getSolarWindSpeedKmS()).toBe(parker.wind_speed_kms);
      simState.timeScaleDaysPerSec = 0;
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
      sun.update(simState.julianDate, 0);
      simState.julianDate = captured.epoch_jd_tdb;
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
    } finally {
      sun.disposeSolarDelivery();
    }
  });

  it('requires fresh admitted Parker data, recovers and drops the speed on disposal', async () => {
    const { sun, refresh } = fixture();
    try {
      await refresh(captured);
      expect(sun.getSolarWindSpeedKmS()).toBe(parker.wind_speed_kms);
      await refresh({ ...captured, live_data_enabled: true });
      expect(sun.getSolarDeliveryStatus().geometry.layers.parker).toBeDefined();
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
      await refresh({ ...captured, geometry_frames: { ...captured.geometry_frames, parker: null } });
      expect(sun.getSolarDeliveryStatus().geometry.layers.parker).toBeUndefined();
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
      await refresh({ ...captured, heliosphere: { parker_spiral: { ...parker, wind_speed_kms: 500 } } });
      expect(sun.getSolarDeliveryStatus().geometry.layers.parker).toBeDefined();
      expect(sun.getSolarWindSpeedKmS()).toBeNull();
      await refresh(captured);
      expect(sun.getSolarWindSpeedKmS()).toBe(parker.wind_speed_kms);
    } finally {
      sun.disposeSolarDelivery();
    }
    expect(sun.getSolarWindSpeedKmS()).toBeNull();
  });
});
