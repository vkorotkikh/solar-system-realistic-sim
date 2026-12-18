import { Group, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { describe, expect, it, vi } from 'vitest';
import { AU_KM } from '../../../constants';
import { createEarthNavigation, flightFloor, localSpacing, sweepTerrain } from './earthNavigation';
import { EARTH_RADIUS_KM as R, earthScaleAtKm, earthWorldAu } from './earthScale';
import { wheelSteps, pinchSteps } from './groundControls';
import { NO_HEIGHTS, type HeightSource } from './terrain/heightSource';

class ElementStub extends EventTarget {
  id = '';
  hidden = false;
  style = {};
  dataset: Record<string, string> = {};
  textContent = '';
  children: ElementStub[] = [];
  parentNode?: ElementStub;
  attrs: Record<string, string> = {};
  captured = new Set<number>();
  getAttribute(key: string) { return this.attrs[key]; }
  setAttribute(key: string, value: string) { this.attrs[key] = value; }
  setPointerCapture(id: number) { this.captured.add(id); }
  releasePointerCapture(id: number) { this.captured.delete(id); }
  hasPointerCapture(id: number) { return this.captured.has(id); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 200 }; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() {}
  append(...nodes: ElementStub[]) { for (const n of nodes) { this.children.push(n); n.parentNode = this; } }
  insertBefore(node: ElementStub) { this.append(node); }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(child => child !== this);
    this.parentNode = undefined;
  }
}

const data = (step: number, ice = 0): HeightSource => ({
  ...NO_HEIGHTS, surfaceSupportReady: true, spacing: () => step,
  solidBounds(_f, _l, _x, _y, out) { out[1] = ice; },
});

function rig(base = R / AU_KM) {
  const dom: Record<string, ElementStub> = {};
  const doc = Object.assign(new EventTarget(), {
    getElementById(id: string) { return dom[id] ??= new ElementStub(); },
    createElement() { return new ElementStub(); },
    activeElement: null as ElementStub | null,
    defaultView: new EventTarget(),
  });
  const element = Object.assign(new ElementStub(), { ownerDocument: doc });
  doc.activeElement = element;
  const canvas = element as unknown as HTMLCanvasElement;
  const camera = new PerspectiveCamera(58, 1, 1e-10, 200);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  controls.enableDamping = true;
  controls.minDistance = 1e-12;
  const earth = new Group();
  earth.rotation.set(0.6, -0.7, 1.2);
  earth.position.set(0.68, -0.85, 0.06);
  controls.target.copy(earth.position);
  const initial = earthScaleAtKm(20 * R, base);
  earth.scale.setScalar(1 / initial.kmPerAu);
  camera.position.copy(earth.position).add(new Vector3(0.3, -0.9, 0.2).setLength(initial.distanceAu));
  controls.update();
  const state = { following: true, depthSafe: true, heights: NO_HEIGHTS, available: true };
  const pick = vi.fn<(x: number, y: number) => Vector3 | null>(() => null);
  const nav = createEarthNavigation({
    canvas, controls, earth, camera, baseRadiusAu: () => base,
    focused: () => true, following: () => state.following, depthSafe: () => state.depthSafe,
    heightSource: () => state.heights, available: () => state.available, pick,
  });
  function event(type: string, data: object = {}) {
    const event = Object.assign(new Event(type, { cancelable: true }), data);
    canvas.dispatchEvent(event);
    return event.defaultPrevented;
  }
  function tick() { nav.update(1 / 60); return nav.telemetry!; }
  function wheel(steps: number) {
    expect(event('wheel', { clientX: 100, clientY: 100, deltaY: -steps * 100 })).toBe(true);
    return tick();
  }
  function toggle() {
    dom['camera-tools'].children[0].children[1].children[0].dispatchEvent(new Event('click'));
    return tick();
  }
  tick();
  return { camera, canvas, element, controls, earth, nav, event, tick, wheel, toggle, state, pick, initial };
}

