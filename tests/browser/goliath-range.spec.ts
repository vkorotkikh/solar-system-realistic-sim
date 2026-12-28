import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ hasTouch: true, deviceScaleFactor: software ? .5 : 1 });

test('walk, change views and fire all three weapons in the offline Goliath range', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL training range');
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const range = resolve('backend/shipyard/Martian/assault-carrier/goliath-range.html');
  await page.goto(pathToFileURL(range).href);
  const canvas = page.locator('canvas');
  const view = page.locator('#view');
  const weapon = page.locator('#hud-weapon');
  const ammo = page.locator('#hud-ammo');
  const kills = page.locator('#hud-kills');
  const drone = page.locator('[data-target="0"]');
  const fire = page.locator('#fire');
  const speed = page.locator('#hud-speed');
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect(drone).toHaveAttribute('data-health', '100', { timeout: 30_000 });
  await expect(weapon).toContainText(/wrist/i);
  await expect(ammo).toHaveText('90');
  await expect(kills).toHaveText('00');

  await test.step('Switch from chase to the visor and back', async () => {
    // Sample the scene beneath the HUD during the draw frame, before WebGL discards it.
    const frame = () => canvas.evaluate((source: HTMLCanvasElement) => new Promise<number[]>(resolve => {
      requestAnimationFrame(() => {
        const sample = document.createElement('canvas');
        sample.width = sample.height = 32;
        const ctx = sample.getContext('2d')!;
        ctx.drawImage(source, 0, 0, 32, 32);
        const { data } = ctx.getImageData(0, 0, 32, 32);
        resolve(Array.from(data.filter((_, i) => i % 4 === 0)));
      });
    }));
    await expect(view).toHaveAttribute('aria-pressed', 'false');
    const chase = await frame();
    await page.keyboard.press('v');
    await expect(view).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.goliath-hud')).toHaveAttribute('data-view', 'visor');
    const visor = await frame();
    for (const pixels of [chase, visor]) expect(Math.max(...pixels) - Math.min(...pixels)).toBeGreaterThan(30);
    expect(visor.filter((value, i) => Math.abs(value - chase[i]) > 15).length).toBeGreaterThan(100);
    await view.click();
    await expect(view).toHaveAttribute('aria-pressed', 'false');
  });

  await test.step('Damage the central drone, reload and finish it with a missile', async () => {
    await fire.click();
    await expect(ammo).toHaveText('89');
    await expect(drone).toHaveAttribute('data-health', '82');
    await page.keyboard.press('r');
    await expect(page.locator('#hud-reload')).toContainText(/reload/i);
    await expect(ammo).toHaveText('90', { timeout: 40_000 });
    await page.locator('[data-weapon="rifle"]').click();
    await expect(weapon).toContainText(/rifle/i);
    await expect(ammo).toHaveText('24');
    await canvas.click();
    await expect(ammo).toHaveText('23');
    await expect(drone).toHaveAttribute('data-health', '40');
    await page.keyboard.press('3');
    await expect(weapon).toContainText(/missile/i);
    await expect(ammo).toHaveText('04');
    await fire.click();
    await expect(ammo).toHaveText('03');
    await expect(kills).toHaveText('01', { timeout: 30_000 });
  });

  await test.step('Move, then reset and fire through the visor on a phone', async () => {
    await page.keyboard.down('w');
    await expect(speed).toHaveText(/[1-9]/);
    await page.keyboard.up('w');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#reset').tap();
    await expect(speed).toHaveText('0.0');
    await expect(kills).toHaveText('00');
    await expect(drone).toHaveAttribute('data-health', '100');
    await expect(weapon).toContainText(/wrist/i);
    await expect(ammo).toHaveText('90');
    await view.tap();
    await expect(view).toHaveAttribute('aria-pressed', 'true');
    await expect(ammo).toBeInViewport({ ratio: .99 });
    await expect(fire).toBeInViewport({ ratio: .99 });
    await fire.tap();
    await expect(drone).toHaveAttribute('data-health', '82');
  });
  expect(errors).toEqual([]);
});
