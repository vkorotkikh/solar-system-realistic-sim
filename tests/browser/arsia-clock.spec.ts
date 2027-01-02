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
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
  await page.goto('/?flight=arsia&view=map&uiWidth=500&uiHeight=600&renderScale=0.5&maxPixelRatio=1');
  const flight = (id: string) => page.locator('#flight-' + id);
  await expect(flight('map-key')).toBeVisible({ timeout: 80_000 });
  const session = page.locator('#session-label');
  await expect(session).toHaveText('Simulation · Flight 60×');
  await flight('rate').selectOption('10');
  await expect(session).toHaveText('Simulation · Flight 10×');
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

test('solar inspection restores the full slider without advancing or reanchoring a held burn', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
  await page.goto('/?flight=hyperion&view=map&uiWidth=500&uiHeight=600&renderScale=0.5&maxPixelRatio=1');
  const f = (id: string) => page.locator('#flight-' + id);
  const slider = page.locator('#time-scale');
  const date = page.locator('#time-date');
  const play = page.locator('#toggle-play');
  const inspect = f('inspect-sun');
  await expect(f('map-key')).toBeVisible({ timeout: 80_000 });
  await f('rate').selectOption('10');
  await f('brakes').click();
  await expect(f('state')).toHaveText('Braking');
  await f('pause').press('Enter');
  await expect(f('state')).toHaveText('Paused');
  const snapshot = () => page.evaluate(() => ({
    date: document.querySelector('#time-date')!.textContent,
    propellant: document.querySelector<HTMLProgressElement>('#flight-propellant')!.value,
    readings: ['elapsed', 'live-g', 'live-altitude', 'live-speed', 'live-radial', 'scale']
      .map(id => document.querySelector('#flight-' + id)!.textContent),
  }));
  const before = await snapshot();
  await inspect.click();
  await expect(slider).toBeEnabled();
  await expect(f('strip')).toBeHidden();
  await expect(f('fleet')).toBeHidden();
  await expect(inspect).toHaveText('Return to Hyperion');
  await expect(page.locator('#status-focus')).toContainText('Sun');
  await page.clock.setFixedTime(new Date('2026-09-21T12:00:00Z'));
  await page.locator('#now-time').click();
  await expect(date).toHaveText('2026-09-21');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', '-120.0 d/s');
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await play.press('Enter');
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  // Resume updates the button synchronously. The date waits for the Sun to
  // render, which can take several seconds on software WebGL.
  await expect.poll(async () => Date.parse((await date.textContent())!), { timeout: 30_000 })
    .toBeLessThan(Date.parse('2026-09-21'));
  await inspect.click();
  await expect(f('map')).toHaveAttribute('aria-pressed', 'true');
  await expect(f('state')).toHaveText('Paused');
  await expect(f('brakes')).toHaveAttribute('aria-pressed', 'true');
  await expect(f('rate')).toHaveValue('10');
  await expect(slider).toBeDisabled();
  expect(await snapshot()).toEqual(before);
  await f('pause').press('Enter');
  await expect(f('state')).toHaveText('Braking');
  await expect.poll(async () => (await snapshot()).propellant).toBeLessThan(before.propellant);
  await f('end').click();
  await expect(page.locator('#session-label')).toHaveText(/^Simulation · -\d+(\.\d)? d\/s$/);
  await expect(slider).toBeEnabled();
  await expect(slider).toHaveValue('0');
  expect(errors).toEqual([]);
});

test('an impact pauses the clock only until the wreck is left', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  test.setTimeout(150_000);
  await page.goto('/?flight=arsia&view=map&uiWidth=500&uiHeight=600&renderScale=0.5&maxPixelRatio=1');
  const flight = (id: string) => page.locator('#flight-' + id);
  const session = page.locator('#session-label');
  await expect(flight('map-key')).toBeVisible({ timeout: 80_000 });
  await flight('heading').selectOption('retrograde');
  await flight('rate').selectOption('600');
  await flight('max-burn').click();
  await expect(flight('state')).toHaveText('Impact', { timeout: 60_000 });
  await expect(session).toHaveText('Paused');
  await flight('inspect-sun').click();
  await expect(session).toHaveText('Simulation · +4.0 d/s');
  await flight('inspect-sun').click();
  await expect(flight('state')).toHaveText('Impact');
  await expect(session).toHaveText('Paused');
  await flight('reset').click();
  await expect(flight('state')).toHaveText('Coasting');
  await expect(session).toHaveText('Simulation · Flight 600×');
});
