import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('Scirocco damage affects the live burn and coast until repairs or an orbit reset', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  const flight = (id: string) => page.locator('#flight-' + id);
  const reading = async (id: string) => parseFloat((await flight(id).innerText()).replaceAll(',', ''));
  const fuel = async () => Number(await flight('propellant').getAttribute('value'));
  const toggle = page.getByRole('button', { name: 'Damage drill' });
  const panel = page.getByRole('group', { name: 'Scirocco damage drill' });
  const target = panel.getByRole('combobox', { name: 'Impact location' });
  const rail = panel.getByRole('button', { name: 'Rail hit' });
  const repair = panel.getByRole('button', { name: 'Repair' });
  const report = panel.getByRole('status');
  async function expectHealthy() {
    for (const id of ['hull', 'pressure', 'drive-health', 'rcs-health']) {
      await expect(flight(id)).toHaveText('100%');
    }
    await expect(flight('leak')).toHaveText('0 kg/s');
    await expect(repair).toBeDisabled();
  }

  await page.goto('/?renderScale=0.5&maxPixelRatio=1&flight=scirocco');
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout: 80_000 });
  await flight('rate').selectOption('10');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeInViewport();
  await expect(flight('navigation')).toBeHidden();
  await expectHealthy();

  await test.step('A drive hit cuts delivered acceleration while preserving demand', async () => {
    await flight('strip').getByRole('button', { name: 'Burn 0.38 g' }).click();
    await expect(flight('live-g')).toHaveText('0.38 g');
    await target.selectOption({ label: 'Drive 1' });
    await rail.click();
    await expect(report).toHaveText(/Through hit.*Drive 1/);
    await expect(flight('demand')).toHaveText('0.38 g');
    await expect(flight('state')).toHaveText('Drive damage');
    expect(await reading('live-g')).toBeGreaterThan(0);
    expect(await reading('live-g')).toBeLessThan(.38);
    expect(await reading('drive-health')).toBeLessThan(100);
    expect(await reading('rcs-health')).toBeLessThan(100);
    await flight('cut').click();
    await expect(flight('live-g')).toHaveText('0.00 g');
  });

  await test.step('Pressure falls after a blast and leaking tanks drain on coast', async () => {
    const hull = await reading('hull');
    await target.selectOption({ label: 'Crew quarters' });
    await panel.getByRole('button', { name: 'Blast' }).click();
    await expect(report).toHaveText(/Blast.*Dorsal truss.*D04 Crew quarters/);
    expect(await reading('hull')).toBeLessThan(hull);
    await expect.poll(() => reading('pressure')).toBeLessThan(100);
    await target.selectOption({ label: 'CO₂ tanks' });
    await rail.click();
    await expect(report).toHaveText(/Through hit.*CO₂ tank/);
    expect(await reading('leak')).toBeGreaterThan(0);
    const before = await fuel();
    await expect.poll(fuel).toBeLessThan(before);
    await flight('pause').click();
    await expect(flight('state')).toHaveText('Paused');
  });

  await test.step('Closing the panel preserves damage and repair leaves spent fuel spent', async () => {
    const remaining = await fuel();
    await toggle.click();
    await expect(flight('navigation')).toBeVisible();
    await toggle.click();
    expect(await reading('leak')).toBeGreaterThan(0);
    await repair.click();
    await expectHealthy();
    expect(await fuel()).toBe(remaining);
  });

  await test.step('Reset orbit clears a new hit and restores fuel and targeting', async () => {
    await rail.click();
    expect(await reading('leak')).toBeGreaterThan(0);
    await flight('reset').click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(flight('navigation')).toBeVisible();
    await toggle.click();
    await expect(target).toHaveValue('Drive 1');
    await expectHealthy();
    expect(await fuel()).toBe(1);
  });
  expect(errors).toEqual([]);
});
