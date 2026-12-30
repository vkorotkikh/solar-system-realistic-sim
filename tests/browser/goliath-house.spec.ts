import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ hasTouch: true, deviceScaleFactor: software ? .5 : 1 });

test('take cover, exchange fire and switch ranges in the offline Goliath house', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL training range');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const range = resolve('backend/shipyard/Martian/assault-carrier/goliath-range.html');
  await page.goto(pathToFileURL(range).href+'#house');
  const weapon = page.locator('#hud-weapon');
  const ammo = page.locator('#hud-ammo');
  const spares = page.locator('#hud-spares');
  const health = page.locator('#house-health');
  const cue = page.locator('#house-cue');
  const drone = page.locator('[data-target="0"]');
  const posture = page.locator('#house-posture');
  const crouch = page.locator('#crouch');
  const mode = page.locator('#mode');
  const speed = page.locator('#hud-speed');

  async function expectReady() {
    await expect(health).toHaveText('100', { timeout: 30_000 });
    await expect(cue).toBeVisible();
    await expect(page.locator('#house-time')).toHaveText('00:00');
    await expect(page.locator('#house-left')).toHaveText('5');
    await expect(page.locator('#view')).toHaveAttribute('aria-pressed', 'true');
    await expect(posture).toHaveText('Standing');
    await expect(weapon).toHaveText('Rifle');
    await expect(ammo).toHaveText('50');
    await expect(spares).toHaveText('6 spare mags');
    await expect(drone).toHaveAttribute('data-health', '100');
    await expect(speed).toHaveText('0.0');
  }

  await expectReady();
  await test.step('Inspect CQB, pause and adjust shared controls', async () => {
    const panel = page.locator('#squad-inspector');
    await page.keyboard.press('F2');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('aria-label', /CQB/);
    await page.keyboard.press('F2');
    await expect(panel).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#settings')).toBeVisible();
    await expect(page.locator('#sensitivity')).toHaveValue('3.91');
    await page.locator('#sensitivity').fill('1.25');
    await page.locator('#invert-y').check();
    await page.locator('#reduced-motion').check();
    await page.locator('#quality').selectOption('fast');
    await page.locator('#bindings').click();
    await expect(page.locator('#instructions')).toBeVisible();
    await page.keyboard.press('w');
    await page.keyboard.press('p');
    await expect(page.locator('#guide')).toBeHidden();
    await expectReady();
  });

  await test.step('Hit the exposed drone, reload in the visor and take return fire', async () => {
    // No intervening waits. Both inputs can arrive before the next draw.
    await page.keyboard.press('Enter');
    await page.keyboard.press('r');
    await expect(page.locator('#hud-reload')).toContainText(/reload/i);
    await expect(cue).toBeHidden();
    await expect(drone).toHaveAttribute('data-health', '58');
    await expect(ammo).toHaveText('50', { timeout: 30_000 });
    await expect(spares).toHaveText('5 spare mags');
    await expect(page.locator('#mission-armor')).toHaveText(/^[1-9]\d?$/, { timeout: 30_000 });
    await expect(health).toHaveText('100');
    await page.locator('#reset').click();
    await expectReady();
  });

  await test.step('Turn and lean at the starting screen without moving the boots', async () => {
    const heading = page.locator('#hud-heading');
    await expect(heading).toHaveText('000°');
    await page.mouse.move(700, 450);
    await page.mouse.move(760, 450);
    await expect(heading).not.toHaveText('000°');
    await page.keyboard.down('e');
    await expect(posture).toHaveText('Standing · Lean right');
    await expect(speed).toHaveText('0.0');
    await page.keyboard.up('e');
    await expect(posture).toHaveText('Standing');
    await page.locator('#reset').click();
    await expectReady();
  });

  await test.step('Duck under the starting screen, stand by touch and move forward', async () => {
    await page.keyboard.press('f');
    await page.keyboard.press('x');
    await expect(crouch).toHaveAttribute('aria-pressed', 'true');
    await expect(posture).toHaveText('Crouched');
    await expect(drone).toBeHidden();
    await expect(ammo).toHaveText('50');
    await expect(cue).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(crouch).toBeInViewport({ ratio: .99 });
    await expect(health).toBeInViewport({ ratio: .99 });
    await expect(page.getByRole('button', { name: 'Lean left' })).toBeInViewport({ ratio: .99 });
    await expect(page.getByRole('button', { name: 'Lean right' })).toBeInViewport({ ratio: .99 });
    await crouch.tap();
    await expect(crouch).toHaveAttribute('aria-pressed', 'false');
    await expect(posture).toHaveText('Standing');
    await expect(drone).toBeVisible();
    await expect(cue).toBeVisible();
    await page.keyboard.down('w');
    await expect(speed).toHaveText(/[1-9]/);
    await page.keyboard.up('w');
    await expect(cue).toBeHidden();
  });

  await test.step('Use the phone controls to visit the classic lanes and return', async () => {
    await expect(mode).toHaveAttribute('href', '#lanes');
    await mode.tap();
    await expect(weapon).toContainText(/wrist/i, { timeout: 30_000 });
    await expect(health).toBeHidden();
    await expect(mode).toHaveText('CQB');
    await page.keyboard.press('F2');
    await expect(page.locator('#squad-inspector')).toHaveAttribute('aria-label', /Firing lanes/);
    await page.keyboard.press('F2');
    await page.locator('#pause').tap();
    await expect(page.locator('#sensitivity')).toHaveValue('1.25');
    await expect(page.locator('#invert-y')).toBeChecked();
    await expect(page.locator('#reduced-motion')).toBeChecked();
    await expect(page.locator('#quality')).toHaveValue('fast');
    await page.locator('#resume').tap();
    await mode.tap();
    await expectReady();
  });

  await test.step('The stance control signals slide speed and the operator stays low at cover', async () => {
    const action = page.locator('#stance-label');
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await expect(action).toHaveText('Slide');
    await page.keyboard.press('x');
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    await expect(posture).toHaveText('Sliding');
    await expect(posture).toHaveText('Crouched');
    await expect(action).toHaveText('Stand');
    await crouch.tap();
    await expect(posture).toHaveText('Standing');
  });
  expect(errors).toEqual([]);
});
