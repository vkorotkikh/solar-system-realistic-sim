import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, Matrix4, Mesh, PerspectiveCamera, Quaternion, SphereGeometry, Texture, Vector3 } from 'three';
import type { BufferGeometry, Line, LineBasicMaterial, Points, PointsMaterial, ShaderMaterial, TextureLoader } from 'three';
import captured from '../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import reference from '../backend/tests/fixtures/solar_frames/cspice_solar_frame.json';
import { createSunController, fallbackSolarActivityFromJulianDate } from './sunController';
import { SOLAR_RADIUS_AU } from './frontend/features/solar/solarDisplayScale';
import { validatedSolarLayerFrames } from './frontend/features/solar/solarGeometryContract';
import {
  HEALTH_PROBE_TIMEOUT_MS, SOLAR_PHYSICS_ERROR_BACKOFF_MS, SOLAR_PHYSICS_POLL_INTERVAL_MS, SOLAR_PHYSICS_REQUEST_TIMEOUT_MS,
  solarPhysicsRequestJd, type SolarPhysicsStatePayload
} from './frontend/features/solar/solarPhysicsClient';
import { solarStateLagLabelDays, type SolarDataSourceStatus } from './frontend/features/solar/solarDataStatus';
import { readCoronalHoles, readSunspotSeeds, updateSunCoronalLoopsFromBlendView } from './frontend/features/solar/sunVisuals';
import { createObservedFieldLayer, type ObservedFieldLayer } from './frontend/features/solar/observedFieldLayer';
import { solarSurfaceToEclipticMatrix } from './frontend/features/solar/solarFrame';
import { SolarFlareManager } from './frontend/features/solar/solarFlares';
import * as blending from './frontend/features/solar/solarFeatureBlending';

vi.mock('./frontend/features/solar/sunVisuals', async importOriginal => {
  const actual = await importOriginal<typeof import('./frontend/features/solar/sunVisuals')>();
  return { ...actual, updateSunCoronalLoopsFromBlendView: vi.fn(actual.updateSunCoronalLoopsFromBlendView) };
});

