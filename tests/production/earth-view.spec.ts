import { expect, test, type Locator } from '@playwright/test';
import { retireWebGlPage } from '../browser/webgl-cleanup';

test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin || /^\/(solar|health|trajectory|mission)\b/.test(url.pathname),
    route => route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' } }));
});
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

// The readout can remain functional even with a blank globe. Sample the
// actual frame before Chromium discards the default framebuffer.
async function centreColours(canvas: Locator) {
  return canvas.evaluate((node: HTMLCanvasElement) => new Promise<number>(resolve => {
    const gl = node.getContext('webgl2')!;
    requestAnimationFrame(() => {
      const pixels = new Uint8Array(32 * 32 * 4);
      gl.readPixels((gl.drawingBufferWidth >> 1) - 16, (gl.drawingBufferHeight >> 1) - 16,
        32, 32, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      resolve(new Set(new Uint32Array(pixels.buffer)).size);
    });
  }));
}

test('compiled Solar zoom transfers the same ground location into Earth and back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/Shader Error|THREE\.WebGLProgram|GL_INVALID_OPERATION/.test(message.text())) errors.push(message.text());
  });
  if (process.env.TERRAIN_DIR) test.setTimeout(240_000);
  const discovery: number[] = [];
  page.on('response', response => {
    if (response.url().endsWith('/terrain/base/terrain-base.json') && response.request().method() === 'HEAD') {
      discovery.push(response.status());
    }
  });
  // The camera comes down on whatever the turning Earth has under it. At this
  // hour that is West Africa. By 17:38 UTC it is open Pacific, one flat blue in
  // the surface map, which leaves too few colours for the check below. Only the
  // date is set: page.clock also replaces requestAnimationFrame with a timer,
  // and SwiftShader cannot keep up with frames asked for on a timer.
  await page.addInitScript(() => { Date.now = () => Date.UTC(2026, 11, 26, 12, 5); });
  await page.goto('/?renderScale=0.5&maxPixelRatio=1');
  const canvas = page.locator('#space-canvas');
  await expect(canvas).toHaveAttribute('data-earth-model', 'wgs84', { timeout: 60_000 });
  await expect.poll(() => discovery, { timeout: 60_000 }).toEqual([process.env.TERRAIN_DIR ? 200 : 204]);
  await page.getByRole('button', { name: 'Pause simulation' }).click();
  await page.locator('#body-list').selectOption('earth');
  await page.locator('#follow-body').click();
  await expect(canvas).toHaveAttribute('data-earth-camera', 'orbit');
  await canvas.hover();
  await page.mouse.wheel(0, -6500);
  await expect(canvas).toHaveAttribute('data-earth-camera', 'ground', { timeout: 30_000 });
  await expect(canvas).toHaveAttribute('data-workspace', 'solar');
  await expect(canvas).toHaveAttribute('data-earth-depth', 'log');
  await expect(canvas).toHaveAttribute('data-surface-maps', 'ready', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-atmosphere', 'ready', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-night-lights', 'ready', { timeout: 60_000 });
  const pose = () => canvas.evaluate(node => [
    Number(node.dataset.earthLatitudeDeg), Number(node.dataset.earthLongitudeDeg), Number(node.dataset.earthHeightKm),
  ]);
  const solarPose = await pose();
  expect(solarPose[2]).toBeLessThan(1000);
  for (const [name, workspace] of [['Earth', 'earth'], ['Solar System', 'solar']]) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(canvas).toHaveAttribute('data-workspace', workspace);
    if (workspace === 'earth') await expect(page.locator('#earth-panel')).toContainText(/° [NS] · .*° [EW]/);
    // readPixels waits for all queued ground draws. On four CPU cores
    // SwiftShader took 10.8 s to return the first valid sample.
    await expect.poll(() => centreColours(canvas), {
      message: `Expected a rendered ground view in ${name}`,
      timeout: process.env.UI_HARDWARE_WEBGL === '1' ? undefined : 30_000,
    }).toBeGreaterThan(8);
    await expect(canvas).toHaveAttribute('data-earth-camera', 'ground');
    const location = await pose();
    location.forEach((value, i) => expect(value, name).toBeCloseTo(solarPose[i], 4));
  }
  await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
  expect(discovery).toHaveLength(1);
  if (process.env.TERRAIN_DIR) {
    await expect(canvas).toHaveAttribute('data-terrain', 'sharp', { timeout: 120_000 });
    await expect(canvas).toHaveAttribute('data-terrain-layers', '96');
    await canvas.hover();
    await page.mouse.wheel(0, -7500);
    await expect.poll(() => canvas.evaluate(node => Number(node.dataset.earthHeightKm))).toBeLessThan(100);
    const { earthFloorKm, earthClearanceKm } = await canvas.evaluate(node => ({ ...node.dataset }));
    expect(Number(earthFloorKm)).toBeGreaterThan(0);
    expect(Number(earthClearanceKm)).toBeGreaterThanOrEqual(Number(earthFloorKm) - 0.001);
  } else {
    await expect(canvas).toHaveAttribute('data-terrain', 'none');
  }
  expect(errors).toEqual([]);
});

test('compiled Earth keeps global imagery and an operable retry after terrain and lighting failures', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  let probes = 0;
  await page.route('**/terrain/base/terrain-base.json', route => route.fulfill({ status: ++probes === 1 ? 409 : 204 }));
  await page.route('**/data/atmosphere-table.json', route => route.abort());
  await page.route('**/textures/surfaces/earth_night_blackmarble_8192.jpg', route => route.abort());
  await page.goto('/?tab=earth&renderScale=0.5&maxPixelRatio=1');
  const canvas = page.locator('#space-canvas');
  await expect(canvas).toHaveAttribute('data-workspace', 'earth', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-terrain', 'error', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-atmosphere', 'error');
  await expect(canvas).toHaveAttribute('data-night-lights', 'error');
  await expect(canvas).toHaveAttribute('data-surface-maps', 'ready', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Retry Earth terrain' }).click();
  await expect(canvas).toHaveAttribute('data-terrain', 'none');
  await expect(page.locator('#earth-terrain-status')).toContainText(/global imagery/i);
  expect(probes).toBe(2);
  await expect.poll(() => centreColours(canvas)).toBeGreaterThan(8);
  await page.getByRole('tab', { name: 'Solar System' }).click();
  await page.locator('summary[aria-controls="navigation-controls"]').click();
  await page.locator('#focus-moon-llo').click();
  await expect(page.locator('#status-focus')).toHaveText('Following · Moon');
  await expect(page.locator('#status-zoom')).toHaveText(/^Range · 18\d\d km$/);
  await expect(page.locator('#renderer-unavailable')).toBeHidden();
  expect(errors).toEqual([]);
});
