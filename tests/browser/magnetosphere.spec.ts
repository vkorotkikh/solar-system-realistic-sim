import { expect, test, type Page } from '@playwright/test';
import type { Camera, Scene, WebGLRenderer } from 'three';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 180_000 });
test.use({ reducedMotion: 'no-preference' });
test.skip(({ browserName }) => browserName !== 'chromium', 'WebGL2 rendered pixels');
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

interface RenderWindow extends Window {
  solarFrame: { scene: Scene; camera: Camera; renderer: WebGLRenderer };
}

// Observe the actual app render, excluding offscreen picks and texture uploads.
// Reading the sidebar alone wouldn't detect a second scene or a clipped Moon.
async function observeRenderer(page: Page) {
  await page.addInitScript(() => {
    const hook = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: hook });
    hook.addEventListener('observe', event => {
      const renderer = (event as CustomEvent<WebGLRenderer & { isWebGLRenderer: boolean }>).detail;
      if (!renderer.isWebGLRenderer || renderer.domElement.id !== 'space-canvas') return;
      const render = renderer.render;
      renderer.render = function (scene, camera) {
        render.call(this, scene, camera);
        if (!this.getRenderTarget()) Object.assign(window, { solarFrame: { scene, camera, renderer } });
      };
    });
  });
}

async function frame(page: Page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const { scene, camera, renderer } = (window as unknown as RenderWindow).solarFrame;
    const { opaque, transparent } = renderer.renderLists.get(scene, 0);
    const drawn = new Set([...opaque, ...transparent].filter(({ object }) => object.type === 'Mesh')
      .map(({ object }) => object.userData.bodyId));
    const world = (name: string) => {
      const body = scene.getObjectByName(name)!;
      return body.position.clone().setFromMatrixPosition(body.matrixWorld);
    };
    // The Moon's shader projects its own patches, so its draw list entry
    // alone cannot tell us whether its centre is in front of the camera.
    const visible = (name: string, id: string) =>
      drawn.has(id) && world(name).project(camera).toArray().every(v => Math.abs(v) < 1);
    const earth = world('Earth'), moon = world('Moon');
    const paths = transparent.find(({ object }) => object.name === 'Proton paths')?.geometry;
    const beads = transparent.find(({ object }) => object.name === 'Proton markers')?.geometry;
    const wind = transparent.find(({ object }) => object.name === 'Bulk solar wind tracers')?.geometry;
    const belts = transparent.find(({ geometry }) => geometry?.hasAttribute('shell'))?.geometry;
    const count = paths?.drawRange.count ?? 0;
    const vertices = paths?.getAttribute('position');
    return {
      scene: scene.uuid,
      earth: visible('Earth', 'earth'), moon: visible('Moon', 'moon-earth-moon'),
      sun: visible('Sun', 'sun'), mars: visible('Mars', 'mars'),
      separation: earth.clone().project(camera).distanceTo(moon.clone().project(camera)),
      centreKm: earth.distanceTo(moon) * 149_597_870.7,
      rangeAu: camera.position.distanceTo(earth),
      overlay: Boolean(scene.getObjectByName('Earth magnetosphere')),
      motion: [beads?.getAttribute('position').getX(0), wind?.getAttribute('head').getX(0),
        belts?.getAttribute('position').getX(0)],
      vertices: count, launchRe: vertices?.getX(0),
      // Compare a point from each rendered profile at one paused epoch.
      profile: vertices && [count, vertices.getY(Math.floor(count / 2)), vertices.getZ(Math.floor(count / 2))],
    };
  });
}

// The renderer can split a straight trajectory at multiple vertices for
// clipping. Measure the greatest distance from each ray's end-to-end chord.
async function protonBends(page: Page) {
  return page.evaluate(() => {
    const { scene, camera, renderer } = (window as unknown as RenderWindow).solarFrame;
    const paths = renderer.renderLists.get(scene, 0).transparent.find(({ object }) => object.name === 'Proton paths')!.geometry!;
    const index = paths.getAttribute('rayIndex'), vertices = paths.getAttribute('position');
    const origin = camera.position.clone(), chord = origin.clone(), offset = origin.clone();
    const bends: number[] = [];
    for (let start = 0; start < paths.drawRange.count;) {
      let end = start;
      while (end + 1 < paths.drawRange.count && index.getX(end + 1) === index.getX(start)) end++;
      origin.fromBufferAttribute(vertices, start);
      chord.fromBufferAttribute(vertices, end).sub(origin).normalize();
      let maximum = 0;
      for (let i = start + 1; i < end; i++) {
        maximum = Math.max(maximum, offset.fromBufferAttribute(vertices, i).sub(origin).cross(chord).length());
      }
      bends.push(maximum);
      start = end + 1;
    }
    return bends;
  });
}

