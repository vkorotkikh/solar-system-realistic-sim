import { expect, test } from '@playwright/test';
import ship from '../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json' with { type: 'json' };

test('offline shoulder study defaults to the 38 T refit and keeps the 26 T comparison', async ({ page }) => {
  await page.goto('/docs/plans/flight-controls/shoulder-brakes.html');
  await page.context().setOffline(true);
  await expect(page.getByRole('radio', { name: /38 T · Installed/ })).toBeChecked();
  await expect(page.locator('#fit')).toHaveText('38 T · Installed');
  await expect(page.locator('#distance')).toHaveText('26.69 km');
  const fixed = ship.dryMassKg + ship.crew.complement * ship.crew.kgPerPerson;
  const wet = fixed + ship.corvette.massKg + ship.propellantKg;
  const rated = wet * ship.brakes.maxG * ship.standardGravity / ship.brakes.axialFraction;
  for (const docked of [true, false]) {
    await page.locator('#kite').setChecked(docked);
    for (const percent of [100, 50, 10, .1]) {
      await page.locator('#fuel').fill(String(percent));
      const mass = fixed + (docked ? ship.corvette.massKg : 0) + ship.propellantKg * percent / 100;
      const g = Math.floor(100 * ship.brakes.maxG * wet / mass) / 100;
      const gross = mass * g * ship.standardGravity / ship.brakes.axialFraction;
      expect(gross).toBeLessThanOrEqual(rated);
      const generation = 10e6 + gross * ship.exhaustMps / (2 * ship.jetEfficiency);
      await expect(page.locator('#ceiling')).toHaveText(g.toFixed(2) + ' g');
      await expect(page.locator('#force')).toHaveText((gross * ship.brakes.axialFraction / 1e9).toFixed(3) + ' GN');
      await expect(page.locator('#power')).toHaveText((generation / 1e15).toFixed(2) + ' PW');
      await expect(page.locator('#heat')).toHaveText((10 + (generation - 10e6) * 2.3e-15).toFixed(1) + ' MW');
      await expect(page.locator('#flow')).toHaveText((gross / ship.exhaustMps / ship.propellantEfficiency).toFixed(2) + ' kg/s');
    }
  }
  await page.locator('#kite').check();
  await page.locator('#fuel').fill('100');
  await page.getByRole('radio', { name: /26 T · Previous/ }).check();
  await expect(page.locator('#fit')).toHaveText('26 T · Previous');
  await expect(page.locator('#ceiling')).toHaveText('1.00 g');
  await expect(page.locator('#distance')).toHaveText('52.19 km');
  await page.getByRole('radio', { name: /46 T · Concept/ }).check();
  await expect(page.locator('#fit')).toHaveText('46 T · Concept');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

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
  const tank = ship.tanks[0];
  await expect(page.locator('#burn')).toContainText(`radius of ${tank.radiusM} m and a length of ${tank.lengthM} m`);
  await expect(page.locator('#burn')).toContainText(`station ${tank.aftEndM[2]} m`);
  const empty = ship.dryMassKg + ship.crew.complement * ship.crew.kgPerPerson + ship.corvette.massKg;
  const full = empty + ship.propellantKg;
  expect(ship.propellantEfficiency).toBe(10);
  const impulsePerKg = ship.exhaustMps * ship.propellantEfficiency;
  const brakeN = full * ship.brakes.maxG * ship.standardGravity / ship.brakes.axialFraction;
  const halfTankG = Math.floor(100 * ship.brakes.maxG * full / (empty + ship.propellantKg / 2)) / 100;
  await expect(page.locator('#capture')).toContainText((brakeN / impulsePerKg).toFixed(2) + ' kg/s');
  await expect(page.locator('#capture')).toContainText(halfTankG.toFixed(2) + ' g');
  const whole = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
  function burn(g: number, hours: number) {
    const acceleration = g * ship.standardGravity;
    const dv = acceleration * 3600 * hours;
    const mass = full * Math.exp(-dv / impulsePerKg);
    const force = mass * acceleration;
    const power = 10e6 + force * ship.exhaustMps / (2 * ship.jetEfficiency);
    return { acceleration, dv, mass, force, power };
  }
  for (const g of [0, .38, 1, 15]) {
    await page.locator('[data-g="' + g + '"]').click();
    const { acceleration, dv, mass, force, power } = burn(g, 24);
    await expect(page.locator('.reading span')).toHaveText([
      (force / 1e9).toFixed(2), whole.format((mass - empty) / 1000), whole.format(dv / 1000),
      (force / impulsePerKg).toFixed(2), (100 * power / ship.reactorPowerW).toFixed(1),
      g ? (impulsePerKg * Math.log(mass / empty) / acceleration / 3600).toFixed(2) : '—',
    ]);
  }
  // Compare the static trial table with the burn model, including unscaled jet power.
  for (const [index, hours] of [0, 12, 24].entries()) {
    const { mass, force, power } = burn(15, hours);
    await expect(page.locator(`#burn tbody td:nth-child(${index + 2})`)).toHaveText([
      (force / 1e9).toFixed(2), whole.format((mass - empty) / 1000), (force / impulsePerKg).toFixed(2),
      (power / 1e15).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}),
    ]);
  }
  await page.locator('#hours').press('Home');
  const ignition = burn(15, 0);
  expect(ignition.force).toBeLessThanOrEqual(ship.thrustN);
  await expect(page.locator('#force')).toHaveText((ignition.force / 1e9).toFixed(2));
  await expect(page.locator('#dv')).toHaveText('0');
});
