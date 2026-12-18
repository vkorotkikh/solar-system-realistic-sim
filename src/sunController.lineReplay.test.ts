import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { Group, PerspectiveCamera, SphereGeometry, TextureLoader, type BufferGeometry, type Line, type LineBasicMaterial } from 'three';
import captured from '../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import { SOLAR_RADIUS_AU } from './frontend/features/solar/solarDisplayScale';
import { createSunController } from './sunController';

type Loop = Line<BufferGeometry, LineBasicMaterial>;

function snapshot(generation: number, z: number) {
  // Overfill all 144 slots. Separate generations by latitude, which is
  // unchanged by the controller's rotation into the Sun's body frame.
  const features = Array.from({ length: 180 }, (_, i) => {
    const angle = i * 2 * Math.PI / 180;
    const r = Math.sqrt(1 - z * z);
    const point = (offset: number, height: number) =>
      [r * Math.cos(angle + offset) * height, r * Math.sin(angle + offset) * height, z * height];
    return { id: `${generation}-${i}`, kind: 'loop', brightness: 1,
      arc: [point(0, 1), point(0.05, 1.4), point(0.1, 1)] };
  });
  return { ...captured, corona: { ...captured.corona, features } };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function replay() {
  let now = Date.now(), elapsed = 0, radius = SOLAR_RADIUS_AU;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  let response = snapshot(0, 0.5);
  vi.stubGlobal('fetch', async (url: string) => url.includes('/solar/physics?')
    ? new Response(JSON.stringify(response)) : new Response('{}', { status: 503 }));

  const simState = { paused: false, julianDate: captured.epoch_jd_tdb, timeScaleDaysPerSec: 1 / 86400 };
  const controller = createSunController({
    simState, camera: new PerspectiveCamera(), backendBaseUrl: () => 'http://backend.test',
    configureLoadedTexture() {}, observationTextureLoader: new TextureLoader(),
    getSunRadiusAu: () => radius, isMagneticFieldEnabled: () => false
  });
  const node = new Group(), spinGroup = new Group(), sunGeometry = new SphereGeometry(1, 8, 4);
  onTestFinished(() => {
    controller.disposeSolarDelivery();
    sunGeometry.dispose();
  });
  node.add(spinGroup);
  controller.initSunVisuals({ node, spinGroup, sunGeometry, sunBody: {} });
  const group = node.children.find(child => child.userData.bodyId === 'sun-coronal-loops')!;
  const visible = () => (group.children as Loop[]).filter(line =>
    group.visible && line.visible && line.material.visible && line.material.opacity > 0 && line.geometry.drawRange.count >= 2);
  const footpointZ = () => visible().map(line => line.geometry.getAttribute('position').getZ(0) / radius);
  function rescale(value: number) {
    radius = value;
    controller.onScaleChange();
  }
  function draw(frames: number) {
    for (let i = 0; i < frames; i++) {
      elapsed += 0.1;
      if (!simState.paused) simState.julianDate += 0.1 * simState.timeScaleDaysPerSec;
      controller.update(simState.julianDate, elapsed);
    }
  }
  async function refresh(generation: number, z: number) {
    response = snapshot(generation, z);
    controller.maybeRefreshPhysics(++now, true);
    await vi.waitFor(() => expect(controller.getSolarDeliveryStatus().physics.lastSuccessMs).toBe(now), { interval: 1 });
    controller.update(simState.julianDate, elapsed);
  }
  await refresh(0, 0.5);
  draw(16);
  expect(visible()).toHaveLength(144);
  return { simState, visible, footpointZ, draw, refresh, rescale };
}

it.each([1, 7])('preserves visible line geometry and opacity on redraw and retarget after %i frames', async frames => {
  const f = await replay();
  const shown = () => f.visible().map(line => ({
    vertices: line.geometry.getAttribute('position').array.slice(), opacity: line.material.opacity
  }));
  await f.refresh(1, -0.5);
  f.draw(frames);
  const before = shown();
  if (frames === 1) expect(before).toHaveLength(144);
  else {
    expect(f.footpointZ().some(z => z > 0)).toBe(true);
    expect(f.footpointZ().some(z => z < 0)).toBe(true);
  }
  const footpoints = f.footpointZ();
  f.rescale(0.246);
  expect(f.footpointZ()).toEqual(footpoints.map(z => expect.closeTo(z, 6)));
  f.rescale(SOLAR_RADIUS_AU);
  expect(shown()).toEqual(before);
  await f.refresh(2, 0);
  expect(shown()).toEqual(before);
});

it('finishes a 1.5 s transition despite identical target deliveries every 300 ms', async () => {
  const f = await replay();
  for (let i = 0; i < 5; i++) {
    await f.refresh(1, -0.5);
    f.draw(3);
  }
  f.draw(1);
  expect(f.footpointZ().filter(z => z < -0.4)).toHaveLength(144);
});

it('admits new paths during rapid disjoint updates and converges to the latest delivery', async () => {
  const f = await replay();
  for (let i = 1; i <= 10; i++) {
    await f.refresh(i, -0.5);
    f.draw(3);
  }
  expect(f.footpointZ().some(z => z < -0.4)).toBe(true);
  await f.refresh(11, 0);
  f.draw(31);
  expect(f.footpointZ().filter(z => Math.abs(z) < 0.01)).toHaveLength(144);
});

async function interrupted() {
  const f = await replay();
  for (let i = 1; i <= 2; i++) {
    await f.refresh(i, -0.5);
    f.draw(3);
  }
  await f.refresh(3, 0);
  return f;
}

it.each(['pause', 'reverse', 'reduced motion'])('shows the latest queued delivery on %s', async mode => {
  const f = await interrupted();
  if (mode === 'pause') f.simState.paused = true;
  if (mode === 'reverse') f.simState.timeScaleDaysPerSec *= -1;
  if (mode === 'reduced motion') vi.stubGlobal('matchMedia', () => ({ matches: true }));
  f.draw(1);
  expect(f.footpointZ().filter(z => Math.abs(z) < 0.01)).toHaveLength(144);
});

it('discards pending paths when a seek makes the entire snapshot stale', async () => {
  const f = await interrupted();
  f.simState.julianDate += 31;
  f.draw(16);
  expect(f.visible()).toHaveLength(0);
  f.draw(16);
  expect(f.visible()).toHaveLength(0);
});
