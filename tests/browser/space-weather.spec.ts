import AxeBuilder from '@axe-core/playwright';
import { expect as baseExpect, test, type Locator } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 180_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL app and field shader');
// A frame stage writes the readings, and a frame on CI's software renderer can take seconds.
const expect = baseExpect.configure({ timeout: 30_000 });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

/** Mean color of the frame's central 64 pixel square, before the browser discards the buffer. */
function centerColor(canvas: Locator) {
  return canvas.evaluate((node: HTMLCanvasElement) => new Promise<number[]>(resolve => {
    const gl = node.getContext('webgl2')!;
    requestAnimationFrame(() => {
      const pixels = new Uint8Array(64 * 64 * 4);
      gl.readPixels((gl.drawingBufferWidth >> 1) - 32, (gl.drawingBufferHeight >> 1) - 32, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const sum = [0, 0, 0];
      pixels.forEach((value, i) => { if (i % 4 < 3) sum[i % 4] += value; });
      resolve(sum.map(value => value / 4096));
    });
  }));
}

/** Share of the frame's pixels that changed since the last call with `remember`. */
function changedShare(canvas: Locator, remember = false) {
  return canvas.evaluate((node: HTMLCanvasElement & { remembered?: Uint8Array }, remember) => new Promise<number>(resolve => {
    const gl = node.getContext('webgl2')!;
    requestAnimationFrame(() => {
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight, pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const before = remember || !node.remembered ? node.remembered = pixels : node.remembered;
      let changed = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if ([0, 1, 2].some(c => Math.abs(pixels[i + c] - before[i + c]) > 12)) changed++;
      }
      resolve(changed / (width * height));
    });
  }), remember);
}

test('goes to a measured storm and draws the field around Earth', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (/Shader Error|WebGLProgram|GL_INVALID/.test(message.text())) errors.push(message.text()); });
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  await page.addInitScript(() => { Date.now = () => Date.UTC(2031, 0, 1, 12); });
  await page.goto('/?renderScale=0.5&maxPixelRatio=1');
  const canvas = page.locator('#space-canvas');
  await expect(canvas).toHaveAttribute('data-earth-model', 'wgs84', { timeout: 120_000 });
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 120_000 });
  const loaded = () => requests.filter(path => /space-weather\.(json|bin)$|igrf14|solar-wind/.test(path));
  expect(loaded(), 'nothing downloads before the section opens').toEqual([]);

  const section = page.locator('#space-weather');
  await section.locator('summary').click();
  await expect(section.locator('.space-weather__now')).toHaveText('No measurements for this date');
  await expect(section).toContainText('Measured from October 1, 1957 to December 6, 2026.');

  await section.getByLabel('Storms on record').selectOption({ label: 'May 11, 2024 · first Kp 9 since 2003' });
  await section.getByRole('button', { name: 'Go to this storm' }).click();
  await expect(section.locator('.space-weather__now')).toHaveText('Kp 9 · extreme storm (G5)');
  await expect(section).toContainText('May 11, 2024, 0 to 3 h UTC');
  await expect(section.locator('dd')).toHaveText(['400', '271', '223 sfu', '177 sfu']);
  await expect(section.getByRole('img')).toHaveAttribute('aria-label', 'Kp from May 8 to May 15. Highest: 9.');
  await expect(page.locator('#time-date')).toHaveText('2024-05-11');
  await expect(page.getByRole('button', { name: 'Resume simulation' })).toBeVisible();

  await page.locator('#body-list').selectOption('earth');
  await page.locator('#follow-body').click();
  for (const layer of ['surface-maps', 'atmosphere', 'night-lights']) {
    await expect(canvas).toHaveAttribute(`data-${layer}`, 'ready', { timeout: 60_000 });
  }
  const plain = await centerColor(canvas);
  const toggle = section.locator('label:has(#toggle-field-shell)');
  await toggle.click();
  await expect(section).toContainText(/Weakest: 18,9\d\d nT at 2\d° S, 60° W\. Strongest: 54,\d\d\d nT at \d\d° S, 1\d\d° E\. Model year 2024\.4\./);
  const change = async () => Math.max(...(await centerColor(canvas)).map((value, i) => Math.abs(value - plain[i])));
  await expect.poll(change, { message: 'the shell changes the picture of Earth' }).toBeGreaterThan(3);
  expect(loaded()).toHaveLength(new Set(loaded()).size);

  const audit = await new AxeBuilder({ page }).include('#space-weather').analyze();
  expect(audit.violations).toEqual([]);

  await toggle.click();
  await expect(section.locator('.space-weather__legend').first()).toBeHidden();
  await expect.poll(change, { message: 'and is gone when switched off' }).toBeLessThan(1);

  await changedShare(canvas, true);
  const lines = section.locator('label:has(#toggle-field-lines)');
  await lines.click();
  await expect(section).toContainText('39 nPa of pressure and −35 nT north to south. The sunward edge is 6.5 Earth radii out. TS05 model.');
  const changed = () => changedShare(canvas);
  await expect.poll(changed, { message: 'field lines are drawn' }).toBeGreaterThan(0.005);
  const secondAudit = await new AxeBuilder({ page }).include('#space-weather').analyze();
  expect(secondAudit.violations).toEqual([]);
  await section.getByLabel('Storms on record').selectOption({ label: 'October 29, 2003 · Halloween storms' });
  await section.getByRole('button', { name: 'Go to this storm' }).click();
  await expect(section).toContainText('T89 model, level 6.');
  await expect.poll(async () => { await changedShare(canvas, true); return changed(); }, { message: 'the picture settles' }).toBe(0);
  await lines.click();
  await expect.poll(changed, { message: 'and the lines are gone when switched off' }).toBeGreaterThan(0.005);
  await expect(section.locator('.space-weather__legend').last()).toBeHidden();
  // The worker loads its own copy of the field coefficients, but no data file is fetched twice.
  expect(loaded().filter(path => path.startsWith('/data/')).sort())
    .toEqual(['/data/solar-wind-2024-05.json', '/data/space-weather.bin', '/data/space-weather.json']);
  expect(errors).toEqual([]);
});

test('offers another try when the record cannot be loaded', async ({ page, baseURL }) => {
  let refuse = true;
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  await page.route('**/data/space-weather.bin', route => refuse ? route.fulfill({ status: 503 }) : route.continue());
  await page.goto('/?renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 120_000 });
  const section = page.locator('#space-weather'), summary = section.locator('summary');
  await summary.click();
  await expect(section.getByRole('status').first()).toHaveText(/could not be loaded/);
  refuse = false;
  await summary.click();
  await summary.click();
  await expect(section.locator('.space-weather__now')).toBeVisible();
});
