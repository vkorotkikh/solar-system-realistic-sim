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
