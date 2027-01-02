import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.afterEach(async ({ page }) => retireWebGlPage(page));

for (const ship of ['Hyperion', 'Kite']) test(`${ship} keeps a paused Auto turn intact while looking around and centering`, async ({ page, baseURL }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  const start = ship === 'Hyperion' ? 'arsia&approach=mars' : 'kite';
  await page.goto('/?flight=' + start + '&view=pilot&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  const flight = (id: string) => page.locator('#flight-' + id);
  const canvas = page.locator('#space-canvas');
  const gaze = page.locator('#pilot-gaze');
  const bow = page.locator('#pilot-bow');
  await expect(bow).toBeVisible({ timeout: 80_000 });
  await expect(flight('callsign')).toHaveText(ship.toUpperCase());
  await page.locator('#panel-toggle').click();
  if (ship === 'Kite') await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');
  // Kite starts in a circular Mars orbit, where a local Auto turn completes immediately.
  const target = ship === 'Kite' ? 'Venus' : 'Mars';
  await flight('target').selectOption(target);
  await flight('auto-turn').click();
  await expect(flight('nav-phase')).toContainText('Auto turn');
  const helm = page.locator('#flight-state, #flight-elapsed, #flight-turn, #flight-live-g, #flight-nav-phase');
  const initial = await helm.allTextContents();

  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const position = () => bow.evaluate((group: SVGGElement) => {
    const point = group.getScreenCTM()!;
    return { x: point.e, y: point.f };
  });
  async function centered() {
    await expect(gaze).toBeHidden();
    await expect.poll(async () => {
      const point = await position();
      return Math.hypot(point.x - x, point.y - y);
    }).toBeLessThanOrEqual(1);
  }
  await centered();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width * .12, y - box.height * .06, { steps: 5 });
  await page.mouse.up();
  await expect(canvas).toBeFocused();
  await expect(gaze).toBeVisible();
  // Looking right and up leaves the ship's bow left and below the new sight line.
  await expect.poll(async () => (await position()).x).toBeLessThan(x - 50);
  await expect.poll(async () => (await position()).y).toBeGreaterThan(y + 25);
  await expect(helm).toHaveText(initial);
  await page.keyboard.press('f');
  await centered();

  await page.keyboard.press('ArrowLeft');
  await expect(gaze).toBeVisible();
  await page.mouse.dblclick(x, y);
  await centered();
  await page.keyboard.press('ArrowUp');
  await expect(gaze).toBeVisible();
  await page.locator('#pilot-center').click();
  await centered();
  await expect(flight('target')).toBeDisabled();
  await expect(flight('target')).toHaveValue(target);
  await expect(helm).toHaveText(initial);
  expect(errors).toEqual([]);
});
