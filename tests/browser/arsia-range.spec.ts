import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();

// Keep the desktop and phone layout sizes. The software renderer on Linux
// only needs a half-resolution drawing buffer for these interaction checks.
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ hasTouch: true, deviceScaleFactor: software ? .5 : 1 });

test('track a drone, cycle the battery and repair hull strikes in the offline Hyperion range', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const yard = pathToFileURL(resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html')).href;
  await page.goto(yard);
  await page.locator('a[href$="range.html"]').click();
  await expect(page).toHaveURL(new URL('range.html', yard).href);
  const view = async (name: string) => {
    const button = page.locator(`[data-view="${name}"]`);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  };
  const canvas = page.locator('canvas');
  const target = page.locator('#target');
  const fire = page.locator('#fire');
  const shots = page.locator('#shots');
  const drift = page.locator('#drift');
  const hits = page.locator('#hits');
  const phase = page.locator('#phase');
  const mount = page.locator('#mount');
  const pause = page.locator('#pause');
  const strikes = page.locator('#strikes');
  const integrity = page.locator('#integrity');
  const clock = page.locator('#clock');
  const report = page.locator('#report');
  // A single shot spends a ready round. The ship only resupplies a whole rack.
  const expectRounds = async (remaining: number) => {
    await expect(page.locator('#count')).toHaveText(`${remaining} / 12`);
    await expect(page.locator('#reserve')).toHaveText('960');
    await expect(page.locator('#cells i.live')).toHaveCount(remaining);
  };

  await expect(canvas).toBeVisible();
  await expect(fire).toBeEnabled({ timeout: 30_000 });
  await expectRounds(12);
  await expect(hits).toHaveText('0');
  await expect(target).toHaveValue('0');

  await test.step('Inspect the port charge and recoil at release', async () => {
    await view('rails');
    await expect(page.locator('[data-rate="1"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#mode')).toHaveText('Starboard channel');
    const flip = page.locator('#flip-rail');
    await expect(flip).toBeVisible();
    await expect(flip).toHaveText('Show inner face');
    await flip.click();
    await expect(flip).toHaveText('Show outer face');
    await expect(mount).toHaveValue('1');
    await flip.click();
    await expect(flip).toHaveText('Show inner face');
    await mount.selectOption('-1');
    await expect(page.locator('#mode')).toHaveText('Port channel');
    await expect(fire).toBeEnabled({ timeout: 30_000 });
    await fire.click();
    await expect(page.locator('#message')).toHaveText('Charging');
    await expect(fire).toBeDisabled();
    await expect(shots).toHaveText('0');
    await expect(page.locator('#cells i.live.chamber')).toHaveCount(1);
    await expect(drift).toHaveText('0.00');
    await expect(page.locator('#message')).toHaveText('Round in flight', { timeout: 30_000 });
    // 60 MN·s of momentum shared by the ship and the remaining 1,943 rounds.
    await expect(drift).toHaveText('218.45');
    await expectRounds(11);
    await page.locator('#reset').click();
    await expectRounds(12);
  });

  await test.step('Pause with a dart in flight and reset the exercise', async () => {
    await expect(clock).not.toHaveText('00:00:00', { timeout: 30_000 });
    await view('muzzle');
    await expect(page.locator('#flip-rail')).toBeHidden();
    await expect(page.locator('[data-rate=".25"]')).toHaveAttribute('aria-pressed', 'true');
    const message = page.locator('#message');
    await expect(message).toHaveText('Ribbed channel');
    await fire.click();
    await expect(message).toHaveText('Charging');
    await expect(shots).toHaveText('0');
    // The muzzle camera opens in slow motion. Return to real time for
    // the release so a busy software renderer needn't draw 41 frames first.
    await page.locator('[data-rate="1"]').click();
    await expect(message).toHaveText('Round in flight', { timeout: 30_000 });
    await pause.click();
    await expect(message).toHaveText('Paused');
    await expect(shots).toHaveText('1');
    const stopped = await clock.innerText();
    await view('feed');
    await expect(clock).toHaveText(stopped);
    await expectRounds(11);
    await mount.selectOption('-1');
    await expectRounds(12);
    await page.locator('#reset').click();
    await expect(clock).toHaveText('00:00:00');
    await expect(mount).toHaveValue('1');
    await expect(shots).toHaveText('0');
    await expect(page.locator('[data-rate="1"]')).toHaveAttribute('aria-pressed', 'true');
    await expectRounds(12);
    await expect(fire).toBeEnabled();
  });

  await target.selectOption('1');
  await expect(page.locator('#tag')).toHaveText('Talon');
  await expect(integrity).toHaveText('100%');
  await view('feed');
  await expect(fire).toBeEnabled({ timeout: 30_000 });
  await fire.click();
  await expect(fire).toBeDisabled();
  await expect(shots).toHaveText('1', { timeout: 30_000 });
  await expectRounds(11);
  // A short intermediate phase can fall between Playwright's default polling intervals.
  await expect.poll(() => phase.textContent(), { intervals: [100], timeout: 40_000 }).toMatch(/feeding/i);
  await expect(hits).toHaveText('1', { timeout: 30_000 });
  await expect(integrity).toHaveText('67%');
  await expect(drift).toHaveText('218.45');
  await expect(phase).toHaveText(/ready/i, { timeout: 30_000 });
  await expect(fire).toBeEnabled();

  // Switching sides must preserve the spent round on the original mount.
  await view('profile');
  await mount.selectOption('-1');
  await expect(page.locator('#mode')).toHaveText('Port profile');
  await expectRounds(12);
  await mount.selectOption('1');
  await expect(page.locator('#mode')).toHaveText('Starboard profile');
  await expectRounds(11);

  await test.step('Replace a disabled drone without resetting the battery', async () => {
    const replace = page.getByRole('button', { name: 'Replace disabled drone' });
    await expect(replace).toBeHidden();
    for (const total of ['2', '3']) {
      await expect(fire).toBeEnabled({ timeout: 30_000 });
      await fire.click();
      await expect(hits).toHaveText(total, { timeout: 30_000 });
    }
    await expect(integrity).toHaveText('0%');
    await expect(phase).toHaveText(/ready/i, { timeout: 30_000 });
    await expect(fire).toBeDisabled();
    await replace.click();
    await expect(replace).toBeHidden();
    await expect(integrity).toHaveText('100%');
    await expect(hits).toHaveText('3');
    await expectRounds(9);
    await expect(fire).toBeEnabled();
  });

  await pause.click();
  await expect(pause).toHaveText('Resume');
  await expect(fire).toBeDisabled();
  const elapsed = await clock.innerText();
  await view('chase');
  const canvasWidth = () => canvas.evaluate((c: HTMLCanvasElement) => c.width);
  const desktopWidth = await canvasWidth();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(canvas).toBeInViewport({ ratio: 0.95 });
  await expect.poll(canvasWidth).toBeLessThan(desktopWidth);
  await expect(pause).toBeInViewport();
  await expect(page.locator('#reserve')).toBeInViewport();
  await expect(clock).toHaveText(elapsed);
  await pause.click();
  await expect(fire).toBeEnabled();

  await view('damage');
  await expect(strikes).toHaveText('0');
  const intact = await report.innerText();
  const strike = async (label: string, total: string) => {
    await page.getByRole('button', { name: label }).click();
    await expect(strikes).toHaveText(total, { timeout: 30_000 });
    await expect(report).toContainText(label);
    await expect(report).toContainText(/[1-9]\d* mesh sections affected/);
    const dent = (await report.innerText()).match(/([\d.]+) m peak dent/);
    expect(Number(dent?.[1])).toBeGreaterThan(0);
  };
  const repeat = page.getByRole('button', { name: 'Repeat at last impact' });
  const again = async (total: string, result: string) => {
    await repeat.click();
    await expect(strikes).toHaveText(total, { timeout: 30_000 });
    await expect(report).toContainText(result);
  };
  await expect(repeat).toBeDisabled();
  await strike('Kinetic hit', '1');
  await expect(report).toContainText('Buckled');
  await again('2', 'Cracked');
  await again('3', 'Breached · 5.6 m opening');
  await again('4', 'Open breach');
  await strike('Missile blast', '5');
  await expect(report).toContainText('Cracked');
  await again('6', 'Breached · 13.0 m opening');
  await expect(clock).not.toHaveText(elapsed);

  await pause.click();
  await page.locator('#reset').click();
  await expect(pause).toHaveText('Pause');
  await expect(target).toHaveValue('0');
  await expect(integrity).toHaveText('100%');
  await expect(drift).toHaveText('0.00');
  await expect(report).toHaveText(intact);
  await expect(repeat).toBeDisabled();
  await expect(strikes).toHaveText('0');
  await expectRounds(12);
  await expect(hits).toHaveText('0');
  await expect(fire).toBeEnabled({ timeout: 30_000 });
  // Tap the shoulder shielding just below the orange longeron.
  await view('overview');
  await expect(page.locator('#mode')).toHaveText('Hyperion · 563 m');
  const { width, height } = await canvas.evaluate(c => ({ width: c.clientWidth, height: c.clientHeight }));
  await canvas.tap({ position: { x: width * .36, y: height * .465 } });
  await expect(report).toHaveText('Marked · Shoulder shielding');
  await expect(page.locator('#pin')).toBeVisible();
  await strike('Kinetic hit', '1');
  await expect(page.locator('#pin')).toBeHidden();
  await expect(page.locator('#mode')).toHaveText('Hull inspection');
  await again('2', 'Cracked');
  await again('3', 'Breached');

  await page.locator('a[href$="index.html"]').click();
  await expect(page).toHaveURL(yard);
  const profile = page.getByRole('button', { name: 'Profile', exact: true });
  await profile.click();
  await expect(profile).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('compare rail accuracy, hold low-confidence fire and run mixed point defence offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL training range');
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.context().setOffline(true);
  const url = pathToFileURL(resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/range.html'));
  await page.goto(url.href + '#accuracy');
  const slider = page.locator('#offset');
  const move = (km: number) => slider.fill(String(km));
  await expect(page.locator('#speed')).toHaveText('25 km/s');
  await expect(page.locator('#tracking')).toHaveText('500 km');
  await expect(page.locator('#reach')).toHaveText('250 km');
  await expect(page.locator('#effective')).toHaveText('152.4 km');
  const [eta, flight] = await page.locator('#eta, #flight-time').allTextContents();
  expect(parseFloat(eta) - parseFloat(flight)).toBeCloseTo(2.05, 2);
  await expect(page.locator('#reticle')).toBeInViewport();
  await expect(page.locator('#lead')).toBeInViewport();
  await page.locator('#compare').click();
  const far = page.locator('#comparison-rows tr:last-child td:last-child');
  await expect(far).toHaveText('152.4 km');
  await page.locator('#sensitivity').fill('100');
  await expect(far).toHaveText('59.2 km');
  await page.getByRole('button', { name: 'Close comparison' }).click();
  await expect(page.locator('#effective')).toHaveText('152.4 km');
  await page.locator('#target').selectOption('2');
  await expect(page.locator('#effective')).toHaveText('57.1 km');
  await move(500);
  await expect(page.locator('#lock')).toHaveText('Lost track');
  await expect(page.locator('#reticle')).toBeHidden();
  await move(240);
  await expect(page.locator('#lock')).toHaveText('Out of range');
  await expect(page.locator('#fire')).toBeDisabled();
  await move(10);
  await page.locator('#auto-fire').check();
  await expect(page.locator('#auto-state')).toHaveText('Low confidence');
  await expect(page.locator('#shots')).toHaveText('0');
  await move(0);
  await expect(page.locator('#hits')).toHaveText('1', { timeout: 30_000 });
  await page.locator('#reset').click();
  await expect(page.locator('#auto-fire')).not.toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#pd-tab').click();
  await page.locator('[data-rate=".25"]').click();
  await page.locator('#send-wave').click();
  await expect(page.locator('#pd-rail')).toHaveText(/[1-9]/, { timeout: 20_000 });
  await page.locator('#pd-follow').click();
  await expect(page.locator('#mode')).toHaveText(/Missile|Skiff/);
  await page.locator('[data-rate="1"]').click();
  await expect(page.locator('#pd-result')).toHaveText('2 of 2 stopped', { timeout: 25_000 });
  await expect(page.locator('#pd-contacts')).toContainText('Intercepted');
  await expect(page.locator('#pd-contacts')).toContainText('Disabled');
  await expect(page.locator('#strikes')).toHaveText('0');
  await page.locator('#reset').click();
  await expect(page.locator('#pd-panel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('read the 2126 study offline and compare angular error and speed', async ({ page }) => {
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 360, height: 780 });
  const study = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/arsia-2126.html');
  await page.goto(pathToFileURL(study).href);
  const echo = page.getByRole('row', { name: /^Echo / });
  const vega = page.getByRole('row', { name: /^Vega / });
  await expect(echo).toContainText('152.4 km');
  await expect(vega).toContainText('14.00 m');
  await page.locator('#distance').fill('150');
  await expect(vega).toContainText('12.9%');
  await page.locator('#scatter').selectOption('100');
  await expect(echo).toContainText('59.2 km');
  await page.locator('#speed').selectOption('5000');
  await expect(page.locator('#flight')).toHaveText('50 km · 10.00 s in flight');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
