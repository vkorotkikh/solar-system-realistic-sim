import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 210_000 });
test.use({ viewport: { width: 1152, height: 720 } });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function launch(page: Page, view: 'map' | 'ship') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
  await page.goto(`/?flight=arsia&view=${view}&renderScale=0.5&maxPixelRatio=1`);
  const strip = page.getByRole('group', { name: 'Flight instruments' });
  const button = (name: string) => strip.getByRole('button', { name, exact: true });
  const target = strip.getByRole('combobox', { name: 'Destination' });
  const phase = strip.locator('#flight-nav-phase');
  await expect(strip).toBeVisible({ timeout: 80_000 });
  await expect(target).toHaveValue('Earth');
  return { strip, button, target, phase, errors };
}

test('fly toward Earth, take control on the orbit map, resume and cut thrust', async ({ page }) => {
  const { strip, button, target, phase, errors } = await launch(page, 'map');
  const orbit = strip.locator('#flight-nav-orbit');
  const propellant = () => page.locator('#flight-propellant').evaluate((bar: HTMLProgressElement) => bar.value);
  await target.selectOption({ label: 'Venus' });
  await expect(orbit).toContainText('Low orbit');
  await page.locator('#flight-orbit-choice').selectOption('standard');
  await expect(orbit).toContainText('Parking');
  await target.selectOption({ label: 'Earth' });
  await expect(orbit).toContainText('Low orbit · 400 km');
  await page.locator('#flight-orbit-choice').selectOption('standard');
  await expect(orbit).toContainText('Geostationary');
  await expect(strip.locator('#flight-nav-range')).toHaveText(/\d/);
  await expect(page.locator('#flight-frame')).toHaveText('Mars orbit map');
  const startPropellant = await propellant();
  await button('Autopilot').click();
  await expect(target).toBeDisabled();
  await expect(phase).toContainText('Autopilot');
  const cruise = strip.getByRole('combobox', { name: 'Autopilot cruise acceleration' });
  await expect(cruise).toHaveValue('1');
  await cruise.selectOption('5');
  await expect(page.locator('#flight-acceleration')).toHaveValue('5');
  await page.locator('[data-burn="15"]').click();
  await expect(cruise).toHaveValue('15');
  await expect(phase).toContainText('Autopilot');
  await page.locator('#flight-rate').selectOption('600');
  await expect(strip.locator('#flight-live-g')).toHaveText(/[1-9]/, { timeout: 30_000 });

  // Take over with the clock stopped so any reset of flight state is observable.
  await button('Pause').click();
  await expect(strip.locator('#flight-state')).toHaveText('Paused');
  const elapsed = await strip.locator('#flight-elapsed').innerText();
  const remaining = await propellant();
  expect(remaining).toBeLessThan(startPropellant);
  await expect(page.locator('#flight-frame')).toHaveText('Earth orbit map');
  await expect(strip.locator('#flight-target-key')).toBeVisible();
  await button('Take control').click();
  await expect(target).toBeEnabled();
  await expect(phase).toContainText('Manual');
  await expect(strip.locator('#flight-live-g')).toHaveText('0.00 g');
  await button('Resume autopilot').click();
  await expect(phase).toContainText('Autopilot');
  await expect(cruise).toHaveValue('15');
  await expect(strip.locator('#flight-elapsed')).toHaveText(elapsed);
  expect(await propellant()).toBe(remaining);

  await button('Resume').click();
  await expect(strip.locator('#flight-elapsed')).not.toHaveText(elapsed);
  await page.locator('#space-canvas').press('x');
  await expect(button('Resume autopilot')).toBeVisible();
  await expect(strip.locator('#flight-live-g')).toHaveText('0.00 g');
  await page.locator('#flight-reset').click();
  await expect(button('Autopilot')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

  test('turn and brake from the ship HUD with the sidebar closed', async ({ page }) => {
    const { strip, button, target, phase, errors } = await launch(page, 'ship');
    await expect(page.locator('#panel-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(target).toBeInViewport({ ratio: 0.99 });
    await expect(strip).toBeInViewport({ ratio: 0.99 });
    await expect(button('Autopilot')).toBeInViewport({ ratio: 0.99 });
    // At 60× the maneuver can finish between taps on a slow renderer.
    await button('Pause').tap();
    await button('Auto turn').tap();
    await expect(strip.locator('#flight-nav-orbit')).toHaveText('Relative braking');
    await expect(phase).toContainText('Auto turn');
    await expect(button('Take control')).toBeInViewport({ ratio: 0.99 });
    await button('Take control').tap();
    await expect(button('Resume auto turn')).toBeInViewport({ ratio: 0.99 });
    await button('Resume auto turn').tap();
    await expect(phase).toContainText('Auto turn');
    await expect(strip).toBeInViewport({ ratio: 0.99 });
    await button('Resume').tap();
    expect(errors).toEqual([]);
  });
});
