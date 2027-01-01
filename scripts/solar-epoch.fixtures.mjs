import assert from 'node:assert/strict';
import { SolarPhysicsClient } from '../src/frontend/features/solar/solarPhysicsClient.ts';
import { createSunController } from '../src/sunController.ts';
import { SolarDataAnnouncer } from '../src/frontend/features/solar/solarDataStatus.ts';

export const JD = 2451545;
export const RANGE = { min_jd_tdb: JD - 365.25, max_jd_tdb: JD + 365.25 };
export const OUTSIDE = RANGE.max_jd_tdb + 1;
export const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body });
export function payload(jd) {
  return { schema: { name: 'solar_physics_state', version: 2 }, epoch_jd_tdb: jd, wall_epoch_jd_tdb: jd, jd_time_scale: 'TDB',
    forcing: 'hybrid', effective_forcing: 'synthetic', live_data_requested: true, live_data_enabled: false,
    fallback_reason: 'disabled_unvalidated', activity_index: 0.42,
    forcing_status: { requested: 'hybrid', effective: 'synthetic', observed_input_status: 'disabled_unvalidated', runtime_eligible: false, fallback_reason: 'disabled_unvalidated' } };
}
export function rangeError(range = RANGE, status = 400, code = 'jd_out_of_range') {
  return response({ detail: { code, message: 'Owned configured solar interval.', retryable: false, valid_jd_range: range } }, status);
}
export function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
export async function flush() { for (let i = 0; i < 100; i++) await Promise.resolve(); }
export function attemptMetrics(status) {
  return Object.fromEntries(['lastError', 'lastFailure', 'consecutiveFailures', 'lastSuccessMs', 'lastRefreshMs', 'lastLatencyMs'].map(key => [key, structuredClone(status[key])]));
}

// Keep the real promise queue and advance only timers owned by this test.
export function installClock(now) {
  const saved = { now: Date.now, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout,
    performance: Object.getOwnPropertyDescriptor(globalThis, 'performance') };
  const timers = new Map();
  let timerId = 0;
  Date.now = () => now;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  globalThis.setTimeout = (fn, ms) => {
    const id = ++timerId;
    timers.set(id, { fn, at: now + Number(ms) });
    return id;
  };
  globalThis.clearTimeout = id => timers.delete(id);
  return {
    timerCount: () => timers.size,
    async advance(ms) {
      const target = now + ms;
      for (let n = 0; n < 100; n++) {
        const next = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) { now = target; await flush(); return; }
        now = next[1].at;
        timers.delete(next[0]);
        next[1].fn();
        await flush();
      }
      assert.fail('owned timer loop exceeded bound');
    },
    restore() {
      Date.now = saved.now;
      globalThis.setTimeout = saved.setTimeout;
      globalThis.clearTimeout = saved.clearTimeout;
      Object.defineProperty(globalThis, 'performance', saved.performance);
    },
  };
}

export async function fixture({ controller: useController = true, jd = OUTSIDE, holdRealtime = false } = {}, run) {
  const savedFetch = globalThis.fetch;
  let base = 'http://owned-a.invalid', client, controller;
  const physics = [], realtime = [], publications = [], announcements = [], pending = [];
  const hooks = { onBase: null };
  const realtimeDelivery = holdRealtime ? deferred() : null;
  const getBase = () => { hooks.onBase?.(); return base; };
  const state = { julianDate: jd, paused: true, timeScaleDaysPerSec: 120, timeScaleDirty: false };
  const announcer = new SolarDataAnnouncer({ textContent: '' });
  let handler = request => request.jd < RANGE.min_jd_tdb || request.jd > RANGE.max_jd_tdb ? rangeError() : response(payload(request.jd));
  const clock = installClock(Date.UTC(2026, 9, 24));
  globalThis.fetch = (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/solar/realtime')) {
      realtime.push(String(input));
      return realtimeDelivery?.promise ?? Promise.resolve(response({ detail: 'Owned realtime unavailable.' }, 503));
    }
    assert(url.pathname.endsWith('/solar/physics'), 'no health/provider/unexpected request in this fixture');
    const request = { url: String(input), jd: Number(url.searchParams.get('jd_tdb')), signal: init.signal };
    physics.push(request);
    try { return Promise.resolve(handler(request, physics.length - 1)); } catch (error) { return Promise.reject(error); }
  };
  try {
    if (useController) controller = createSunController({
      camera: {}, simState: state, backendBaseUrl: getBase,
      configureLoadedTexture: () => assert.fail('no eligible observation in fixture'),
      observationTextureLoader: { load: () => assert.fail('no texture acquisition in fixture') },
      getSunRadiusAu: () => 0.01, isMagneticFieldEnabled: () => false,
      onSolarDataStatus: status => { publications.push(structuredClone(status)); if (announcer.observe(status)) announcements.push(structuredClone(status)); },
    });
    else client = new SolarPhysicsClient({ baseUrl: getBase });
    const f = {
      state, physics, realtime, publications, announcements, client, hooks,
      status: () => controller ? controller.getSolarDeliveryStatus().physics : client.status(),
      retained: () => controller ? controller.getSolarDeliveryStatus().geometry.snapshotEpochJdTdb : client.latestState()?.epoch_jd_tdb ?? null,
      setHandler(value) { handler = value; }, setBase(value) { base = value; },
      start(force = false) { if (controller) controller.maybeRefreshPhysics(Date.now(), force); else pending.push(client.maybeRefresh(state.julianDate, force)); },
      async refresh(force = false) { f.start(force); await flush(); },
      dispose() { if (controller) controller.disposeSolarDelivery(); else client.dispose(); },
      advance: clock.advance,
    };
    await run(f);
  } finally {
    try {
      controller?.disposeSolarDelivery();
      client?.dispose();
      realtimeDelivery?.resolve(response({ detail: 'Owned realtime unavailable.' }, 503));
      await flush();
      await Promise.all(pending);
      assert.equal(clock.timerCount(), 0, 'owned timers retired');
    } finally {
      globalThis.fetch = savedFetch;
      clock.restore();
    }
  }
}
