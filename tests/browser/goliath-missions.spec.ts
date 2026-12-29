import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ viewport: { width: 1152, height: 720 }, deviceScaleFactor: software ? .5 : 1 });

test('aim on Earth and breach the ship from the boarding pod offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL missions');
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const range = resolve('backend/shipyard/Martian/assault-carrier/goliath-range.html');
  await page.goto(pathToFileURL(range).href);
  const scenario = page.locator('#scenario');
  const heading = page.locator('#hud-heading');
  const ammo = page.locator('#hud-ammo');
  const posture = page.locator('#house-posture');
  const objective = page.locator('#mission-objective');
  const interact = page.locator('#interact');
  const reset = page.locator('#reset');

  await test.step('Start in the Earth visor and turn with the mouse before capture', async () => {
    await expect(objective).toHaveText('Breach the gate', { timeout: 45_000 });
    await expect(page.locator('#house-left')).toHaveText('8');
    await expect(scenario).toHaveValue('earth');
    await expect(page.locator('.goliath-hud')).toHaveAttribute('data-view', 'visor');
    await expect(interact).toBeHidden();
    await expect(ammo).toHaveText('50');
    await expect(heading).toHaveText('000°');
    await page.mouse.move(576, 360);
    await page.mouse.move(680, 360, { steps: 3 });
    await expect(heading).not.toHaveText('000°');
    const offset = await page.locator('#hud-reticle').evaluate(el => {
      const box = el.getBoundingClientRect();
      return Math.hypot(box.left + box.width / 2 - innerWidth / 2, box.top + box.height / 2 - innerHeight / 2);
    });
    expect(offset).toBeLessThan(1);
  });

  await test.step('Peek from a planted stance while aiming, then return to center', async () => {
    await page.mouse.down({ button: 'right' });
    await page.keyboard.down('q');
    await expect(posture).toHaveText('Standing · Lean left');
    await expect(page.locator('#hud-speed')).toHaveText('0.0');
    await expect(page.locator('#mission-radio')).toBeVisible();
    await page.keyboard.up('q');
    await page.mouse.up({ button: 'right' });
    await expect(posture).toHaveText('Standing');
  });

  await test.step('Click to fire and capture the pointer, then release and reset', async () => {
    await page.mouse.click(680, 360);
    await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('range');
    await expect(ammo).toHaveText('49');
    await page.keyboard.press('x');
    await expect(posture).toHaveText('Crouched');
    await page.keyboard.press('Escape');
    await reset.click();
    await expect(posture).toHaveText('Standing');
    await expect(heading).toHaveText('000°');
    await expect(ammo).toHaveText('50');
    await expect(page.locator('#house-health')).toHaveText('100');
    await expect(page.locator('#mission-armor')).toHaveText('100');
  });

  await test.step('Reach the sealed hull, breach with E and walk onto the deck', async () => {
    await scenario.selectOption('ship');
    await expect(objective).toHaveText('Breach the hull', { timeout: 45_000 });
    await expect(page).toHaveURL(/#ship$/);
    await expect(interact).toBeVisible();
    await page.keyboard.down('e');
    await expect(posture).toHaveText('Standing · Lean right');
    await page.keyboard.up('e');
    await expect(posture).toHaveText('Standing');
    await expect(interact).toBeVisible();
    await expect(objective).toHaveText('Breach the hull');
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await expect(page.locator('#mission-range')).toHaveText(/^0\.\d m$/, { timeout: 30_000 });
    // Holding forward against the closed door should stop the suit.
    await expect(page.locator('#hud-speed')).toHaveText('0.0', { timeout: 30_000 });
    await page.keyboard.up('w');
    await expect(objective).toHaveText('Breach the hull');
    await page.keyboard.press('e');
    await expect(objective).toHaveText('Board the ship');
    await expect(interact).toBeHidden();
    await page.keyboard.down('w');
    await expect(objective).toHaveText('Clear the deck', { timeout: 20_000 });
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    await reset.click();
    await expect(objective).toHaveText('Breach the hull');
    await expect(interact).toBeVisible();
    await expect(scenario).toHaveValue('ship');
  });
  expect(errors).toEqual([]);
});
