import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera, SphereGeometry, TextureLoader, Vector3, type Points } from 'three';
import captured from '../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import { AU_KM, DAY_SECONDS } from './constants';
import { SOLAR_RADIUS_AU } from './frontend/features/solar/solarDisplayScale';
import * as sunVisuals from './frontend/features/solar/sunVisuals';
import { createSunController } from './sunController';

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture(useRealisticScale = true) {
  const state = {
    julianDate: captured.epoch_jd_tdb, useRealisticScale, paused: false, timeScaleDaysPerSec: 1,
    sunTimeScaleDaysPerSec: undefined as number | undefined,
    showSolarWind: undefined as boolean | undefined, pilotView: false, magnetic: false, reduced: false
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal('matchMedia', () => ({ matches: state.reduced }));
  const updateWind = vi.spyOn(sunVisuals, 'updateSolarWindLayer');
  const onSolarWindCount = vi.fn();
  const camera = new PerspectiveCamera();
  camera.position.z = 2;
  const getSunRadiusAu = () => state.useRealisticScale ? SOLAR_RADIUS_AU : 0.246;
  const controller = createSunController({
    camera, simState: state, backendBaseUrl: () => 'http://backend.test',
    configureLoadedTexture() {}, observationTextureLoader: new TextureLoader(),
    getSunRadiusAu, isMagneticFieldEnabled: () => state.magnetic, onSolarWindCount,
  });
  const node = new Group(), spinGroup = new Group(), sunGeometry = new SphereGeometry(1, 8, 4);
  cleanups.push(() => { controller.disposeSolarDelivery(); sunGeometry.dispose(); });
  node.add(spinGroup);
  controller.initSunVisuals({ node, spinGroup, sunBody: {}, sunGeometry });
  const wind = node.children.find(child => child.userData.bodyId === 'sun-solar-wind') as Points;
  const parker = node.children.find(child => child.userData.bodyId === 'sun-parker-spiral')!;
  function tick(seconds = 0) { controller.update(state.julianDate, seconds); }
  async function refresh(payload = captured) {
    vi.stubGlobal('fetch', async (url: unknown) => String(url).includes('/solar/physics')
      ? new Response(JSON.stringify(payload), { status: 200 })
      : new Response('{}', { status: 503 }));
    const requestedAt = Date.now();
    controller.maybeRefreshPhysics(requestedAt, true);
    await vi.waitFor(() => expect(controller.getSolarDeliveryStatus().physics.lastSuccessMs).toBeGreaterThanOrEqual(requestedAt));
    tick();
  }
  return { state, controller, wind, parker, getSunRadiusAu, updateWind, tick, refresh, onSolarWindCount };
}

describe('opt-in solar wind', () => {
  it('reports population changes independently of projection and suppresses repeat status updates', async () => {
    const f = fixture();
    f.state.showSolarWind = true;
    f.tick();
    const snapshot = (density: number) => {
      const state = structuredClone(captured);
      Object.assign(state.heliosphere.parker_spiral, {
        wind_grid: { rows: 1, columns: 2, cells: [[400, density], null] }
      });
      return state;
    };
    await f.refresh(snapshot(6));
    f.state.useRealisticScale = false;
    f.controller.onScaleChange();
    f.tick();
    await f.refresh(snapshot(4));
    f.state.showSolarWind = false;
    f.tick();
    expect(f.onSolarWindCount.mock.calls).toEqual([[0], [1536], [1024], [null]]);
  });

  it.each([false, true])('skips wind by default with realistic scale set to %s', async realistic => {
    const f = fixture(realistic);
    expect(f.wind.visible).toBe(false);
    await f.refresh();
    expect(f.parker.children.some(line => line.visible)).toBe(true);
    expect(f.wind.visible).toBe(false);
    Object.assign(f.state, { showSolarWind: 'true' });
    f.tick();
    expect(f.wind.visible).toBe(false);
    expect(f.updateWind).not.toHaveBeenCalled();
  });

  it('can change independently of the magnetic field and scale while paused', async () => {
    const f = fixture();
    f.state.paused = true;
    f.state.showSolarWind = true;
    await f.refresh();
    const field = f.controller.magneticFieldGroup!;
    expect(f.wind.visible).toBe(true);
    expect(field.visible).toBe(false);

    f.state.magnetic = true;
    f.tick();
    expect(field.visible).toBe(true);
    expect(f.wind.visible).toBe(true);
    f.state.useRealisticScale = false;
    f.controller.onScaleChange();
    expect(f.wind.visible).toBe(true);
    expect(f.updateWind.mock.lastCall?.[2]).toBe(f.getSunRadiusAu());

    f.updateWind.mockClear();
    f.state.showSolarWind = false;
    f.tick();
    expect(f.wind.visible).toBe(false);
    expect(f.controller.magneticFieldGroup!.visible).toBe(true);
    expect(f.parker.children.some(line => line.visible)).toBe(true);
    f.state.useRealisticScale = true;
    f.controller.onScaleChange();
    expect(f.wind.visible).toBe(false);
    expect(f.updateWind).not.toHaveBeenCalled();

    f.state.showSolarWind = true;
    f.tick();
    expect(f.wind.visible).toBe(true);
    f.controller.disposeSolarDelivery();
    expect(f.wind.parent).toBeNull();
  });

  it.each([true, false])('masks both wind overlays in Pilot and restores the tracer preference (realistic %s)', async realistic => {
    const f = fixture(realistic);
    Object.assign(f.state, { showSolarWind: true, timeScaleDaysPerSec: 1 / DAY_SECONDS, sunTimeScaleDaysPerSec: 4 });
    await f.refresh();
    const count = f.wind.geometry.drawRange.count;
    expect(count).toBeGreaterThan(0);
    expect(f.wind.visible).toBe(true);
    expect(f.parker.visible).toBe(true);
    expect(f.parker.children.some(line => line.visible)).toBe(true);

    f.updateWind.mockClear();
    f.state.pilotView = true;
    f.tick();
    expect(f.wind.visible).toBe(false);
    expect(f.parker.visible).toBe(false);
    expect(f.onSolarWindCount).toHaveBeenLastCalledWith(null);
    f.state.useRealisticScale = !realistic;
    f.controller.onScaleChange();
    f.state.julianDate += 1 / DAY_SECONDS;
    f.tick(1);
    expect(f.state.showSolarWind).toBe(true);
    expect(f.updateWind).not.toHaveBeenCalled();
    expect(f.parker.visible).toBe(false);

    // The flight still owns the clock in Solar System, even while paused.
    f.state.paused = true;
    f.state.pilotView = false;
    f.tick(2);
    expect(f.wind.visible).toBe(true);
    expect(f.updateWind.mock.lastCall![5]).toBe(f.state.julianDate);
    expect(f.onSolarWindCount).toHaveBeenLastCalledWith(count);
    expect(f.parker.visible).toBe(true);
    expect(f.parker.children.some(line => line.visible)).toBe(true);

    f.state.showSolarWind = false;
    f.state.pilotView = true;
    f.controller.onScaleChange();
    expect(f.parker.visible).toBe(false);
    f.state.pilotView = false;
    f.tick(3);
    expect(f.wind.visible).toBe(false);
    expect(f.parker.visible).toBe(true);
  });

  it.each(['replaced', 'withdrawn', 'malformed'])('discards hidden flights when the Parker frame is %s', async mode => {
    const f = fixture();
    f.state.showSolarWind = true;
    await f.refresh();
    const first = () => f.wind.geometry.getAttribute('position').array.slice(0, 3);
    const before = first();
    const replacement = structuredClone(captured);
    for (const arm of replacement.heliosphere.parker_spiral.lines) {
      arm.arc[0] = arm.arc[0].map(value => -value);
    }

    // A poll during visible flight preserves its launch vector, as does toggling
    // off and back on without any intervening snapshot.
    await f.refresh(replacement);
    f.state.showSolarWind = false;
    f.tick();
    f.state.showSolarWind = true;
    f.tick();
    expect(first()).toEqual(before);

    f.updateWind.mockClear();
    f.state.showSolarWind = false;
    f.tick();
    if (mode !== 'replaced') {
      const invalid = structuredClone(captured);
      if (mode === 'withdrawn') Object.assign(invalid.geometry_frames.parker, { rendering_eligible: false });
      else invalid.heliosphere.parker_spiral.source_surface_radii = 0;
      await f.refresh(invalid);
    }
    await f.refresh(replacement);
    expect(f.updateWind).not.toHaveBeenCalled();
    f.state.showSolarWind = true;
    f.tick();
    expect(f.wind.visible).toBe(true);
    expect(first()).toEqual(before.map(value => -value));
  });

  it('holds a still in reduced motion and respects Parker frame withdrawal and readmission', async () => {
    const f = fixture();
    f.state.showSolarWind = true;
    f.state.reduced = true;
    f.tick();
    expect(f.wind.visible).toBe(false);
    await f.refresh();
    expect(f.wind.visible).toBe(true);
    f.updateWind.mockClear();
    f.state.julianDate += 0.125;
    f.tick(120);
    expect(f.updateWind).not.toHaveBeenCalled();
    f.state.reduced = false;
    f.tick(121);
    expect(f.updateWind.mock.lastCall?.[5]).toBe(f.state.julianDate);

    f.state.julianDate = captured.epoch_jd_tdb;
    f.state.reduced = true;
    f.updateWind.mockClear();
    const revised = structuredClone(captured);
    revised.heliosphere.parker_spiral.lines[0].wind_speed_kms += 1;
    await f.refresh(revised);
    expect(f.updateWind).toHaveBeenCalledOnce();
    const rejected = structuredClone(captured);
    Object.assign(rejected.geometry_frames.parker, { rendering_eligible: false });
    await f.refresh(rejected);
    expect(f.wind.visible).toBe(false);
    await f.refresh();
    expect(f.wind.visible).toBe(true);
  });

  it.each([true, false])('moves a tracer at the flight rate with realistic scale set to %s', async realistic => {
    const f = fixture(realistic);
    f.state.showSolarWind = true;
    f.state.timeScaleDaysPerSec = 4;
    await f.refresh();

    // The first tracer samples the first Parker arm. Measure its actual radial
    // travel, including across changes of rate, without crossing its 3 AU limit.
    const speedKms = captured.heliosphere.parker_spiral.lines[0].wind_speed_kms;
    const radiusKm = () => new Vector3().fromBufferAttribute(f.wind.geometry.getAttribute('position'), 0).length() * AU_KM;
    let wallSec = 0;
    function advanceOneSecond() {
      const before = radiusKm();
      f.state.julianDate += f.state.timeScaleDaysPerSec;
      f.tick(++wallSec);
      expect(f.wind.visible).toBe(true);
      expect(f.updateWind.mock.lastCall![5]).toBe(f.state.julianDate);
      const expectedKm = speedKms * DAY_SECONDS * f.state.timeScaleDaysPerSec;
      // Positions are uploaded in Float32 AU, with a few km of rounding.
      expect(Math.abs((radiusKm() - before) - expectedKm)).toBeLessThan(30);
    }

    f.state.sunTimeScaleDaysPerSec = 4;
    for (const rate of [1, 60, 3600]) {
      f.state.timeScaleDaysPerSec = rate / DAY_SECONDS;
      advanceOneSecond();
    }

    const held = radiusKm();
    f.state.paused = true;
    f.tick(wallSec += 120);
    expect(radiusKm()).toBe(held);
    f.state.paused = false;
    f.state.timeScaleDaysPerSec = 1 / DAY_SECONDS;
    advanceOneSecond();

    // Releasing the flight clock restores the slider without a jump.
    Object.assign(f.state, { timeScaleDaysPerSec: 4, sunTimeScaleDaysPerSec: undefined });
    advanceOneSecond();
  });

  it('draws the first reply of a session after a ship was picked while it was pending', async () => {
    const f = fixture();
    f.state.showSolarWind = true;
    f.state.timeScaleDaysPerSec = 4;
    let answer: ((response: Response) => void) | undefined;
    vi.stubGlobal('fetch', (url: unknown) => String(url).includes('/solar/physics')
      ? new Promise<Response>(resolve => { answer = resolve; })
      : Promise.resolve(new Response('{}', { status: 503 })));
    const requestedAt = Date.now();
    f.controller.maybeRefreshPhysics(requestedAt, true);
    await vi.waitFor(() => expect(answer).toBeDefined());
    for (let i = 1; i <= 100; i++) {
      f.state.julianDate += 0.4;
      f.tick(i / 10);
    }
    Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: 4 });
    answer!(new Response(JSON.stringify(captured), { status: 200 }));
    await vi.waitFor(() => expect(f.controller.getSolarDeliveryStatus().physics.lastSuccessMs).toBeGreaterThanOrEqual(requestedAt));
    f.state.julianDate += 1e-5;
    f.tick(10.1);
    expect(f.wind.visible).toBe(true);
  });

  it.each([0, -4, 1 / 86_400, 4, 120])('follows the flight clock when the slider was at %s d/s', async slider => {
    const f = fixture();
    f.state.showSolarWind = true;
    await f.refresh();
    Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: slider });
    for (let i = 1; i <= 60; i++) {
      f.state.julianDate += f.state.timeScaleDaysPerSec / 60;
      f.tick(i / 60);
    }
    expect(f.updateWind.mock.lastCall![5]).toBe(f.state.julianDate);
  });

  it('uses simulation JD on reverse and seek without consuming wall time during pause', async () => {
    const f = fixture();
    f.state.showSolarWind = true;
    await f.refresh();
    const position = () => f.wind.geometry.getAttribute('position').array.slice(0, 3);
    const first = position();
    f.state.paused = true;
    f.updateWind.mockClear();
    f.tick(120);
    expect(position()).toEqual(first);
    expect(f.updateWind).not.toHaveBeenCalled();

    f.state.paused = false;
    f.state.timeScaleDaysPerSec = -1;
    f.state.julianDate -= 0.125;
    f.tick(121);
    expect(f.updateWind.mock.lastCall?.[5]).toBe(f.state.julianDate);
    expect(position()).not.toEqual(first);
    f.state.paused = true;
    f.state.julianDate = captured.epoch_jd_tdb;
    f.tick(180);
    expect(position()).toEqual(first);
  });
});