describe('direct zoom and Earth camera ownership', () => {
  it.each([0.03352, R / AU_KM])('descends through both handoffs and reverses at base radius %d AU', base => {
    const { wheel, nav, controls, canvas } = rig(base);
    expect(wheel(37).altitudeKm).toBeCloseTo(12_725, -3);
    expect(wheel(8).altitudeKm).toBeCloseTo(6_340, -3);
    expect(wheel(20).altitudeKm).toBeLessThan(1000);
    expect(nav.mode).toBe('ground');
    expect(controls.enabled).toBe(false);
    expect(wheel(16).clearanceKm).toBeCloseTo(400, 6);
    expect(canvas.dataset.earthCamera).toBe('ground');
    expect(wheel(-20).altitudeKm).toBeGreaterThan(1200);
    expect(nav.mode).toBe('orbit');
    expect(controls.enabled).toBe(true);
    expect(wheel(-30).altitudeKm).toBeGreaterThan(12_000);
    nav.dispose();
  });

  it('agrees for large and small gestures crossing the same thresholds', () => {
    const a = rig(), b = rig();
    const large = a.wheel(68);
    for (let i = 0; i < 68; ++i) b.wheel(1);
    expect(large.altitudeKm).toBeCloseTo(b.nav.telemetry!.altitudeKm, 4);
    const back = a.wheel(-30);
    for (let i = 0; i < 30; ++i) b.wheel(-1);
    expect(back.altitudeKm).toBeCloseTo(b.nav.telemetry!.altitudeKm, 4);
  });

  it('drops blocked descent, holds rotating ground and rechecks loss of depth and support', () => {
    const { nav, wheel, state, tick, earth, toggle, event } = rig();
    const high = wheel(120);
    expect(high.clearanceKm).toBeCloseTo(400, 6);
    state.heights = data(0.46);
    earth.rotateY(0.419);
    earth.position.addScalar(0.015);
    const steady = tick();
    expect(steady.latitudeDeg).toBeCloseTo(high.latitudeDeg, 7);
    expect(steady.longitudeDeg).toBeCloseTo(high.longitudeDeg, 7);
    expect(steady.clearanceKm).toBeCloseTo(400, 6);
    expect(wheel(30).clearanceKm).toBeCloseTo(29.9, 6);
    toggle();
    expect(nav.mode).toBe('free');
    state.heights = data(0.46, 4);
    expect(wheel(10).clearanceKm).toBeCloseTo(0.1, 6);
    expect(event('keydown', { key: 'PageUp' })).toBe(true);
    const flying = tick();
    expect(flying.clearanceKm).toBeGreaterThan(0.1);
    event('blur');
    expect(tick().clearanceKm).toBeCloseTo(flying.clearanceKm, 6);
    state.depthSafe = false;
    expect(tick().clearanceKm).toBeCloseTo(400, 6);
    state.depthSafe = true;
    state.heights = NO_HEIGHTS;
    expect(wheel(20).clearanceKm).toBeCloseTo(400, 6);
    toggle();
    expect(nav.mode).toBe('ground');
  });

  it('restores body-fixed views after an orbital rebase without leaking a queued zoom', () => {
    const { nav, wheel, state, event, tick, camera, earth, controls } = rig(0.03352);
    state.heights = data(0.46);
    const last = wheel(90);
    const saved = nav.capturePose()!;
    event('keydown', { key: '+' });
    nav.cancelPending();
    expect(tick().altitudeKm).toBeCloseTo(last.altitudeKm, 6);
    expect(nav.capturePose()).toEqual(saved);
    expect(saved.mode).toBe('ground');
    event('keydown', { key: '+' });
    nav.release();
    expect(controls.enabled).toBe(true);
    camera.position.set(4, -10, 3);
    earth.rotation.y += 1.5;
    nav.restorePose(saved);
    expect(tick().altitudeKm).toBeCloseTo(last.altitudeKm, 6);
    expect(nav.capturePose()).toEqual(saved);
    state.available = false;
    tick();
    expect(nav.mode).toBe('orbit');
    expect(nav.telemetry).toBeUndefined();
    expect(controls.enabled).toBe(true);
  });

  it('uses an untracked visible pick for both eye and target, without changing selection or trapping a miss', () => {
    const base = 0.03352;
    const { state, event, pick, camera, earth, controls, nav, initial, wheel } = rig(base);
    state.following = false;
    expect(event('wheel', { clientX: 120, clientY: 100, deltaY: -100 })).toBe(false);
    const centre = earth.position;
    const hit = new Vector3(0.7, -0.9, 0.2).setLength(R);
    pick.mockReturnValue(earthWorldAu(hit, centre, initial));
    const eye = camera.position.clone().sub(centre).multiplyScalar(initial.kmPerAu);
    const forward = camera.getWorldDirection(new Vector3());
    wheel(24);
    const factor = 0.95 ** 24;
    const next = hit.clone().lerp(eye, factor);
    const after = earthScaleAtKm(next.length(), base);
    expect(camera.position.distanceTo(earthWorldAu(next, centre, after))).toBeLessThan(1e-11);
    expect(controls.target.distanceTo(earthWorldAu(hit.clone().multiplyScalar(1 - factor), centre, after))).toBeLessThan(1e-11);
    expect(camera.getWorldDirection(new Vector3()).distanceTo(forward)).toBeLessThan(1e-10);
    expect(nav.mode).toBe('orbit');
  });

  it('keeps a pinch across ground takeover and cancels its pending motion on pointercancel', () => {
    const { event, tick, wheel, nav, element } = rig();
    wheel(60);
    const point = (id: number, clientX: number) => ({ pointerType: 'touch', pointerId: id, clientX, clientY: 100, button: 0 });
    event('pointerdown', point(1, 80));
    event('pointerdown', point(2, 120));
    event('pointermove', point(2, 170));
    const landed = tick();
    expect(nav.mode).toBe('ground');
    event('pointermove', point(2, 120));
    event('pointercancel', point(2, 120));
    expect(tick().clearanceKm).toBeCloseTo(landed.clearanceKm, 5);
    expect(element.captured.size).toBe(0);
    nav.dispose();
    expect(event('keydown', { key: '+' })).toBe(false);
  });
});

