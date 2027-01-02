import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();

test('repeat a manual shot and progressively destroy and repair Scirocco parts offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error' || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/assault-carrier/index.html');
  await page.goto(pathToFileURL(file).href + '#damage');
  const canvas = page.locator('canvas');
  const panel = page.getByRole('region', { name: 'Damage drill' });
  const target = panel.getByRole('combobox', { name: 'Target' });
  const fire = panel.getByRole('button', { name: 'Fire' });
  const repair = panel.getByRole('button', { name: 'Repair' });
  const focus = panel.locator('#damage-focus');
  const affected = panel.locator('#damage-affected');
  // The scale bar changes units as the camera zooms.
  const pixelsPerMetre = () => page.locator('#scale').evaluate((scale: HTMLElement) =>
    parseFloat(scale.style.width) / parseFloat(scale.innerText));

  // A centre hit crosses the watch quarters. The previous preset points at
  // the bridge, so silently reverting to that preset hits different decks.
  await canvas.click();
  await expect(target.locator('option:checked')).toHaveText('Custom');
  const decks = affected.locator('[data-id^="D"]');
  await expect(decks).toHaveText([/D17/, /D16/, /D15/]);
  await focus.click();
  const focused = await pixelsPerMetre();
  await canvas.hover();
  await page.mouse.wheel(0, -350);
  await expect.poll(pixelsPerMetre).toBeGreaterThan(focused);
  const zoomed = await pixelsPerMetre();
  await fire.click();
  await expect(decks).toHaveText([/D17/, /D16/, /D15/]);
  expect(await pixelsPerMetre()).toBeCloseTo(zoomed, 1);
  await repair.click();

  for (const name of ['Railgun', 'Dropship', 'Armor plate', 'Superstructure']) {
    await test.step(name, async () => {
      const wide = await pixelsPerMetre();
      await target.selectOption({ label: name });
      await expect(focus).toHaveText('Whole ship');
      expect(await pixelsPerMetre()).toBeGreaterThan(wide);
      // Follow the selected component even if the shot also hits other plates.
      const id = await affected.locator('[data-part]').getAttribute('data-part');
      // Read only the status. The adjacent name can end in a berth or plate number.
      const part = affected.locator(`[data-part="${id}"] b`);
      await expect(part).toContainText('100% intact');
      await fire.click();
      await expect(part).toContainText(/\d+%/);
      let previous = 100;
      for (let shot = 1; shot < 6 && await fire.isEnabled(); shot++) {
        const health = Number((await part.innerText()).match(/(\d+)%/)?.[1]);
        expect(health).toBeGreaterThan(0);
        expect(health).toBeLessThan(previous);
        if (health < 50 && (name === 'Railgun' || name === 'Dropship')) {
          await expect(part).toContainText('disabled');
        }
        previous = health;
        await fire.click();
      }
      await expect(part).toContainText(/destroyed/i);
      await expect(fire).toBeDisabled();
      if (name === 'Dropship') {
        await page.getByRole('button', { name: 'Exterior', exact: true }).click();
        await expect(panel).toBeHidden();
        await page.getByRole('button', { name: 'Damage', exact: true }).click();
        await expect(panel).toBeVisible();
        await expect(part).toContainText(/destroyed/i);
        await expect(fire).toBeDisabled();
      }
      await repair.click();
      await expect(fire).toBeEnabled();
      await expect(focus).toBeDisabled();
      await expect(affected).toBeEmpty();
      await expect(panel.locator('#damage-status')).toHaveText('Hull 100% · Air 100% · Thrust 100%');
    });
  }
  expect(errors).toEqual([]);
});
