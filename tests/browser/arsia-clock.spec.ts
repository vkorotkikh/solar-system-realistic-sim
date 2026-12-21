import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('Jump to now keeps the current flight, map and burn, then resumes from the new date', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
  await page.goto('/?flight=arsia&view=map&uiWidth=500&uiHeight=600&renderScale=0.5&maxPixelRatio=1');
  const flight = (id: string) => page.locator('#flight-' + id);
  await expect(flight('map-key')).toBeVisible({ timeout: 80_000 });
  await flight('rate').selectOption('10');
  await page.locator('[data-burn="0.38"]').click();
  await expect(flight('live-speed')).not.toHaveText('3.124 km/s');
  await flight('pause').press('Enter');
  await expect(flight('state')).toHaveText('Paused');
  const readings = ['elapsed', 'live-g', 'live-altitude', 'live-speed', 'live-radial', 'binding', 'propellant-mass', 'scale'];
  const snapshot = async () => Object.fromEntries(
    await Promise.all(readings.map(async id => [id, await flight(id).textContent()] as const))
  );
  const before = await snapshot();

  // Put the solar calendar well behind the ship's launch. A stale epoch would
  // leave the ship frozen on Resume until the clock caught up with the flight.
  await page.clock.setFixedTime(new Date('2026-09-21T12:00:00Z'));
  await page.locator('#now-time').click();
  await expect(page.locator('#time-date')).toHaveText('2026-09-21');
  await expect(flight('strip')).toBeVisible();
  await expect(flight('map')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('state')).toHaveText('Paused');
  await expect(flight('rate')).toHaveValue('10');
  await expect(page.locator('#time-scale')).toBeDisabled();
  expect(await snapshot()).toEqual(before);

  await flight('pause').press('Enter');
  await expect(flight('elapsed')).not.toHaveText(before.elapsed!);
  await expect(flight('live-speed')).not.toHaveText(before['live-speed']!);
  await expect(flight('live-g')).toHaveText('0.38 g');
  expect(errors).toEqual([]);
});
