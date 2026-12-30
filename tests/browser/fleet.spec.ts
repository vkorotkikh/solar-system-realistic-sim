import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function openFleet(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  await page.goto('/?renderScale=0.5&maxPixelRatio=1' + query);
  const flight = (id: string) => page.locator('#flight-' + id);
  const search = flight('fleet').getByRole('searchbox', { name: 'Search ships' });
  const toggle = flight('fleet-toggle');
  return { flight, search, toggle, errors };
}

async function checkInspector(page: Page, link: string, activeButton: string) {
  const opened = page.waitForEvent('popup');
  await page.locator('#flight-' + link).click();
  const yard = await opened;
  try {
    await expect(yard.locator(activeButton)).toHaveAttribute('aria-pressed', 'true', { timeout: 25_000 });
  } finally {
    await yard.close();
  }
}

test('filter and launch Acheron by keyboard, switch to a fresh Hyperion orbit and leave flight', async ({ page }) => {
  const { flight, search, toggle, errors } = await openFleet(page);
  const arsia = flight('launch');
  const pavonis = flight('launch-pavonis');
  const ascraeus = flight('launch-ascraeus');
  await expect(ascraeus).toBeEnabled({ timeout: 80_000 });
  await flight('panel').locator(':scope > summary').click();
  await expect(search).toBeVisible();
  for (const ship of [arsia, pavonis, ascraeus]) await expect(ship).toBeVisible();
  const guides = flight('fleet-guides');
  const explorer = flight('fleet').getByRole('link', { name: /Mars precursor explorer/ });
  await expect(explorer).toHaveAttribute('href', /\/precursor\/index\.html$/);
  await expect(explorer).toHaveAttribute('target', '_blank');
  await expect(guides.getByRole('link', { name: /Hyperion/ })).toHaveAttribute('href', /shipyard\.html#stack$/);
  await expect(guides.getByRole('link', { name: /Pavonis/ })).toHaveAttribute('href', /\.html#section$/);
  await search.fill('455');
  await expect(arsia).toBeHidden();
  await expect(guides.getByRole('link')).toHaveCount(2);
  await search.fill('unknown');
  await expect(flight('fleet-empty')).toBeVisible();
  await search.press('Tab');
  await expect(explorer).toBeFocused();
  for (const ship of [arsia, pavonis, ascraeus]) await expect(ship).toBeHidden();
  await search.fill('cHeRo');
  await expect(flight('fleet-empty')).toBeHidden();
  await expect(pavonis).toBeHidden();
  await expect(arsia).toBeHidden();
  await expect(ascraeus).toHaveAccessibleName(/Fly Acheron/);
  await expect(guides.getByRole('link', { name: /Acheron/ })).toHaveAttribute('href', /\.html#ascraeus\/section$/);
  await expect(guides.getByRole('link', { name: /Pavonis/ })).toBeHidden();
  await search.press('ArrowDown');
  await expect(ascraeus).toBeFocused();
  await expect(flight('strip')).toBeHidden();
  await page.keyboard.press('Enter');

  await expect(flight('callsign')).toHaveText('ACHERON', { timeout: 40_000 });
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'acheron');
  await expect(flight('spec')).toContainText('455 m');
  await expect(flight('max-burn')).toHaveText('10 g');
  await expect(flight('acceleration')).toHaveAttribute('max', '10');
  await expect(flight('precursor')).toHaveAttribute('href', /\.html#ascraeus$/);
  await expect(flight('class')).toContainText('battlecruiser');
  await expect(flight('section')).toHaveAttribute('href', /\.html#ascraeus\/section$/);
  await expect(flight('board')).toBeHidden();
  await expect(flight('bay')).toBeHidden();
  await page.locator('[data-burn="0.38"]').click();
  await expect(flight('speed')).not.toHaveText('3.124 km/s');

  // Search keystrokes must leave the active burn and steering alone.
  await toggle.click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(ascraeus).toHaveAttribute('aria-current', 'true');
  await expect(ascraeus).toBeDisabled();
  await search.pressSequentially('ax');
  await expect(flight('heading')).toHaveValue('prograde');
  await expect(flight('live-g')).toHaveText('0.38 g');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await search.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  await toggle.press('Enter');
  await search.fill('hyperion');
  await search.press('ArrowDown');
  await expect(arsia).toBeFocused();
  await expect(flight('callsign')).toHaveText('ACHERON');
  await page.keyboard.press('Enter');
  await expect(flight('callsign')).toHaveText('HYPERION', { timeout: 40_000 });
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'hyperion');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(flight('speed')).toHaveText('3.124 km/s');
  await expect(flight('state')).toHaveText('Coasting');
  await expect(flight('section')).toHaveAttribute('href', /shipyard\.html#stack$/);
  await expect(flight('board')).toBeVisible();
  await expect(flight('bay')).toBeVisible();

  await flight('end').click();
  await expect(flight('strip')).toBeHidden();
  await expect(arsia).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(ascraeus).toBeEnabled();
  await expect(page.locator('#time-scale')).toBeEnabled();
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked();
  await expect(page).toHaveURL(url => !url.searchParams.has('flight') && url.searchParams.get('renderScale') === '0.5');
  expect(errors).toEqual([]);
});

test('fly Scirocco directly and find the troop carrier again after switching ships', async ({ page }) => {
  const { flight, search, toggle, errors } = await openFleet(page, '&flight=scirocco');
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout: 80_000 });
  await expect(flight('class')).toContainText(/assault|troop/i);
  await expect(flight('spec')).toContainText('430 crew');
  await expect(flight('spec')).toContainText('108 marines + 12 Force Recon');
  await expect(flight('dropships')).toBeVisible();
  await expect(flight('dropships')).toHaveAttribute('href', /\.html#bay$/);
  await checkInspector(page, 'dropships', '[data-view="bay"]');
  await expect(flight('max-burn')).toHaveText('8 g');
  await expect(flight('acceleration')).toHaveAttribute('max', '8');
  await expect(flight('board')).toHaveAccessibleName('Board Scirocco');
  await expect(flight('bay')).toBeHidden();
  await expect(flight('precursor')).toHaveAttribute('href', /\.html$/);
  const cutaway = flight('section');
  await expect(cutaway).toHaveAttribute('href', /\.html#section$/);
  const sectionUrl = await cutaway.getAttribute('href');
  await page.locator('[data-burn="0.38"]').click();
  await expect(flight('live-g')).toHaveText('0.38 g');

  await toggle.click();
  await flight('launch').click();
  await expect(flight('callsign')).toHaveText('HYPERION', { timeout: 40_000 });
  await expect(flight('board')).toBeVisible();
  await expect(flight('dropships')).toBeHidden();
  await toggle.click();
  await search.fill('troop');
  await expect(flight('fleet-guides').getByRole('link')).toHaveAttribute('href', sectionUrl!);
  await flight('launch-scirocco').click();
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout: 40_000 });
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'scirocco');
  await expect(flight('board')).toHaveAccessibleName('Board Scirocco');
  await expect(flight('state')).toHaveText('Coasting');
  await expect(flight('speed')).toHaveText('3.124 km/s');
  expect(errors).toEqual([]);
});

test('launch an independently piloted Kite from the fleet', async ({ page }) => {
  const { flight, search, errors } = await openFleet(page, '&flight=fleet');
  await expect(search).toBeEnabled({ timeout: 80_000 });
  const guide = flight('fleet-guides').getByRole('link');
  const fiveG = page.locator('[data-burn="5"]');
  await expect(guide).toHaveCount(5);
  await search.fill('corvette');
  await expect(guide).toHaveAttribute('href', /#kite$/);
  await flight('launch-kite').click();
  await expect(flight('callsign')).toHaveText('KITE', { timeout: 40_000 });
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'kite');
  await expect(flight('spec')).toContainText('6 crew');
  await expect(flight('section')).toHaveAttribute('href', /#kite$/);
  await checkInspector(page, 'section', '[data-view="kite"]');
  await expect(flight('max-burn')).toHaveText('10 g');
  await expect(flight('bay')).toBeHidden();
  await expect(flight('board')).toBeHidden();
  await expect(flight('state')).toHaveText('Coasting');
  await fiveG.click();
  await expect(flight('live-g')).toHaveText('5.00 g');
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

  test('open Acheron directly and switch to Pavonis by touch', async ({ page }) => {
    const { flight, search, toggle, errors } = await openFleet(page, '&flight=ascraeus&aboard=walk&view=bay');
    const panel = page.locator('#panel-toggle');
    await expect(flight('callsign')).toHaveText('ACHERON', { timeout: 80_000 });
    await expect(page.locator('#aboard')).toHaveCount(0);
    await expect(flight('bay-controls')).toBeHidden();
    await expect(panel).toHaveAttribute('aria-expanded', 'false');
    await panel.tap();
    await toggle.tap();
    await expect(search).toBeInViewport({ ratio: 0.99 });
    await search.fill('Pav');
    const pavonis = flight('launch-pavonis');
    await expect(pavonis).toBeInViewport({ ratio: 0.99 });
    await pavonis.tap();
    await expect(flight('callsign')).toHaveText('PAVONIS', { timeout: 40_000 });
    await expect(panel).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(({ searchParams }) => searchParams.get('flight') === 'pavonis'
      && !searchParams.has('aboard') && !searchParams.has('view'));
    await panel.tap();
    await expect(flight('max-burn')).toHaveText('12 g');
    await expect(flight('precursor')).toHaveAttribute('href', /\.html$/);
    await expect(flight('section')).toHaveAttribute('href', /\.html#section$/);
    await expect(toggle).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('a failed model load keeps Pavonis flying and allows a retry', async ({ page }) => {
  const { flight, search, toggle, errors } = await openFleet(page, '&flight=pavonis');
  const ascraeus = flight('launch-ascraeus');
  await expect(flight('callsign')).toHaveText('PAVONIS', { timeout: 80_000 });
  await page.locator('[data-burn="0.38"]').click();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await page.route(url => url.pathname.endsWith('/ascraeus.glb'),
    route => route.fulfill({ status: 503 }), { times: 1 });
  await toggle.click();
  await ascraeus.click();
  await expect(flight('message')).toContainText('Unable to start flight');
  await expect(flight('callsign')).toHaveText('PAVONIS');
  await expect(flight('live-g')).toHaveText('0.38 g');
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'pavonis');
  await expect(toggle).toBeEnabled();
  await expect(search).toBeEnabled();
  await expect(flight('launch-pavonis')).toBeDisabled();
  await expect(ascraeus).toBeEnabled();
  await expect(ascraeus).toBeFocused();

  await ascraeus.click();
  await expect(flight('callsign')).toHaveText('ACHERON', { timeout: 40_000 });
  await expect(flight('message')).not.toContainText('Unable');
  await expect(flight('state')).toHaveText('Coasting');
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'acheron');
  expect(errors).toEqual([]);
});

test('end flight cancels a slow ship switch and immediately restores the fleet', async ({ page }) => {
  const { flight, search, toggle, errors } = await openFleet(page, '&flight=fleet');
  const pavonis = flight('launch-pavonis');
  const ascraeus = flight('launch-ascraeus');
  await expect(search).toBeEnabled({ timeout: 80_000 });
  await expect(search).toBeInViewport();
  await pavonis.click();
  await expect(flight('callsign')).toHaveText('PAVONIS', { timeout: 40_000 });

  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const slowModel = /ascraeus[.]glb(?:[?].*)?$/;
  await page.route(slowModel, async route => {
    await gate;
    await route.continue();
  }, { times: 1 });
  await toggle.click();
  const request = page.waitForRequest(slowModel);
  await ascraeus.click();
  await request;
  await expect(flight('message')).toContainText('Loading Acheron');
  await flight('end').click();
  await expect(pavonis).toBeFocused();
  await expect(ascraeus).toBeEnabled();
  await expect(search).toBeEnabled();
  await expect(page).toHaveURL(url => !url.searchParams.has('flight'));

  const response = page.waitForResponse(slowModel);
  release();
  await (await response).finished();
  await flight('launch').click();
  await expect(flight('callsign')).toHaveText('HYPERION', { timeout: 40_000 });
  await expect(flight('board')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Mars precursor stages the lander, opens a robot and exposes both cargo controls on mobile', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/backend/shipyard/Martian/precursor/index.html');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Show touchdown').click();
  await expect(page.locator('#pins button')).toHaveCount(1);
  await button('Open lander').click();
  await expect(button('Inspect Service hauler')).toBeVisible();
  await button('Set up stations').click();
  await button('Inspect Biped technician').click();
  await expect(page).toHaveURL(/#biped$/);
  await page.keyboard.press('Escape');
  await expect(button('Show touchdown')).toBeVisible();

  await page.setViewportSize({ width: 320, height: 673 });
  await page.goto('/backend/shipyard/Martian/precursor/index.html#carrier');
  await expect(button('Inspect bay')).toBeInViewport({ ratio: 1 });
  await button('Inspect bay').click();
  await button('Full ship').click();
  await button('Close cargo bay').click();
  await expect(button('Inspect bay')).toBeHidden();
  await button('Open cargo bay').click();
  await expect(button('Inspect bay')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Mars deployment seeks across shots, returns to the site and exposes both rock tools', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/backend/shipyard/Martian/precursor/index.html');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Play demo')).toBeInViewport({ ratio: 1 });
  await button('Play demo').click();
  await button('Pause').click();
  const timeline = page.getByRole('slider', { name: 'Deployment time' });
  for (const [time, title] of [[30, 'Lay the test surface'], [8, 'Bring T1 down'], [38, 'Seal the depot']] as const) {
    await timeline.fill(String(time));
    await expect(page.locator('#shot')).toHaveText(title);
  }
  await button('Replay').click();
  await expect(page.locator('#shot')).toHaveText('Survey the approach');
  await page.keyboard.press('Escape');
  await expect(button('Play demo')).toBeFocused();
  await button('Mission brief').click();
  await expect(page.getByRole('dialog')).toContainText('4 × Biped technicians');
  await page.keyboard.press('Escape');
  const open = async (id: string) => { await page.evaluate(hash => { location.hash = hash; }, id); };
  await open('biped');
  await button('Equip rock pick').click();
  await expect(button('Stow rock pick')).toBeVisible();
  await open('hauler');
  await button('Unhitch sled').click();
  await button('Deploy rock tool').click();
  await button('Stow and hitch').click();
  await expect(button('Unhitch sled')).toBeVisible();
  await open('works');
  await button('Seal depot').click();
  await button('Open depot').click();
  expect(errors).toEqual([]);
});
