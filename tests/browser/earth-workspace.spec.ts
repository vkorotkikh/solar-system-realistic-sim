import { expect, test, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 180_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL app and shared context');
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
});
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

const tab = (page: Page, name: 'Solar System' | 'Starship' | 'Earth') => page.getByRole('tab', { name, exact: true });

test('keyboard navigation and history preserve Solar Follow, display and the shared clock during a terrain probe', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  let release!: () => void;
  const barrier = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route('**/terrain/base/terrain-base.json', async route => {
    // Let startup finish normally. Hold only the user's retry so slow
    // software-rendered setup cannot exhaust the 15 s network deadline.
    if (++requests === 2) await barrier;
    await route.fulfill({ status: 204 });
  });
  await page.goto('/?tab=unknown&renderScale=0.5&maxPixelRatio=1#trip', { waitUntil: 'domcontentloaded' });
  const solar = tab(page, 'Solar System'), starship = tab(page, 'Starship'), earth = tab(page, 'Earth');
  const canvas = page.locator('#space-canvas');
  await expect(canvas).toHaveAttribute('data-workspace', 'solar', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-terrain', 'none', { timeout: 60_000 });
  expect(requests).toBe(1);
  const context = await canvas.evaluateHandle((node: HTMLCanvasElement) => node.getContext('webgl2')!);
  const initial = page.url();
  const historyLength = () => page.evaluate(() => history.length);
  const entries = await historyLength();
  await page.locator('#toggle-play').press('Enter');
  await page.locator('summary[aria-controls="display-controls"]').press('Enter');
  await page.locator('#toggle-labels').press('Space');
  await page.locator('#body-list').selectOption('mars');
  const sunRange = await page.locator('#status-zoom').textContent();
  await page.locator('#follow-body').press('Enter');
  await expect(page.locator('#status-focus')).toHaveText('Following · Mars');
  await expect(page.locator('#status-zoom')).not.toHaveText(sunRange!);
  const range = await page.locator('#status-zoom').textContent();

  await expect(solar).toHaveAttribute('aria-controls', 'solar-panel');
  await expect(earth).toHaveAttribute('aria-controls', 'earth-panel');
  await page.getByRole('button', { name: 'Retry Earth terrain' }).press('Enter');
  await expect.poll(() => requests).toBe(2);
  await solar.press('ArrowRight');
  await expect(starship).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(earth).toBeFocused();
  await expect(solar).toHaveAttribute('aria-selected', 'true');
  await expect(earth).toHaveAttribute('tabindex', '0');
  await expect(page).toHaveURL(initial);
  await page.keyboard.press('Home');
  await expect(solar).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(earth).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Earth' })).toBeVisible();
  await expect(page.locator('#solar-panel')).toBeHidden();
  await expect(canvas).toHaveAccessibleName('Earth visualization');
  await expect(page.locator('#time-controls')).toBeVisible();
  await page.locator('#time-scale').press('Home');
  await expect(page.locator('#time-scale')).toHaveAttribute('aria-valuetext', '-120.0 d/s');
  const earthUrl = new URL(initial);
  earthUrl.searchParams.set('tab', 'earth');
  await expect(page).toHaveURL(earthUrl.href);
  expect(await historyLength()).toBe(entries + 1);

  await expect(canvas).toHaveAttribute('data-terrain', 'loading');
  await page.goBack();
  release();
  await expect(page).toHaveURL(initial);
  await expect(canvas).toHaveAttribute('data-workspace', 'solar');
  await expect(page.locator('#status-focus')).toHaveText('Following · Mars');
  await expect(page.locator('#status-zoom')).toHaveText(range!);
  await expect(page.locator('#body-list')).toHaveValue('mars');
  await expect(page.locator('#toggle-labels')).not.toBeChecked();
  await expect(page.locator('#time-scale-value')).toHaveText('-120.0 d/s');
  await expect(page.locator('#toggle-play')).toHaveAttribute('aria-pressed', 'true');
  await page.goForward();
  await expect(canvas).toHaveAttribute('data-workspace', 'earth');
  expect(await historyLength()).toBe(entries + 1);
  await expect(canvas).toHaveAttribute('data-terrain', 'none');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await earth.press('ArrowLeft');
  await expect(starship).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(solar).toBeFocused();
  await page.keyboard.press('Space');
  const solarUrl = new URL(initial);
  solarUrl.searchParams.delete('tab');
  await expect(page).toHaveURL(solarUrl.href);

  for (let i = 0; i < 10; i++) {
    await earth.click();
    await expect(canvas).toHaveAttribute('data-workspace', 'earth');
    await solar.click();
    await expect(canvas).toHaveAttribute('data-workspace', 'solar');
  }
  expect(requests).toBe(2); // One startup probe and one explicit retry across all transitions.
  expect(await canvas.evaluate((node: HTMLCanvasElement, gl) => node.getContext('webgl2') === gl && !gl.isContextLost(), context)).toBe(true);
  await expect(page.locator('#time-controls')).toHaveCount(1);
  await expect(page.locator('#status-focus')).toHaveText('Following · Mars');
  await expect(page.locator('#status-zoom')).toHaveText(range!);
  expect(errors).toEqual([]);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 195, height: 422 } });
  test('a direct Earth link retains drawer modality and focus across the 1100px breakpoint', async ({ page }) => {
    await page.goto('/?tab=earth&renderScale=0.5&maxPixelRatio=1#view');
    await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', 'earth', { timeout: 60_000 });
    const solar = tab(page, 'Solar System'), starship = tab(page, 'Starship'), earth = tab(page, 'Earth');
    await expect(earth).toHaveAttribute('aria-selected', 'true');
    for (const target of [solar, starship, earth]) {
      const rect = (await target.boundingBox())!;
      expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const toggle = page.locator('#panel-toggle');
    await toggle.tap();
    await expect(page.locator('#panel-close')).toBeFocused();
    await expect(page.locator('#viewport-shell')).toHaveJSProperty('inert', true);
    await page.getByRole('button', { name: 'Reset view' }).tap();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await solar.tap();
    await expect(page.locator('#space-canvas')).toHaveAccessibleName('Solar system visualization');
    await earth.tap();
    await page.setViewportSize({ width: 1100, height: 800 });
    await toggle.tap();
    await expect(page.locator('#control-panel')).toHaveAttribute('aria-modal', 'true');
    await page.setViewportSize({ width: 1101, height: 800 });
    // Resizing the WebGL canvas can block SwiftShader past the 8 s default.
    // One CI trace first showed the correct desktop state after 8.44 s.
    await expect(page.locator('#viewport-shell')).toHaveJSProperty('inert', false, {
      timeout: process.env.UI_HARDWARE_WEBGL === '1' ? undefined : 20_000,
    });
    await expect(page.locator('#control-panel')).not.toHaveAttribute('aria-modal', 'true');
    await expect(page.locator('#earth-panel')).toBeVisible();
    await expect(page.locator('#solar-panel')).toBeHidden();
  });
});
