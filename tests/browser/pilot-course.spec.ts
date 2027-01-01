import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 180_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
});
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function launch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.goto('/?flight=arsia&view=pilot&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  const flight = (id: string) => page.locator('#flight-' + id);
  const canvas = page.locator('#space-canvas');
  const scope = page.locator('#pilot-scope');
  const advisory = page.locator('#pilot-advisory');
  const alternative = scope.locator('.course-track path[stroke-dasharray]');
  await expect(page.locator('#pilot-hud')).toBeVisible({ timeout: 80_000 });
  await page.locator('#panel-toggle').click();
  await expect(flight('strip')).toBeVisible({ timeout: 80_000 });
  await expect(canvas).toHaveAttribute('data-workspace', 'starship');
  await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
  await expect(scope).toBeVisible();
  await expect(scope).toContainText(/Mars/i);
  await expect(advisory).toBeHidden();

  async function turn(heading: 'inward' | 'outward') {
    await flight('heading').selectOption(heading);
    // Wait on the actual attitude. A moving target can leave a small tracking error.
    await expect(flight('turn')).toHaveText(/^0\.\d°$/, { timeout: 45_000 });
  }
  async function expectWarning() {
    await expect(advisory).toBeVisible();
    await expect(advisory.locator('#pilot-risk')).toHaveText(/Mars.*impact if thrust held.*[1-9]\d* s/i);
    await expect(page.locator('#pilot-announcement')).toContainText(/Mars.*impact/i);
    await expect(scope).toContainText(/HOLD/);
  }
  return { flight, canvas, scope, advisory, alternative, turn, expectWarning, errors };
}

test('an inward burn warns before impact and leaves the course correction to the pilot', async ({ page }) => {
  const { flight, canvas, scope, advisory, alternative, turn, expectWarning, errors } = await launch(page);
  const course = page.locator('#pilot-course');
  async function expectEscape() {
    await expectWarning();
    await expect(advisory.locator('#pilot-action')).toHaveText(/cut thrust.*coast/i);
    await expect(alternative).toBeVisible();
    await expect(alternative).toHaveAttribute('d', /^M.+L/);
  }
  await turn('inward');
  await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');
  const elapsed = await flight('elapsed').innerText();
  await flight('max-burn').click();
  await expectEscape();
  await expect(course).toBeVisible();
  await expect(page.locator('#pilot-track')).toHaveAttribute('d', /^M.+L/);

  // The switch hides projected lines only. Warning and validated escape stay available.
  await flight('course').press('Space');
  await expect(flight('course')).not.toBeChecked();
  await expect(course).toBeHidden();
  await expectEscape();
  await flight('course').press('Space');
  await expect(course).toBeVisible();

  // Inspect the forecast in 3D and return without advancing the paused burn.
  await scope.click();
  await expect(flight('map')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('course-key')).toContainText(/impact/i);
  await expect(scope).toBeHidden();
  await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => {
    const strip = document.getElementById('flight-strip')!;
    return node.getBoundingClientRect().bottom <= strip.getBoundingClientRect().top + 1
      && Math.abs(node.width / node.height - node.clientWidth / node.clientHeight) < .01;
  })).toBe(true);
  await flight('map-pilot').click();
  await expectEscape();
  await expect(canvas).toBeFocused();
  await expect(flight('elapsed')).toHaveText(elapsed);

  await page.locator('#solar-tab').click();
  await expect(canvas).toHaveAttribute('data-workspace', 'solar');
  await expect(course).toBeHidden();
  await expect(scope).toBeHidden();
  await expect(advisory).toBeHidden();
  await page.goBack();
  await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
  await expectEscape();
  await expect(flight('heading')).toHaveValue('inward');
  await expect(flight('live-g')).toHaveText('15.00 g');
  await expect(flight('elapsed')).toHaveText(elapsed);

  // Recompute on a control change even though simulated time is still frozen.
  await canvas.press('x');
  await expect(flight('live-g')).toHaveText('0.00 g');
  await expect(scope).toContainText(/coast/i);
  await expect(advisory).toBeHidden();
  await expect(page.locator('#pilot-announcement')).toBeEmpty();
  await expect(alternative).toBeHidden();
  await expect(flight('elapsed')).toHaveText(elapsed);
  expect(errors).toEqual([]);
});

test('shoulder braking keeps the collision warning in view when Mars is aft', async ({ page }) => {
  const { flight, scope, advisory, turn, expectWarning, errors } = await launch(page);
  await turn('outward');
  await flight('rate').selectOption('1');
  await flight('brakes').click();
  await expect(flight('state')).toHaveText('Braking', { timeout: 30_000 });
  await expectWarning();
  await expect(scope).toContainText(/AFT 1[78]\d°/);
  await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('brakes')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('live-g')).toHaveText('-1.00 g');
  await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');

  await page.setViewportSize({ width: 360, height: 740 });
  await expect.poll(() => page.locator('#pilot-hud').evaluate(hud => hud.clientWidth)).toBeLessThanOrEqual(360);
  await expect(advisory).toBeInViewport({ ratio: .99 });
  await expect(advisory).toContainText(/Mars.*impact/i);
  await expect.poll(() => advisory.evaluate(node =>
    Math.max(node.scrollWidth - node.clientWidth, node.scrollHeight - node.clientHeight))).toBeLessThanOrEqual(1);
  await page.locator('#panel-toggle').click();
  await flight('pilot-exit').click();
  await expect(advisory).toBeHidden();
  await expect(scope).toBeHidden();
  expect(errors).toEqual([]);
});
