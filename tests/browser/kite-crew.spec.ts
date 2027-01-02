import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 210_000 });
test.use({ viewport: { width: 1152, height: 720 } });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function flyKite(page: Page, query: string) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  const flight = (id: string) => page.locator('#flight-' + id);
  const aboard = (id: string) => page.locator('#aboard-' + id);
  const stop = (deck: number) => `#aboard-kite-stops button[data-stop="${deck}"]`;
  const onDeck = async (deck: number) => {
    await expect(aboard('kite-walk')).toHaveAttribute('data-deck', String(deck), { timeout: 35_000 });
    await expect(aboard('title')).toContainText('D' + String(deck).padStart(2, '0'));
    await expect(page.locator(stop(deck))).toHaveAttribute('aria-current', 'true');
  };
  await page.goto('/?flight=kite&renderScale=0.5&maxPixelRatio=1&' + query);
  await expect(flight('callsign')).toHaveText('KITE', { timeout: 80_000 });
  return { flight, aboard, stop, onDeck, errors };
}

test('fly Kite from D01, visit the airlock and cargo hold by ladder and stairs, and resume at the helm', async ({ page }) => {
  // The round trip crosses eighteen full stair flights at walking speed.
  test.setTimeout(300_000);
  const { flight, aboard, stop, onDeck, errors } = await flyKite(page, 'view=pilot');
  const hud = page.locator('#pilot-hud');
  const holo = page.locator('#pilot-holo');
  const canvas = page.locator('#space-canvas');
  const gaze = page.locator('#pilot-gaze');
  const seat = aboard('kite-seat');
  const destinations = aboard('kite-stops').locator('button:enabled');
  const fuel = () => flight('propellant').evaluate((bar: HTMLProgressElement) => bar.value);

  // Check each frame to release the key as soon as we cross the edge of the landing.
  const strafeUntil = async (key: 'a' | 'd', count: number) => {
    await aboard('canvas').focus();
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(n => document.querySelectorAll('#aboard-kite-stops button:enabled').length === n,
        count, { timeout: 15_000 });
    } finally {
      await page.keyboard.up(key);
    }
  };
  const travel = async (from: number, deck: number) => {
    const via = Math.min(from, deck) === 1 ? 'Ladder' : 'Stairs';
    const route = via + ' to D' + String(deck).padStart(2, '0');
    await page.locator(stop(deck)).click();
    await expect(aboard('subtitle')).toHaveText(route);
    await expect(aboard('kite-route')).toContainText(route);
    await expect(destinations).toHaveCount(0);
    // Each intermediate landing updates the directory without unlocking the stops.
    for (let i = 1; i < Math.abs(deck - from); i++) {
      await onDeck(from + Math.sign(deck - from) * i);
      await expect(aboard('subtitle')).toHaveText(route);
      await expect(destinations).toHaveCount(0);
    }
    await onDeck(deck);
    await expect(page.locator(stop(from))).toBeEnabled();
  };

  await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
  await expect(hud).toBeVisible();
  await expect(canvas).toHaveAttribute('data-workspace', 'starship');
  await expect(holo.locator('canvas')).toBeVisible();
  await expect(holo).toHaveAccessibleName(/PDCs deployed\./);
  await page.locator('#panel-toggle').click();
  await expect(flight('bay')).toBeHidden();
  await flight('rate').selectOption('10');
  await flight('target').selectOption('Venus');
  await flight('autopilot').click();
  await expect(flight('nav-phase')).toContainText('Autopilot');
  await expect(page.locator('#pilot-shortcuts #flight-target')).toHaveValue('Venus');
  await expect(page.locator('#pilot-toggle')).toBeDisabled();
  await canvas.press('ArrowRight');
  await expect(gaze).toBeVisible();
  await expect(hud.locator('#pilot-look-label')).toContainText('R 5°');
  await expect(flight('pdc')).toHaveAttribute('aria-pressed', 'true');
  await flight('pdc').click();
  await expect(flight('pdc')).toHaveAttribute('aria-pressed', 'false');
  await expect(holo).toHaveAccessibleName(/PDCs stowed\./);
  await flight('board').click();
  await onDeck(1);
  await expect(aboard('canvas')).toBeVisible();
  await expect(hud).toBeHidden();
  await expect(aboard('rate')).toBeDisabled();
  await expect(aboard('rate')).toHaveValue('1');
  await expect(aboard('pdc')).toHaveAttribute('aria-pressed', 'false');
  await expect(seat).toBeEnabled();
  await expect(aboard('kite-stops')).toHaveAccessibleName('Stairs and ladder destinations');
  await expect(destinations).toHaveText(['D02']);
  const departed = await aboard('time').innerText();

  await test.step('Transfer from the ladder at D02 and walk down to the airlock and back', async () => {
    await travel(1, 2);
    await expect(aboard('title')).toContainText('Command bridge');
    await expect(aboard('kite-route')).toHaveText('Ladder to D01 · Stairs to D03–D10');
    await expect(destinations).toHaveText(['D01', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10']);
    await travel(2, 3);
    await expect(aboard('title')).toContainText('Airlock and armoury');
    await expect(aboard('subtitle')).toHaveText('Stair landing');
    await expect(page.locator(stop(1))).toBeDisabled();
    await travel(3, 2);
    await expect(aboard('subtitle')).toHaveText('Bridge ladder and stairs');
  });

  await test.step('Take the stairs all the way to cargo and return to the bridge', async () => {
    await travel(2, 10);
    await expect(aboard('title')).toContainText('Cargo hold');
    await expect(page.locator(stop(1))).toBeDisabled();
    await travel(10, 2);
  });

  await test.step('Walk off the landing at D02 and rejoin the ladder to the pilot seat', async () => {
    await expect(destinations).toHaveCount(9);
    await strafeUntil('d', 0);
    await strafeUntil('a', 9);
    await travel(2, 1);
    await expect(seat).toBeEnabled();
  });

  await aboard('pause').click();
  await expect(aboard('running')).toHaveText('Paused');
  const elapsed = await aboard('time').innerText();
  expect(elapsed).not.toBe(departed);
  await seat.click();
  await expect(page.locator('#aboard')).toHaveCount(0);
  await expect(hud).toBeVisible();
  await expect(holo).toHaveAccessibleName(/PDCs stowed\./);
  await expect(gaze).toBeVisible();
  await expect(hud.locator('#pilot-look-label')).toContainText('R 5°');
  await canvas.press('f');
  await expect(gaze).toBeHidden();
  await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('rate')).toHaveValue('10');
  await expect(flight('elapsed')).toHaveText(elapsed);
  await expect(flight('target')).toHaveValue('Venus');
  await expect(flight('nav-phase')).toContainText('Autopilot');
  const remaining = await fuel();
  expect(remaining).toBeLessThan(1);

  await test.step('Take manual control, leave the chair and return without resetting the paused burn', async () => {
    await canvas.press('d');
    await expect(flight('nav-phase')).toContainText('Autopilot');
    await canvas.press('x');
    await expect(flight('nav-phase')).toContainText('Manual');
    await canvas.press('Shift+d');
    await expect(flight('heading')).toHaveValue('manual');
    await expect(hud.locator('#pilot-roll')).toHaveText('5.0° TO AIM');
    await page.locator('#pilot-toggle').click();
    await expect(flight('live-g')).toHaveText('0.38 g');
    await flight('board').click();
    await onDeck(1);
    await expect(aboard('time')).toHaveText(elapsed);
    await page.keyboard.press('Escape');
    await expect(page.locator('#aboard')).toHaveCount(0);
    await expect(flight('state')).toHaveText('Paused');
    await expect(flight('live-g')).toHaveText('0.38 g');
    await expect(flight('elapsed')).toHaveText(elapsed);
    await expect(flight('turn')).toHaveText('5.0°');
    expect(await fuel()).toEqual(remaining);
    await flight('pilot-exit').click();
    await expect(hud).toBeHidden();
    await expect(flight('chase')).toHaveAttribute('aria-pressed', 'true');
  });
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('enter Kite at Medbay, take the stairs by touch and inspect the arrival deck', async ({ page }) => {
    const { flight, aboard, stop, onDeck, errors } = await flyKite(page, 'aboard=kite-walk&deck=4');
    await onDeck(4);
    await expect(aboard('keys')).toBeInViewport({ ratio: 0.99 });
    await page.locator(stop(5)).tap();
    await expect(aboard('subtitle')).toHaveText('Stairs to D05');
    await onDeck(5);
    await aboard('kite-leave').tap();
    await expect(aboard('levels').getByRole('button', { pressed: true })).toContainText('Galley and mess');
    await expect(aboard('kite-section')).toHaveValue('Room view');
    await aboard('kite-section').selectOption({ label: 'Starboard close-up' });
    await expect(aboard('subtitle')).toHaveText('D05 · Galley and mess');
    const presets = aboard('kite-section');
    await aboard('levels').getByRole('button', { name: /Command bridge/ }).tap();
    for (const label of ['Pilot ladder', 'Restraint close-up', 'Stairwell']) {
      await presets.selectOption({ label });
      await expect(presets).toHaveValue(label);
      await expect(aboard('subtitle')).toHaveText('D02 · Command bridge');
    }
    await aboard('levels').getByRole('button', { name: /Galley and mess/ }).tap();
    await expect(presets).toHaveValue('Room view');
    await aboard('pdc').tap();
    await expect(aboard('pdc')).toHaveAttribute('aria-pressed', 'false');
    await aboard('kite-enter').tap();
    await expect(aboard('kite-walk')).toBeVisible();
    await onDeck(5);
    await aboard('exit').tap();
    await expect(page.locator('#aboard')).toHaveCount(0);
    await expect(flight('pdc')).toHaveAttribute('aria-pressed', 'false');
    await expect(flight('autopilot')).toBeInViewport({ ratio: 0.99 });
    expect(errors).toEqual([]);
  });
});
