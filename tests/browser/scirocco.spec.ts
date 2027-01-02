import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

const cutaway = '/backend/shipyard/Martian/assault-carrier/index.html#';

async function flyScirocco(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  const flight = (id: string) => page.locator('#flight-' + id);
  const aboard = (id: string) => page.locator('#aboard-' + id);
  async function visitStations(...names: string[]) {
    for (const name of names) {
      const station = aboard('stations').getByRole('button', { name, exact: true });
      await station.click();
      await expect(station).toHaveAttribute('aria-pressed', 'true');
      await expect(aboard('contact')).toContainText('On deck');
    }
  }
  await page.goto('/?renderScale=0.5&maxPixelRatio=1&flight=scirocco' + query);
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout: 80_000 });
  return { flight, aboard, visitStations, errors };
}

test('board Scirocco, walk under thrust and return to the same flight', async ({ page }) => {
  const { flight, aboard, visitStations, errors } = await flyScirocco(page);
  await expect(flight('board')).toBeVisible();
  await expect(flight('board')).toHaveAccessibleName(/Board Scirocco/);
  await flight('rate').selectOption('10');
  await flight('board').click();
  const dialog = page.locator('#aboard');
  await expect(aboard('canvas')).toBeVisible({ timeout: 25_000 });
  await expect(aboard('name')).toHaveText('SCIROCCO');
  await expect(aboard('deck').locator('option')).toHaveCount(25);
  await expect(aboard('title')).toContainText('Bridge');
  await expect(aboard('deck')).toHaveValue('9');
  await expect(aboard('height')).toContainText('158 m from stern');
  await dialog.getByRole('button', { name: 'Walk' }).click();
  await expect(aboard('plan')).toHaveAttribute('href', cutaway + 'plan/D09');
  await expect(aboard('note')).toContainText('D08–D10');
  await visitStations('Watch', 'Operations', 'Capsule', 'Comms', 'Response', 'Air', 'Water', 'Command');
  await test.step('Ride by lift, then return to the normal deck entries at a walk station', async () => {
    const lifts = aboard('lifts');
    const lift = (name:string) => lifts.getByRole('button', { name: name + ' lift', exact: true });
    await expect(lifts.getByRole('button')).toHaveText(['Port lift', 'Freight lift']);
    await lift('Port').click();
    await aboard('canvas').press('PageUp');
    await expect(aboard('deck')).toHaveValue('8');
    await expect(lift('Port')).toHaveAttribute('aria-pressed','true');
    await expect(aboard('hint')).toContainText('Port lift');
    await lift('Freight').click();
    await aboard('canvas').press('PageDown');
    await expect(aboard('deck')).toHaveValue('9');
    await expect(aboard('hint')).toContainText('Freight lift');
    await aboard('deck').selectOption('19');
    await expect(lift('Freight')).toHaveAttribute('aria-pressed','true');
    await expect(aboard('contact')).toContainText('On deck');
    await aboard('stations').getByText('Loading').click();
    await expect(lifts.locator('[aria-pressed=true]')).toHaveCount(0);
    await aboard('deck').selectOption('9');
    await expect(aboard('stations').getByText('Command')).toHaveAttribute('aria-pressed','true');
  });
  await aboard('down').click();
  await expect(aboard('title')).toContainText('Training');
  await expect(aboard('drill')).toBeVisible();
  await expect(aboard('drill')).toHaveAttribute('href', /goliath-range\.html#trainer$/);
  await expect(aboard('inspect')).toHaveAttribute('href', /index\.html#trainer$/);
  await aboard('deck').selectOption('2');
  await expect(aboard('title')).toContainText('Briefing');
  await aboard('down').click();
  await expect(aboard('title')).toContainText('Crew quarters');
  await dialog.getByRole('button', { name: 'Deck stack' }).click();
  await expect(aboard('deck')).toHaveValue('3');
  await aboard('canvas').click();
  await expect(aboard('deck')).not.toHaveValue('3');
  await aboard('deck').selectOption('11');
  await dialog.getByRole('button', { name: 'Deck plan' }).click();
  await expect(aboard('title')).toContainText('Marine quarters');
  await dialog.getByRole('button', { name: 'Walk' }).click();
  await expect(aboard('rate')).toHaveValue('1');
  await expect(aboard('rate')).toBeDisabled();
  await expect(aboard('contact')).toContainText('On deck');
  await expect(aboard('boots')).toHaveAttribute('aria-pressed','true');
  await aboard('canvas').press('b');
  await expect(aboard('boots')).toHaveAttribute('aria-pressed','false');
  await expect(aboard('contact')).toContainText('Floating');
  await aboard('thrust').click();
  await expect.poll(async () => parseFloat(await aboard('g').innerText())).toBeCloseTo(.38, 2);
  await expect(aboard('contact')).toContainText('On deck');
  await aboard('canvas').focus();
  await page.keyboard.down('w');
  await expect(aboard('contact')).not.toContainText('0.00 m/s');
  await page.keyboard.up('w');

  await test.step('Visit avionics, flight control and the Marine drill links before air treatment', async () => {
    const stops = aboard('stations');
    await stops.getByText('Bunks').click();
    await expect(aboard('note')).toContainText('harness');
    await expect(aboard('drill')).toBeVisible();
    await aboard('deck').selectOption('12');
    await expect(aboard('drill')).toBeVisible();
    await aboard('deck').selectOption('1');
    await expect(aboard('title')).toContainText('Avionics');
    await expect(aboard('trainer')).toBeHidden();
    await expect(aboard('note')).toContainText('D09');
    await expect(stops.getByText('Receivers')).toHaveAttribute('aria-pressed','true');
    await visitStations('Tracking', 'Diagnostics');
    await aboard('deck').selectOption('9');
    await expect(aboard('title')).toContainText('Bridge');
    await expect(stops.getByText('Prep')).toHaveCount(0);
    await visitStations('Boarding', 'Hall', 'Exercises', 'Chariot');
    await stops.getByText('Helm').click();
    await expect(stops.getByText('Helm')).toHaveAttribute('aria-pressed','true');
    await aboard('deck').selectOption('13');
    await expect(aboard('title')).toContainText('Force Recon');
    await expect(aboard('inspect')).toBeVisible();
    await visitStations('Prep', 'Boarding', 'Hall', 'Exercises', 'Chariot', 'Goliath');
    await expect(aboard('note')).toContainText('12 regular Marines and 12 Recon');
    await aboard('deck').selectOption('17');
    await visitStations('Boarding', 'Hall', 'Exercises', 'Chariot');
    await aboard('deck').selectOption('14');
    await expect(aboard('title')).toContainText('Watch quarters');
    await expect(aboard('trainer')).toBeHidden();
    await aboard('deck').selectOption('8');
    await expect(aboard('air')).toContainText('550 aboard');
    await expect(aboard('air')).toContainText('462.0 kg');
    await expect(aboard('air')).toContainText('550 kg');
    await expect(aboard('air')).toContainText('4 banks hold about 528,000 L');
    await expect(aboard('air').getByRole('link', { name: /Cutaway → Fresh water/ })).toHaveAttribute('href', /index\.html#section\/water$/);
  });

  await test.step('Engineering shows the main tanks, nacelle buffers and separate reactor fuel', async () => {
    await expect(aboard('tanks')).toBeHidden();
    await aboard('deck').selectOption('20');
    const tanks = aboard('tanks');
    await expect(tanks).toContainText('deuterium');
    await expect(aboard('air')).toBeHidden();
    await expect(aboard('note')).toContainText('two fusion reactors');
    await expect(aboard('rings')).toHaveText('R1 100.0% · R2 100.0%');
    await expect(aboard('plan')).toHaveAttribute('href', cutaway + 'plan/D20');
    for (const [name, route] of [
      ['See reactors', 'reactor'], ['Main tanks', 'section/tanks'], ['Nacelle buffers', 'section/buffers'],
      ['Power feeds', 'section/power'], ['Emergency reserves', 'section/reserve'],
      ['Cable runs', 'section/cables'], ['Cooling', 'section/cooling'],
    ]) {
      await expect(tanks.getByRole('link', { name })).toHaveAttribute('href', cutaway + route);
    }
    await expect(tanks.locator('label')).toHaveText(['T01','T02','T03','T04','N01','N02','N03','N04']);
    for (const side of ['Starboard','Dorsal','Port','Ventral']) {
      await expect(tanks.getByRole('meter', { name: side + ' nacelle buffer', exact:true })).toHaveCount(1);
    }
    const levels = await tanks.locator('meter').evaluateAll(meters => meters.map(m => Number(m.getAttribute('value'))));
    expect(levels).toHaveLength(8);
    expect(levels[0]).toBeLessThan(1);
    expect(levels.every(fill => fill === levels[0])).toBe(true);
    expect(parseFloat(await aboard('co2-flow').innerText())).toBeGreaterThan(0);
    const mass = await aboard('co2-mass').innerText();
    await expect(aboard('co2-mass')).not.toHaveText(mass);
  });
  await test.step('Monitor a burn from a restrained engineering seat and walk out to the backup', async () => {
    await expect(aboard('seat').locator('option')).toHaveCount(6);
    await aboard('seat').selectOption('2');
    await aboard('strap').click();
    await expect(aboard('subtitle')).toContainText('Strapped in   ·   CO₂ supply');
    await expect(aboard('seat')).toBeDisabled();
    await page.keyboard.down('w');
    const time = await aboard('time').innerText();
    await expect(aboard('time')).not.toHaveText(time);
    await page.keyboard.up('w');
    await expect(aboard('contact')).toContainText('0.00 m/s  ·  Eye 1.49 m');
    await aboard('thrust').click();
    await expect(aboard('co2-flow')).toHaveText('0.00 kg/s');
    await expect(aboard('contact')).toContainText('Strapped in');
    await aboard('canvas').press('b');
    await aboard('strap').click();
    await expect(aboard('contact')).toContainText('Floating');
    await expect(aboard('boots')).toHaveAttribute('aria-pressed','false');
    await aboard('boots').click();
    await expect(aboard('contact')).toContainText('On deck');
    await expect(aboard('seat')).toBeEnabled();
    await aboard('thrust').click();
    await visitStations('Readouts', 'Projectors', 'Seats', 'Catwalk', 'Machinery', 'Switchyard', 'Service', 'Backup');
  });
  await aboard('pause').click();
  await expect(aboard('running')).toHaveText('Paused');
  const time = await aboard('time').innerText();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(flight('state')).toHaveText('Paused');
  await expect(flight('elapsed')).toHaveText(time);
  await expect(flight('rate')).toHaveValue('10');
  await expect(flight('live-g')).toHaveText('0.38 g');
  await flight('pause').click();
  await expect(flight('elapsed')).not.toHaveText(time);
  await flight('carrier-bay').click();
  await expect(flight('drop-launch')).toBeDisabled();
  await flight('cut').click();
  await expect(flight('drop-launch')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('open an old central lift bookmark at Port and cross the infirmary on foot to Freight', async ({ page }) => {
  const { aboard, visitStations, errors } = await flyScirocco(page, '&aboard=walk&deck=7&station=central');
  const canvas = aboard('canvas');
  const lifts = aboard('lifts');
  const contact = aboard('contact');
  await expect(canvas).toBeVisible({ timeout: 25_000 });
  await expect(aboard('deck')).toHaveValue('7');
  await expect(lifts.getByRole('button', { name: 'Port lift' })).toHaveAttribute('aria-pressed', 'true');
  await expect(aboard('hint')).toContainText('Port lift');
  await expect(aboard('down')).toHaveAttribute('aria-keyshortcuts', 'PageDown');

  // Back away from the Port doors along the straight aisle through the former shaft.
  await canvas.focus();
  await page.keyboard.down('s');
  await expect(contact).not.toContainText('0.00 m/s');
  await expect(aboard('down')).not.toHaveAttribute('aria-keyshortcuts', 'PageDown');
  await expect(contact).toContainText('On deck · 0.00 m/s', { timeout: 45_000 });
  await page.keyboard.up('s');

  // Only the opposite doors should offer a ride after turning to face them.
  await page.keyboard.down('ArrowRight');
  await expect(aboard('hint')).toContainText('Freight lift', { timeout: 20_000 });
  await page.keyboard.up('ArrowRight');
  await expect(aboard('down')).toHaveAttribute('aria-keyshortcuts', 'PageDown');
  await canvas.press('PageDown');
  await expect(aboard('deck')).toHaveValue('8');
  await expect(lifts.getByRole('button', { name: 'Freight lift' })).toHaveAttribute('aria-pressed', 'true');

  await test.step('Inspect life support and walk through the reserve gas doorway to Freight', async () => {
    await expect(aboard('title')).toHaveText('D08 Life support');
    await expect(aboard('plan')).toHaveAttribute('href', cutaway + 'plan/D08');
    await expect(aboard('pressure')).toHaveText('100.0%');
    await visitStations('Crossing', 'Air', 'Controls', 'Samples', 'Filters', 'Service', 'Supplies', 'Water', 'Reserve');
    await expect(lifts.locator('[aria-pressed=true]')).toHaveCount(0);
    await expect(aboard('up')).not.toHaveAttribute('aria-keyshortcuts', 'PageUp');

    // Back diagonally through the hatch at a crouch so the lift prompt
    // stays in reach even on slow software WebGL frames.
    await canvas.press('x');
    await expect(contact).toContainText('Eye 1.13 m');
    await Promise.all([page.keyboard.down('s'), page.keyboard.down('d')]);
    await expect(aboard('hint')).toContainText('Freight lift');
    await Promise.all([page.keyboard.up('s'), page.keyboard.up('d')]);
    await expect(contact).toContainText('On deck · 0.00 m/s');
    await expect(aboard('up')).toHaveAttribute('aria-keyshortcuts', 'PageUp');
  });

  await canvas.press('PageUp');
  await expect(aboard('deck')).toHaveValue('7');
  await visitStations('Crossing');
  await expect(lifts.locator('[aria-pressed=true]')).toHaveCount(0);
  await canvas.press('PageDown');
  await expect(aboard('deck')).toHaveValue('7');
  expect(errors).toEqual([]);
});

test('walk from Boarding to Chariot 02, climb to the flight deck and return', async ({ page }) => {
  const { aboard, errors } = await flyScirocco(page, '&aboard=walk&deck=13&station=boarding');
  const canvas = aboard('canvas');
  const ladder = aboard('ladder');
  const contact = aboard('contact');
  const group = aboard('group');
  await expect(canvas).toBeVisible({ timeout: 25_000 });
  await expect(ladder).toBeHidden();
  await canvas.focus();
  await page.keyboard.down('w');
  await expect(group).toContainText('Chariot 02', { timeout: 45_000 });
  // Continue to the physical stop as a player holding Forward would.
  await expect(ladder).toBeVisible({ timeout: 20_000 });
  await expect(contact).toContainText('0.00 m/s', { timeout: 20_000 });
  await page.keyboard.up('w');
  await expect(ladder).toHaveAccessibleName(/Climb/i);
  await expect(ladder).toHaveAttribute('aria-keyshortcuts', 'F');

  await canvas.press('p');
  await expect(ladder).toBeDisabled();
  await canvas.press('f');
  await expect(contact).toContainText('Eye 1.65 m');
  await canvas.press('p');
  await expect(ladder).toBeEnabled();
  await canvas.press('f');
  await expect(aboard('subtitle')).toContainText('Climbing', { timeout: 30_000 });
  await canvas.press('f');
  await expect(group).toContainText('Chariot 02 · Flight deck', { timeout: 45_000 });
  await expect(contact).toContainText('Eye 4.48 m');
  await canvas.press('b');
  await expect(contact).toContainText('Floating');
  await expect(ladder).toBeDisabled();
  await expect(ladder).toHaveAccessibleName(/Press B/i);
  await canvas.press('b');
  await expect(ladder).toHaveAccessibleName(/Descend/i);
  await canvas.press('f');
  await expect(aboard('subtitle')).toContainText('Descending');
  await expect(ladder).toBeEnabled({ timeout: 45_000 });
  await expect(ladder).toHaveAccessibleName(/Climb/i);
  await expect(group).not.toContainText('Flight deck');
  await expect(contact).toContainText('On deck · 0.00 m/s · Eye 1.65 m');

  await test.step('Recenter during another ascent and leave the boarding route', async () => {
    await canvas.press('f');
    await expect(aboard('subtitle')).toContainText('Climbing', { timeout: 30_000 });
    await aboard('frame').click();
    await expect(group).toContainText('Crew view');
    await expect(ladder).toBeHidden();
    await expect(contact).toContainText('On deck · 0.00 m/s · Eye 1.65 m');
    await aboard('deck').selectOption('12');
    await expect(ladder).toBeHidden();
  });
  expect(errors).toEqual([]);
});

test('enter D25 directly and ride both lifts through the aft service decks', async ({ page }) => {
  const { aboard, visitStations, errors } = await flyScirocco(page, '&aboard=walk&deck=25&station=decontamination');
  await expect(aboard('canvas')).toBeVisible({ timeout: 25_000 });
  await expect(aboard('stations').getByRole('button', { name: 'Decontamination' })).toHaveAttribute('aria-pressed', 'true');
  await expect(aboard('down')).toBeDisabled();
  for (const { deck, name, metres, stops, lift } of [
    { deck: 25, name: 'Recovery', metres: 91, stops: ['Returns', 'Decontamination'], lift: 'Freight' },
    { deck: 24, name: 'Pump service', metres: 95, stops: ['Test stands', 'Impellers'], lift: 'Port' },
    { deck: 23, name: 'Power switching', metres: 99, stops: ['Breakers', 'Feeders'], lift: 'Freight' },
    { deck: 22, name: 'Filter stores', metres: 103, stops: ['Cartridges', 'Filters'], lift: 'Port' },
    { deck: 21, name: 'Repair stores', metres: 107, stops: ['Plates', 'Shoring'], lift: 'Freight' },
  ]) {
    await expect(aboard('deck')).toHaveValue(String(deck));
    await expect(aboard('title')).toHaveText(`D${deck} ${name}`);
    await expect(aboard('height')).toHaveText(`${metres} m from stern · ${deck === 21 ? '3.52' : '3.76'} m clear`);
    await expect(aboard('plan')).toHaveAttribute('href', cutaway + 'plan/D' + deck);
    await expect(aboard('integrity')).toHaveText('100.0%');
    await expect(aboard('pressure')).toHaveText('100.0%');
    await expect(aboard('tanks')).toBeHidden();
    await visitStations(...stops);
    const landing = aboard('lifts').getByRole('button', { name: lift + ' lift' });
    await landing.click();
    await aboard('canvas').press('PageUp');
    await expect(aboard('deck')).toHaveValue(String(deck - 1));
    await expect(landing).toHaveAttribute('aria-pressed', 'true');
    await expect(aboard('hint')).toContainText(lift + ' lift');
  }
  await expect(aboard('tanks')).toBeVisible();
  await aboard('canvas').press('PageDown');
  await expect(aboard('deck')).toHaveValue('21');
  await expect(aboard('tanks')).toBeHidden();
  expect(errors).toEqual([]);
});

test('launch a dropship from Scirocco, follow it and reset the flight', async ({ page }) => {
  const { flight, aboard, errors } = await flyScirocco(page, '&view=dropships');
  const select = flight('drop-select');
  const launch = flight('drop-launch');
  const follow = flight('drop-follow');
  const range = flight('drop-range');
  const mass = async () => parseFloat((await flight('mass').innerText()).replaceAll(',', ''));
  await expect(flight('carrier-bay')).toHaveAttribute('aria-pressed', 'true');
  await expect(launch).toBeVisible();
  await expect(select.locator('option')).toHaveCount(3);
  await expect(follow).toBeHidden();
  await expect(flight('drop-rate')).toHaveValue('1');
  await select.selectOption('2');
  await flight('pause').click();
  await expect(launch).toBeDisabled();
  const full = await mass();
  expect(full).toBe(120027);
  await expect(flight('drop-cutaway')).toHaveAttribute('href', /#boat$/);
  await expect(flight('drop-staging')).toContainText('36 seats · 12 clamps');
  await flight('pause').click();
  await launch.click();
  // Freeze the separation so slow WebGL machines can check every interlock.
  await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');
  await expect(flight('drop-status')).toContainText('Clearing bay 2');
  expect(await mass()).toBe(full - 300);
  await expect(flight('drop-staging')).toContainText('24 seats · 8 clamps');
  await expect(flight('spec')).toContainText('87,700 t dry');
  await expect(launch).toBeHidden();
  for (const id of ['heading', 'acceleration', 'max-burn', 'auto-turn', 'autopilot']) {
    await expect(flight(id)).toBeDisabled();
  }
  // A small residual rotation can accumulate between release and pause.
  // The interlock must reject a new 5° command at that exact attitude.
  const heldTurn = await flight('turn').innerText();
  expect(heldTurn).toMatch(/^0\.\d°$/);
  await page.locator('#space-canvas').press('w');
  await expect(flight('turn')).toHaveText(heldTurn);
  await flight('drop-walk').click();
  await expect(aboard('deck')).toHaveValue('13', { timeout:25_000 });
  const stops = aboard('stations');
  await expect(stops.getByRole('button', {name:'Boarding'})).toHaveAttribute('aria-pressed','true');
  await expect(stops.getByRole('button', {name:'Chariot'})).toBeDisabled();
  await stops.getByRole('button', {name:'Hall'}).click();
  await expect(aboard('thrust')).toBeDisabled({ timeout: 25_000 });
  await expect(aboard('rate')).toHaveValue('1');
  await expect(aboard('boats')).toHaveText('2 / 3');
  await aboard('close').click();
  await follow.click();
  await expect(flight('drop-bays')).toBeVisible();
  await expect(select).toHaveValue('2');
  await flight('drop-rate').selectOption('10');
  await flight('pause').click();
  await expect(flight('heading')).toBeEnabled({ timeout: 25_000 });
  await expect(flight('autopilot')).toBeEnabled();
  await expect(flight('drop-status')).toContainText('Dropship 2 · Coasting');
  await expect(range).toBeVisible();
  const metres = async () => {
    const [value, unit] = (await range.innerText()).split(' ');
    expect(['m', 'km']).toContain(unit);
    return Number(value) * (unit === 'km' ? 1000 : 1);
  };
  const initial = await metres();
  expect(initial).toBeGreaterThan(0);
  await expect.poll(metres).toBeGreaterThan(initial);
  await flight('drop-bays').click();
  await expect(launch).toBeHidden();
  await select.selectOption('1');
  await expect(follow).toBeHidden();
  await launch.click();
  expect(await mass()).toBe(full - 600);
  await select.selectOption('2');
  await follow.click();
  await expect(page.locator('#status-focus')).toContainText('Dropship 2');
  await flight('drop-return').click();
  await expect(flight('chase')).toHaveAttribute('aria-pressed', 'true');
  await flight('map').click();
  await expect(flight('trail-label')).toHaveText('Scirocco trail');

  await test.step('Check the carrier’s loaded mass and thrust in the burn calculator after two launches', async () => {
    const opened = page.waitForEvent('popup');
    await flight('guide').click();
    const guide = await opened;
    try {
      await expect(guide.locator('#g')).toHaveAttribute('max', '8');
      await guide.locator('[data-g="8"]').click();
      await guide.locator('#hours').press('Home');
      for (const bay of [1, 2]) await guide.locator('[data-drop="' + bay + '"]').click();
      const loaded = Number((await guide.locator('#startMass').innerText()).replaceAll(',', ''));
      // The flight panel rounds to whole tonnes and the guide shows tenths.
      expect(Math.abs(loaded - (full - 600))).toBeLessThanOrEqual(.5);
      expect(Number(await guide.locator('#force').innerText())).toBeCloseTo(loaded * 8 * 9.80665 / 1e6, 3);
      await guide.locator('#reset').click();
      await expect(guide.locator('[data-drop][aria-pressed="true"]')).toHaveCount(0);
    } finally {
      await guide.close();
    }
  });
  await flight('reset').click();
  await expect(flight('state')).toHaveText('Coasting');
  expect(await mass()).toBe(full);
  await expect(flight('spec')).toContainText('88,000 t dry');
  await flight('carrier-bay').click();
  await expect(select).toHaveValue('1');
  for (const bay of ['1', '2', '3']) {
    await select.selectOption(bay);
    await expect(launch).toBeEnabled();
    await expect(follow).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('use the Chariot ladder by touch while wearing Goliath', async ({ page }) => {
    const { aboard, errors } = await flyScirocco(page, '&aboard=walk&deck=13&station=goliath');
    const ladder = aboard('ladder');
    const equip = aboard('equip');
    await expect(aboard('canvas')).toBeVisible({ timeout: 25_000 });
    await equip.tap();
    await expect(equip).toHaveText('Doff Goliath', { timeout: 25_000 });
    await aboard('stations').getByRole('button', { name: 'Chariot' }).tap();
    await expect(ladder).toBeHidden();
    const forward = aboard('keys').getByRole('button', { name: 'Forward' });
    const point = await forward.evaluate(button => {
      const { left, top, width, height } = button.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    });
    const finger = await page.context().newCDPSession(page);
    const holdForward = () => finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    const release = () => finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await holdForward();
    await expect(ladder).toBeVisible({ timeout: 25_000 });
    await release();

    await expect(ladder).toBeInViewport({ ratio: .99 });
    await ladder.tap();
    await expect(aboard('group')).toContainText('Flight deck', { timeout: 45_000 });
    await expect(aboard('contact')).toContainText('Eye 4.91 m');
    await expect(aboard('glass')).toBeVisible();
    await expect(ladder).toHaveAccessibleName(/Descend/i);
    await ladder.tap();
    await expect(ladder).toBeEnabled({ timeout: 45_000 });
    await expect(ladder).toHaveAccessibleName(/Climb/i);
    await expect(aboard('contact')).toContainText('Eye 2.08 m');
    await expect(equip).toHaveText('Doff Goliath');
    await expect(aboard('suit-fuel')).toHaveText('10.00 kg');
    // Descent leaves the wearer facing back out through the boarding lock.
    await holdForward();
    await expect(aboard('group')).toContainText('Marine hall 02', { timeout: 30_000 });
    await release();
    await finger.detach();
    await expect(ladder).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('enter Marine quarters directly, launch by touch and switch out of a live dropship camera', async ({ page }) => {
    const { flight, aboard, errors } = await flyScirocco(page, '&aboard=walk&deck=11&station=lift');
    await expect(aboard('canvas')).toBeVisible({ timeout: 25_000 });
    await expect(aboard('deck')).toHaveValue('11');
    await expect(aboard('title')).toContainText('Marine quarters');
    await expect(aboard('keys')).toBeInViewport({ ratio: 0.99 });
    const freight = aboard('lifts').getByRole('button', { name: 'Freight lift' });
    await expect(aboard('lifts')).toBeInViewport({ ratio: 0.99 });
    await expect(aboard('lifts').getByRole('button', { name: 'Port lift' })).toHaveAttribute('aria-pressed', 'true');
    await expect(aboard('hint')).toContainText('Port lift');
    await freight.tap();
    await aboard('down').tap();
    await expect(aboard('deck')).toHaveValue('12');
    await expect(freight).toHaveAttribute('aria-pressed', 'true');
    await expect(aboard('hint')).toContainText('Choose a deck');
    await aboard('close').tap({ timeout: 10_000 });
    await flight('carrier-bay').tap();
    await expect(flight('strip')).toBeInViewport({ ratio: 0.99 });
    await flight('drop-select').selectOption('3');
    await flight('drop-launch').tap();
    await flight('drop-follow').tap();
    await expect(flight('drop-range')).toBeInViewport({ ratio: 0.99 });
    await page.locator('#panel-toggle').tap();
    await flight('fleet-toggle').tap();
    await flight('launch').tap();
    await expect(flight('callsign')).toHaveText('HYPERION', { timeout: 40_000 });
    await expect(flight('carrier-bay')).toBeHidden();
    await expect(flight('drop-controls')).toBeHidden();
    await expect(flight('bay')).toBeVisible();
    await page.locator('#panel-toggle').tap();
    await expect(flight('board')).toHaveAccessibleName(/Board Hyperion/);
    await expect(page).toHaveURL(({ searchParams }) => searchParams.get('flight') === 'hyperion'
      && !searchParams.has('aboard') && !searchParams.has('deck'));
    expect(errors).toEqual([]);
  });
});
