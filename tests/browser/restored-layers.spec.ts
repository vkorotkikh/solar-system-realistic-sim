import { test, expect, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

// These layers vanished without a test noticing in the 2026-02-23 refactor (04e99a4).
// Report: agent-notes/MAIN_JS_REMOVAL_REPORT_04e99a4_2026-11-08.md
test.describe.configure({ timeout: 150_000 });
test.beforeEach(({ browserName }) => { test.skip(browserName !== 'chromium', 'Needs the rendered app; real WebGL runs in Chromium'); });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

async function openApp(page: Page) {
  const origin = `http://127.0.0.1:${process.env.UI_TEST_PORT || '4175'}`;
  // Same-origin assets only, so CelesTrak and the backend are unreachable. The large
  // Moon and Mars maps are not needed to check the wiring.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/textures/surfaces/')) return route.abort();
    return route.continue();
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 120_000 });
  return errors;
}

const bodyCount = async (page: Page) => Number((await page.locator('#status-bodies').textContent())!.replace(/\D/g, ''));
const flip = (page: Page, id: string) => page.locator(`label:has(#${id})`).click();

test('moons, belts and satellites switches show and hide their layers', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('summary[aria-controls="display-controls"]').click();
  for (const id of ['toggle-moons', 'toggle-asteroids', 'toggle-kuiper']) await expect(page.locator(`#${id}`)).toBeChecked();
  await expect(page.locator('#toggle-earth-satellites')).not.toBeChecked();
  await expect(page.locator('#body-match-count')).toHaveText('433 bodies');
  await expect(page.locator('#status-moons')).toBeHidden(); // today is inside the fitted years

  await flip(page, 'toggle-moons');
  await expect(page.locator('#body-match-count')).toHaveText('10 bodies');
  await flip(page, 'toggle-moons');
  await expect(page.locator('#body-match-count')).toHaveText('433 bodies');

  const all = await bodyCount(page);
  await flip(page, 'toggle-asteroids');
  await expect.poll(() => bodyCount(page)).toBeLessThan(all);
  await flip(page, 'toggle-asteroids');
  await flip(page, 'toggle-kuiper');
  await expect.poll(() => bodyCount(page)).toBe(all - 5_000);
  await flip(page, 'toggle-kuiper');
  await expect.poll(() => bodyCount(page)).toBe(all);

  await page.locator('#body-search').fill('Europa');
  await page.locator('#body-list').selectOption({ label: 'Europa · Moon' });
  await page.locator('#focus-body').click();
  await expect(page.locator('#status-focus')).toHaveText('Focused · Europa');

  // CelesTrak is blocked here, so this also exercises the built-in fallback orbits.
  let downloads = 0;
  page.on('request', request => { if (new URL(request.url()).hostname === 'celestrak.org') downloads++; });
  await expect(page.locator('#status-satellites')).toBeHidden();
  await flip(page, 'toggle-earth-satellites');
  await expect(page.locator('#toggle-earth-satellites')).toBeChecked();
  await expect(page.locator('#status-satellites')).toHaveText(/^Earth satellites · sample orbits, not current data \(/);
  await page.waitForTimeout(1_000);
  expect(errors).toEqual([]);
  await flip(page, 'toggle-earth-satellites');
  await expect(page.locator('#status-satellites')).toBeHidden();
  const firstAttempt = downloads;
  expect(firstAttempt).toBeGreaterThan(0);
  await flip(page, 'toggle-earth-satellites');
  await expect.poll(() => downloads).toBeGreaterThan(firstAttempt);
  await expect(page.locator('#status-satellites')).toHaveText(/^Earth satellites · sample orbits/);
  expect(errors).toEqual([]);
});

test('moons outside the fitted years say so in the status bar', async ({ page }) => {
  // The page starts at the wall clock: start it in 2060, past the fits' 2000 to 2050 span.
  await page.addInitScript(() => {
    const realNow = Date.now;
    const shift = Date.UTC(2060, 0, 1) - realNow();
    Date.now = () => realNow() + shift;
  });
  const errors = await openApp(page);
  await expect(page.locator('#status-moons')).toHaveText('Moons · 419 approximate, 4 hidden · fits cover 2000–2050');
  await page.locator('summary[aria-controls="display-controls"]').click();
  await flip(page, 'toggle-moons');
  await expect(page.locator('#status-moons')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Moon quick views and the mission planner work without a backend', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('summary[aria-controls="navigation-controls"]').click();
  await page.locator('#focus-moon-llo').click();
  await expect(page.locator('#toggle-realistic-scale')).toBeChecked();
  await expect(page.locator('#status-focus')).toHaveText('Following · Moon');
  await expect(page.locator('#status-zoom')).toHaveText(/^Range · 18\d\d km$/);

  await page.locator('summary[aria-controls="planner-controls"]').click();
  await expect(page.locator('#planner-from')).toHaveValue('earth');
  await expect(page.locator('#planner-to')).toHaveValue('mars');
  await expect(page.locator('#status-route')).toBeHidden();
  await page.locator('#plan-optimal').click();
  await expect(page.locator('#planner-output')).toContainText('Route: Earth -> Mars', { timeout: 30_000 });
  await expect(page.locator('#planner-output')).toContainText('offline fallback');
  await expect(page.locator('#status-route')).toHaveText('Route: Earth -> Mars');
  await page.locator('#clear-route').click();
  await expect(page.locator('#planner-output')).toHaveText('No plotted route.');
  await expect(page.locator('#status-route')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a browser deadline ends planning and removes the previous route', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('summary[aria-controls="planner-controls"]').click();
  await page.locator('#plan-direct').click();
  await expect(page.locator('#status-route')).toHaveText('Route: Earth -> Mars', { timeout: 30_000 });

  // Leave the second fetch pending so the client's own timeout aborts a native request.
  await page.route('**/trajectory/plan', () => {});
  await page.locator('#plan-direct').click();
  await expect(page.locator('#planner-output')).toContainText('browser deadline', { timeout: 25_000 });
  await expect(page.locator('#status-route')).toBeHidden();
  expect(errors).toEqual([]);
});
