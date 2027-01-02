import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.use({ viewport: { width: 1152, height: 720 } });
test.afterEach(async ({ page }) => retireWebGlPage(page));

test.skip(({ browserName }) => browserName !== 'chromium', 'This test needs the real WebGL scene');
test.describe.configure({ timeout: 150_000 });

async function board(page: Page, query: string) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });

  await page.goto('/?flight=hyperion&aboard=' + query);
  const hud = (id: string) => page.locator('#aboard-' + id);
  await expect(hud('canvas')).toBeVisible({ timeout: 80_000 });
  await expect(page.getByRole('dialog', { name: 'Aboard Hyperion' })).toBeVisible();
  await expect(hud('name')).toHaveText('HYPERION');
  await expect(hud('footprint')).toContainText('56 m across flats');
  const seconds = async () => (await hud('time').innerText()).split(':').reduce((t, part) => t * 60 + Number(part), 0);
  return { hud, errors, seconds };
}

test('the CIC has one entrance and the way back to lift B runs through the same vestibule', async ({ page }) => {
  const { hud, errors, seconds } = await board(page, 'walk&deck=16');
  const location = hud('subtitle');
  await expect(hud('route')).toHaveText(/return through the same vestibule.*side walkway.*lift A/i);
  await expect(location).toContainText('Lift B landing');
  await expect(hud('canvas')).toBeFocused();
  const departure = await seconds();
  await page.keyboard.down('w');
  try {
    await expect(location).toContainText('CIC approach', { timeout: 12_000 });
    // The crossing is reached at 4.96 s. Allow for the whole-second HUD
    // and rendering delay, but catch the old start over 7 s away.
    await expect.poll(() => location.textContent(), { intervals: [100], timeout: 35_000 }).toContain('CIC landing');
    expect([4, 5, 6]).toContain(await seconds() - departure);
    await expect(location).toContainText('CIC vestibule', { timeout: 12_000 });
    await expect(location).toContainText('CIC · Tactical plot', { timeout: 12_000 });
    // Keep pushing forward until we hit the back wall. A through route
    // would take us to the opposite lift before we came to a stop.
    await expect(hud('contact')).toContainText('0.00 m/s', { timeout: 30_000 });
    await expect(location).toContainText('CIC · Tactical plot');
    // The 8.30 m span starts 1.12 m ahead. The full 23.69 m to rear
    // contact takes 12.095 s including acceleration to 2 m/s.
    expect(await seconds() - departure).toBeGreaterThanOrEqual(12);
  } finally {
    await page.keyboard.up('w');
  }
  const returning = await seconds();
  await page.keyboard.down('s');
  try {
    await expect(location).toContainText('CIC vestibule', { timeout: 30_000 });
    await expect(location).toContainText('CIC landing', { timeout: 12_000 });
    await expect(location).toContainText('CIC approach', { timeout: 20_000 });
    await expect(location).toContainText('Lift B landing', { timeout: 35_000 });
    // Continue past the new start to the original lift door, 28.77 m from the rear stop.
    await expect(hud('contact')).toContainText('0.00 m/s', { timeout: 15_000 });
    await expect(location).toContainText('Lift B landing');
    expect(await seconds() - returning).toBeGreaterThanOrEqual(14);
  } finally {
    await page.keyboard.up('s');
  }
  expect(errors).toEqual([]);
});

test('walk through all four command and medical hatches and reach both D17 lifts', async ({ page }) => {
  const { hud, errors, seconds } = await board(page, 'deck&deck=17');
  await expect(hud('title')).toHaveText('D17 Medical & triage');
  await expect(hud('subtitle')).toHaveText('56 m across flats · 8 sectors');
  await expect(hud('receiving').getByRole('button')).toHaveCount(2);
  await page.setViewportSize({ width: 820, height: 1180 });
  const views = page.getByRole('navigation', { name: 'Onboard views' });
  await expect(views.getByRole('button', { pressed: true })).toHaveText('Deck plan');
  for (const name of ['Deck stack', 'Deck plan', 'Walk', 'Rear hangar', 'Kite']) {
    await expect(views.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  for (const id of ['exit', 'frame', 'title', 'canvas', 'left-hatch', 'right-hatch']) {
    await expect(hud(id)).toBeInViewport({ ratio: 1 });
  }
  // The plan gets the tablet's whole width and both hatch actions stay visible.
  await expect(hud('canvas')).toHaveCSS('width', '820px');
  await expect(hud('sectors').getByRole('button').last()).toBeInViewport({ ratio: 1 });
  async function enter(hatch: string, start: string, room: string) {
    await hud(hatch).click();
    await expect(hud(hatch)).toHaveAttribute('aria-pressed', 'true');
    await expect(hud('sectors').getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(hud('canvas')).toBeFocused();
    await expect(hud('subtitle')).toHaveText(start + ' · Floating');
    await page.keyboard.down('w');
    try {
      await expect(hud('subtitle')).toHaveText(room + ' · Floating', { timeout: 15_000 });
    } finally {
      await page.keyboard.up('w');
    }
    await hud('frame').click();
    await expect(hud('subtitle')).toHaveText(start + ' · Floating');
    await expect(hud('canvas')).toBeFocused();
  }
  await hud('deck').selectOption('15');
  await expect(hud('title')).toHaveText('D15 Gunnery & GNC');
  await expect(hud('subtitle')).toHaveText('44.4 × 30 m hall · Armoured command');
  await expect(hud('route')).toHaveText(/first crossing.*GNC.*next crossing.*Gunnery.*lift A/);
  await expect(hud('receiving')).toBeHidden();
  for (const name of ['Gunnery', 'GNC']) {
    await enter(name.toLowerCase(), name + ' crossing', name);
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
    await expect(hud('route')).toBeVisible();
    await expect(hud('receiving')).toBeVisible({ visible: deck === '17' });
  }
  await expect(hud('sectors').getByRole('button')).toHaveCount(8);
  await expect(hud('subtitle')).toContainText('Cross-deck aisle');
  await expect(hud('route')).toHaveText(/both hatches.*medical receiving.*side aisle/i);
  for (const side of ['left', 'right']) {
    await enter(side + '-hatch', 'Receiving approach', 'Medical receiving');
  }
  for (const [room, sector, lift] of [['Triage', 'A', 'A'], ['Diagnostics', 'E', 'B']]) {
    await hud('sectors').getByText(room).click();
    await expect(hud('receiving').getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(hud('subtitle')).toContainText('Cross-deck aisle');
    await expect(hud('canvas')).toBeFocused();
    const departure = await seconds();
    await page.keyboard.down('w');
    try {
      await expect(hud('subtitle')).toContainText('Sector ' + sector);
      await expect(hud('subtitle')).toContainText('Lift ' + lift + ' approach', { timeout: 20_000 });
      await expect(hud('contact')).toContainText('0.00 m/s', { timeout: 20_000 });
      // From the aisle beside receiving to the outboard door is over 18 m.
      expect(await seconds() - departure).toBeGreaterThanOrEqual(9);
    } finally {
      await page.keyboard.up('w');
    }
  }
  await hud('deck').selectOption('18');
  await expect(hud('route')).toBeHidden();
  await expect(hud('receiving')).toBeHidden();
  expect(errors).toEqual([]);
});
