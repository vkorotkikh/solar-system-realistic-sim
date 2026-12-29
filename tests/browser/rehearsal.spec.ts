import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 210_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene and ship models');
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
});
test.afterEach(async ({ page }) => retireWebGlPage(page));

type View = 'solar' | 'starship' | 'earth';

async function open(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.goto('/?renderScale=0.5&maxPixelRatio=1' + query, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', /./, { timeout: 90_000 });
  const flight = (id: string) => page.locator('#flight-' + id);
  const tab = (view: View) => page.locator(`#${view}-tab`);
  const range = page.locator('#status-zoom');
  const gallery = page.locator('#shipyard');
  const fly = (ship: string) => gallery.getByRole('button', { name: 'Fly ' + ship });
  await expect(range).toHaveText(/\d/);
  /** One selected tab, one drawer panel and one set of instruments over the canvas. */
  async function expectView(view: View, flying = false) {
    await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', view);
    await expect(page.locator('[role=tab][aria-selected=true]')).toHaveId(view + '-tab');
    await expect(page.locator('[role=tab][tabindex="0"]')).toHaveId(view + '-tab');
    await expect(page.locator('[role=tabpanel]:not([hidden])')).toHaveId(view + '-panel');
    await expect(page.locator('[role=tabpanel]:not([inert])')).toHaveId(view + '-panel');
    await expect(flight('strip')).toBeVisible({ visible: view === 'starship' && flying });
    await expect(gallery).toBeVisible({ visible: view === 'starship' && !flying });
    await expect(page.locator('.earth-readout')).toBeVisible({ visible: view === 'earth' });
    await expect(page.locator('#status-bar')).toBeVisible({ visible: view === 'solar' || (view === 'starship' && !flying) });
    // Only the camera's owner writes its distance. A chase camera sits within a few kilometres.
    if (view === 'starship' && flying) await expect(range).toHaveText(/^Range · \d{1,2} km$/);
    if (view === 'earth') await expect(range).toHaveText(/^Earth clearance/);
  }
  return { flight, tab, fly, gallery, range, expectView, errors };
}

const visits = (page: Page) => page.evaluate(() => history.length);

/** Follow Jupiter from a chosen distance, then launch Hyperion from the Starship tab. */
async function flyFromJupiter(page: Page) {
  const app = await open(page);
  const { flight, tab, fly, range, expectView } = app;
  await page.locator('#body-list').selectOption('jupiter');
  await page.locator('#follow-body').press('Enter');
  await page.locator('#space-canvas').press('+');
  const focus = page.locator('#status-focus');
  await expect(focus).toHaveText('Following · Jupiter');
  await expect(range).toHaveText(/^Range · [\d.]+ AU$/);
  const solarRange = (await range.textContent())!;
  const entries = await visits(page);
  await tab('starship').click();
  await expectView('starship');
  // Without a ship the camera stays put until something launches.
  await expect(range).toHaveText(solarRange);
  await fly('Hyperion').click();
  await expect(flight('callsign')).toHaveText('HYPERION', { timeout: 40_000 });
  await expectView('starship', true);
  expect(await visits(page)).toBe(entries + 1);

  const elapsed = flight('elapsed');
  return {
    ...app, focus,
    async advances() {
      const then = await elapsed.textContent();
      await expect(elapsed).not.toHaveText(then!, { timeout: 20_000 });
    },
    async expectSolarPose() {
      await expectView('solar', true);
      await expect(focus).toHaveText('Following · Jupiter');
      await expect(range).toHaveText(solarRange);
      await expect(page.locator('#body-list')).toHaveValue('jupiter');
    },
  };
}

test('Pilot to Solar and back through history, retaining burn and isolating controls', async ({ page }) => {
  const { flight, tab, focus, range, advances, expectSolarPose, errors } = await flyFromJupiter(page);
  const canvas = page.locator('#space-canvas');
  const visor = page.locator('#pilot-hud');
  const pilotActive = async () => {
    await expect(canvas).toHaveAttribute('data-workspace', 'starship');
    await expect(visor).toBeVisible();
    await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
    await expect(flight('pilot-exit')).toBeVisible();
    await expect(focus).toHaveText('Pilot view · Hyperion');
    await expect(range).toHaveText('Pilot view');
  };
  const pilotHidden = async () => {
    await expect(visor).toBeHidden();
    await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'false');
    await expect(flight('pilot-exit')).toBeHidden();
  };
  await page.locator('[data-burn="0.38"]').click();
  await flight('pilot').click();
  await pilotActive();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await tab('solar').click();
  await expectSolarPose();
  await pilotHidden();
  const heading = await flight('heading').inputValue();
  await flight('pilot').evaluate(el => (el as HTMLElement).click());
  await canvas.press('x');
  await canvas.press('q');
  await advances();
  await expectSolarPose();
  await pilotHidden();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await expect(flight('heading')).toHaveValue(heading);
  await page.goBack();
  await pilotActive();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await page.goForward();
  await expectSolarPose();
  await pilotHidden();
  await tab('starship').click();
  await pilotActive();
  await tab('earth').click();
  await expect(canvas).toHaveAttribute('data-workspace', 'earth');
  await pilotHidden();
  await expect(range).toHaveText(/^Earth clearance/);
  await tab('starship').click();
  await pilotActive();
  await expect(flight('live-g')).toHaveText('0.00 g');
  await flight('pilot-exit').click();
  await pilotHidden();
  await expect(flight('chase')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
