import { expect, test, type Frame, type Page } from '@playwright/test';
import { Quaternion, Vector3, type DirectionalLight, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import mini from './fixtures/shipyard-mini.json' with { type: 'json' };
import { serveThree, shipyardPage } from './shipyardPage';
import { retireWebGlPage } from './webgl-cleanup';

type Pose = { position: number[]; quaternion: number[]; at: number };
declare const window: Window & {
  shipViewer: {
    renderer: WebGLRenderer;
    camera: PerspectiveCamera;
    scene: Scene;
    parts: { key: string; visible: boolean }[];
    state: { cut: string; at: number; picked: number };
  };
  poses: Pose[];
  messages: { type: string; reason?: string }[];
};

const shipUrl = 'https://shipyard.test/shipyard/mini';
const sky = [10, 100, 200];
const flight = {
  type: 'shipyard:flight', on: true, sun: [0, -1, 0], throttle: 0, fovDeg: 58, look: [-1, 0, 0],
};

test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL runs in Chromium');
test.setTimeout(90_000);
test.use({ viewport: { width: 1024, height: 640 } });
test.beforeEach(async ({ page }) => { await serveThree(page); });
test.afterEach(async ({ page }) => {
  await page.frame({ name: 'ship' })?.evaluate(() => window.shipViewer?.renderer.forceContextLoss());
  await retireWebGlPage(page);
});

// The standalone case omits the iframe attribute so only the real response header seals it.
async function mount(page: Page, { data = mini, embed = true }: { data?: object; embed?: boolean } = {}) {
  await page.route(shipUrl, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    headers: { 'Content-Security-Policy': 'sandbox allow-scripts' },
    body: shipyardPage(data, { embed }),
  }));
  await page.setContent(`<style>
    :root { color-scheme: dark; background: rgb(${sky.join(',')}); }
    iframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; }
  </style><iframe name="ship" ${embed ? 'sandbox="allow-scripts"' : ''}></iframe>`);
  await page.evaluate(url => {
    const frame = document.querySelector('iframe')!;
    window.poses = [];
    window.messages = [];
    window.addEventListener('message', event => {
      if (event.source !== frame.contentWindow || !event.data?.type?.startsWith('shipyard:')) return;
      if (event.data.type === 'shipyard:camera') window.poses.push(event.data);
      else window.messages.push(event.data);
    });
    frame.src = url;
  }, shipUrl);
  const frame = page.frame({ name: 'ship' })!;
  await frame.waitForURL(shipUrl, { waitUntil: 'commit' });
  return frame;
}

async function send(page: Page, message: object) {
  await page.evaluate(data => document.querySelector('iframe')!.contentWindow!.postMessage(data, '*'), message);
}

const messages = (page: Page) => page.evaluate(() => window.messages);
const poseCount = (page: Page) => page.evaluate(() => window.poses.length);
const lastPose = (page: Page) => page.evaluate(() => window.poses.at(-1)!);
const framesDrawn = (frame: Frame) => frame.evaluate(() => window.shipViewer.renderer.info.render.frame);
const visible = (page: Page, visible: boolean) => send(page, { type: 'shipyard:visible', visible });

async function embedded(page: Page, data: object = mini) {
  const frame = await mount(page, { data });
  await expect.poll(() => messages(page)).toEqual([{ type: 'shipyard:ready' }]);
  return frame;
}

async function fly(page: Page, frame: Frame) {
  await visible(page, true);
  await send(page, flight);
  await expect.poll(() => poseCount(page)).toBeGreaterThan(0);
  await paint(frame);
}

async function paint(frame: Frame) {
  await frame.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

// Decode Chromium's composite, including the host behind the sandboxed WebGL canvas.
async function pixels(page: Page) {
  return page.evaluateHandle(async png => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
  }, (await page.screenshot()).toString('base64'));
}

