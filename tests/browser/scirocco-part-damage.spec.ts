import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('Scirocco loses individual parts, locks out a wrecked dropship and can launch it after repair', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  const flight = (id: string) => page.locator('#flight-' + id);
  const target = flight('damage-target');
  const focus = flight('damage-focus');
  const report = flight('damage-report');
  const rail = flight('rail');
  const repair = flight('repair');
  const launch = flight('drop-launch');
  const bay = flight('drop-select');
  const status = flight('drop-status');

  await page.goto('/?renderScale=0.5&maxPixelRatio=1&flight=scirocco');
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout: 80_000 });
  await flight('damage').click();

  for (const label of ['Railgun', 'Dropship']) {
    await test.step(`Repeated hits destroy the selected ${label}`, async () => {
      await target.selectOption({ label });
      await expect(focus).toHaveText('Whole ship');
      await expect(report).toContainText('100%');
      let previous = 100;
      for (let i = 0; i < 5 && await rail.isEnabled(); ++i) {
        await rail.click();
        await expect(target).toHaveValue(label);
        await expect(focus).toHaveText('Whole ship');
        const result = await report.innerText();
        const health = /destroyed/i.test(result) ? 0 : Number(result.match(/(\d+)%/)?.[1]);
        if (i === 0) expect(health).toBeGreaterThan(0);
        expect(health).toBeLessThan(previous);
        previous = health;
      }
      await expect(report).toContainText(/destroyed/i);
      await expect(rail).toBeDisabled();
      await expect(flight('blast')).toBeDisabled();
    });
  }

  await test.step('The launch interlock applies only to the damaged berth', async () => {
    await flight('carrier-bay').click();
    await expect(status).toHaveText(/Dropship 1.*destroyed/i);
    await expect(flight('drop-range')).toContainText('Repair');
    await expect(flight('drop-staging')).toContainText('2 docked');
    await expect(launch).toBeDisabled();
    // Let the attitude jets settle the last impulse before checking bay 2.
    await flight('drop-rate').selectOption('60');
    await bay.selectOption('2');
    await expect(status).toHaveText(/Dropship 2.*Docked/);
    await expect(launch).toBeEnabled({ timeout: 25_000 });
  });

  await test.step('Repair restores both targets and allows bay 1 to launch', async () => {
    await flight('drop-return').click();
    await flight('damage').click();
    await expect(target).toHaveValue('Dropship');
    await expect(report).toContainText(/Dropship 1.*destroyed/i);
    await target.selectOption({ label: 'Railgun' });
    await expect(report).toContainText(/railgun.*destroyed/i);
    await repair.click();
    await expect(report).toContainText('100%');
    await expect(focus).toHaveText('Whole ship');
    await expect(rail).toBeEnabled();
    await target.selectOption({ label: 'Dropship' });
    await expect(report).toContainText('100%');
    await flight('carrier-bay').click();
    await bay.selectOption('1');
    await expect(status).toHaveText(/Dropship 1.*Docked/);
    await expect(flight('drop-staging')).toContainText('3 docked');
    await flight('drop-rate').selectOption('10');
    await launch.click();
    await expect(status).toContainText('Dropship 1 · Coasting', { timeout: 25_000 });
  });

  await test.step('A launched dropship stays absent through subsequent repairs', async () => {
    await flight('drop-return').click();
    await flight('damage').click();
    await expect(report).toContainText(/launched/i);
    await expect(rail).toBeDisabled();
    await expect(flight('blast')).toBeDisabled();
    await target.selectOption({ label: 'Railgun' });
    await rail.click();
    await repair.click();
    await target.selectOption({ label: 'Dropship' });
    await expect(report).toContainText(/launched/i);
    await expect(rail).toBeDisabled();
  });
  expect(errors).toEqual([]);
});