const payload = () => structuredClone(captured);
const asPayload = (state: ReturnType<typeof payload>) => state as unknown as SolarPhysicsStatePayload;
const controllers: ReturnType<typeof createSunController>[] = [];
afterEach(() => {
  controllers.splice(0).forEach(controller => controller.disposeSolarDelivery());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('solar frame review admission boundaries', () => {
  it.each([null, 0, 1, 'false', 'true', {}])('rejects malformed explicit rendering eligibility: %s', flag => {
    const state = payload();
    Object.assign(state.geometry_frames.loops, { rendering_eligible: flag });
    const accepted = validatedSolarLayerFrames(asPayload(state));
    expect(accepted.loops).toBeUndefined();
    expect(Object.keys(accepted)).toHaveLength(5);
  });

  it('preserves the established absent-or-true eligibility contract', () => {
    const state = payload();
    expect(Object.keys(validatedSolarLayerFrames(asPayload(state)))).toHaveLength(6);
    Object.assign(state.geometry_frames.loops, { rendering_eligible: true });
    expect(Object.keys(validatedSolarLayerFrames(asPayload(state)))).toHaveLength(6);
  });

  it.each(['observed', 'unknown', null])('rejects contradictory coronal-hole source %s independently', source => {
    const state = payload();
    Object.assign(state.coronal_holes, { source });
    const accepted = validatedSolarLayerFrames(asPayload(state));
    expect(accepted.coronal_holes).toBeUndefined();
    expect(Object.keys(accepted)).toHaveLength(5);
  });
});

/** The captured snapshot moved to another epoch; the client only accepts the epoch it asked for. */
function atEpoch(state: ReturnType<typeof payload>, clockJd: number) {
  // The client requests the start of the clock's 0.01-day step and rejects any other epoch.
  const jdTdb = solarPhysicsRequestJd(clockJd);
  state.epoch_jd_tdb = jdTdb;
  state.epoch_jd = jdTdb;
  for (const frame of Object.values(state.geometry_frames)) frame.epoch_jd_tdb = jdTdb;
  state.pfss_field_lines.geometry_frame.epoch_jd_tdb = jdTdb;
  return state;
}

/** The captured snapshot without an admitted backend PFSS layer, so the analytic field is drawn. */
function withoutPfss(state = payload()) {
  delete (state.geometry_frames as Partial<typeof state.geometry_frames>).pfss;
  return state;
}

/** Independent CSPICE rotation of the frozen SOLAR_EQUATORIAL_J2000 frame into ECLIPJ2000. */
function frozenToEcliptic() {
  const rows = reference.cases.find(c => c.input_frame === 'SOLAR_EQUATORIAL_J2000')!.matrix_row_major;
  return new Matrix4().set(...[...rows[0], 0, ...rows[1], 0, ...rows[2], 0, 0, 0, 0, 1] as Parameters<Matrix4['set']>);
}

async function fixture(initial = payload(), getSunRadiusAu = () => SOLAR_RADIUS_AU, observedFieldLayer?: ObservedFieldLayer) {
  let nowMs = Date.UTC(2026, 9, 14), realtime = 0, reduced = false, wallOffsetMs = 0;
  let response: ReturnType<typeof payload> | null = initial;
  const statuses: SolarDataSourceStatus[] = [];
  // nowMs is monotonic test time; the wall clock can be stepped apart from it.
  vi.spyOn(Date, 'now').mockImplementation(() => nowMs + wallOffsetMs);
  vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal('document', { createElement: () => ({ width: 4, height: 4, getContext: () => null }) });
  let retryAfterSeconds: number | null = null;
  vi.stubGlobal('fetch', vi.fn(async (url: unknown) => String(url).includes('/solar/physics') && response
    ? new Response(JSON.stringify(response), { status: 200 })
    : new Response('{}', { status: 503, headers: retryAfterSeconds === null ? {} : { 'Retry-After': String(retryAfterSeconds) } })));
  const state = { julianDate: 2451552, paused: false, timeScaleDaysPerSec: 1, sunTimeScaleDaysPerSec: undefined as number | undefined };
  const controller = createSunController({ camera: new PerspectiveCamera(), simState: state,
    backendBaseUrl: () => 'http://backend.test', configureLoadedTexture: () => undefined,
    observationTextureLoader: {} as TextureLoader, getSunRadiusAu, observedFieldLayer,
    isMagneticFieldEnabled: () => true, onSolarDataStatus: status => { statuses.push(status); } });
  controllers.push(controller);
  const root = new Group(), spin = new Group(); root.add(spin);
  const material = controller.createSunMaterial(new Texture())!;
  const surface = new Mesh(new SphereGeometry(1, 8, 4), material); spin.add(surface);
  controller.initSunVisuals({ node: root, spinGroup: spin, sunBody: { rotationPeriodHours: 609.12 }, sunGeometry: surface.geometry });
  /** One forced refresh; `whileInFlight` runs after the request is sent and before its answer is applied. */
  async function refresh(next = response, whileInFlight?: () => void) {
    response = next;
    nowMs += 1;
    const requestedAt = nowMs;
    controller.maybeRefreshPhysics(nowMs, true);
    whileInFlight?.();
    await vi.waitFor(() => expect(controller.getSolarDeliveryStatus().physics.lastSuccessMs).toBeGreaterThanOrEqual(requestedAt));
  }
  /** One forced refresh that the backend answers with HTTP 503, after `whileInFlight` has run. */
  async function fail(whileInFlight?: () => void) {
    response = null;
    nowMs += 1;
    const failures = controller.getSolarDeliveryStatus().physics.consecutiveFailures;
    controller.maybeRefreshPhysics(nowMs, true);
    whileInFlight?.();
    await vi.waitFor(() => expect(controller.getSolarDeliveryStatus().physics.consecutiveFailures).toBe(failures + 1));
  }
  await refresh();
  controller.update(state.julianDate, realtime);
  return { controller, root, spin, state, material, refresh, fail, statuses,
    lastStatus: () => statuses[statuses.length - 1],
    setReduced(value: boolean) { reduced = value; },
    setRetryAfter(seconds: number | null) { retryAfterSeconds = seconds; },
    stepWallClock(ms: number) { wallOffsetMs += ms; },
    tick(days = 0.1, elapsedSec = 0.1) {
      state.julianDate += days; realtime += elapsedSec; nowMs += elapsedSec * 1000;
      controller.update(state.julianDate, realtime);
    },
    blend: () => vi.mocked(updateSunCoronalLoopsFromBlendView).mock.lastCall![1]!,
    firstLoopPoint() {
      const group = root.children.find(child => child.userData.bodyId === 'sun-coronal-loops')!;
      return new Vector3().fromBufferAttribute((group.children[0] as Mesh).geometry.getAttribute('position'), 0);
    }
  };
}

describe('actual controller snapshot and decorative-clock ownership', () => {
  it.each(['pause', 'reverse', 'reduced motion'] as const)('applies a newly admitted feature snapshot during %s', async mode => {
    const f = await fixture();
    if (mode === 'pause') f.state.paused = true;
    if (mode === 'reverse') f.state.timeScaleDaysPerSec = -1;
    if (mode === 'reduced motion') f.setReduced(true);
    const next = payload();
    next.activity_index = 0.9;
    next.corona.features[0].arc[0] = [1, 0, 0];
    await f.refresh(next);
    f.tick(mode === 'reverse' ? -0.1 : mode === 'pause' ? 0 : 0.1, 60);
    expect(f.blend().blendAlpha).toBe(1);
    expect(f.blend().activityIndex).toBe(0.9);
    expect(f.material.uniforms.activity.value).toBe(0.9);
  });

  it.each(['pause', 'reverse', 'reduced motion'] as const)('promotes an in-flight feature snapshot during %s without wall-clock catch-up', async mode => {
    const f = await fixture();
    frames(f, 15); // Settle the first snapshot so the new arc has a visible starting point.
    const next = atEpoch(payload(), f.state.julianDate);
    next.corona.features[0].arc[0] = [1, 0, 0];
    await f.refresh(next);
    f.tick();
    const before = f.blend().blendAlpha;
    const point = f.firstLoopPoint();
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(1);
    if (mode === 'pause') f.state.paused = true;
    if (mode === 'reverse') f.state.timeScaleDaysPerSec = -1;
    if (mode === 'reduced motion') f.setReduced(true);
    f.tick(mode === 'reverse' ? -0.1 : mode === 'pause' ? 0 : 0.1, 60);
    expect(f.blend().blendAlpha).toBe(1);
    expect(f.firstLoopPoint().distanceTo(point)).toBeGreaterThan(0);
    f.controller.onScaleChange();
    expect(f.blend().blendAlpha).toBe(1);
    f.state.paused = false; f.state.timeScaleDaysPerSec = 1; f.setReduced(false);
    f.tick();
    expect(f.blend().blendAlpha).toBe(1);
  });

  it('replaces a same-epoch PFSS snapshot and preserves its independent CSPICE orientation', async () => {
    const f = await fixture();
    const oldGroup = f.controller.magneticFieldGroup!;
    const firstLine = oldGroup.children[0] as Mesh;
    const disposed = vi.spyOn(firstLine.geometry, 'dispose');
    const next = payload();
    next.pfss_field_lines.solution_id = 'same-epoch-new-solution';
    next.pfss_field_lines.lines[0].arc[0] = [1, 0, 0];
    await f.refresh(next);
    expect(f.controller.magneticFieldGroup).not.toBe(oldGroup);
    expect(oldGroup.parent).toBeNull();
    expect(disposed).toHaveBeenCalledOnce();
    f.root.updateMatrixWorld(true);
    const line = f.controller.magneticFieldGroup!.children[0] as Mesh;
    const actual = new Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0).applyMatrix4(line.matrixWorld);
    const rows = reference.cases.find(c => c.input_frame === 'SOLAR_EQUATORIAL_J2000')!.matrix_row_major;
    const rotation = new Matrix4().set(...[...rows[0], 0, ...rows[1], 0, ...rows[2], 0, 0, 0, 0, 1] as Parameters<Matrix4['set']>);
    const expected = new Vector3(1, 0, 0).applyMatrix4(rotation).multiplyScalar(SOLAR_RADIUS_AU);
    expect(actual.distanceTo(expected)).toBeLessThan(2e-9);
  });
});

/** Advance the decorative clock by `count` frames of 0.1 s with the simulation running forward. */
function frames(f: Awaited<ReturnType<typeof fixture>>, count: number) {
  for (let i = 0; i < count; i += 1) f.tick();
}

/** `/solar/physics` requests sent so far through the stubbed fetch. */
function physicsFetches() {
  return vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).includes('/solar/physics')).length;
}

