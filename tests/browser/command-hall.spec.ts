import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.use({ viewport: { width: 1152, height: 720 } });
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('walk through both D15 hatches and change decks across the command hall and triage', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });

  await page.goto('/?flight=arsia&aboard=deck&deck=15');
  const hud = (id: string) => page.locator('#aboard-' + id);
  await expect(hud('canvas')).toBeVisible({ timeout: 80_000 });
  await expect(page.getByRole('dialog', { name: 'Aboard Hyperion' })).toBeVisible();
  await expect(hud('name')).toHaveText('HYPERION');
  await expect(hud('title')).toHaveText('D15 Gunnery & GNC');
  for (const name of ['Gunnery', 'GNC']) {
    await hud(name.toLowerCase()).click();
    await expect(hud('canvas')).toBeFocused();
    await expect(hud('subtitle')).toContainText('Sector A');
    await page.keyboard.down('w');
    try {
      await expect(hud('subtitle')).toContainText(name, { timeout: 15_000 });
    } finally {
      await page.keyboard.up('w');
    }
  }

  for (const [deck, title, room] of [
    ['16', 'Combat information center', 'CIC · Tactical plot'],
    ['14', 'Intelligence', 'Intelligence gallery'],
    ['17', 'Medical & triage', 'Triage'],
  ]) {
    await hud('deck').selectOption(deck);
    await expect(hud('title')).toHaveText('D' + deck + ' ' + title);
    await expect(hud('sectors').getByRole('button').first()).toContainText(room);
    await expect(hud('pods')).toBeHidden();
    await expect(hud('route')).toBeVisible({ visible: deck !== '17' });
  }
  expect(errors).toEqual([]);
});
