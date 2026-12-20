import { expect, test } from '@playwright/test';
import ship from '../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json' with { type: 'json' };

test('standalone engineering guide agrees with the flight manifest and fits small screens', async ({ page }) => {
  await page.goto('/backend/shipyard/Martian/battlecruiser-heavy-v3/flight-physics.html');
  await page.context().setOffline(true);
  await expect(page.locator('figure svg')).toHaveCount(3);
  await expect(page.locator('.overline')).toContainText(ship.lengthM + ' m');
  await expect(page.locator('#handling')).toContainText(ship.hangar.openingHeightM + ' m height');
  await expect(page.locator('#handling')).toContainText(ship.hangar.openingWidthM + ' m width');
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.locator('body, .equation, table').evaluateAll(
      els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent?.trim().slice(0, 40)));
    expect(overflow).toEqual([]);
  }
  const empty = ship.dryMassKg + ship.crew.complement * ship.crew.kgPerPerson + ship.corvette.massKg;
  const full = empty + ship.waterKg;
  const whole = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
  for (const g of [0, 1, 15]) {
    await page.locator('[data-g="' + g + '"]').click();
    const acceleration = g * ship.standardGravity;
    const dv = acceleration * 86400;
    const mass = full * Math.exp(-dv / ship.exhaustMps);
    const force = mass * acceleration;
    const power = 10e6 + force * ship.exhaustMps / (2 * ship.jetEfficiency);
    await expect(page.locator('.reading span')).toHaveText([
      (force / 1e9).toFixed(2), whole.format((mass - empty) / 1000), whole.format(dv / 1000),
      whole.format(force / ship.exhaustMps), (100 * power / ship.reactorPowerW).toFixed(1),
      g ? (ship.exhaustMps * Math.log(mass / empty) / acceleration / 3600).toFixed(2) : '—',
    ]);
  }
  await page.locator('#hours').press('Home');
  await expect(page.locator('#force')).toHaveText('62.58');
  await expect(page.locator('#dv')).toHaveText('0');
});
