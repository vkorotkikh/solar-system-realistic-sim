import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ viewport: { width: 1152, height: 720 }, deviceScaleFactor: software ? .5 : 1 });

async function openMission(page: Page, hash = '') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const range = resolve('backend/shipyard/Martian/assault-carrier/goliath-range.html');
  await page.goto(pathToFileURL(range).href + hash);
  return errors;
}

test('land with an ally and breach the Earth gate offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL missions');
  // Ground movement advances by at most 100 ms per rendered frame.
  // The plaza crossing alone needs over 110 frames on software WebGL.
  test.setTimeout(software ? 480_000 : 180_000);
  const errors = await openMission(page);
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
    await expect(page.locator('#guide')).toBeVisible();
    await page.locator('#resume').click();
    await reset.click();
    await expect(objective).toHaveText('Final approach', { timeout: 30_000 });
    await expect(posture).toHaveText('Standing');
    await expect(heading).toHaveText('000°');
    await expect(ammo).toHaveText('50');
    await expect(page.locator('#house-health')).toHaveText('100');
    await expect(page.locator('#mission-armor')).toHaveText('100');
    await expect(page.locator('#hud-radar')).toBeVisible();
    await expect(page.locator('#hud-system')).toHaveText('Armor 100%');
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

  await scenario.selectOption('ship');
  await expect(page).toHaveURL(/#ship$/, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('the pod breaches the hull and opens both pressure doors automatically offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL missions');
  test.setTimeout(software ? 240_000 : 90_000);
  const errors = await openMission(page, '#ship');
  const objective = page.locator('#mission-objective');
  const guards = page.locator('#house-left');
  const ally = page.locator('#mission-ally');
  const interact = page.locator('#interact');
  const posture = page.locator('#house-posture');

  await test.step('Watch the seal check and pressure doors without pressing F', async () => {
    await expect(objective).toHaveText('Approaching hull', { timeout: 60_000 });
    await expect(guards).toHaveText('7');
    await expect(ally).toHaveText('100');
    await expect(page.locator('#mission-ally3')).toHaveText('100');
    await expect(page.locator('#mission-ally4')).toHaveText('100');

    // Sample every frame. The blast and seal check each last less
    // than half a second, so normal retry intervals can skip them.
    const phases = await objective.evaluate(async label => {
      const interact = document.getElementById('interact')!;
      const seen: string[] = [];
      while (seen.at(-1) !== 'Board the ship') {
        const phase = label.textContent!;
        if (!interact.hidden) throw new Error('Unexpected interaction prompt during ' + phase);
        if (phase !== seen.at(-1)) seen.push(phase);
        await new Promise<void>(done => requestAnimationFrame(() => done()));
      }
      return seen;
    });
    expect(phases).toEqual(['Approaching hull', 'Collar locked', 'Arming charges',
      'Hull breach', 'Seal check', 'Opening inner doors', 'Board the ship']);
    await expect(guards).toHaveText('7');
    await expect(interact).toBeHidden();
    await expect(page.locator('#hud-ammo')).toHaveText('50');
  });

  await test.step('Lean, board the deck and reset to the sealed pod', async () => {
    await page.keyboard.down('e');
    await expect(posture).toHaveText('Standing · Lean right');
    await page.keyboard.up('e');
    await expect(posture).toHaveText('Standing');
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await expect(objective).toHaveText('Clear the deck', { timeout: software ? 60_000 : 20_000 });
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    await page.locator('#reset').click();
    await expect(objective).toHaveText('Approaching hull', { timeout: 60_000 });
    await expect(guards).toHaveText('7');
    await expect(interact).toBeHidden();
    await expect(ally).toHaveText('100');
    await expect(page.locator('#scenario')).toHaveValue('ship');
  });
  expect(errors).toEqual([]);
});

test('Chariot hatch opens, leads to the pilots and reseals after descent offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL missions');
  test.setTimeout(software ? 360_000 : 90_000);
  const errors = await openMission(page, '#chariot');
  const prompt = page.locator('#interact');
  const objective = page.locator('#mission-objective');
  const wait = { timeout: software ? 110_000 : 20_000 };
  await expect(prompt).toBeVisible(wait);
  await expect(prompt).toHaveText('F · Open hatch & climb');
  await page.keyboard.press('f');
  await expect(objective).toHaveText('Opening hatch', wait);
  await expect(prompt).toBeHidden();
  await page.keyboard.press('f');
  await expect(objective).toHaveText('Climbing', wait);
  await page.keyboard.press('Enter');
  await expect(objective).toHaveText('Flight deck', wait);
  await expect(page.locator('#hud-heading')).toHaveText('000°');
  await expect(page.locator('#hud-ammo')).toHaveText('50');
  await expect(prompt).toHaveText('F · Climb down');
  await prompt.click();
  await expect(objective).toHaveText('Descending', wait);
  await expect(objective).toHaveText('Sealing hatch', wait);
  await expect(objective).toHaveText('Breach the gate', wait);
  await expect(page.locator('#fire')).toBeVisible();
  await page.keyboard.down('w');
  await expect(prompt).toBeHidden(wait);
  await page.keyboard.up('w');
  await expect(page.locator('#hud-heading')).toHaveText('000°');
  expect(errors).toEqual([]);
});

test('walk the gangway, seal the trainer, breach and reset offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL missions');
  test.setTimeout(software ? 400_000 : 140_000);
  const errors = await openMission(page, '#trainer');
  const objective = page.locator('#mission-objective');
  const interact = page.locator('#interact');
  const ammo = page.locator('#hud-ammo');
  const wait = { timeout: software ? 120_000 : 35_000 };
  await expect(objective).toHaveText('Board Mosquito 01', wait);
  await expect(page.locator('#scenario')).toHaveValue('trainer');
  await page.keyboard.press('f');
  await expect(interact).toBeHidden();
  await page.keyboard.down('w');
  try {
    await expect(interact).toContainText('Seal', wait);
  } finally {
    await page.keyboard.up('w');
  }
  await expect(objective).toHaveText('Start the drill');
  await page.keyboard.press('f');
  await expect(objective).toHaveText('Enter the mock hull', wait);
  await expect(interact).toBeHidden();
  await page.keyboard.down('w');
  try {
    await expect(objective).toHaveText('Clear the deck', wait);
  } finally {
    await page.keyboard.up('w');
  }
  await expect(ammo).toHaveText('50');
  await page.keyboard.press('Enter');
  await expect(ammo).not.toHaveText('50', wait);
  await page.locator('#reset').click();
  await expect(objective).toHaveText('Board Mosquito 01', wait);
  await expect(interact).toBeHidden();
  await expect(ammo).toHaveText('50');
  expect(errors).toEqual([]);
});