it('matches Three sensitivity for line, page, trackpad and reverse pinch input', () => {
  expect(wheelSteps({ deltaMode: 1, deltaY: -5 } as WheelEvent, false)).toBe(0.8);
  expect(wheelSteps({ deltaMode: 2, deltaY: 2 } as WheelEvent, false)).toBe(-2);
  expect(wheelSteps({ deltaY: -10, ctrlKey: true } as WheelEvent, false)).toBe(1);
  expect(wheelSteps({ deltaY: -10, ctrlKey: true } as WheelEvent, true)).toBe(0.1);
  expect(pinchSteps(10, 30) + pinchSteps(30, 10)).toBeCloseTo(0, 12);
  expect(pinchSteps(0, 10)).toBe(0);
});

it('adopts the worst adjacent spacing and sweeps across a narrow unsafe interval', () => {
  expect(localSpacing({ ...data(0.46), spacing: (_lat, lon) => lon > 0 ? 0.46 : 0.92 }, 2, 0.01)).toBe(0.92);
  expect(localSpacing(NO_HEIGHTS, 20, 30)).toBe(Infinity);
  expect(flightFloor(0.46, false)).toBe(400);
  expect(flightFloor(0.46, true)).toBe(0.1);
  expect(flightFloor(0.92, true)).toBe(0.1);
  expect(flightFloor(3.68, true)).toBe(400);
  const fraction = sweepTerrain(new Vector3(-20, 0, 6400), new Vector3(20, 0, 6400), p => Math.abs(p.x) - 4);
  expect(fraction).toBeCloseTo(0.4, 7);
});