async function samples(page: Page) {
  const image = await pixels(page);
  return image.evaluate(({ data, width, height }) => {
    const rgb = (x: number, y: number) => {
      const i = 4 * (y * width + x);
      return [...data.slice(i, i + 3)];
    };
    return { corner: rgb(0, 0), centre: rgb(width / 2, height / 2), top: rgb(width / 2, 0) };
  });
}

// Value: protects=standalone cutaway; fails_when=the sandbox breaks startup or embed behaviour leaks in; why_new=loads the actual module graph; seam=none; no_claim=backend headers.
test('the standalone ship stays sealed, keeps its panels and ignores the host', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const frame = await mount(page, { embed: false });
  await expect(frame.locator('#parts .part button')).toHaveText(['Hull', 'Nozzle skirt']);
  expect(await frame.evaluate(() => self.origin)).toBe('null');
  await expect(frame.locator('body')).not.toHaveAttribute('data-embed');
  await expect(frame.locator('#left')).toHaveCSS('background-color', 'rgba(18, 22, 29, 0.92)');
  await expect(frame.locator('head meta[name="shipyard-protocol"]')).toHaveAttribute('content', '1');
  await send(page, flight);
  await frame.locator('#bare').press('Escape');
  await paint(frame);
  await expect(frame.locator('body')).not.toHaveAttribute('data-flight');
  expect(await frame.evaluate(() => window.shipViewer.camera.fov)).toBe(40);
  expect(await messages(page)).toEqual([]);
  expect(await poseCount(page)).toBe(0);
  expect(errors).toEqual([]);
});

// Value: protects=idle GPU and panel entrance; fails_when=an invisible viewer keeps drawing; why_new=counts Three renders across visibility changes; seam=none; no_claim=GPU cost.
test('the embed draws once before ready and only loops while visible', async ({ page }) => {
  // No surface reflections, so the frame count excludes PMREM's offscreen passes.
  const { surfaces, ...plain } = mini;
  const frame = await embedded(page, plain);
  const body = frame.locator('body'), left = frame.locator('#left');
  await expect(body).toHaveAttribute('data-embed');
  await expect(body).not.toHaveClass(/viewer-visible/);
  await expect(left).toHaveCSS('background-color', 'rgb(9, 14, 18)');
  await expect(frame.locator('#exposure')).toBeHidden();
  await paint(frame);
  expect(await framesDrawn(frame)).toBe(1);
  for (let i = 0; i < 2; i++) {
    const count = await framesDrawn(frame);
    await visible(page, true);
    await expect(body).toHaveClass(/viewer-visible/);
    await expect(left).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
    await expect.poll(() => framesDrawn(frame)).toBeGreaterThan(count);
    await visible(page, false);
    await expect(body).not.toHaveClass(/viewer-visible/);
    const stopped = await framesDrawn(frame);
    await paint(frame);
    expect(await framesDrawn(frame)).toBe(stopped);
  }
  expect(await poseCount(page)).toBe(0);
});

// Value: protects=small screens; fails_when=the panels cover the ship on open; why_new=exercises the 900px breakpoint; seam=none; no_claim=app drawer.
test('a narrow embed starts with the panels hidden and can reopen them', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  const frame = await embedded(page);
  await visible(page, true);
  await expect(frame.locator('aside:visible')).toHaveCount(0);
  await frame.getByRole('button', { name: 'Panels' }).click();
  await expect(frame.locator('aside:visible')).toHaveCount(2);
});

// Value: protects=skinned ship exposure; fails_when=the slider or readout is disconnected; why_new=ordinary page tests never adjust tone mapping; seam=none; no_claim=colour accuracy.
test('Exposure changes the standalone renderer and the visible value', async ({ page }) => {
  const frame = await mount(page, { embed: false });
  const exposure = frame.getByRole('slider', { name: 'Exposure' });
  await expect(exposure).toBeVisible();
  await expect(exposure).toHaveValue('0.95');
  await exposure.press('ArrowLeft'); // One step subtracts 0.05.
  await exposure.press('ArrowLeft');
  await expect(frame.locator('#exposure-value')).toBeVisible();
  await expect(frame.locator('#exposure-value')).toHaveText('0.85');
  expect(await frame.evaluate(() => window.shipViewer.renderer.toneMappingExposure)).toBe(0.85);
});

