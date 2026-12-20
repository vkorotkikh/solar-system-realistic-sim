import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera, SphereGeometry, TextureLoader, Vector3 } from 'three';
import type { BufferGeometry, Line, LineBasicMaterial } from 'three';
import captured from '../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import { SOLAR_RADIUS_AU } from './frontend/features/solar/solarDisplayScale';
import { solarPhysicsRequestJd } from './frontend/features/solar/solarPhysicsClient';
import { createSunController } from './sunController';

function solution(id: number, jd: number) {
  const payload = structuredClone(captured);
  const epoch = solarPhysicsRequestJd(jd);
  payload.epoch_jd = payload.epoch_jd_tdb = epoch;
  for (const frame of Object.values(payload.geometry_frames)) frame.epoch_jd_tdb = epoch;
  const field = payload.pfss_field_lines;
  field.geometry_frame.epoch_jd_tdb = epoch;
  field.carrington_rotation = id;
  // Give every solution a different trace but the same pulse parameters.
  field.lines = field.lines.slice(0, 1);
  field.lines[0].arc = [[1, 0, 0], [1.25, id / 100, 0], [0, 1, 0]];
  return payload;
}

const line = (group: Group) => group.children[0] as Line<BufferGeometry, LineBasicMaterial>;
const opacity = (group: Group) => line(group).material.opacity;

function watch(group: Group) {
  const geometry = vi.spyOn(line(group).geometry, 'dispose');
  const material = vi.spyOn(line(group).material, 'dispose');
  return () => {
    expect(group.parent).toBeNull();
    expect(geometry).toHaveBeenCalledOnce();
    expect(material).toHaveBeenCalledOnce();
  };
}

