import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('launch, burn, coast, steer, swap cameras and leave flight on the shared clock', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.goto('/?renderScale=0.5&maxPixelRatio=1');
  const byId = (id: string) => page.locator('#' + id);
  await byId('starship-tab').click({ timeout: 75_000 });
  await byId('shipyard').getByRole('button', { name: 'Fly Hyperion' }).click();
  await expect(byId('flight-strip')).toBeVisible({ timeout: 40_000 });
  await expect(byId('flight-state')).toHaveText('Coasting');
  await expect(byId('flight-guide')).toHaveAttribute('href', /flight-physics.*[.]html$/);
  await expect(byId('flight-gunnery')).toHaveAttribute('href', /range.*[.]html$/);
  await expect(byId('flight-precursor')).toHaveAttribute('href', /index(?:-[\w-]+)?[.]html$/);
  const orbitSummary = byId('flight-orbit-data').locator(':scope > summary');
  await orbitSummary.press('Enter');
  await expect(byId('flight-range')).toBeVisible();
  await expect(byId('flight-range')).toHaveText(/km$/);
  await orbitSummary.press('Space');
  await expect(byId('flight-range')).toBeHidden();
  await expect(byId('flight-panel').locator(':scope > summary')).toHaveAttribute('aria-expanded', 'true');
  await expect(byId('flight-speed')).toHaveText('3.124 km/s');
  await expect(byId('time-scale')).toBeDisabled();
  await expect(byId('toggle-realistic-scale')).toBeChecked();
  const gauge = byId('flight-propellant');
  await expect(gauge).toHaveAccessibleName('CO₂ propellant');
  const propellant = () => gauge.evaluate((e: HTMLProgressElement) => e.value);
  const initial = await propellant();
  await page.locator('[data-burn="0.38"]').click();
  await expect(byId('flight-flow')).toHaveText('5.06 kg/s');
  await expect(byId('flight-speed')).not.toHaveText('3.124 km/s');
  await byId('flight-pause').click();
  await expect(byId('flight-state')).toHaveText('Paused');
  const afterBurn = await propellant();
  expect(afterBurn).toBeLessThan(initial);
  const flightTime = await byId('flight-elapsed').innerText();
  await byId('flight-board').click();
  await expect(byId('aboard-time')).toHaveText(flightTime, { timeout: 25_000 });
  await page.keyboard.press('Escape');
  await expect(byId('aboard')).toHaveCount(0);
  await expect(byId('flight-elapsed')).toHaveText(flightTime);
  await expect(byId('flight-live-g')).toHaveText('0.38 g');
  expect(await propellant()).toEqual(afterBurn);
  await test.step('Refill CO₂ while paused without resetting the flight', async () => {
    const speed = await byId('flight-speed').innerText();
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    await byId('flight-refill').click();
    await expect(gauge).toHaveJSProperty('value', 1);
    await expect(byId('flight-state')).toHaveText('Paused');
    await expect(byId('flight-elapsed')).toHaveText(flightTime);
    await expect(byId('flight-speed')).toHaveText(speed);
    await expect(byId('flight-live-g')).toHaveText('0.38 g');
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
  });
  await page.locator('[data-burn="15"]').click();
  await expect(byId('flight-live-g')).toHaveText('15.00 g');
  await expect(byId('flight-acceleration')).toHaveValue('15');
  await byId('flight-telemetry').click();
  await expect(byId('flight-diagnostics')).toContainText('Deuterium fuels the fusion reactor');
  await expect(byId('flight-generation')).toHaveText(/1077\.\d+ PW/);
  await expect(byId('flight-endurance')).toHaveText(/^281:/);
  await byId('flight-map').click();
  await expect(byId('flight-map')).toHaveAttribute('aria-pressed', 'true');
  await byId('flight-aft').click();
  await expect(byId('flight-aft')).toHaveAttribute('aria-pressed', 'true');
  await byId('space-canvas').focus();
  await page.keyboard.press('e');
  await expect(byId('flight-heading')).toHaveValue('manual');
  await expect(byId('flight-roll')).toHaveText('5.0° right');
  await expect(byId('flight-turn')).toHaveText('5.0°');
  await page.keyboard.press('d');
  await expect(byId('flight-turn')).toHaveText('5.1°');
  await page.locator('[data-steer="a"]').click();
  await page.locator('[data-steer="q"]').click();
  await expect(byId('flight-turn')).toHaveText('0.0°');
  await expect(byId('flight-roll')).toHaveText('0.0°');
  await expect(byId('flight-elapsed')).toHaveText(flightTime);
  await byId('flight-chase').click();
  await byId('flight-heading').selectOption('retrograde');
  await expect(byId('flight-turn')).toHaveText(/1[78]\d\.\d°/);
  await byId('space-canvas').click();
  await page.keyboard.press('w');
  await expect(byId('flight-heading')).toHaveValue('manual');
  expect(await propellant()).toEqual(1);
  await page.keyboard.press('x');
  await expect(byId('flight-flow')).toHaveText('0.00 kg/s');
  await expect(byId('flight-generation')).toHaveText('10.0 MW');
  await expect(byId('flight-power')).toHaveText('0.000 PW');
  const paused = await byId('flight-elapsed').textContent();
  await byId('flight-pause').click();
  await expect(byId('flight-elapsed')).not.toHaveText(paused!);
  // Steering jets draw from the same CO₂ tanks with the main drives off.
  await expect.poll(propellant).toBeLessThan(1);
  await expect(byId('flight-flow')).toHaveText('0.00 kg/s');
  await byId('flight-reset').click();
  expect(await propellant()).toBeCloseTo(1, 5);
  await byId('flight-brakes').click();
  await expect(byId('flight-live-g')).toHaveText('-1.00 g');
  await expect(byId('flight-state')).toHaveText('Braking');
  await expect.poll(propellant).toBeLessThan(1);
  await byId('space-canvas').press('x');
  await expect(byId('flight-flow')).toHaveText('0.00 kg/s');
  await byId('flight-end').click();
  await expect(byId('flight-strip')).toBeHidden();
  await expect(byId('time-scale')).toBeEnabled();
  await expect(byId('toggle-realistic-scale')).toBeEnabled();
  await expect(byId('toggle-realistic-scale')).toBeChecked();
  expect(errors).toEqual([]);
});