for (const failure of ['aborted', 'stalled'] as const) {
  // Value: protects=offline failure; fails_when=an import fails silently or misses the deadline; why_new=the module cannot run its own error handler; seam=none; no_claim=network reliability.
  test(`three.js ${failure} shows the dependency error and tells the parent`, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    await page.route('https://cdn.jsdelivr.net/**', route => {
      if (failure === 'aborted') return route.abort();
      // Deliberately leave the requests outstanding until teardown.
    });
    const frame = await mount(page);
    await frame.locator('script[type=module]').waitFor({ state: 'attached' });
    const failureBox = frame.locator('#viewer-failed');
    if (failure === 'stalled') {
      await page.clock.fastForward(14_999);
      await expect(failureBox).toBeHidden();
      expect(await messages(page)).toEqual([]);
      await page.clock.fastForward(1);
    }
    await expect(failureBox).toBeVisible();
    await expect(failureBox).toHaveText('The 3D viewer could not load three.js from cdn.jsdelivr.net');
    await expect.poll(() => messages(page)).toEqual([
      { type: 'shipyard:failed', reason: 'three.js did not load from cdn.jsdelivr.net' },
    ]);
  });
}

for (const event of ['error', 'unhandledrejection']) {
  // Value: protects=early failures; fails_when=startup faults are swallowed or resize warnings abort startup; why_new=fails before ready; seam=none; no_claim=error recovery.
  test(`startup ${event} reaches the parent while ResizeObserver warnings are ignored`, async ({ page }) => {
    await page.route('https://cdn.jsdelivr.net/**', () => {});
    const frame = await mount(page);
    await frame.locator('script[type=module]').waitFor({ state: 'attached' });
    await frame.evaluate(type => {
      dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop limit exceeded' }));
      if (type === 'error') dispatchEvent(new ErrorEvent(type, { message: 'startup failed' }));
      else dispatchEvent(new PromiseRejectionEvent(type, { promise: Promise.resolve(), reason: new Error('startup failed') }));
    }, event);
    await expect.poll(() => messages(page)).toEqual([{ type: 'shipyard:failed', reason: 'startup failed' }]);
  });
}

// Value: protects=escape and device loss; fails_when=the host misses close or loses its renderer silently; why_new=exercises a real WebGL context; seam=none; no_claim=context restoration.
test('Escape and loss of the ship WebGL context reach the parent', async ({ page }) => {
  const frame = await embedded(page);
  await visible(page, true);
  await frame.locator('#bare').press('Escape');
  await expect.poll(() => messages(page)).toContainEqual({ type: 'shipyard:close' });
  await frame.evaluate(() => window.shipViewer.renderer.forceContextLoss());
  await expect.poll(() => messages(page)).toContainEqual({ type: 'shipyard:failed', reason: 'WebGL context lost' });
});

// Value: protects=motion preference; fails_when=panel timing is missing; why_new=the rest of the suite reduces motion; seam=none; no_claim=animation frame rate.
test('motion-enabled panels slide in over 240 ms', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const frame = await embedded(page);
  await visible(page, true);
  const duration = await frame.locator('#left').evaluate(panel => {
    const style = getComputedStyle(panel);
    const index = style.transitionProperty.split(', ').indexOf('transform');
    return style.transitionDuration.split(', ')[index];
  });
  expect(duration).toBe('0.24s');
});

// Value: protects=sky visibility; fails_when=any layer is opaque or the ship vanishes; why_new=only the browser composites both documents; seam=none; no_claim=real planets.
test('flight shows the blue sky behind the ship in a dark host', async ({ page }) => {
  const frame = await embedded(page);
  await fly(page, frame);
  const { corner, centre } = await samples(page);
  // Looking along +X through the hull centre leaves the corner entirely outside the ship.
  expect(corner).toEqual(sky);
  expect(centre).not.toEqual(sky);
});

