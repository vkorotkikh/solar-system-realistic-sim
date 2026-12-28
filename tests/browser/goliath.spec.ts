import { expect, test, type Locator, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'Uses the flight WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function visitRack(page: Page) {
  const errors: string[] = [];
  page.context().on('weberror', event => errors.push(event.error().message));
  page.context().on('console', entry => {
    if (/\[frame:|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  const aboard = (id: string) => page.locator('#aboard-' + id);
  await page.goto('/?renderScale=0.5&maxPixelRatio=1&flight=scirocco&aboard=walk&deck=13&station=goliath');
  await expect(page.locator('#flight-callsign')).toHaveText('SCIROCCO', { timeout: 80_000 });
  await expect(aboard('canvas')).toBeVisible({ timeout: 25_000 });
  await expect(aboard('deck')).toHaveValue('13');
  await expect(aboard('stations').getByRole('button', { name: 'Goliath' })).toHaveAttribute('aria-pressed', 'true');
  await expect(aboard('equip')).toHaveText('Equip Goliath');
  await expect(aboard('equip')).toBeEnabled();
  return { aboard, errors };
}

// Sample the actual view, independent of the control labels. Copy during
// the same animation frame as the WebGL draw, before buffer discard.
async function view(canvas: Locator) {
  return canvas.evaluate((source: HTMLCanvasElement) => new Promise<number[]>(resolve => {
    requestAnimationFrame(() => {
      const sample = document.createElement('canvas');
      sample.width = sample.height = 32;
      const ctx = sample.getContext('2d')!;
      ctx.drawImage(source, 0, 0, 32, 32);
      const { data } = ctx.getImageData(0, 0, 32, 32);
      resolve(Array.from(data.filter((_, i) => i % 4 === 1)));
    });
  }));
}

test('wear Goliath on D13, use the jets in free fall and walk out of the rack aisle', async ({ page }) => {
  const { aboard, errors } = await visitRack(page);
  const canvas = aboard('canvas');
  const contact = aboard('contact');
  const fuel = aboard('suit-fuel');
  const equip = aboard('equip');
  await expect(contact).toContainText('Floating');
  await canvas.press('e');
  await expect(equip).toHaveText('Doff Goliath');
  await expect(fuel).toBeVisible();
  await expect(fuel).toContainText('10.00 kg');
  await expect(contact).toContainText('On deck');
  await expect(contact).toContainText('Eye 2.08 m');

  await test.step('Switch between the chase camera and the visor', async () => {
    await expect(aboard('suit-status')).toContainText('Third person');
    await expect(aboard('range')).toHaveAttribute('href', /goliath-range\.html$/);
    await expect(aboard('glass')).toBeHidden();
    const chase = await view(canvas);
    await canvas.press('v');
    await expect(aboard('suit-status')).toContainText('Visor');
    await expect(aboard('glass')).toBeVisible();
    await expect(aboard('glass').locator('#hud-heading')).toHaveText(/^[0-9]{3}°$/);
    const visor = await view(canvas);
    for (const pixels of [chase, visor]) expect(Math.max(...pixels) - Math.min(...pixels)).toBeGreaterThan(50);
    expect(visor.filter((value, i) => Math.abs(value - chase[i]) > 15).length).toBeGreaterThan(100);
    await canvas.press('v');
    await expect(aboard('suit-status')).toContainText('Third person');
  });

  await test.step('Release and engage the magnetic boots while coasting', async () => {
    await canvas.press('b');
    await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'false');
    await expect(contact).toContainText('Floating');
    await canvas.press('b');
    await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'true');
    await expect(contact).toContainText('On deck');
  });

  // D13 pitch 4 m, less 24 cm of deck slab and 16 cm above the visor.
  await page.keyboard.down('Space');
  await expect(contact).toContainText('Floating');
  await expect(contact).toContainText('0.00 m/s  ·  Eye 3.60 m', { timeout: 20_000 });
  await page.keyboard.up('Space');
  // A 250 kg loaded suit spends 0.31 kg reaching 3 m/s in free fall.
  await expect(fuel).toContainText('9.69 kg');
  await page.keyboard.down('c');
  await expect(contact).toContainText('On deck', { timeout: 20_000 });
  await page.keyboard.up('c');
  await expect(fuel).toContainText('9.38 kg');
  await page.keyboard.down('Space');
  await expect(contact).toContainText('Eye 3.60 m', { timeout: 20_000 });
  await page.keyboard.up('Space');
  const remaining = await fuel.innerText();
  await aboard('thrust').click();
  await expect(contact).toContainText('On deck', { timeout: 20_000 });
  await expect(contact).toContainText('Eye 2.08 m');
  await expect(fuel).toHaveText(remaining);

  await test.step('Walk out of range and doff without refilling the pack', async () => {
    await canvas.focus();
    await page.keyboard.down('w');
    await expect(contact).toContainText('2.60 m/s');
    // The opposite squad table stops forward motion even with W held.
    await expect(contact).toContainText('0.00 m/s', { timeout: 45_000 });
    await page.keyboard.up('w');
    // Look back down the aisle. With the table behind the suit the
    // camera should move inside the visor until the boom clears it.
    const left = { x: 100, y: 260 }, right = { x: 728, y: 260 };
    await canvas.dragTo(canvas, { sourcePosition: left, targetPosition: right });
    await expect(aboard('suit-status')).toContainText('Visor (auto)');
    await canvas.dragTo(canvas, { sourcePosition: right, targetPosition: left });
    await expect(aboard('suit-status')).toContainText('Third person');
    await expect(equip).toHaveText('Doff Goliath');
    await expect(fuel).toHaveText(remaining);
    await canvas.press('e');
    await expect(contact).toContainText('Eye 1.65 m');
    await expect(equip).toBeDisabled();
    await canvas.press('e');
    await expect(equip).toHaveText('Equip Goliath');
    await aboard('frame').click();
    await equip.click();
    await expect(fuel).toHaveText(remaining);
  });

  await aboard('stations').getByRole('button', { name: 'Armor' }).click();
  await aboard('frame').click();
  await aboard('deck').selectOption('11');
  await expect(aboard('title')).toContainText('Marine quarters');
  await expect(equip).toHaveText('Doff Goliath');
  await expect(fuel).toHaveText(remaining);
  await expect(contact).toContainText('Eye 2.08 m');
  await test.step('Open the cinematic and check its link back to this rack', async () => {
    const opened = page.waitForEvent('popup');
    await aboard('cinematic').click();
    const film = await opened;
    try {
      await expect(film.locator('#shot')).toHaveText('Armor check', { timeout: 25_000 });
      await expect(film.locator('#wear')).toHaveAttribute('href', '/?flight=scirocco&aboard=walk&deck=13&station=goliath');
      await film.locator('#inspect').click();
      await expect(film.locator('#inspect')).toHaveAttribute('aria-pressed', 'true');
      await film.locator('#seek').press('End');
      await expect(film.locator('#play')).toHaveText('Replay');
      await expect(film.locator('#inspect')).toHaveAttribute('aria-pressed', 'false');
    } finally {
      await film.close();
    }
  });

  await aboard('close').click();
  await expect(page.locator('#flight-live-g')).toHaveText('0.38 g');
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('use Goliath controls by touch', async ({ page }) => {
    const { aboard, errors } = await visitRack(page);
    await aboard('equip').tap();
    await expect(aboard('equip')).toHaveText('Doff Goliath');
    await expect(aboard('keys')).toBeInViewport({ ratio: .99 });
    await aboard('camera').tap();
    await expect(aboard('suit-status')).toContainText('Visor');
    await aboard('boots').tap();
    await expect(aboard('contact')).toContainText('Floating');
    await aboard('equip').tap();
    await expect(aboard('equip')).toHaveText('Equip Goliath');
    await expect(aboard('camera')).toBeHidden();
    await expect(aboard('boots')).toBeHidden();
    expect(errors).toEqual([]);
  });
});