describe('snapshots blend over a fixed 1.5 s (H2.9)', () => {
  // smoothstep(0.7 / 1.5) = 0.450074; a 1.35 s blend would be at 0.527800.
  it('fades the first backend arrival in', async () => {
    const f = await fixture();
    expect(f.blend().blendAlpha).toBe(0);
    expect(f.blend().entries.length).toBeGreaterThan(0);
    expect(f.blend().entries.every(entry => entry.fromWeight === 0 && entry.toWeight === 1)).toBe(true);
    frames(f, 7);
    expect(f.blend().blendAlpha).toBeCloseTo(0.450074, 5);
    frames(f, 7);
    expect(f.blend().blendAlpha).toBeLessThan(1);
    frames(f, 1);
    expect(f.blend().blendAlpha).toBe(1);
  });

  it('keeps an interrupted first arrival empty before the first visible frame', async () => {
    const f = await fixture();
    const group = f.root.children.find(child => child.userData.bodyId === 'sun-coronal-loops')!;
    const loops = group.children as Line<BufferGeometry, LineBasicMaterial>[];
    const visible = () => loops.some(line => line.visible && line.material.opacity > 0);
    expect(visible()).toBe(false);
    await f.refresh();
    f.tick(0, 0);
    expect(f.blend().blendAlpha).toBe(0);
    expect(visible()).toBe(false);
  });

  it('reprojects the current marker frame immediately on a scale change', async () => {
    let radius = SOLAR_RADIUS_AU;
    const f = await fixture(payload(), () => radius);
    frames(f, 7);
    const layer = f.root.children.find(child => child.userData.bodyId === 'sun-eruptions') as Points<BufferGeometry, PointsMaterial>;
    const positions = layer.geometry.getAttribute('position');
    const colors = layer.geometry.getAttribute('color').array.slice();
    const opacity = layer.material.opacity;
    const direction = () => new Vector3().fromBufferAttribute(positions, 0).normalize();
    const before = direction();
    radius = 0.246;
    f.controller.onScaleChange();
    expect(direction().distanceTo(before)).toBeLessThan(1e-6);
    expect(layer.geometry.getAttribute('color').array).toEqual(colors);
    expect(layer.material.opacity).toBe(opacity);
    const scaled = positions.array.slice();
    f.tick(0, 0);
    expect(positions.array).toEqual(scaled);
  });

  it('keeps both disjoint snapshots on scale and when capturing an interrupted blend', async () => {
    function snapshot(prefix: string) {
      const state = payload();
      state.corona.features = Array.from({ length: 180 }, (_, i) => ({
        ...state.corona.features[0], id: `${prefix}-${i}`
      }));
      return state;
    }
    const f = await fixture(snapshot('a'));
    frames(f, 15);
    await f.refresh(atEpoch(snapshot('b'), f.state.julianDate));
    f.tick();
    const ids = f.blend().entries.map(entry => entry.id);
    expect(ids).toHaveLength(360);

    f.controller.onScaleChange();
    expect(f.blend().entries.map(entry => entry.id)).toEqual(ids);

    const capture = vi.spyOn(blending, 'materializeSolarFeatureSetFromBlendView');
    await f.refresh(atEpoch(snapshot('a'), f.state.julianDate));
    expect(capture.mock.lastCall?.[0]?.entries.map(entry => entry.id)).toEqual(ids);
  });

  it('cross-fades a later arrival over the same 1.5 s', async () => {
    const f = await fixture();
    frames(f, 15);
    const next = atEpoch(payload(), f.state.julianDate);
    next.corona.features[0].arc[0] = [1, 0, 0];
    await f.refresh(next);
    frames(f, 7);
    expect(f.blend().blendAlpha).toBeCloseTo(0.450074, 5);
  });

  it('eases activity to a new backend value instead of jumping', async () => {
    const f = await fixture();
    frames(f, 15);
    const next = atEpoch(payload(), f.state.julianDate);
    next.activity_index = 0.9;
    await f.refresh(next);
    frames(f, 7);
    // From the captured 0.446361 toward 0.9, smoothstep(0.7 / 1.5) = 0.450074 of the way.
    expect(f.material.uniforms.activity.value).toBeCloseTo(0.446361 + (0.9 - 0.446361) * 0.450074, 5);
    frames(f, 8);
    expect(f.material.uniforms.activity.value).toBe(0.9);
  });

  it('glides sunspot groups and coronal holes to a new snapshot instead of jumping', async () => {
    const f = await fixture();
    frames(f, 15);
    const corona = f.spin.children.map(child => (child as Mesh).material as ShaderMaterial)
      .find(material => material?.uniforms?.coronalHoles)!;
    const spotsBefore = readSunspotSeeds(f.material)!;
    const spotLon = () => {
      const shown = readSunspotSeeds(f.material)!;
      return shown.seeds[shown.patterns.indexOf(spotsBefore.patterns[0])][0];
    };
    const holeLon = () => readCoronalHoles(corona)!.holes[0][0];
    const [spotStart, holeStart] = [spotLon(), holeLon()];
    // Same captured coordinates read 1.5 days later: every group and hole moves on the surface.
    await f.refresh(atEpoch(payload(), f.state.julianDate));
    frames(f, 7);
    const [spotMid, holeMid] = [spotLon(), holeLon()];
    frames(f, 8);
    const [spotEnd, holeEnd] = [spotLon(), holeLon()];
    expect(Math.abs(spotEnd - spotStart)).toBeGreaterThan(0.2);
    expect(spotMid).toBeCloseTo(spotStart + (spotEnd - spotStart) * 0.450074, 6);
    expect(Math.abs(holeEnd - holeStart)).toBeGreaterThan(0.2);
    expect(holeMid).toBeCloseTo(holeStart + (holeEnd - holeStart) * 0.450074, 6);
  });
});

