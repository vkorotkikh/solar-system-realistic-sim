import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.use({ viewport: { width: 1152, height: 720 } });
test.skip(({ browserName }) => browserName !== 'chromium', 'This test needs the real WebGL scene');
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function openAirlock(page: Page, view: 'kite-room' | 'kite-walk') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.goto(`/?flight=kite&aboard=${view}&deck=3&renderScale=0.5&maxPixelRatio=1`);
  return errors;
}

test('cycle the D03 airlock, pause across camera changes and reset on leaving inspection', async ({ page }) => {
  const errors = await openAirlock(page, 'kite-room');
  const cycle = page.locator('#aboard-kite-cycle');
  const status = page.locator('#aboard-kite-cycle-status');
  const progress = page.locator('#aboard-kite-cycle-progress');
  const fraction = () => progress.evaluate((bar: HTMLProgressElement) => bar.value);
  const section = page.locator('#aboard-kite-section');
  const decks = page.locator('#aboard-levels');
  const pause = page.locator('#aboard-pause');
  const ready = async () => {
    await expect(cycle).toHaveText('Cycle airlock');
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute('data-state', 'ready');
    await expect(status).toHaveText('Inner hatch open');
    await expect(progress).toHaveJSProperty('value', 0);
  };
  const start = async () => {
    await cycle.click();
    await expect(cycle).toHaveText('Reset cycle');
    await expect(status).toHaveAttribute('data-state', 'running');
    await expect.poll(fraction).toBeGreaterThan(0);
  };

  await expect(cycle).toBeVisible({ timeout: 80_000 });
  await ready();
  await start();
  await pause.click();
  await expect(page.locator('#aboard-running')).toHaveText('Paused');
  await expect(status).toContainText('Paused');
  const held = await fraction();
  await section.selectOption({ label: 'Inside airlock' });
  await expect(section).toHaveValue('Inside airlock');
  // Give the paused scene a full redraw before comparing its exact progress.
  await page.evaluate(async () => {
    await new Promise<number>(requestAnimationFrame);
    await new Promise<number>(requestAnimationFrame);
  });
  expect(await fraction()).toBe(held);
  await pause.click();
  await expect(status).toContainText('Outer hatch open', { timeout: 35_000 });
  await expect(status).toContainText('Decontaminating', { timeout: 35_000 });
  await expect(status).toHaveAttribute('data-state', 'complete', { timeout: 20_000 });
  await expect(status).toContainText('Cycle complete');
  await expect(progress).toHaveJSProperty('value', 1);

  await start();
  await cycle.click();
  await ready();
  await decks.getByRole('button', { name: /Medbay/ }).click();
  await expect(cycle).toBeHidden();
  await expect(section).toHaveValue('Room view');
  await decks.getByRole('button', { name: /Airlock and armoury/ }).click();
  await ready();
  await start();
  await page.locator('#aboard-kite-enter').click();
  await expect(page.locator('#aboard-kite-walk')).toHaveAttribute('data-deck', '3');
  await expect(cycle).toBeHidden();
  await expect(status).toBeHidden();
  await page.locator('#aboard-kite-leave').click();
  await ready();
  expect(errors).toEqual([]);
});

test('walk into the D03 wash zone, stay inside through decontamination and return to the stairs', async ({ page }) => {
  const errors = await openAirlock(page, 'kite-walk');
  const wash = page.locator('#aboard-kite-wash');
  const route = page.locator('#aboard-kite-route');
  const pause = page.locator('#aboard-pause');
  const hold = async (key: 'w' | 's', until: () => Promise<unknown>) => {
    await page.locator('#aboard-canvas').focus();
    await page.keyboard.down(key);
    try {
      await until();
    } finally {
      await page.keyboard.up(key);
    }
  };

  await expect(wash).toBeVisible({ timeout: 80_000 });
  await expect(wash).toHaveText('Decontaminate');
  await expect(wash).toBeDisabled();
  await expect(page.locator('#aboard-kite-cycle')).toBeHidden();
  // Check each frame so the walker stops inside the yellow floor markings.
  await hold('w', () => page.waitForFunction(() => !!document.querySelector('#aboard-kite-wash:enabled')));
  await wash.click();
  await expect(wash).toBeDisabled();
  // A backward step here would leave the wash zone and lose the completion message.
  await hold('s', () => expect(route).toContainText('Decontaminating', { timeout: 15_000 }));
  await expect(route).toContainText('Outer hatch sealed');
  await pause.click();
  await expect(page.locator('#aboard-running')).toHaveText('Paused');
  await expect(wash).toBeDisabled();
  await pause.click();
  await expect(route).toContainText('Decontaminating');
  await expect(route).toContainText('Decontamination complete', { timeout: 20_000 });
  await expect(wash).toBeEnabled();
  await hold('s', () => expect(page.locator('#aboard-kite-stops [data-stop="2"]')).toBeEnabled({ timeout: 25_000 }));
  await expect(route).not.toContainText('Decontamination complete');
  await expect(wash).toBeDisabled();
  await page.locator('#aboard-exit').click();
  await expect(page.locator('#aboard')).toHaveCount(0);
  expect(errors).toEqual([]);
});