test('fly Pavonis from a deep link, reset its orbit and switch ships without reloading', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const byId = (id: string) => page.locator('#flight-' + id);
  const name = byId('strip').locator('.flight-id strong');
  const propellant = () => byId('propellant').evaluate((e: HTMLProgressElement) => e.value);
  await page.goto('/?flight=pavonis&aboard=walk&renderScale=0.5&maxPixelRatio=1');
  await expect(name).toBeVisible({ timeout: 80_000 });
  await expect(name).toHaveText('PAVONIS');
  await expect(byId('spec')).toContainText('455 m');
  await expect(byId('max-burn')).toHaveText('12 g');
  await expect(byId('acceleration')).toHaveAttribute('max', '12');
  await expect(page.locator('#aboard')).toHaveCount(0);
  await expect(byId('board')).toBeHidden();
  await expect(byId('bay')).toBeHidden();
  await expect(byId('precursor')).toBeVisible();
  await page.locator('[data-burn="0.38"]').click();
  await expect(byId('live-g')).toHaveText('0.38 g');
  await expect.poll(propellant).toBeLessThan(1);
  await byId('reset').click();
  await expect(byId('state')).toHaveText('Coasting');
  expect(await propellant()).toBeCloseTo(1, 5);
  await expect(name).toHaveText('PAVONIS');

  await byId('map').click();
  await expect(byId('trail-label')).toHaveText('Pavonis trail');
  await byId('end').click();
  await expect(byId('launch-pavonis')).toBeFocused();
  await expect(byId('launch-pavonis')).toBeInViewport();
  await byId('launch').click();
  await expect(name).toBeVisible({ timeout: 40_000 });
  await expect(name).toHaveText('HYPERION');
  await expect(byId('max-burn')).toHaveText('15 g');
  await expect(byId('board')).toBeVisible();
  await expect(byId('bay')).toBeVisible();
  await byId('end').click();
  await byId('launch-pavonis').click();
  await expect(name).toBeVisible({ timeout: 40_000 });
  await expect(name).toHaveText('PAVONIS');
  await expect(byId('bay')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the hangar keeps a queued escape until the pilot explicitly cancels it', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  await page.goto('/?flight=arsia&view=pilot&approach=mars&renderScale=0.5&maxPixelRatio=1');
  const flight = (id: string) => page.locator('#flight-' + id);
  const aboard = (id: string) => page.locator('#aboard-' + id);
  await flight('route').click({ timeout: 80_000 });
  await page.getByRole('button', { name: 'Open flight controls' }).click();
  await flight('board').click();
  await page.locator('#aboard [data-view="hangar"]').click({ timeout: 25_000 });
  await expect(aboard('advice')).toContainText('Cancel the route');
  await expect(aboard('thrust')).toBeDisabled();
  await aboard('thrust').dispatchEvent('click');
  await expect(aboard('cut')).toHaveText('Cancel route');
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(aboard('cut')).toBeInViewport({ ratio: .99 });
  await aboard('cut').click();
  await expect(aboard('cut')).toBeDisabled();
  await aboard('cut').dispatchEvent('click');
  await expect(aboard('thrust')).toBeEnabled();
  await aboard('exit').click();
  await expect(flight('state')).toHaveText('Paused');
  await expect(flight('live-g')).toHaveText('0.00 g');
  await expect(flight('turn')).toHaveText('0.0°');
});