describe('field lines are rebuilt only when the drawn field changes (H2.8)', () => {
  it('keeps the backend field lines when only feature brightness changes', async () => {
    const f = await fixture();
    const group = f.controller.magneticFieldGroup;
    expect(group?.userData.solarGeometrySource).toBe('backend_synthetic_uncalibrated');
    const next = payload();
    next.corona.features[0].brightness = 0.123;
    await f.refresh(next);
    expect(f.controller.magneticFieldGroup).toBe(group);
  });

  it('keeps the analytic field lines across brightness and epoch changes in one activity bucket', async () => {
    const f = await fixture(withoutPfss());
    const group = f.controller.magneticFieldGroup;
    expect(group?.userData.solarGeometrySource).toBe('procedural');
    const brighter = withoutPfss();
    brighter.corona.features[0].brightness = 0.123;
    await f.refresh(brighter);
    expect(f.controller.magneticFieldGroup).toBe(group);
    f.state.julianDate = 2451553;
    await f.refresh(withoutPfss(atEpoch(payload(), 2451553)));
    expect(f.controller.magneticFieldGroup).toBe(group);
  });

  it('rebuilds the analytic field lines when the activity leaves its bucket', async () => {
    const f = await fixture(withoutPfss());
    const group = f.controller.magneticFieldGroup;
    const active = withoutPfss();
    active.activity_index = 0.9;
    await f.refresh(active);
    expect(f.controller.magneticFieldGroup).not.toBe(group);
    expect(f.controller.magneticFieldGroup?.userData.activity).toBe(0.9);
  });

  it('turns the backend field lines with the Sun between snapshots', async () => {
    const f = await fixture();
    const linePoint = () => {
      f.root.updateMatrixWorld(true);
      const line = f.controller.magneticFieldGroup!.children[0] as Mesh;
      return new Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0).applyMatrix4(line.matrixWorld);
    };
    const toFrozen = frozenToEcliptic().invert();
    const before = linePoint().applyMatrix4(toFrozen);
    const onSurfaceBefore = f.spin.worldToLocal(linePoint());
    f.tick(1, 0.1);
    const after = linePoint().applyMatrix4(toFrozen);
    // One day at the IAU rigid rate, 14.1844 deg, about the solar pole (+Z of the frozen frame).
    const turnedDeg = (Math.atan2(after.y, after.x) - Math.atan2(before.y, before.x)) * 180 / Math.PI;
    expect(((turnedDeg % 360) + 360) % 360).toBeCloseTo(14.1844, 3);
    expect(after.z).toBeCloseTo(before.z, 12);
    // Sunspots and holes are fixed on the turning surface; the field lines must stay with them.
    expect(f.spin.worldToLocal(linePoint()).distanceTo(onSurfaceBefore)).toBeLessThan(1e-12);
  });
});