const radius = 1.9 * mini.length;
const centre = new Vector3(0, 0, mini.length / 2);
const offset = (pose: Pose) => new Vector3().fromArray(pose.position).sub(centre);

// Value: protects=camera alignment; fails_when=world coordinates leak or input loses scale; why_new=checks the pose as the host receives it; seam=none; no_claim=sky latency.
test('poses use ship metres, ship axes and a shared clock even after a drag', async ({ page }) => {
  const frame = await embedded(page);
  const now = () => page.evaluate(() => performance.timeOrigin + performance.now());
  const before = await now();
  await fly(page, frame);
  const pose = await lastPose(page);
  expect(pose.at).toBeGreaterThanOrEqual(before);
  expect(pose.at).toBeLessThanOrEqual(await now());
  // The camera starts on the -X side, so its local forward (-Z) must point along ship +X.
  expect(offset(pose).distanceTo(new Vector3(-radius, 0, 0))).toBeLessThan(1e-6);
  const rotation = new Quaternion().fromArray(pose.quaternion);
  expect(rotation.length()).toBeCloseTo(1, 6);
  const forward = new Vector3(0, 0, -1).applyQuaternion(rotation);
  expect(forward.distanceTo(new Vector3(1, 0, 0))).toBeLessThan(1e-6);
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(700, 430, { steps: 4 });
  await page.mouse.up();
  await paint(frame);
  const moved = await lastPose(page);
  expect(moved.at).toBeGreaterThan(pose.at);
  expect(offset(moved).distanceTo(offset(pose))).toBeGreaterThan(0.1);
  expect(offset(moved).length()).toBeCloseTo(radius, 6);
  await visible(page, false);
  await expect(frame.locator('body')).not.toHaveClass(/viewer-visible/);
  await paint(frame);
  const hidden = await poseCount(page);
  await paint(frame);
  expect(await poseCount(page)).toBe(hidden);
});

for (const nozzle of [true, false]) {
  // Value: protects=visible engine state; fails_when=throttle does nothing or non-nozzle parts burn; why_new=compares composited exhaust pixels; seam=none; no_claim=plume physics.
  test(`full throttle ${nozzle ? 'lights the nozzle' : 'leaves a ship without nozzles unchanged'}`, async ({ page }) => {
    const parts = mini.parts.map(p => !nozzle && p.key === 'nozzle-skirt' ? { ...p, key: 'plain' } : p);
    const frame = await embedded(page, { ...mini, parts });
    await fly(page, frame);
    const off = await pixels(page);
    await send(page, { ...flight, throttle: 1 });
    await paint(frame);
    const on = await pixels(page);
    const changed = await on.evaluate(({ data, width, height }, before) => {
      // The exit is 0.5 L / (2 * 1.9 L * tan(29°)) = 0.237 viewport heights left of centre.
      let count = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width / 2 - height / 4; x++) {
        const i = 4 * (y * width + x);
        if (data[i] !== before.data[i] || data[i + 1] !== before.data[i + 1] || data[i + 2] !== before.data[i + 2]) count++;
      }
      return count;
    }, off);
    if (nozzle) expect(changed).toBeGreaterThanOrEqual(100);
    else expect(changed).toBe(0);
  });
}

async function illumination(frame: Frame) {
  return frame.evaluate(() => {
    const { scene, camera } = window.shipViewer;
    const sun = scene.getObjectByProperty('isDirectionalLight', true) as DirectionalLight;
    return { direction: sun.position.toArray(), intensity: sun.intensity, fov: camera.fov };
  });
}

