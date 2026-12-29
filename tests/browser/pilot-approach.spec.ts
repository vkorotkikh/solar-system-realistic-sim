import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('Level off targets local Mars despite an Earth preview, then Match course accepts a new velocity', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  await page.goto('/?flight=arsia&view=pilot&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  const flight = (id: string) => page.locator('#flight-' + id);
  const level = flight('level');
  await expect(page.locator('#pilot-hud')).toBeVisible({ timeout: 80_000 });
  await page.locator('#panel-toggle').click();
  await expect(flight('strip')).toBeVisible({ timeout: 80_000 });
  await expect(level).toBeVisible();
  await expect(level).toContainText('Mars');
  await flight('target').selectOption('Earth');
  await flight('orbit-choice').selectOption('standard');
  await flight('heading').selectOption('inward');
  await expect(flight('turn')).toHaveText(/^0\.\d°$/, { timeout: 45_000 });
  await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');

  // Resume at 1× until descent exceeds the orbit pilot's tolerance.
  // Waiting for telemetry keeps the burn short even on a slow renderer.
  await flight('rate').selectOption('1');
  await page.locator('[data-burn="5"]').click();
  await expect(flight('live-g')).toHaveText('5.00 g');
  await flight('pause').click();
  await expect(flight('live-radial')).toHaveText(/^−[\d.]+ km\/s$/, { timeout: 30_000 });
  await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');
  await flight('cut').click();
  await expect(flight('live-g')).toHaveText('0.00 g');
  const motion = page.locator('#pilot-motion');
  await expect(motion).toBeVisible();
  await expect(motion).toContainText(/MARS.*DOWN.*ACROSS 3\.\d+ km\/s/);
  await expect(flight('target')).toHaveValue('Earth');

  const elapsed = await flight('elapsed').innerText();
  await level.click();
  await expect(flight('target')).toHaveValue('Mars');
  await expect(flight('target')).toBeDisabled();
  await expect(flight('nav-phase')).toContainText('Level off · Turning for orbit');
  await expect(flight('turn')).toHaveText(/^1[78]\d\.\d°$/);
  await expect(flight('live-g')).toHaveText('0.00 g');

  await flight('take-control').click();
  await expect(flight('target')).toBeEnabled();
  await expect(flight('target')).toHaveValue('Earth');
  await expect(flight('orbit-choice')).toHaveValue('standard');
  await expect(flight('nav-phase')).toContainText('Manual');
  await expect(flight('turn')).toHaveText('0.0°');
  await expect(flight('live-g')).toHaveText('0.00 g');
  await expect(flight('elapsed')).toHaveText(elapsed);

  // Lock a new direction and speed while the hull is still facing inward.
  // Matching a velocity requires a different burn from leveling the descent.
  await flight('heading').selectOption('normal');
  await flight('match-speed').fill('3.2');
  await flight('match').press('Enter');
  await expect(flight('nav-phase')).toContainText('Match course');
  await expect(flight('nav-orbit')).toHaveText('Goal 3.200 km/s');
  await expect(flight('nav-range')).toContainText(/Δv left [1-9]\d+ m\/s/);
  await expect(flight('live-g')).toHaveText('0.00 g');
  await expect(page.locator('#space-canvas')).toBeFocused();
  await page.keyboard.press('x');
  await expect(flight('nav-phase')).toContainText('Manual');
  await expect(flight('live-g')).toHaveText('0.00 g');
  await expect(flight('elapsed')).toHaveText(elapsed);
  expect(errors).toEqual([]);
});

test('Mars practice starts paused, shows the escape and flies the timed burn across fast frames', async ({ page, baseURL }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => {
    if (/THREE\.WebGLProgram|\[frame:/.test(e.text())) errors.push(e.text());
  });
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  await page.goto('/?flight=arsia&view=pilot&approach=mars&renderScale=0.5&maxPixelRatio=1');
  const el = (id: string) => page.locator('#' + id);
  await expect(el('flight-route')).toBeVisible({ timeout: 70_000 });
  await expect(el('flight-state')).toHaveText('Paused');
  await expect(el('pilot-risk')).toContainText(/Mars.*impact if coasting/i);
  await expect(el('pilot-action')).toContainText(/Escape.*turn 175°/);
  await expect(el('pilot-scope').locator('.course-track path[stroke-dasharray]')).toHaveAttribute('d', /^M.+L/);
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(el('pilot-scope')).toBeInViewport();
  await el('pilot-scope').click();
  await expect(el('flight-course-key')).toHaveAttribute('data-route', '');
  await expect.poll(async () => {
    const canvas = await el('space-canvas').boundingBox();
    const strip = await el('flight-strip').boundingBox();
    return !!canvas && !!strip && canvas.height >= 180 && canvas.y + canvas.height <= strip.y + 1;
  }).toBe(true);
  await el('flight-map-pilot').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await el('flight-route').click();
  await expect(el('flight-cut')).toHaveText('Cancel route');
  await expect(el('pilot-correction')).toContainText(/5g in \d+s/);
  await el('space-canvas').press('x');
  await expect(el('flight-turn')).toHaveText('0.0°');
  await el('flight-route').click();
  await el('panel-toggle').click();
  await el('flight-rate').selectOption('60');
  await el('flight-pause').click();
  await expect(el('flight-cut')).toHaveText('Coasting', { timeout: 35_000 });
  await expect(el('flight-burn')).toBeEnabled();
  await expect(el('flight-binding')).toHaveText('Bound orbit');
  await expect(el('flight-acceleration')).toHaveValue('0');
  await expect(el('pilot-advisory')).toBeHidden();
  expect(errors).toEqual([]);
});