describe('a backend state is labelled with its lag, then cleared when too old (H2.7)', () => {
  // At 1 d/s the lag limit is max(30, 1 d/s x (30 s poll + 24 s failed request + 30 s error backoff
  // + 20 s replacement latency)) = 104 simulated days.
  const shownEpoch = (f: Awaited<ReturnType<typeof fixture>>) => f.controller.getSolarDeliveryStatus().geometry.snapshotEpochJdTdb;

  it('republishes the moving lag label at most twice a second', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    const published = () => f.statuses.length;
    const before = published();
    for (let i = 0; i < 60; i += 1) f.tick(4 / 60, 1 / 60); // one second at 60 fps: the lag grows 0 -> 4 d
    expect(published() - before).toBeLessThanOrEqual(3);
    expect(f.lastStatus().text).toMatch(/ · time-lapse: state lags [34] d · /);
  });

  it('keeps republishing the moving lag label after the wall clock steps backwards', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    f.stepWallClock(-3_600_000); // an NTP or time-zone correction
    for (let i = 0; i < 60; i += 1) f.tick(4 / 60, 1 / 60);
    expect(f.lastStatus().text).toMatch(/ · time-lapse: state lags [34] d · /);
  });

  it('keeps a backend state within the lag limit and labels its lag', async () => {
    const f = await fixture();
    f.tick(10, 0.5); // the label republishes at most twice a second
    expect(shownEpoch(f)).toBe(2451552);
    expect(f.lastStatus().text).toContain(' · time-lapse: state lags 10 d · updated ');
  });

  it('clears a backend state beyond the lag limit, fading it out, and says which epoch it was for', async () => {
    const f = await fixture();
    frames(f, 15);
    f.tick(110);
    expect(shownEpoch(f)).toBeNull();
    expect(f.lastStatus()).toMatchObject({ state: 'connecting', text: 'Sun: procedural fallback (last backend state was for 2000-01-08)' });
    expect(f.controller.magneticFieldGroup?.userData.solarGeometrySource).toBe('procedural');
    // The loops fade out over the blend instead of vanishing.
    expect(f.blend().entries.length).toBeGreaterThan(0);
    expect(f.blend().entries.every(entry => entry.toWeight === 0)).toBe(true);
    frames(f, 15);
    expect(f.blend().entries).toHaveLength(0);
  });

  // Audit finding solar-client-02: nothing ran the rule in reverse time. docs/solar-render-delivery.md:
  // a state is cleared when |simulation epoch - snapshot epoch| exceeds max(30, |rate| x replacementGapSec),
  // where the gap is a poll + a failed request (timeout + two /health probes) + the error backoff +
  // the replacement's own latency (a timeout). Re-derived here from the shipped constants.
  describe('in reverse time', () => {
    const gapSec = (SOLAR_PHYSICS_POLL_INTERVAL_MS + SOLAR_PHYSICS_REQUEST_TIMEOUT_MS + 2 * HEALTH_PROBE_TIMEOUT_MS
      + Math.max(SOLAR_PHYSICS_POLL_INTERVAL_MS, SOLAR_PHYSICS_ERROR_BACKOFF_MS) + SOLAR_PHYSICS_REQUEST_TIMEOUT_MS) / 1000;
    const SNAPSHOT_JD = 2451552;

    /** Reverse play at `rate` d/s for 15 frames of 0.1 s, then a jump to `lagDays` before the snapshot's epoch. */
    async function reverseTo(rate: number, lagDays: number) {
      const f = await fixture();
      f.state.timeScaleDaysPerSec = rate;
      for (let i = 0; i < 15; i += 1) f.tick(rate * 0.1, 0.1);
      f.tick(-lagDays - (f.state.julianDate - SNAPSHOT_JD)); // lands exactly lagDays before the epoch
      expect(f.state.julianDate).toBeCloseTo(SNAPSHOT_JD - lagDays, 6);
      return f;
    }

    it.each([[-1, 1.05], [-1, 3]])('clears a state when reverse play at %s d/s ends %sx the lag limit behind it, as it does forwards', async (rate, factor) => {
      const f = await reverseTo(rate, Math.abs(rate) * gapSec * factor);
      expect(shownEpoch(f)).toBeNull();
      expect(f.lastStatus().text).toContain('procedural fallback');
    });

    it('keeps a state that lags the clock by less than the limit when the clock is behind it', async () => {
      const f = await reverseTo(-1, gapSec * 0.95);
      expect(shownEpoch(f)).toBe(SNAPSHOT_JD);
      f.tick(0, 0.6); // the label republishes at most twice a second
      // An absolute lag, in the chip's own rounding: a signed lag would be negative and print no label.
      expect(f.lastStatus().text).toContain(` · time-lapse: state lags ${solarStateLagLabelDays(gapSec * 0.95)} d · `);
    });

    it('sets the limit from the absolute reverse rate: -4 d/s tolerates four times the lag that 1 d/s does', async () => {
      // The clock ran forwards at 1 d/s first (the fixture's opening frame), so a limit that
      // ignored the reverse rate would still be 1 x gap and clear this state.
      const f = await reverseTo(-4, 2 * gapSec);
      expect(shownEpoch(f)).toBe(SNAPSHOT_JD);
      f.tick(-2 * gapSec - 20); // now past 4 x gap
      expect(shownEpoch(f)).toBeNull();
    });
  });

  it('cross-fades the procedural polar holes with the backend holes on a clear and a new arrival', async () => {
    const f = await fixture();
    frames(f, 15);
    const corona = f.spin.children.map(child => (child as Mesh).material as ShaderMaterial)
      .find(material => material?.uniforms?.coronalHoles)!;
    const weight = () => corona.uniforms.proceduralHoleWeight?.value;
    expect(weight()).toBe(0);
    f.tick(200);
    frames(f, 7);
    // smoothstep(0.7 / 1.5) of the way in, while the backend holes are still shrinking.
    expect(weight()).toBeCloseTo(0.450074, 5);
    expect(readCoronalHoles(corona)!.count).toBeGreaterThan(0);
    frames(f, 8);
    expect(weight()).toBe(1);
    expect(readCoronalHoles(corona)!.count).toBe(0);
    await f.refresh(atEpoch(payload(), f.state.julianDate));
    frames(f, 7);
    expect(weight()).toBeCloseTo(1 - 0.450074, 5);
  });

  it('lets active flares finish when a state is cleared, but removes them when a snapshot withdraws its CME frame', async () => {
    const dispose = vi.spyOn(SolarFlareManager.prototype, 'dispose');
    const f = await fixture();
    frames(f, 15);
    f.tick(200);
    expect(shownEpoch(f)).toBeNull();
    expect(dispose).not.toHaveBeenCalled();
    const withdrawn = atEpoch(payload(), f.state.julianDate);
    await f.refresh(withdrawn);
    expect(dispose).not.toHaveBeenCalled();
    delete (withdrawn.geometry_frames as Partial<typeof withdrawn.geometry_frames>).cme;
    await f.refresh(withdrawn);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('removes a cleared state\'s flares at once when time is stopped, since they cannot finish', async () => {
    const dispose = vi.spyOn(SolarFlareManager.prototype, 'dispose');
    const f = await fixture();
    frames(f, 15);
    f.setReduced(true); // reduced motion freezes the decorative clock, like a pause or 0 d/s
    f.tick(200);
    expect(shownEpoch(f)).toBeNull();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('removes flares still finishing from a cleared state when the next snapshot withdraws its CME frame', async () => {
    const dispose = vi.spyOn(SolarFlareManager.prototype, 'dispose');
    const f = await fixture();
    frames(f, 15);
    f.tick(200);
    const withdrawn = atEpoch(payload(), f.state.julianDate);
    delete (withdrawn.geometry_frames as Partial<typeof withdrawn.geometry_frames>).cme;
    await f.refresh(withdrawn);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('keeps drawing the fading loops and the cleared field activity through a scale change', async () => {
    const f = await fixture();
    frames(f, 15);
    f.tick(200);
    vi.mocked(updateSunCoronalLoopsFromBlendView).mockClear();
    f.controller.onScaleChange();
    expect(vi.mocked(updateSunCoronalLoopsFromBlendView).mock.lastCall![1]?.entries.length).toBeGreaterThan(0);
    expect(f.controller.magneticFieldGroup?.userData.activity)
      .toBeCloseTo(fallbackSolarActivityFromJulianDate(f.state.julianDate), 6);
  });

  it('eases activity from the cleared backend value to the cycle model', async () => {
    const state = payload();
    state.activity_index = 0.9;
    const f = await fixture(state);
    frames(f, 15);
    f.tick(200);
    frames(f, 7);
    const moved = (0.9 - f.material.uniforms.activity.value) / (0.9 - fallbackSolarActivityFromJulianDate(f.state.julianDate));
    // 0.7 s into the 1.5 s smoothstep is 0.45 of the way.
    expect(moved).toBeGreaterThan(0.3);
    expect(moved).toBeLessThan(0.7);
    frames(f, 8);
    expect(f.material.uniforms.activity.value).toBeCloseTo(fallbackSolarActivityFromJulianDate(f.state.julianDate), 6);
  });

  it('drops an arriving snapshot that is already too old for the clock', async () => {
    const f = await fixture();
    f.tick(5);
    await f.refresh(atEpoch(payload(), f.state.julianDate), () => f.tick(120));
    expect(shownEpoch(f)).toBeNull();
    expect(f.lastStatus().text).toBe('Sun: procedural fallback (last backend state was for 2000-01-13)');
  });

  it('clears the backend state after five failed refreshes in a row', async () => {
    const f = await fixture();
    f.tick(2); // the failure rules apply once the state lags the clock by more than a day
    for (let i = 0; i < 4; i += 1) await f.fail();
    f.tick(0.01);
    expect(shownEpoch(f)).toBe(2451552);
    await f.fail();
    f.tick(0.01);
    expect(shownEpoch(f)).toBeNull();
    expect(f.lastStatus().state).toBe('error');
    expect(f.lastStatus().text).toMatch(/^Sun: procedural fallback \(last backend state was for 2000-01-08; refresh failing: /);
  });

  it('clears the backend state once refreshes have been failing for five minutes', async () => {
    const f = await fixture();
    f.tick(2); // the failure rules apply once the state lags the clock by more than a day
    f.setRetryAfter(120); // the server asks for two minutes between attempts, so five failures take longer than five minutes
    await f.fail();
    for (let attempt = 2; attempt <= 4; attempt += 1) {
      for (let second = 0; second < 120; second += 1) f.tick(0.001, 1); // the tab stays open: frames run while the client waits
      await f.fail();
      f.tick(0.001);
      // Four failures span six minutes of retrying: the state goes on the fourth, before five failures could clear it.
      expect(shownEpoch(f)).toBe(attempt < 4 ? 2451552 : null);
    }
  });

  it('does not count hidden time after a single failed refresh as five minutes of failing', async () => {
    const f = await fixture();
    f.tick(2); // the failure rules apply once the state lags the clock by more than a day
    await f.fail();
    f.tick(0, 360); // the tab is hidden for six minutes: no frames, no polls
    expect(shownEpoch(f)).toBe(2451552);
  });

  it('does not count hidden time before a single failed refresh as five minutes of failing', async () => {
    const f = await fixture();
    f.tick(2); // the failure rules apply once the state lags the clock by more than a day
    f.tick(0, 360); // the tab is hidden for six minutes: no frames, no polls
    await f.fail(); // the first poll on return fails once
    f.tick(0.01);
    expect(shownEpoch(f)).toBe(2451552);
  });

  it('does not count hidden time between two failures of one run as five minutes of failing', async () => {
    const f = await fixture();
    f.tick(2); // the failure rules apply once the state lags the clock by more than a day
    await f.fail();
    f.tick(0, 360); // the tab is hidden for six minutes: no frames, no polls
    await f.fail(); // the first poll on return fails again: only two failures, minutes of retrying
    f.tick(0.01);
    expect(shownEpoch(f)).toBe(2451552);
  });

  it('counts a slow failed attempt\'s own time as time spent retrying', async () => {
    const f = await fixture();
    const open = (seconds: number) => { for (let i = 0; i < seconds; i += 1) f.tick(0.001, 1); }; // frames keep running
    f.tick(2); // the failure rules apply once the state lags the clock by more than a day
    f.setRetryAfter(90);
    await f.fail(() => open(19)); // each attempt fails 19 s after it is sent, inside the 20 s timeout
    for (let attempt = 2; attempt <= 4; attempt += 1) {
      open(90); // the server's Retry-After
      await f.fail(() => open(19));
      f.tick(0.001);
      // The first failure adds 19 s of attempt, each later one 90 s of waiting and 19 s: 237 s after three, 346 s after four.
      expect(shownEpoch(f)).toBe(attempt < 4 ? 2451552 : null);
    }
  });

  it('counts the first failed attempt\'s own time too', async () => {
    const f = await fixture();
    const open = (seconds: number) => { for (let i = 0; i < seconds; i += 1) f.tick(0.001, 1); };
    f.tick(2);
    f.setRetryAfter(95);
    await f.fail(() => open(19)); // the run's first attempt fails 19 s after it is sent
    for (let attempt = 2; attempt <= 4; attempt += 1) {
      open(95);
      await f.fail();
      f.tick(0.001);
      // 19 s of first attempt plus 95 s per later wait: 209 s after three, 304 s after four.
      expect(shownEpoch(f)).toBe(attempt < 4 ? 2451552 : null);
    }
  });

  it('counts only the time actually waited when a refresh is forced before the scheduled retry', async () => {
    const f = await fixture();
    const open = (seconds: number) => { for (let i = 0; i < seconds; i += 1) f.tick(0.001, 1); };
    f.tick(2);
    f.setRetryAfter(120); // the server asks for two minutes, but each refresh is forced after ten seconds
    await f.fail();
    for (let attempt = 2; attempt <= 4; attempt += 1) { open(10); await f.fail(); }
    f.tick(0.001);
    expect(shownEpoch(f)).toBe(2451552); // 30 s of retrying, not the six minutes the schedule allowed
  });

  it('starts counting afresh after a refresh succeeds', async () => {
    const f = await fixture();
    const open = (seconds: number) => { for (let i = 0; i < seconds; i += 1) f.tick(0.001, 1); };
    f.tick(2);
    f.setRetryAfter(120);
    await f.fail();
    for (let attempt = 2; attempt <= 4; attempt += 1) { open(120); await f.fail(); }
    f.tick(0.001);
    expect(shownEpoch(f)).toBeNull(); // six minutes of retrying cleared the state
    f.setRetryAfter(null);
    const next = atEpoch(payload(), f.state.julianDate);
    await f.refresh(next);
    f.tick(0.001);
    expect(shownEpoch(f)).toBe(next.epoch_jd_tdb);
    for (let i = 0; i < 3; i += 1) f.tick(1, 1); // the new state now lags by three days, and nothing has failed
    expect(shownEpoch(f)).toBe(next.epoch_jd_tdb);
  });

  it('measures time spent retrying on the steady clock, not the wall clock', async () => {
    const f = await fixture();
    const open = (seconds: number) => { for (let i = 0; i < seconds; i += 1) f.tick(0.001, 1); };
    f.tick(2);
    f.setRetryAfter(120);
    await f.fail();
    open(120);
    await f.fail(() => f.stepWallClock(3_600_000)); // an NTP or time-zone correction during the attempt
    f.tick(0.001);
    expect(shownEpoch(f)).toBe(2451552); // two minutes of retrying, not an hour
    open(60); f.stepWallClock(-3_600_000); open(60); // and back again while the client waits
    await f.fail();
    f.tick(0.001);
    expect(shownEpoch(f)).toBe(2451552); // four minutes
    open(120);
    await f.fail();
    f.tick(0.001);
    expect(shownEpoch(f)).toBeNull(); // six minutes
  });

  it('keeps a state that is right for the paused date while refreshes fail, and says they fail', async () => {
    const f = await fixture();
    f.state.paused = true;
    for (let i = 0; i < 5; i += 1) await f.fail();
    f.tick(0, 360);
    expect(shownEpoch(f)).toBe(2451552);
    expect(f.lastStatus()).toMatchObject({ state: 'stale' });
    expect(f.lastStatus().text).toMatch(/^Sun: backend state from \d\d:\d\d UTC \(refresh failing: /);
  });

  it('keeps the backend state after five quiet minutes with nothing failed, as when a tab was hidden', async () => {
    const f = await fixture();
    f.tick(0, 360);
    expect(shownEpoch(f)).toBe(2451552);
  });

  it('keeps the backend state when the clock is paused', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    for (let i = 0; i < 100; i += 1) f.tick(0.4); // 10 s at 4 d/s: the state lags 40 d
    f.state.paused = true;
    f.tick(0, 0.016);
    expect(shownEpoch(f)).toBe(2451552);
  });

  it('keeps the backend state when the speed slider stops the clock at 0 d/s', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    for (let i = 0; i < 100; i += 1) f.tick(0.4); // 10 s at 4 d/s: the state lags 40 d
    f.state.timeScaleDaysPerSec = 0;
    f.tick(0, 0.016);
    expect(shownEpoch(f)).toBe(2451552);
  });

  it('keeps the state through the start of a flight and replaces it at once', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    for (let i = 0; i < 250; i += 1) f.tick(0.4); // 25 s at 4 d/s: the state lags 100 d
    // The flight's own rate alone would allow 30 d.
    Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: 4 });
    f.tick(1e-5);
    expect(shownEpoch(f)).toBe(2451552);
    const before = physicsFetches();
    f.controller.maybeRefreshPhysics(Date.now()); // an ordinary tick, before the next poll is due
    await vi.waitFor(() => expect(physicsFetches()).toBe(before + 1));

    await f.refresh(atEpoch(payload(), f.state.julianDate));
    f.tick(1e-5);
    const settled = physicsFetches();
    f.controller.maybeRefreshPhysics(Date.now());
    expect(physicsFetches()).toBe(settled);
  });

  it('draws a reply requested before the flight while a current one is fetched', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    const requested = f.state.julianDate;
    await f.refresh(atEpoch(payload(), requested), () => {
      for (let i = 0; i < 100; i += 1) f.tick(0.4); // answered 10 s and 40 d later
      Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: 4 });
    });
    f.tick(1e-5);
    expect(shownEpoch(f)).toBe(solarPhysicsRequestJd(requested));
    const before = physicsFetches();
    f.controller.maybeRefreshPhysics(Date.now());
    await vi.waitFor(() => expect(physicsFetches()).toBe(before + 1));
  });

  it('still clears a state in flight once refreshes keep failing', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    for (let i = 0; i < 100; i += 1) f.tick(0.4);
    Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: 4 });
    for (let i = 0; i < 5; i += 1) await f.fail();
    f.tick(1e-5);
    expect(shownEpoch(f)).toBeNull();
  });

  it('asks for the current epoch at once when a lower rate clears the state', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 120;
    for (let i = 0; i < 100; i += 1) f.tick(12); // 10 s at 120 d/s: the state lags 1200 d
    expect(shownEpoch(f)).toBe(2451552);
    f.state.timeScaleDaysPerSec = 4;
    f.tick(0.4);
    expect(shownEpoch(f)).toBeNull();
    const before = physicsFetches();
    // The frame loop's ordinary refresh tick, 20 s before the next poll is due.
    f.controller.maybeRefreshPhysics(Date.now());
    await vi.waitFor(() => expect(physicsFetches()).toBe(before + 1));
  });

  it('waits out the error backoff before re-requesting a state that a lag clear dropped', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 120;
    for (let i = 0; i < 100; i += 1) f.tick(12); // 10 s at 120 d/s: the state lags 1200 d
    await f.fail(); // the client now backs off (Retry-After or its error backoff)
    f.state.timeScaleDaysPerSec = 4;
    f.tick(0.4); // the lower rate clears the state
    expect(shownEpoch(f)).toBeNull();
    const before = physicsFetches();
    f.controller.maybeRefreshPhysics(Date.now());
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(physicsFetches()).toBe(before);
  });

  it('keeps the backend state through one failed poll while the clock runs', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    let shown = true, clears = 0;
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 10; i += 1) {
        f.tick(0.4);
        const now = shownEpoch(f) !== null;
        if (shown && !now) clears += 1;
        shown = now;
      }
    };
    run(30);
    await f.fail(); // the poll at 30 s fails at once
    run(30); // the 30 s error backoff
    await f.refresh(atEpoch(payload(), f.state.julianDate), () => run(2)); // answered 2 s later
    run(1);
    expect(clears).toBe(0);
  });

  it('keeps the backend state through one poll that fails 19 s after it was sent', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 4;
    let shown = true, clears = 0;
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 10; i += 1) {
        f.tick(0.4);
        const now = shownEpoch(f) !== null;
        if (shown && !now) clears += 1;
        shown = now;
      }
    };
    run(30);
    await f.fail(() => run(19)); // the backend's compute deadline: HTTP 503 after 19 s
    run(30); // the 30 s error backoff
    await f.refresh(atEpoch(payload(), f.state.julianDate), () => run(5)); // answered 5 s later
    run(1);
    expect(clears).toBe(0);
  });

  it('keeps one source through a minute of polls at 120 d/s', async () => {
    const f = await fixture();
    f.state.timeScaleDaysPerSec = 120;
    let shown = true, clears = 0;
    const frame = () => {
      f.tick(12);
      const now = shownEpoch(f) !== null;
      if (shown && !now) clears += 1;
      shown = now;
    };
    for (let second = 0; second < 60; second += 1) {
      // Every 30 s a poll that takes 2 s to answer while the clock runs on.
      if (second % 30 === 0) await f.refresh(atEpoch(payload(), f.state.julianDate), () => { for (let i = 0; i < 20; i += 1) frame(); });
      for (let i = 0; i < 10; i += 1) frame();
    }
    expect(clears).toBe(0);
    expect(f.lastStatus().text).toContain(' · time-lapse: state lags ');
  });
});