// Value: protects=solar direction and perspective; fails_when=light stops updating or uses the wrong axes; why_new=checks both shaded pixels and the root rotation; seam=none; no_claim=photometry.
test('opposite sunlight changes the bright flank and follows ship ±Z through the root', async ({ page }) => {
  const frame = await embedded(page);
  await fly(page, frame);
  expect(await illumination(frame)).toMatchObject({ fov: 58, intensity: 4 });
  async function upperMinusLower() {
    const image = await pixels(page);
    return image.evaluate(({ width, height, data }) => {
      // Mirrored strips inside the diamond hull at its midsection, away from the centre seam.
      let delta = 0;
      for (let y = 10; y < height / 20; y++) for (let x = width / 2 - 60; x < width / 2 + 60; x++) {
        const top = 4 * ((height / 2 - y - 1) * width + x);
        const bottom = 4 * ((height / 2 + y) * width + x);
        for (let c = 0; c < 3; c++) delta += data[top + c] - data[bottom + c];
      }
      return delta;
    });
  }
  expect(await upperMinusLower()).toBeLessThan(0); // -Y illuminates the underside.
  await send(page, { ...flight, sun: [0, 1, 0] });
  await paint(frame);
  expect(await upperMinusLower()).toBeGreaterThan(0);
  for (const sign of [1, -1]) {
    // Rotating a ship-local Z vector by +90° around Y yields world X of the same sign.
    await send(page, { ...flight, sun: [0, 0, sign] });
    await paint(frame);
    const light = new Vector3().fromArray((await illumination(frame)).direction).normalize();
    expect(light.distanceTo(new Vector3(sign, 0, 0))).toBeLessThan(1e-6);
  }
});

// Value: protects=keyboard flight; fails_when=arrows pan or a later update undoes the turn; why_new=uses physical key events on the canvas; seam=none; no_claim=app shortcuts.
test('ArrowLeft turns five degrees, updates retain the view and zoom changes distance', async ({ page }) => {
  const frame = await embedded(page);
  await fly(page, frame);
  const canvas = frame.locator('#c');
  await expect(canvas).toHaveAttribute('tabindex', '0');
  const initial = offset(await lastPose(page));
  await canvas.press('ArrowLeft');
  await paint(frame);
  await expect(canvas).toBeFocused();
  const turned = offset(await lastPose(page));
  expect(turned.angleTo(initial)).toBeCloseTo(5 * Math.PI / 180, 6);
  expect(turned.length()).toBeCloseTo(radius, 6);
  const { look, ...update } = flight;
  await send(page, { ...update, fovDeg: 65 });
  await paint(frame);
  expect((await illumination(frame)).fov).toBe(65);
  expect(offset(await lastPose(page)).distanceTo(turned)).toBeLessThan(1e-6);
  await canvas.press('+');
  await paint(frame);
  expect(offset(await lastPose(page)).length()).toBeCloseTo(radius * 0.9, 6);
  await canvas.press('-');
  await paint(frame);
  expect(offset(await lastPose(page)).length()).toBeCloseTo(radius * 0.9 * 1.1, 6);
});

