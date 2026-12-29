import { expect, test, type Locator } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('move, restore and reset instruments without changing the view or a queued escape', async ({ page, baseURL }) => {
  test.setTimeout(220_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  const el = (id: string) => page.locator('#' + id);
  const canvas = el('space-canvas'), holo = el('pilot-holo'), scope = el('pilot-scope');
  const start = async () => {
    await page.goto('/?flight=arsia&view=pilot&approach=mars&renderScale=0.5&maxPixelRatio=1');
    await expect(el('flight-route')).toBeVisible({ timeout: 80_000 });
    await expect(holo.locator('canvas')).toBeVisible();
    await expect(el('pilot-hud')).toHaveAttribute('data-regime', 'local');
    await expect(el('pilot-trend')).toHaveText('CLOSING');
    await expect(el('pilot-vector-link')).toHaveAttribute('d', /^M.+L/);
    await expect(el('pilot-drift')).toHaveText(/55\.\d°/);
    await expect(el('panel-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(el('control-panel')).toHaveAttribute('inert', '');
    await expect.poll(async () => canvas.evaluate(n => n.clientWidth === innerWidth)).toBe(true);
    await el('panel-toggle').click();
  };
  async function center(node: Locator) {
    const box = (await node.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  async function move(node: Locator, dx: number, dy: number) {
    const original = await center(node);
    await page.keyboard.down('Shift');
    await page.mouse.move(original.x, original.y);
    await page.mouse.down();
    await page.mouse.move(original.x + dx, original.y + dy, { steps: 5 });
    await page.keyboard.up('Shift');
    await page.mouse.up();
    await expect.poll(async () => {
      const end = await center(node);
      return Math.hypot(end.x - original.x - dx, end.y - original.y - dy);
    }).toBeLessThan(3);
  }
  await start();
  await expect(el('pilot-dock').locator('#flight-strip')).toBeVisible();
  const details = el('pilot-vector').locator('summary');
  await details.click();
  await expect(el('pilot-vector-frame')).toHaveText('Hull axes · relative to Mars');
  await expect(el('pilot-momentum')).toHaveText(/^[\d.]+e\+\d+ kg·m\/s$/);
  await expect(el('pilot-forward')).toHaveText(/^\+[\d.]+ km\/s$/);
  await details.click();
  const bar = el('pilot-shortcuts');
  await expect(bar.locator('#flight-target')).toHaveValue('Earth');
  await expect(bar.locator('#flight-level')).toHaveText('Level off · Mars');
  await expect(el('flight-nav-orbit')).toHaveText('Low orbit · 400 km');
  const original = await center(holo);
  expect(Math.abs(original.x - (await center(canvas)).x)).toBeLessThan(1);
  await move(holo, 164, 102);
  await move(scope, 57, 98);
  await move(el('pilot-left'), 48, 105);
  await move(bar, 16, -80);
  await expect(el('pilot-gaze')).toBeHidden();
  await expect(el('flight-map')).toHaveAttribute('aria-pressed', 'false');
  await expect(el('flight-state')).toHaveText('Paused');
  const saved = await center(holo);
  await start();
  await expect.poll(async () => Math.abs((await center(holo)).x - saved.x)).toBeLessThan(1);
  await el('flight-route').click();
  await expect(el('pilot-cancel')).toBeVisible();
  await expect(el('flight-heading')).toBeDisabled();
  await expect(el('flight-acceleration')).toBeDisabled();
  await canvas.press('d');
  await page.locator('[data-burn="5"]').dispatchEvent('click');
  await expect(el('flight-nav-phase')).toHaveText('Flying avoidance route');
  await move(holo, -110, 20);
  await el('pilot-reset').click();
  await expect.poll(async () => Math.abs((await center(holo)).x - original.x)).toBeLessThan(1);
  await el('pilot-arrange').click();
  await expect(el('pilot-hud').getByRole('group', {name: 'Altitude'})).toBeVisible();
  await holo.press('ArrowRight');
  await expect.poll(async () => (await center(holo)).x - original.x).toBeCloseTo(10, 0);
  await el('pilot-done').click();
  await expect(el('pilot-hud')).toHaveAttribute('aria-hidden', 'true');
  await expect(el('pilot-cancel')).toBeVisible();
  await el('pilot-cancel').click();
  await expect(el('flight-live-g')).toHaveText('0.00 g');
  await expect(el('flight-route')).toBeVisible();
  await expect(el('flight-cut')).toBeDisabled();
  await el('flight-cut').dispatchEvent('click');
  await expect(el('flight-live-g')).toHaveText('0.00 g');
  expect(errors).toEqual([]);
});

test('Auto supersamples flight independently from the visor and the Solar System', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1120, height: 720 });
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  const surfaces: string[] = [];
  page.on('response', r => { if (r.ok() && r.url().includes('mars_albedo_')) surfaces.push(r.url().split('/').pop()!); });
  await page.goto('/?flight=pavonis&view=pilot', { waitUntil: 'domcontentloaded' });
  const hud = page.locator('#pilot-hud');
  const resolution = page.locator('#graphics-resolution');
  const canvas = page.locator('#space-canvas');
  const density = () => canvas.evaluate((el: HTMLCanvasElement) => el.width / el.clientWidth);
  const expectFlight = async () => {
    await expect(hud).toBeVisible({ timeout: 80_000 });
    await expect(resolution).toHaveValue('auto');
    await expect.poll(density).toBeGreaterThan(1);
    await expect.poll(async () => hud.evaluate(node => node.clientWidth === innerWidth)).toBe(true);
    await expect(page.locator('#pilot-holo canvas')).toHaveAttribute('width', '774');
  };
  await expectFlight();
  await expect(canvas).toHaveAttribute('data-surface-maps', 'ready', { timeout: 30_000 });
  const detailed = await canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')!;
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    return gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 && (nav.deviceMemory ?? 8) > 4 && !nav.connection?.saveData;
  });
  expect(surfaces).toEqual([detailed ? 'mars_albedo_usgs_8192.jpg' : 'mars_albedo_usgs_4096.jpg']);
  await page.locator('#solar-tab').click();
  await expect(hud).toBeHidden();
  await expect(resolution).toHaveValue('1');
  await expect.poll(density).toBe(1);
  await expect(page.locator('#control-panel')).toHaveAttribute('aria-hidden', 'false');
  await page.locator('#starship-tab').click();
  await expectFlight();
  await page.locator('#flight-target').selectOption('Earth');
  await page.locator('#flight-autopilot').click();
  await expect(hud).toHaveAttribute('data-regime', 'transit');
  await expect(page.locator('#pilot-distance-title')).toHaveText('RANGE');
  await expect(page.locator('#pilot-speed-title')).toContainText('EARTH');
});