// Read the canvas in the same animation frame as the real app's render. Count
// cyan field pixels outside the central globe, independently of the DOM toggles.
async function fieldPixels(page: Page) {
  return page.locator('#space-canvas').evaluate((canvas: HTMLCanvasElement) =>
    new Promise<number>(resolve => requestAnimationFrame(() => {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0);
      const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const x = (i / 4) % copy.width;
        if (Math.abs(x - copy.width / 2) < copy.width / 10) continue;
        if (data[i + 1] > 70 && data[i + 2] > 65 && data[i] < 0.55 * data[i + 1]) count++;
      }
      resolve(count);
    })));
}

test('Earth magnetosphere compares proton energies and zooms through lunar and solar scales in one scene', async ({ page, baseURL }) => {
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => {
    if (/Shader Error|THREE.WebGLProgram|GL_INVALID_OPERATION|\[frame:|\[visualization\]/.test(message.text())) problems.push(message.text());
  });
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route =>
    route.fulfill({ status: 503, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await observeRenderer(page);
  await page.setViewportSize({ width: 1200, height: 680 });
  await page.goto('/?view=magnetosphere&renderScale=0.5');
  const field = page.locator('#mag-field'), lunar = page.locator('#mag-lunar');
  const overview = page.locator('#mag-overview');
  const toggle = page.getByRole('button', { name: 'Earth magnetosphere' });
  const energy = (value: string) => page.locator(`input[name=mag-energy][value="${value}"]`);
  await expect(page.locator('#status-zoom')).toContainText('km', { timeout: 60_000 });
  await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#time-scale')).toHaveAttribute('aria-valuetext', 'Real time');
  await expect(page.locator('#mag-source')).toContainText('unavailable');
  await expect(page.locator('#mag-nose')).toHaveText('10.90 Rₑ');
  await expect(page.locator('#toggle-realistic-scale')).toBeChecked();
  await expect(page.locator('#toggle-realistic-scale')).toBeDisabled();
  await expect(page.locator('#toggle-moons')).toBeChecked();
  await expect(page.locator('#toggle-labels')).toBeChecked();
  await expect(page.locator('#toggle-orbits')).toBeChecked();
  await expect(energy('mixed')).toBeChecked();
  const smallTargets = await page.locator('#mag-panel :is(button,input), #mag-hud button').evaluateAll(elements =>
    elements.filter(el => {
      const { width, height } = el.getBoundingClientRect();
      return width < 44 || height < 44;
    }).map(el => el.id || el.outerHTML));
  expect(smallTargets).toEqual([]);

  await page.getByRole('radio', { name: 'Quiet' }).check();
  await expect(page.locator('#mag-nose')).toHaveText('11.43 Rₑ');
  await expect(page.locator('#mag-kinetic')).toHaveText('0.64 keV');
  await expect(page.locator('#mag-hits')).toHaveText(/^\d+ \/ 11$/);
  const running = (await frame(page)).motion;
  expect(running.every(Number.isFinite)).toBe(true);
  await expect.poll(async () => (await frame(page)).motion.every((x, i) =>
    Number.isFinite(x) && x !== running[i])).toBe(true);
  await page.getByRole('button', { name: 'Pause simulation' }).click();
  await expect.poll(() => fieldPixels(page)).toBeGreaterThan(100);
  const initial = await frame(page);
  expect(initial).toMatchObject({ earth: true, overlay: true });
  expect(initial.launchRe).toBeGreaterThan(80);
  expect(Math.max(...await protonBends(page))).toBeGreaterThan(0.1);
  const profiles = [initial.profile];
  for (const value of ['10', '100', '1000']) {
    await energy(value).check();
    const { profile, vertices } = await frame(page);
    expect(vertices).toBeGreaterThan(0);
    expect(profiles).not.toContainEqual(profile);
    profiles.push(profile);
  }
  await energy('mixed').check();
  expect(await frame(page)).toMatchObject({ profile: initial.profile, motion: initial.motion });

  await field.click();
  await expect(page.locator('#mag-lines')).toBeDisabled();
  await expect(page.locator('#mag-belts')).toBeDisabled();
  await expect(page.locator('#mag-nose')).toHaveText('No field');
  await expect(page.locator('#mag-inside')).toHaveText('—');
  await expect(page.locator('#mag-crossings')).toHaveText('—');
  await expect(page.locator('#mag-hits')).toHaveText('5 / 11');
  await expect.poll(() => fieldPixels(page)).toBeLessThan(20);
  const straight = await protonBends(page);
  expect(straight).toHaveLength(11);
  expect(Math.max(...straight)).toBeLessThan(0.0001);
  await field.click();
  await page.getByRole('radio', { name: 'Storm' }).check();
  await expect(page.locator('#mag-nose')).toHaveText('5.97 Rₑ');
  await expect(page.locator('#mag-kinetic')).toHaveText('2.56 keV');
  await page.getByRole('radio', { name: '1 GeV' }).check();
  await page.getByRole('button', { name: 'Belt view' }).click();
  await expect(page.locator('#mag-belts')).toBeChecked();

  // Keep the normal display controls available and bring a hidden Moon back
  // with the same Earth–Moon shortcut used from the overview.
  await page.locator('summary[aria-controls="display-controls"]').click();
  await page.locator('label:has(#toggle-moons)').click();
  await expect(page.locator('#toggle-moons')).not.toBeChecked();
  await expect(page.locator('#mag-distance')).toHaveText('—');
  await lunar.click();
  await expect(page.locator('#toggle-moons')).toBeChecked();
  await expect.poll(() => frame(page)).toMatchObject({ scene: initial.scene, earth: true, moon: true, overlay: true });
  const pair = await frame(page);
  expect(pair.separation).toBeGreaterThan(0.2);
  expect(pair.centreKm).toBeGreaterThan(350_000);
  expect(pair.centreKm).toBeLessThan(410_000);
  const gap = Math.round(pair.centreKm - 6371.2 - 1737.4).toLocaleString('en-US') + ' km';
  await expect(page.locator('#mag-distance')).toContainText(gap);
  await expect(page.locator('#mag-route')).toContainText(gap);
  await expect(page.locator('#mag-marker')).toBeInViewport();
  await expect(page.locator('#mag-inside')).toContainText('%');
  await expect(page.locator('#mag-crossings')).toContainText('km');

  await page.locator('#earth-tab').click();
  await expect(overview).toBeHidden();
  await expect.poll(async () => (await frame(page)).vertices).toBe(0);
  await page.locator('#solar-tab').click();
  await expect(overview).toBeVisible();
  await expect.poll(() => frame(page)).toMatchObject({ scene: initial.scene, earth: true, moon: true });
  await page.locator('#space-canvas').hover();
  await page.mouse.wheel(0, 16_000);
  await expect.poll(() => frame(page)).toMatchObject({ scene: initial.scene, sun: true, mars: true, overlay: true, vertices: 0 });
  await expect(overview).toBeVisible();
  const solarRange = (await frame(page)).rangeAu;
  expect(solarRange).toBeGreaterThan(1);

  await page.locator('#mag-lines').uncheck();
  await page.locator('#mag-exit').click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(overview).toBeHidden();
  await expect(page.locator('#mag-panel')).toBeHidden();
  await expect.poll(() => frame(page)).toMatchObject({ scene: initial.scene, overlay: false, vertices: 0 });
  expect((await frame(page)).rangeAu).toBeCloseTo(solarRange, 5);
  await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked();
  await expect(page.locator('#toggle-realistic-scale')).toBeEnabled();
  await expect(page.locator('#toggle-orbits')).toBeChecked();
  await expect(page.locator('#toggle-labels')).toBeChecked();
  await expect(page.locator('#time-scale')).toHaveAttribute('aria-valuetext', '+4.0 d/s');
  await expect(page).toHaveURL(/\/\?renderScale=0\.5$/);

  await page.setViewportSize({ width: 360, height: 860 });
  await page.locator('#panel-toggle').click();
  await toggle.click();
  await expect(page.locator('#control-panel')).toHaveAttribute('aria-hidden', 'true');
  await expect(field).toBeInViewport();
  await expect(lunar).toBeInViewport();
  await lunar.click();
  await expect.poll(() => frame(page)).toMatchObject({ scene: initial.scene, earth: true, moon: true, overlay: true });
  await expect(page.locator('#mag-marker')).toBeInViewport();
  await field.click();
  await expect(page.locator('#mag-hits')).toHaveText('5 / 11');
  await page.locator('#panel-toggle').click();
  await expect(page.locator('#mag-lines')).not.toBeChecked();
  await expect(page.getByRole('radio', { name: 'Storm' })).toBeChecked();
  await expect(energy('1000')).toBeChecked();
  expect(await page.locator('#control-panel').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await toggle.click();
  await expect(overview).toBeHidden();
  expect(problems).toEqual([]);
});
