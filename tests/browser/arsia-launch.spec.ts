import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('turn Kite, fly out of the ventral bay and follow both ships on touch', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });

  await page.goto('/?flight=arsia&view=bay&renderScale=0.5&maxPixelRatio=1');
  const strip = page.getByRole('group', { name: 'Flight instruments' });
  const button = (name: string) => strip.getByRole('button', { name, exact: true });
  const status = page.locator('#flight-bay-status');
  const detail = page.locator('#flight-bay-detail');
  const range = page.locator('#flight-kite-range');
  await expect(status).toBeVisible({ timeout: 80_000 });
  await expect(status).toHaveText('Pressurized');
  await expect(button('Rear hangar')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Launch Kite')).toBeHidden();
  await expect(button('Follow Kite')).toBeHidden();
  const rate = strip.getByRole('combobox', { name: 'Flight speed in hangar view' });
  await rate.selectOption('600');
  await button('Recover air').tap();
  await button('Open doors').tap();
  await button('Turn Kite').tap();
  await expect(status).toHaveText('Kite aligned');
  await expect(detail).toHaveText('90.0° pitch · 0.0°/s');
  await expect(button('Retrieve Kite')).toBeEnabled();
  await expect(page.locator('#flight-heading')).toBeDisabled();
  await expect(strip).toBeInViewport({ ratio: 0.99 });

  // The follow camera becomes available on ignition, while door closure
  // remains interlocked until the entire corvette clears the hull.
  await rate.selectOption('1');
  await button('Launch Kite').tap();
  await expect(status).toHaveText('Kite departing');
  await expect(detail).toHaveText(/m out · .* m\/s/);
  const helm = page.locator('#flight-kite-helm');
  await expect(helm).toBeHidden();
  await expect(button('Close doors')).toBeHidden();
  await expect(button('Retrieve Kite')).toBeHidden();
  await expect(page.locator('#flight-kite-state')).toHaveText('Kite in flight');
  await button('Follow Kite').tap();
  await expect(button('Follow Kite')).toHaveAttribute('aria-pressed', 'true');
  await rate.selectOption('10');
  await expect(status).toHaveText('Kite launched', { timeout: 25_000 });
  await expect(button('Launch Kite')).toBeHidden();
  await expect(button('Close doors')).toBeEnabled();
  await expect(helm).toBeInViewport({ ratio: .99 });
  await expect(range).toBeInViewport({ ratio: 0.99 });
  const rangeMetres = async () => {
    const [value, unit] = (await range.innerText()).split(' ');
    expect(['m', 'km']).toContain(unit);
    return Number(value) * (unit === 'km' ? 1000 : 1);
  };
  const initialRange = await rangeMetres();
  expect(initialRange).toBeGreaterThan(0);
  await expect.poll(rangeMetres).toBeGreaterThan(initialRange);

  await button('Rear hangar').tap();
  await expect(button('Rear hangar')).toHaveAttribute('aria-pressed', 'true');
  await rate.selectOption('600');
  await button('Close doors').tap();
  await button('Refill bay').tap();
  await expect(status).toHaveText('Pressurized', { timeout: 25_000 });
  await button('Follow ship').tap();
  await expect(page.locator('#flight-chase')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#flight-heading')).toBeEnabled();
  await expect(status).toBeHidden();
  await expect(range).toBeVisible();
  await expect(button('Follow Kite')).toBeVisible();
  await button('Pause').tap();
  await page.locator('#panel-toggle').tap();
  await page.locator('#flight-aft').tap();
  await page.locator('#flight-heading').selectOption('manual');
  await page.locator('[data-steer="q"]').tap();
  await expect(page.locator('#flight-roll')).toHaveText('5.0° left');
  await page.locator('[data-steer="a"]').tap();
  await expect(page.locator('#flight-turn')).toHaveText('5.1°');
  await page.locator('#panel-close').tap();
  await button('Follow Kite').tap();
  await expect(button('Follow Kite')).toHaveAttribute('aria-pressed', 'true');
  const handoffTime = await page.locator('#flight-elapsed').innerText();
  await helm.tap();
  await expect(page.locator('#flight-callsign')).toHaveText('KITE', { timeout: 35_000 });
  await expect(page.locator('#pilot-hud')).toBeVisible();
  await expect(page.locator('#flight-pilot')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#flight-state')).toHaveText('Paused');
  await expect(page.locator('#flight-elapsed')).toHaveText(handoffTime);
  await expect(page.locator('#flight-heading')).toHaveValue('manual');
  await expect(page.locator('#flight-bay')).toBeHidden();
  await expect(page).toHaveURL(/flight=kite/);
  expect(errors).toEqual([]);
});