describe('loops and eruptions turn with the Sun (H4.6 rotation)', () => {
  /** The first loop point in the turning surface's own frame. */
  function loopPointOnSurface(f: Awaited<ReturnType<typeof fixture>>) {
    f.root.updateMatrixWorld(true);
    const group = f.root.children.find(child => child.userData.bodyId === 'sun-coronal-loops')!;
    const line = group.children[0] as Mesh;
    const world = new Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0).applyMatrix4(line.matrixWorld);
    return f.spin.worldToLocal(world);
  }

  /** The backend's next snapshot of the same regions: their frozen coordinates carried rigidly by `degrees`. */
  function turnedFeatures(state: ReturnType<typeof payload>, degrees: number) {
    const c = Math.cos(degrees * Math.PI / 180), s = Math.sin(degrees * Math.PI / 180);
    const turn = (v: number[]) => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
    for (const feature of state.corona.features) {
      feature.arc = feature.arc.map(turn);
      feature.base_dir = turn(feature.base_dir);
      feature.paired_dir = turn(feature.paired_dir);
      feature.tangent_dir = turn(feature.tangent_dir);
      feature.binormal_dir = turn(feature.binormal_dir);
    }
    return state;
  }

  it('places the loops where the snapshot put them at its own epoch', async () => {
    const f = await fixture();
    f.setReduced(true); // draw the snapshot as it is, without the fade-in
    f.tick(0, 0.1);
    f.root.updateMatrixWorld(true);
    const group = f.root.children.find(child => child.userData.bodyId === 'sun-coronal-loops')!;
    const line = group.children[0] as Mesh;
    // A loop's first vertex has no wobble, so it points along the feature's first arc point.
    const drawn = new Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0).applyMatrix4(line.matrixWorld);
    const expected = new Vector3(...captured.corona.features[0].arc[0] as [number, number, number]).applyMatrix4(frozenToEcliptic());
    expect(drawn.normalize().distanceTo(expected.normalize())).toBeLessThan(1e-6);
  });

  it('turns the loops and the eruption layer with the surface between snapshots', async () => {
    const f = await fixture();
    frames(f, 15);
    const eruptions = f.root.children.find(child => child.userData.bodyId === 'sun-eruptions')!;
    const eruptionPointOnSurface = () => {
      f.root.updateMatrixWorld(true);
      return f.spin.worldToLocal(new Vector3(0.01, 0, 0).applyMatrix4(eruptions.matrixWorld));
    };
    const [loopBefore, eruptionBefore] = [loopPointOnSurface(f), eruptionPointOnSurface()];
    f.tick(1);
    expect(loopPointOnSurface(f).distanceTo(loopBefore)).toBeLessThan(1e-12);
    expect(eruptionPointOnSurface().distanceTo(eruptionBefore)).toBeLessThan(1e-12);
  });

  /** Degrees the Sun's surface turns in one second at 60 fps under the fixture's current speeds. */
  function turnInOneSecond(f: Awaited<ReturnType<typeof fixture>>) {
    const before = f.spin.quaternion.clone();
    for (let i = 0; i < 60; i += 1) f.tick(f.state.timeScaleDaysPerSec / 60, 1 / 60);
    return f.spin.quaternion.angleTo(before) * 180 / Math.PI;
  }

  it('keeps turning the whole Sun at the slider speed during a flight', async () => {
    const f = await fixture();
    frames(f, 15);
    const fieldPointOnSurface = () => {
      f.root.updateMatrixWorld(true);
      const line = f.controller.magneticFieldGroup!.children[0] as Mesh;
      return f.spin.worldToLocal(new Vector3().fromBufferAttribute(line.geometry.getAttribute('position'), 0).applyMatrix4(line.matrixWorld));
    };
    const eruptions = f.root.children.find(child => child.userData.bodyId === 'sun-eruptions')!;
    const eruptionOnSurface = () => f.spin.quaternion.clone().invert().multiply(eruptions.quaternion);
    const [loop, field, eruption] = [loopPointOnSurface(f), fieldPointOnSurface(), eruptionOnSurface()];
    Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: 4 });
    expect(turnInOneSecond(f)).toBeCloseTo(4 * 14.1844, 2);
    // The other caller, main's rotation stage, passes the simulation date and must agree.
    const drawn = f.spin.quaternion.clone();
    f.controller.updateSurfaceFrame(f.state.julianDate);
    expect(f.spin.quaternion.angleTo(drawn)).toBeLessThan(1e-6);
    expect(loopPointOnSurface(f).distanceTo(loop)).toBeLessThan(1e-12);
    expect(fieldPointOnSurface().distanceTo(field)).toBeLessThan(1e-12);
    expect(eruptionOnSurface().angleTo(eruption)).toBeLessThan(1e-6);
  });

  it('keeps launching flares at 1x, where polls repeat one epoch for minutes', async () => {
    const launch = vi.spyOn(SolarFlareManager.prototype, 'spawnFeatureFlare');
    const f = await fixture();
    Object.assign(f.state, { timeScaleDaysPerSec: 1 / 86_400, sunTimeScaleDaysPerSec: 4 });
    const at: number[] = [];
    for (let i = 0; i < 1300; i += 1) {
      const before = launch.mock.calls.length;
      f.tick(0.1 / 86_400, 0.1);
      if (launch.mock.calls.length > before) at.push(i / 10);
    }
    expect(at.filter(second => second > 75).length).toBeGreaterThan(0);
    // One launch per feature in each 30 s poll's worth of drawn time, and no more.
    for (const [{ id }] of launch.mock.calls) {
      expect(launch.mock.calls.filter(([feature]) => feature.id === id).length).toBeLessThanOrEqual(6);
    }
  });

  it('holds the Sun on the simulation date in flight while real GONG lines are drawn', async () => {
    const observed = createObservedFieldLayer(SOLAR_RADIUS_AU);
    const f = await fixture(payload(), undefined, observed);
    Object.assign(f.state, { timeScaleDaysPerSec: 60 / 86_400, sunTimeScaleDaysPerSec: 4 });
    turnInOneSecond(f);
    observed.group.visible = true;
    f.tick(1e-5, 1 / 60);
    expect(turnInOneSecond(f)).toBeCloseTo(14.1844 * 60 / 86_400, 3);
    const onDate = new Quaternion().setFromRotationMatrix(solarSurfaceToEclipticMatrix(f.state.julianDate));
    expect(f.spin.quaternion.angleTo(onDate)).toBeLessThan(1e-6);
    expect(f.controller.lapseRateDaysPerSec).toBeNull();
  });

  it('blends loops between snapshots of the same regions without sweeping them across the rotation', async () => {
    const f = await fixture();
    frames(f, 15);
    const days = f.state.julianDate - 2451552;
    await f.refresh(turnedFeatures(atEpoch(payload(), f.state.julianDate), 14.1844 * days));
    const start = loopPointOnSurface(f);
    frames(f, 7);
    expect(f.blend().blendAlpha).toBeGreaterThan(0);
    expect(f.blend().blendAlpha).toBeLessThan(1);
    expect(loopPointOnSurface(f).distanceTo(start)).toBeLessThan(1e-12);
  });
});
