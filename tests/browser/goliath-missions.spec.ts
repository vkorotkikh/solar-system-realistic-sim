import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ viewport: { width: 1152, height: 720 }, deviceScaleFactor: software ? .5 : 1 });

test('land with an ally on Earth and board through an automatic hull breach offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL missions');
  // Ground movement advances by at most 100 ms per rendered frame.
  // The plaza crossing alone needs over 110 frames on software WebGL.
  test.setTimeout(software ? 480_000 : 180_000);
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
  const ally = page.locator('#mission-ally');
  const speed = page.locator('#hud-speed');
  const inspector = page.locator('#squad-inspector');

  await test.step('Look around inside the Chariot and wait for the ramp', async () => {
    await expect(objective).toHaveText('Final approach', { timeout: 60_000 });
    await expect(page.locator('#house-left')).toHaveText('8');
    await expect(scenario).toHaveValue('earth');
    await expect(page.locator('.goliath-hud')).toHaveAttribute('data-view', 'visor');
    await expect(interact).toBeHidden();
    await expect(ally).toBeVisible();
    await expect(ally).toHaveText('100');
    await expect(ammo).toHaveText('50');
    await expect(heading).toHaveText('000°');
    await page.keyboard.down('w');
    await page.mouse.move(576, 360);
    await page.mouse.move(680, 360, { steps: 3 });
    await expect(heading).not.toHaveText('000°');
    await expect(speed).toHaveText('0.0');
    await page.keyboard.up('w');
    const offset = await page.locator('#hud-reticle').evaluate(el => {
      const box = el.getBoundingClientRect();
      return Math.hypot(box.left + box.width / 2 - innerWidth / 2, box.top + box.height / 2 - innerHeight / 2);
    });
    expect(offset).toBeLessThan(1);
    await expect(objective).toHaveText('Ramp lowering', { timeout: 50_000 });
    await expect(objective).toHaveText('Breach the gate', { timeout: 30_000 });
    await expect(speed).toHaveText('0.0');
    await expect(interact).toBeHidden();
  });

  await test.step('Peek while aiming and read the radio call from the ally', async () => {
    await page.mouse.down({ button: 'right' });
    await page.keyboard.down('q');
    await expect(posture).toHaveText('Standing · Lean left');
    await expect(speed).toHaveText('0.0');
    await expect(page.locator('#mission-radio')).toBeVisible();
    await expect(page.locator('#mission-unit')).toHaveText('Goliath 2');
    await expect(page.locator('#mission-message')).toContainText(/ramp/i);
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
    await expect(objective).toHaveText('Final approach', { timeout: 30_000 });
    await expect(posture).toHaveText('Standing');
    await expect(heading).toHaveText('000°');
    await expect(ammo).toHaveText('50');
    await expect(page.locator('#house-health')).toHaveText('100');
    await expect(page.locator('#mission-armor')).toHaveText('100');
    await expect(ally).toHaveText('100');
  });

  await test.step('Cross the plaza with a moving ally and breach the gate with F', async () => {
    await expect(objective).toHaveText('Breach the gate', { timeout: 60_000 });
    await page.keyboard.press('F2');
    await expect(page.locator('#diagnostics')).toHaveAttribute('aria-pressed', 'true');
    await expect(inspector).toBeVisible();
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await expect(inspector).toHaveAttribute('data-wing-travel', /^[1-9]\d*\.\d$/, { timeout: 30_000 });
    await expect(interact).toBeVisible({ timeout: software ? 180_000 : 30_000 });
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    await expect(inspector).toHaveAttribute('data-wing-shots', /^[1-9]\d*$/);
    await expect(interact).toHaveText('F · Breach gate');
    await expect(speed).toHaveText('0.0');
    await page.keyboard.press('e');
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => done())));
    await expect(objective).toHaveText('Breach the gate');
    await page.keyboard.press('f');
    await expect(interact).toBeHidden();
    await expect(objective).toHaveText('Enter the facility', { timeout: 20_000 });
    await expect(ammo).toHaveText('50');
    await page.keyboard.press('F2');
    await expect(inspector).toBeHidden();
  });

  await test.step('Wait for the pod to attach and blow the hull, then walk onto the deck', async () => {
    await scenario.selectOption('ship');
    await expect(page).toHaveURL(/#ship$/);
    await expect(objective).toHaveText(/Approaching hull|Collar locked|Arming charges/, { timeout: 60_000 });
    await expect(interact).toBeHidden();
    await expect(ally).toHaveText('100');
    await expect(objective).toHaveText('Board the ship', { timeout: 45_000 });
    await expect(interact).toBeHidden();
    await page.keyboard.down('e');
    await expect(posture).toHaveText('Standing · Lean right');
    await page.keyboard.up('e');
    await expect(posture).toHaveText('Standing');
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await expect(objective).toHaveText('Clear the deck', { timeout: software ? 60_000 : 20_000 });
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    await reset.click();
    await expect(objective).toHaveText(/Approaching hull|Collar locked|Arming charges/, { timeout: 30_000 });
    await expect(interact).toBeHidden();
    await expect(ally).toHaveText('100');
    await expect(scenario).toHaveValue('ship');
  });
  expect(errors).toEqual([]);
});
