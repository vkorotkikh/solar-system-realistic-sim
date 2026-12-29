import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
const software = process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1';
test.use({ hasTouch: true, deviceScaleFactor: software ? .5 : 1 });

test('walk, change views and fire all three weapons in the offline Goliath range', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL training range');
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const range = resolve('backend/shipyard/Martian/assault-carrier/goliath-range.html');
  await page.goto(pathToFileURL(range).href+'#lanes');
  const canvas = page.locator('canvas');
  const view = page.locator('#view');
  const weapon = page.locator('#hud-weapon');
  const ammo = page.locator('#hud-ammo');
  const spares = page.locator('#hud-spares');
  const kills = page.locator('#hud-kills');
  const drone = page.locator('[data-target="0"]');
  const fire = page.locator('#fire');
  const speed = page.locator('#hud-speed');
  const altitude = page.locator('#hud-altitude');
  const reload = page.locator('#hud-reload');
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

  await test.step('Point and fire at different off-centre drones in chase and visor views', async () => {
    const reticle = page.locator('#hud-reticle');
    async function shoot(id: number, health: string) {
      const target = page.locator(`[data-target="${id}"]`);
      // At the starting line the near flank drones have a projected radius
      // of about 3% of the frame height, with an 8px gap under their tags.
      const centre = () => target.evaluate(tag => {
        const box = tag.getBoundingClientRect();
        return { x: Math.round(box.left + box.width / 2), y: Math.round(box.bottom + 8 + .03 * innerHeight) };
      });
      const { x, y } = await centre();
      await page.mouse.move(x, y);
      await expect.poll(() => reticle.evaluate((el, point) => {
        const box = el.getBoundingClientRect();
        return Math.hypot(box.left + box.width / 2 - point.x, box.top + box.height / 2 - point.y);
      }, { x, y })).toBeLessThan(1);
      await expect(target).toHaveClass(/tracked/);
      // The drone continues moving during the hover assertions.
      const shot = await centre();
      await page.mouse.click(shot.x, shot.y);
      await expect(target).toHaveAttribute('data-health', health);
      await expect(drone).toHaveAttribute('data-health', '100');
    }
    await shoot(1, '82');
    await page.keyboard.press('v');
    await expect(view).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('2');
    await expect(weapon).toContainText(/rifle/i);
    await expect(spares).toHaveText('6 spare mags');
    await expect(page.locator('#hud-capacity')).toHaveText('50');
    await page.keyboard.press('r');
    await expect(reload).toHaveText('Magazine full');
    await shoot(2, '58');
    await expect(reload).toBeEmpty();
    await expect(ammo).toHaveText('49');
  });

  await test.step('Suspend a rifle reload while boosting above 5 m, then land and finish it', async () => {
    await page.keyboard.press('r');
    await expect(reload).toContainText(/reload · (reach|remove)/i);
    await expect(ammo).toHaveText('00', { timeout: 20_000 });
    await page.keyboard.press('1');
    await expect(reload).toHaveText('');
    await expect(ammo).toHaveText('89');
    await expect(spares).toBeEmpty();
    await page.keyboard.down('Space');
    await expect(altitude).toHaveText(/^[5-7]\./, { timeout: 40_000 });
    await page.keyboard.up('Space');
    await expect(altitude).toHaveText('0.0', { timeout: 40_000 });
    await expect(speed).toHaveText('0.0');
    await page.keyboard.press('2');
    await expect(ammo).toHaveText('00');
    // Insertion lasts under half a second. Sample each frame so that
    // Playwright's increasing retry intervals cannot skip the whole stage.
    await page.waitForFunction(() => document.querySelector('#hud-reload')?.textContent?.includes('insert'),
      undefined, { timeout: 20_000 });
    await expect(ammo).toHaveText('50', { timeout: 40_000 });
    await expect(reload).toHaveText('');
    await expect(spares).toHaveText('5 spare mags');
    await page.locator('#reset').click();
    await expect(view).toHaveAttribute('aria-pressed', 'false');
    await expect(ammo).toHaveText('90');
  });

  await test.step('Damage the central drone, reload and finish it with a missile', async () => {
    await fire.click();
    await expect(ammo).toHaveText('89');
    await expect(drone).toHaveAttribute('data-health', '82');
    await page.keyboard.press('r');
    await expect(reload).toContainText(/reload/i);
    await expect(ammo).toHaveText('90', { timeout: 40_000 });
    await page.locator('[data-weapon="rifle"]').click();
    await expect(weapon).toContainText(/rifle/i);
    await expect(ammo).toHaveText('50');
    await expect(spares).toHaveText('6 spare mags');
    await canvas.click();
    await expect(ammo).toHaveText('49');
    await expect(drone).toHaveAttribute('data-health', '40');
    await page.keyboard.press('3');
    await expect(weapon).toContainText(/missile/i);
    await expect(ammo).toHaveText('04');
    const status = page.locator('#hud-lock');
    await expect(status).toHaveText('Locked 01', { timeout: 20_000 });
    await expect(page.locator('#hud-track')).toBeVisible();
    await page.keyboard.press('l');
    await expect(status).toHaveText('Manual');
    await expect(page.locator('#hud-track')).toBeHidden();
    await page.locator('#lock').tap();
    await expect(status).toHaveText('Locked 01', { timeout: 20_000 });
    await fire.click();
    await expect(ammo).toHaveText('03');
    await expect(kills).toHaveText('01', { timeout: 30_000 });
    await expect(status).toHaveText('Seeking');
  });

  await test.step('Jump on a single key press and return to rest', async () => {
    await page.keyboard.press('j');
    await expect(altitude).toHaveText(/^1\./, { timeout: 20_000 });
    await expect(altitude).toHaveText('0.0', { timeout: 30_000 });
    await expect(speed).toHaveText('0.0');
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
    await page.locator('[data-weapon="rifle"]').tap();
    await fire.tap();
    await expect(ammo).toHaveText('49');
    await page.locator('#reload').tap();
    await expect(reload).toContainText(/reload/i);
    await expect(ammo).toHaveText('50', { timeout: 40_000 });
    await expect(spares).toHaveText('5 spare mags');
  });
  expect(errors).toEqual([]);
});