const controllers: ReturnType<typeof createSunController>[] = [];
afterEach(() => {
  controllers.splice(0).forEach(controller => controller.disposeSolarDelivery());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture() {
  const state = { julianDate: captured.epoch_jd_tdb, timeScaleDaysPerSec: 1 / 86400, paused: false };
  let nowMs = Date.now(), elapsed = 0, enabled = true, reduced = false, radius = SOLAR_RADIUS_AU;
  let response: ReturnType<typeof solution>;
  vi.spyOn(Date, 'now').mockImplementation(() => nowMs);
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal('fetch', async (url: string) => url.includes('/solar/physics?')
    ? new Response(JSON.stringify(response)) : new Response('{}', { status: 503 }));
  const controller = createSunController({
    simState: state, camera: new PerspectiveCamera(), backendBaseUrl: () => 'http://backend.test',
    configureLoadedTexture() {}, observationTextureLoader: new TextureLoader(),
    getSunRadiusAu: () => radius, isMagneticFieldEnabled: () => enabled
  });
  controllers.push(controller);
  const node = new Group(), spinGroup = new Group();
  node.add(spinGroup);
  controller.initSunVisuals({ node, spinGroup, sunBody: {}, sunGeometry: new SphereGeometry(1, 8, 4) });
  const redraw = () => controller.update(state.julianDate, elapsed);
  redraw();

  return {
    state, controller, node, redraw,
    field: () => controller.magneticFieldGroup!,
    fields: () => node.children.filter(c => c.userData.bodyId === 'sun-magnetic-field') as Group[],
    setEnabled(value: boolean) { enabled = value; },
    reduceMotion() { reduced = true; },
    enlarge() { radius = 0.246; controller.onScaleChange(); },
    advance(frames: number) {
      for (let i = 0; i < frames; i++) {
        elapsed += 0.05;
        state.julianDate += 0.05 / 86400;
        redraw();
      }
    },
    async refresh(id: number) {
      response = solution(id, state.julianDate);
      controller.maybeRefreshPhysics(++nowMs, true);
      await vi.waitFor(() => expect(controller.getSolarDeliveryStatus().physics.lastSuccessMs).toBe(nowMs), { interval: 1 });
    }
  };
}

describe('synthetic magnetic field transitions', () => {
  it('fades from the analytic field and replaces only an invisible arrival immediately', async () => {
    const f = fixture(), analytic = f.field(), initialOpacity = opacity(analytic);
    const retired = watch(analytic);
    await f.refresh(1);
    const first = f.field(), replaced = watch(first);
    expect(opacity(first)).toBe(0);
    await f.refresh(2);
    replaced();
    expect(opacity(f.field())).toBe(0);
    expect(opacity(analytic)).toBe(initialOpacity);
    f.advance(31);
    retired();
    expect(f.fields()).toEqual([f.field()]);
    expect(opacity(f.field())).toBeGreaterThan(0);
  });

  it('preserves phase, opacity and both epoch transforms when rescaling an interrupted fade', async () => {
    const f = fixture();
    await f.refresh(1);
    f.advance(31);
    f.state.julianDate += 3;
    await f.refresh(2);
    f.advance(15);
    const [oldField, newField] = f.fields();
    const oldRetired = watch(oldField), newRetired = watch(newField);
    expect(opacity(oldField)).toBeGreaterThan(0);
    expect(opacity(oldField)).toBeCloseTo(opacity(newField), 12);
    const before = f.fields().map(opacity);
    await f.refresh(3);
    f.redraw();
    expect(f.fields().map(opacity)).toEqual(before);
    f.enlarge();
    oldRetired();
    newRetired();
    const scaled = f.fields();
    expect(scaled.map(opacity)).toEqual(before);
    const [a, b] = scaled.map(group => {
      const point = new Vector3().fromBufferAttribute(line(group).geometry.getAttribute('position'), 0);
      expect(point.length()).toBeCloseTo(0.246);
      return point.applyQuaternion(group.quaternion);
    });
    expect(a.angleTo(b) * 180 / Math.PI).toBeCloseTo(3 * 14.1844, 6);
    f.advance(46);
    expect(f.fields()).toHaveLength(1);
    expect(f.field().userData.carringtonRotation).toBe(3);
  });

  it('coalesces a burst before allocating GPU resources and settles on the newest solution', async () => {
    const f = fixture();
    await f.refresh(1);
    f.advance(31);
    const add = vi.spyOn(f.node, 'add');
    for (let id = 2; id <= 16; id++) {
      const before = f.fields().map(opacity);
      await f.refresh(id);
      expect(f.fields().map(opacity)).toEqual(id === 2 ? [...before, 0] : before);
      f.advance(1);
    }
    const fieldsAdded = () => add.mock.calls.filter(([group]) => group.userData.bodyId === 'sun-magnetic-field');
    expect(fieldsAdded()).toHaveLength(1);
    f.advance(60);
    expect(fieldsAdded()).toHaveLength(2);
    expect(f.fields()).toHaveLength(1);
    expect(f.field().userData.carringtonRotation).toBe(16);
  });

  it('reverses a fade without rebuilding and drops the superseded queued solution', async () => {
    const f = fixture();
    await f.refresh(1);
    f.advance(31);
    const first = f.field();
    await f.refresh(2);
    f.advance(8);
    const second = f.field(), before = opacity(first);
    await f.refresh(3);
    await f.refresh(1);
    expect(f.field()).toBe(first);
    expect(opacity(first)).toBeCloseTo(before, 12);
    f.advance(1);
    expect(opacity(first)).toBeGreaterThan(before);
    const retired = f.fields().map(watch);
    expect(f.fields()).toEqual([first, second]);
    f.controller.disposeSolarDelivery();
    f.controller.disposeSolarDelivery();
    retired.forEach(check => check());
  });

  it.each(['paused', 'reverse', 'reduced motion', 'hidden'])('takes the latest solution when %s', async mode => {
    const f = fixture();
    await f.refresh(1);
    f.advance(8);
    await f.refresh(2);
    if (mode === 'paused') f.state.paused = true;
    if (mode === 'reverse') f.state.timeScaleDaysPerSec = -1;
    if (mode === 'reduced motion') f.reduceMotion();
    if (mode === 'hidden') f.setEnabled(false);
    f.redraw();
    expect(f.fields()).toHaveLength(1);
    expect(f.field().userData.carringtonRotation).toBe(2);
    expect(f.field().visible).toBe(mode !== 'hidden');
    f.setEnabled(true);
    f.redraw();
    expect(f.field().visible).toBe(true);
    expect(opacity(f.field())).toBeGreaterThan(0);
  });
});
