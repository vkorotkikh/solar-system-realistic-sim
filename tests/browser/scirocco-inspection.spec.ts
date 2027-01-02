import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();
test.use({ hasTouch: true });

test('inspect repeated Scirocco impacts and focus a touch-selected path offline', async ({ page }) => {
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
  const panel = page.getByRole('region', { name: 'Damage drill' });
  const target = panel.getByRole('combobox', { name: 'Target' });
  const fire = panel.getByRole('button', { name: 'Fire' });
  const repair = panel.getByRole('button', { name: 'Repair' });
  const focus = page.locator('#damage-focus');
  const status = page.locator('#damage-status');
  const result = page.locator('#damage-result');
  const affected = page.locator('#damage-affected');
  const healthy = 'Hull 100% · Air 100% · Thrust 100%';
  await expect(status).toHaveText(healthy);
  await expect(focus).toBeDisabled();

  await target.selectOption({ label: 'Bridge / CIC' });
  await fire.click();
  await expect(result).toContainText('Through hull');
  await expect(affected.locator('[data-id]')).toHaveText([/D10/, /D09/, /D08/]);
  await expect(status).not.toContainText('Air 100%');
  const section = panel.getByRole('checkbox', { name: 'Section' });
  await section.check();
  await expect(result).toContainText('Through hull');
  await target.selectOption({ label: 'Axial' });
  await fire.click();
  await expect(affected.locator('[data-id^="D"]')).toHaveCount(25);
  await expect(status).not.toContainText('Thrust 0%');
  await fire.click();
  await expect(status).toContainText('Thrust 0%');
  await repair.click();
  await expect(status).toHaveText(healthy);
  await expect(affected).toBeEmpty();
  await section.uncheck();

  await page.setViewportSize({ width: 390, height: 844 });
  const canvas = page.locator('canvas');
  await expect(canvas).toBeInViewport({ ratio: 1 });
  await canvas.tap();
  await expect(result).toContainText('Through hull');
  await expect(affected.locator('[data-id]')).toHaveText([/D17/, /D16/, /D15/]);
  await focus.tap();
  await expect(focus).toHaveText('Whole ship');

  // The tap initially looks straight down the track. Focusing should reveal
  // its length. Compare the redraws before WebGL discards each back buffer.
  const span = await panel.getByRole('checkbox', { name: 'X-ray' }).evaluate((trace: HTMLInputElement) => {
    const source = document.querySelector('canvas')!;
    const sample = document.createElement('canvas');
    sample.width = 128;
    sample.height = 128;
    const ctx = sample.getContext('2d')!;
    function toggle() {
      trace.click();
      ctx.clearRect(0, 0, 128, 128);
      ctx.drawImage(source, 0, 0, 128, 128);
      return ctx.getImageData(0, 0, 128, 128).data;
    }
    const off = toggle(), on = toggle();
    const rows = new Set<number>(), columns = new Set<number>();
    for (let i = 0; i < on.length; i += 4) {
      if (Math.abs(on[i] - off[i]) < 40) continue;
      columns.add((i / 4) % 128);
      rows.add(Math.floor(i / 512));
    }
    return Math.max(rows.size, columns.size);
  });
  expect(span).toBeGreaterThan(20);
  await panel.getByRole('combobox', { name: 'Impact type' }).selectOption({ label: 'Explosion' });
  await target.selectOption({ label: 'Crew quarters' });
  await fire.tap();
  await expect(result).toContainText(/Blast .* radius/);
  await expect(affected).toContainText('Crew quarters');
  await expect(repair).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Exterior', exact: true }).tap();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Damage', exact: true }).tap();
  await expect(result).toContainText('Blast');
  await repair.tap();
  await expect(focus).toBeDisabled();
  await expect(status).toHaveText(healthy);
  expect(errors).toEqual([]);
});