// Value: protects=cutaway continuity; fails_when=exit leaks a camera, cut, background or pose stream; why_new=observes a full round trip; seam=none; no_claim=tab state.
test('flight reveals the whole hull, then restores hidden parts and a lengthwise cut and stops posting poses', async ({ page }) => {
  // A preset can replace OrbitControls and move the target away from the ship centre.
  const engine = { ...mini.views[0], key: 'engine', label: 'Engine detail', eye: [-9, 3, -4], target: [0, 0, 1] };
  const frame = await embedded(page, { ...mini, views: [...mini.views, engine] });
  await visible(page, true);
  await frame.getByRole('button', { name: engine.label }).click();
  await frame.getByRole('button', { name: 'Lengthwise' }).click();
  const structure = frame.getByRole('checkbox', { name: 'Structure' });
  const hullVisible = () => frame.evaluate(() => window.shipViewer.parts.find(p => p.key === 'hull')!.visible);
  // Change the layer before the next frame can draw the queued slider position.
  await structure.evaluate((checkbox: HTMLInputElement) => {
    const slider = document.querySelector<HTMLInputElement>('#cut-at')!;
    slider.value = '625';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    checkbox.click();
  });
  await expect(structure).not.toBeChecked();
  await expect(frame.locator('#cut-at')).toHaveValue('625');
  expect(await hullVisible()).toBe(false);
  const camera = () => frame.evaluate(() => {
    const { camera } = window.shipViewer;
    return [...camera.position.toArray(), ...camera.quaternion.toArray()];
  });
  const before = await camera(), light = await illumination(frame);
  await fly(page, frame);
  await page.setViewportSize({ width: 1100, height: 640 });
  await expect.poll(() => frame.evaluate(() => window.shipViewer.camera.aspect)).toBeCloseTo(1100 / 640);
  expect((await illumination(frame)).fov).toBe(flight.fovDeg);
  const forward = new Vector3(0, 0, -1).applyQuaternion(new Quaternion().fromArray((await lastPose(page)).quaternion));
  expect(forward.distanceTo(new Vector3(1, 0, 0))).toBeLessThan(1e-6);
  await expect(frame.locator('aside:visible, #bare:visible')).toHaveCount(0);
  expect(await hullVisible()).toBe(true);
  expect((await samples(page)).centre).not.toEqual(sky);
  await frame.locator('#c').click();
  expect(await frame.evaluate(() => window.shipViewer.state)).toMatchObject({ cut: 'none', picked: -1 });
  await send(page, { type: 'shipyard:flight', on: false });
  await expect(frame.locator('aside:visible, #bare:visible')).toHaveCount(3);
  await paint(frame);
  const count = await poseCount(page);
  await expect(structure).not.toBeChecked();
  expect(await hullVisible()).toBe(false);
  // The slider spans ±(radius + 1) m. 625/1000 of [-3, 3] is 0.75 m.
  expect(await frame.evaluate(() => window.shipViewer.state)).toMatchObject({ cut: 'lengthwise', at: 0.75 });
  expect(await illumination(frame)).toEqual(light);
  const restored = await camera();
  before.forEach((component, i) => expect(restored[i]).toBeCloseTo(component, 6));
  expect((await samples(page)).top).toEqual([11, 14, 19]); // Opaque #0b0e13 between the panels.
  await page.waitForTimeout(500);
  expect(await poseCount(page)).toBe(count);
});

// Value: protects=trusted flight updates; fails_when=a malformed or non-parent message changes state; why_new=real sandbox sources and structured-cloned NaN; seam=none; no_claim=host-side validation.
test('invalid updates and messages from the ship itself leave the light, pose and FOV alone', async ({ page }) => {
  const frame = await embedded(page);
  await frame.evaluate(message => window.postMessage(message, '*'), flight);
  await send(page, { ...flight, sun: [0, null, 0] });
  await paint(frame);
  await expect(frame.locator('body')).not.toHaveAttribute('data-flight');
  await fly(page, frame);
  const light = await illumination(frame), eye = offset(await lastPose(page));
  const change = { ...flight, sun: [0, 0, 1], look: [1, 0, 0], fovDeg: 70 };
  for (const invalid of [
    { sun: [0, null, 0] }, { sun: [Infinity, 0, 1] }, { look: [1, 0] }, { look: [1, NaN, 0] },
    { fovDeg: NaN }, { fovDeg: 9 }, { fovDeg: 121 }, { throttle: -0.01 }, { throttle: 1.01 },
  ]) {
    await send(page, { ...change, ...invalid });
  }
  await frame.evaluate(message => window.postMessage(message, '*'), change);
  await send(page, { type: 'shipyard:flight', on: false, throttle: '0' });
  await paint(frame);
  await expect(frame.locator('body')).toHaveAttribute('data-flight');
  expect(await illumination(frame)).toEqual(light);
  expect(offset(await lastPose(page)).distanceTo(eye)).toBeLessThan(1e-6);
});