test('board, walk in free fall and under thrust, and cycle the rear hangar', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene');
  test.setTimeout(210_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.goto('/?flight=arsia&aboard=stack&renderScale=0.5&maxPixelRatio=1');
  const hud = (id: string) => page.locator('#aboard-' + id);
  const views = page.getByRole('navigation', { name: 'Onboard views' });
  const active = views.getByRole('button', { pressed: true });
  const view = async (name: string) => {
    await views.getByRole('button', { name, exact: true }).click();
    await expect(active).toHaveText(name);
  };
  const bay = (name: string) => page.locator('[data-bay="' + name + '"]');
  await expect(hud('canvas')).toBeVisible({ timeout: 80_000 });
  await expect(active).toHaveText('Deck stack');
  await expect(hud('subtitle')).toHaveText('32 decks · 2,040 crew');
  await expect(hud('footprint')).toHaveText('56 m across flats · 9 m corner setbacks');
  await expect(hud('deck').locator('option')).toHaveCount(32);
  await hud('deck').selectOption('17');
  await expect(hud('stack-plan')).toHaveText('Open D17 plan');
  await hud('up').click();
  await expect(hud('stack-plan')).toHaveText('Open D16 plan');
  await hud('stack-plan').click();
  await expect(active).toHaveText('Deck plan');
  await expect(hud('deck')).toHaveValue('16');
  await expect(hud('subtitle')).toHaveText('44.4 × 30 m hall · Armoured command');
  await expect(hud('sectors').locator('button')).toHaveCount(1);
  await expect(hud('entry')).toHaveText('Enter from lift B');
  await hud('sectors').getByText('CIC · Tactical plot').click();
  await expect(active).toHaveText('Walk');
  await expect(hud('subtitle')).toContainText('Lift B landing');
  await hud('canvas').focus();
  await page.keyboard.down('w');
  try {
    await expect(hud('subtitle')).toContainText('CIC approach', { timeout: 12_000 });
    // Follow the left rail until it opens onto the transverse landing.
    await page.keyboard.down('a');
    try {
      await expect(hud('subtitle')).toContainText('CIC landing', { timeout: 45_000 });
      await expect(hud('subtitle')).toContainText('Side catwalk', { timeout: 20_000 });
    } finally {
      await page.keyboard.up('a');
    }
    await expect(hud('subtitle')).toContainText('Lift A landing', { timeout: 60_000 });
  } finally {
    await page.keyboard.up('w');
  }
  await hud('frame').click();
  await expect(hud('subtitle')).toContainText('Lift B landing');
  await hud('deck').selectOption('32');
  await view('Deck plan');
  await expect(hud('footprint')).toContainText('56 m across flats');
  await expect(hud('sectors').locator('button')).toHaveCount(8);
  await hud('sectors').getByText('EVA suit lockers').click();
  await expect(hud('subtitle')).toContainText('Cross-deck aisle');
  await expect(hud('rate')).toHaveValue('1');
  await expect(hud('contact')).toContainText('Floating');
  await hud('canvas').focus();
  await page.keyboard.down('w');
  await expect(hud('contact')).not.toContainText('0.00 m/s');
  await page.keyboard.up('w');
  await hud('thrust').click();
  await expect(hud('contact')).toContainText('On deck');
  await expect(hud('g')).toContainText('0.38');

  await view('Kite');
  const levels = hud('levels');
  const selected = levels.getByRole('button', { pressed: true });
  const section = hud('kite-section');
  const camera = hud('kite-camera');
  const profile = hud('profile');
  const expectDeck = async (number: string, name: string) => {
    await expect(selected).toContainText(name);
    await expect(hud('subtitle')).toHaveText(number + ' · ' + name);
    await expect(hud('kite-enter')).toBeEnabled();
  };

  // Sample the ship's silhouette before WebGL releases its drawing buffer.
  // The grid, labels and controls are outside the transparent canvas.
  const framing = () => hud('canvas').evaluate(async (source: HTMLCanvasElement) => {
    await new Promise<number>(requestAnimationFrame);
    const sample = document.createElement('canvas');
    const size = 256;
    sample.width = sample.height = size;
    const ctx = sample.getContext('2d')!;
    ctx.drawImage(source, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    let left = size, right = -1, top = size, bottom = -1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (data[4 * (y * size + x) + 3] < 128) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const width = (right - left + 1) / size, height = (bottom - top + 1) / size;
    return {
      width, height, aspect: width * source.width / (height * source.height),
      margin: Math.min(left, top, size - right - 1, size - bottom - 1),
    };
  });

  await expect(levels.locator('button:enabled')).toHaveCount(10);
  await expect(levels).toHaveAccessibleDescription(/ventral stairs.*D02–D10.*inclined ladder.*D01 pilot station/i);
  const lengthM = 67.5;
  await expect(hud('kite-dimensions')).toContainText(`${lengthM} m long · 24.2 m beam`);
  await expect(hud('kite-pitch')).toHaveText('3.25 m pitch · 3.03 m clear');
  await expect(hud('kite-size').getByRole('status')).toHaveCount(0);
  await expect(section).toHaveAccessibleName('Kite cutaway view');
  await expect(section.locator('option:checked')).toHaveText('Front elevation');
  await expect(camera).toBeHidden();
  const front = await framing();
  expect(front.height).toBeGreaterThan(.65);
  expect(front.margin).toBeGreaterThan(0);

  await section.selectOption({ label: 'Deck detail' });
  await expectDeck('D01', 'Pilot station');
  await levels.getByText('Command bridge').click();
  await expectDeck('D02', 'Command bridge');
  await levels.getByText('Magazine and equipment').click();
  await hud('frame').click();
  await expect(section.locator('option:checked')).toHaveText('Deck detail');
  await expectDeck('D08', 'Magazine and equipment');
  const detail = await framing();
  expect(detail.width).toBeGreaterThan(.55);
  expect(detail.margin).toBeGreaterThan(0);

  await section.selectOption({ label: 'Perspective' });
  await levels.getByText('Airlock and armoury').click();
  await expect(section.locator('option:checked')).toHaveText('Perspective');
  await expectDeck('D03', 'Airlock and armoury');
  await section.selectOption({ label: 'Front elevation' });
  await levels.getByText('Medbay and lab').click();
  await expectDeck('D04', 'Medbay and lab');
  await levels.getByText('Galley and mess').click();
  await expectDeck('D05', 'Galley and mess');
  const cargo = levels.getByText('Cargo hold');
  await cargo.click();
  await expectDeck('D10', 'Cargo hold');
  await cargo.click();
  await expect(selected).toHaveCount(0);
  await expect(hud('subtitle')).toHaveText('Corvette · 10 decks');

  await hud('cutaway').click();
  await expect(hud('cutaway')).toHaveText('Show cutaway');
  await expect(section).toBeHidden();
  await expect(profile).toBeVisible();
  await expect(camera).toHaveAccessibleName('Kite exterior camera');
  await expect(camera.locator('option')).toHaveCount(8);
  for (const name of ['D03 · boarding lock', 'D10 · service lock', 'Drive · bell and truss']) {
    await camera.selectOption({ label: name });
    await hud('frame').click();
    await expect(camera).toHaveValue(name);
  }
  await cargo.click();
  await expect(camera).toBeHidden();
  await expectDeck('D10', 'Cargo hold');
  await expect(profile).toHaveAccessibleName('Side profile');
  await profile.click();
  await expect(profile).toHaveAttribute('aria-pressed', 'true');
  await expect(camera).toBeVisible();
  await expect(camera).toHaveValue('Side profile');
  await expect(section).toBeHidden();
  await expect(selected).toHaveCount(0);
  await expect(hud('subtitle')).toHaveText('Side profile');
  const side = await framing();
  expect(side.height).toBeGreaterThan(.65);
  expect(side.margin).toBeGreaterThan(0);
  // The elevations span 24.2 m over the midship guns and 20.4 m over the aft pair.
  expect(Math.abs(front.aspect * lengthM - 24.2)).toBeLessThan(1);
  expect(Math.abs(side.aspect * lengthM - 20.4)).toBeLessThan(1);
  // Stowing the aft pair narrows the profile. Check the rendered battery in both directions.
  const pdc = hud('pdc');
  await expect(pdc).toHaveAccessibleName('Stow PDCs');
  await pdc.click();
  await expect(pdc).toHaveAccessibleName('Deploy PDCs');
  // The stowed rear mounts reach 8.85 m either side of the axis.
  await expect.poll(async () => Math.abs((await framing()).aspect * lengthM - 17.7)).toBeLessThan(.8);
  await pdc.click();
  await expect.poll(async () => Math.abs((await framing()).aspect - side.aspect) * lengthM).toBeLessThan(.5);
  await levels.getByText('Pilot station').click();
  await expect(profile).toHaveAttribute('aria-pressed', 'false');
  await expect(section).toBeVisible();
  await expectDeck('D01', 'Pilot station');

  await view('Rear hangar');
  await expect(hud('bay-size')).toContainText('72 m high · 12 service levels');
  await expect(hud('subtitle')).toContainText('38.25 × 63 m');
  await expect(hud('inspect-airlock')).toBeHidden();
  await hud('catwalk').click();
  await expect(hud('subtitle')).toContainText('Gallery 08 · Kite D03');
  await hud('inspect-airlock').click();
  await expect(active).toHaveText('Kite');
  await expectDeck('D03', 'Airlock and armoury');
  await view('Rear hangar');
  await hud('catwalk').click();
  await expect(hud('catwalk')).toHaveAttribute('aria-pressed', 'true');
  await expect(bay('vent')).toBeDisabled();
  await expect(hud('thrust')).toBeDisabled();
  await hud('cut').click();
  await expect(hud('cut')).toBeDisabled();
  await expect(bay('open')).toBeDisabled();
  await hud('rate').selectOption('600');
  for (const action of ['vent','open','deploy']) await bay(action).click();
  await expect(hud('status')).toHaveText('Kite aligned');
  await expect(hud('pitch')).toHaveText('90.0°');
  await expect(hud('turn')).toHaveText('0.00°/s');
  await expect(hud('clamps')).toHaveText('Released');
  await expect(hud('range')).toBeHidden();
  await expect(hud('catwalk')).toBeDisabled();
  await expect(hud('catwalk')).toHaveAttribute('aria-pressed', 'false');
  await expect(hud('inspect-airlock')).toBeHidden();
  await expect(bay('close')).toBeDisabled();
  await expect(hud('thrust')).toBeDisabled();
  await expect(bay('launch')).toBeEnabled();
  await hud('pause').click();
  await expect(bay('launch')).toBeDisabled();
  await expect(bay('recover')).toBeDisabled();
  await hud('pause').click();
  await expect(bay('launch')).toBeEnabled();
  for (const action of ['recover','close','pressurize']) await bay(action).click();
  await expect(hud('status')).toHaveText('Pressurized');
  await expect(hud('pitch')).toHaveText('0.0°');
  await expect(hud('clamps')).toHaveText('Locked');
  await expect(hud('catwalk')).toBeEnabled();
  await expect(hud('thrust')).toBeEnabled();
  await hud('exit').click();
  await expect(page.locator('#aboard')).toHaveCount(0);
  await expect(page.locator('#flight-rate')).toHaveValue('60');
  await expect(page.locator('#flight-strip')).toBeVisible();
  expect(errors).toEqual([]);
});
