import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 210_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene and ship models');
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
});
test.afterEach(async ({ page }) => retireWebGlPage(page));

type View = 'solar' | 'starship' | 'earth';

async function open(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.goto('/?renderScale=0.5&maxPixelRatio=1' + query, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', /./, { timeout: 90_000 });
  const flight = (id: string) => page.locator('#flight-' + id);
  const tab = (view: View) => page.locator(`#${view}-tab`);
  const range = page.locator('#status-zoom');
  const gallery = page.locator('#shipyard');
  const fly = (ship: string) => gallery.getByRole('button', { name: 'Fly ' + ship });
  await expect(range).toHaveText(/\d/);
  /** One selected tab, one drawer panel and one set of instruments over the canvas. */
  async function expectView(view: View, flying = false) {
    await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', view);
    await expect(page.locator('[role=tab][aria-selected=true]')).toHaveId(view + '-tab');
    await expect(page.locator('[role=tab][tabindex="0"]')).toHaveId(view + '-tab');
    await expect(page.locator('[role=tabpanel]:not([hidden])')).toHaveId(view + '-panel');
    await expect(page.locator('[role=tabpanel]:not([inert])')).toHaveId(view + '-panel');
    await expect(flight('strip')).toBeVisible({ visible: view === 'starship' && flying });
    await expect(gallery).toBeVisible({ visible: view === 'starship' && !flying });
    await expect(page.locator('.earth-readout')).toBeVisible({ visible: view === 'earth' });
    await expect(page.locator('#status-bar')).toBeVisible({ visible: view === 'solar' || (view === 'starship' && !flying) });
    // Only the camera's owner writes its distance. A chase camera sits within a few kilometres.
    if (view === 'starship' && flying) await expect(range).toHaveText(/^Range · \d{1,2} km$/);
    if (view === 'earth') await expect(range).toHaveText(/^Earth clearance/);
  }
  return { flight, tab, fly, gallery, range, expectView, errors };
}

const visits = (page: Page) => page.evaluate(() => history.length);

/** Follow Jupiter from a chosen distance, then launch Hyperion from the Starship tab. */
async function flyFromJupiter(page: Page) {
  const app = await open(page);
  const { flight, tab, fly, range, expectView } = app;
  await page.locator('#body-list').selectOption('jupiter');
  await page.locator('#follow-body').press('Enter');
  await page.locator('#space-canvas').press('+');
  const focus = page.locator('#status-focus');
  await expect(focus).toHaveText('Following · Jupiter');
  await expect(range).toHaveText(/^Range · [\d.]+ AU$/);
  const solarRange = (await range.textContent())!;
  const entries = await visits(page);
  await tab('starship').click();
  await expectView('starship');
  // Without a ship the camera stays put until something launches.
  await expect(range).toHaveText(solarRange);
  await fly('Hyperion').click();
  await expect(flight('callsign')).toHaveText('HYPERION', { timeout: 40_000 });
  await expectView('starship', true);
  expect(await visits(page)).toBe(entries + 1);

  const elapsed = flight('elapsed');
  return {
    ...app, focus,
    async advances() {
      const then = await elapsed.textContent();
      await expect(elapsed).not.toHaveText(then!, { timeout: 20_000 });
    },
    async expectSolarPose() {
      await expectView('solar', true);
      await expect(focus).toHaveText('Following · Jupiter');
      await expect(range).toHaveText(solarRange);
      await expect(page.locator('#body-list')).toHaveValue('jupiter');
    },
  };
}

test('a burn outlasts a visit to Solar System, where the pilot\'s keys do nothing', async ({ page }) => {
  const { flight, tab, focus, advances, expectView, expectSolarPose, errors } = await flyFromJupiter(page);
  const scale = page.locator('#toggle-realistic-scale');
  await page.locator('[data-burn="0.38"]').click();
  await flight('aft').click();
  await expect(flight('live-g')).toHaveText('0.38 g');
  const speed = await flight('live-speed').textContent();
  await tab('solar').click();
  await expectSolarPose();
  await expect(scale).toBeEnabled();
  await expect(scale).not.toBeChecked();
  await expect(flight('map-key')).toBeHidden();
  await advances();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await expect(flight('live-speed')).not.toHaveText(speed!);
  const heading = await flight('heading').inputValue();
  await page.locator('#space-canvas').press('x');
  await page.locator('#space-canvas').press('q');
  await advances();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await expect(flight('heading')).toHaveValue(heading);

  await tab('starship').click();
  await expectView('starship', true);
  await expect(focus).toHaveText('Aft view · Hyperion');
  await expect(flight('aft')).toHaveAttribute('aria-pressed', 'true');
  await expect(scale).toBeChecked();
  await flight('end').click();
  await expectView('starship');
  await expect(page.locator('#time-scale')).toBeEnabled();
  await tab('solar').click();
  await expectSolarPose();
  expect(errors).toEqual([]);
});

test('the autopilot flies on through Solar System, Back and Forward', async ({ page }) => {
  const { flight, tab, advances, expectSolarPose, errors } = await flyFromJupiter(page);
  await test.step('Hand over to the autopilot and look at Jupiter', async () => {
    await flight('autopilot').click();
    await flight('rate').selectOption('3600');
    await flight('map').click();
    await expect(flight('frame')).toHaveText(/orbit map$/);
    const date = page.locator('#time-date');
    const today = await date.textContent();
    await tab('solar').click();
    await expectSolarPose();
    await expect(flight('frame')).toHaveText('Heliocentric view');
    await expect(page.locator('#time-scale-value')).toHaveText('Flight 3600×');
    await expect(date).not.toHaveText(today!, { timeout: 60_000 });
    await advances();
    await expect(flight('nav-phase')).toContainText('Autopilot');
  });

  await test.step('Back and Forward keep the flight and its view', async () => {
    const count = await visits(page);
    await page.goBack();
    await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', 'starship');
    await expect(flight('map')).toHaveAttribute('aria-pressed', 'true');
    await expect(flight('map-key')).toBeVisible();
    await expect(flight('nav-phase')).toContainText('Autopilot');
    await page.goForward();
    await expectSolarPose();
    expect(await visits(page)).toBe(count);
  });
  expect(errors).toEqual([]);
});

test('each view keeps its own camera from Solar System through Starship and Earth and back', async ({ page }) => {
  test.setTimeout(300_000); // Drawing Earth in software takes seconds a frame.
  const { flight, tab, focus, expectView, expectSolarPose, errors } = await flyFromJupiter(page);
  await page.locator('[data-burn="0.38"]').click();
  await flight('aft').click();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await tab('earth').click();
  await expectView('earth', true);
  await page.locator('#space-canvas').press('ArrowUp');
  await page.locator('#space-canvas').press('+');
  const altitude = page.locator('#earth-panel dd').nth(1);
  await expect.poll(async () => {
    const before = await altitude.textContent();
    await page.waitForTimeout(500);
    return before === await altitude.textContent();
  }).toBe(true);
  const height = await altitude.textContent();
  // Earth has always taken its hands off the controls.
  await expect(flight('live-g')).toHaveText('0.00 g');
  await tab('starship').click();
  await expectView('starship', true);
  await expect(focus).toHaveText('Aft view · Hyperion');
  await tab('earth').click();
  await expectView('earth', true);
  await expect(altitude).toHaveText(height!);
  await tab('starship').click();
  await tab('solar').click();
  await expectSolarPose();
  expect(errors).toEqual([]);
});

test('late ship and deck downloads leave the view, its focus and its frame alone', async ({ page }) => {
  const { flight, tab, fly, gallery, range, expectView, errors } = await open(page);
  async function hold(pattern: RegExp) {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(pattern, async route => { await gate; await route.continue(); }, { times: 1 });
    const asked = page.waitForRequest(pattern);
    const answered = page.waitForResponse(pattern);
    return { asked, async release() { release(); await (await answered).finished(); } };
  }
  const solarRange = (await range.textContent())!;
  const scale = page.locator('#time-scale');

  await tab('starship').click();
  const model = await hold(/battlecruiser-heavy-v3[.]glb(?:[?].*)?$/);
  await fly('Hyperion').click();
  await model.asked;
  await expect(gallery.locator('[data-ship=arsia]')).toContainText('Loading Hyperion');
  await expect(fly('Kite')).toHaveAttribute('aria-disabled', 'true');
  await tab('solar').click();
  await page.locator('#body-search').focus();
  await model.release();
  await expect(flight('launch')).toBeEnabled({ timeout: 40_000 });
  await expectView('solar');
  await expect(page.locator('#body-search')).toBeFocused();
  await expect(range).toHaveText(solarRange);
  await expect(scale).toBeEnabled();
  await expect(page).toHaveURL(url => !url.searchParams.has('flight'));

  await tab('starship').click();
  await expect(gallery.locator('[data-ship=arsia] .shipyard-note')).toBeHidden();
  await fly('Hyperion').click();
  await expect(flight('strip')).toBeVisible({ timeout: 40_000 });
  await expectView('starship', true);
  const deck = await hold(/interior\/board[.]ts(?:[?].*)?$/);
  await flight('board').click();
  await deck.asked;
  await tab('solar').click();
  await deck.release();
  await expect(flight('board')).toBeEnabled({ timeout: 25_000 });
  await expect(page.locator('#aboard')).toHaveCount(0);
  await expectView('solar', true);

  await test.step('Back closes the decks and returns focus to the tabs', async () => {
    await tab('starship').click();
    await flight('board').click();
    await expect(page.locator('#aboard-canvas')).toBeVisible({ timeout: 40_000 });
    await page.goBack();
    await expect(page.locator('#aboard')).toHaveCount(0);
    await expectView('solar', true);
    await expect(tab('solar')).toBeFocused();
    await expect(range).toHaveText(solarRange);
    await expect(scale).toBeDisabled();
    await tab('starship').click();
    await expectView('starship', true);
  });

  await test.step('Hold the flight, explore the Sun and return', async () => {
    const inspect = flight('inspect-sun');
    await inspect.click();
    await expectView('solar', true);
    await expect(scale).toBeEnabled();
    await expect(page.locator('#status-focus')).toHaveText('Following · Sun');
    await expect(inspect).toBeFocused();
    await expect(inspect).toBeInViewport();
    await expect(flight('message')).toContainText('Flight held');
    await tab('starship').click();
    await expectView('starship', true);
    await expect(tab('starship')).toBeFocused();
    await expect(inspect).toHaveText('Hold flight & explore Sun');
    await expect(scale).toBeDisabled();
    await tab('solar').click();
    // The Time section says why its slider is locked, and offers the way out.
    await expect(page.locator('#time-controls')).toContainText('Hold flight & explore Sun');
    await inspect.click();
    await expect(scale).toBeEnabled();
    const elapsed = await flight('elapsed').textContent();
    await inspect.click();
    await expectView('starship', true);
    await expect(inspect).toHaveText('Hold flight & explore Sun');
    await expect(inspect).toBeFocused();
    await expect(scale).toBeDisabled();
    await expect(flight('elapsed')).not.toHaveText(elapsed!);
  });
  expect(errors).toEqual([]);
});

test('operate the tabs and launch by keyboard from a direct link', async ({ page }) => {
  const { flight, tab, fly, expectView, errors } = await open(page, '&tab=starship#ships');
  await expectView('starship');
  const address = page.url();
  const entries = await visits(page);
  await tab('starship').click();
  expect(await visits(page)).toBe(entries);
  await expect(tab('starship')).toHaveAttribute('aria-controls', 'starship-panel');
  await expect(page.getByRole('tabpanel', { name: 'Starship' })).toBeVisible();
  for (const [key, view] of [
    ['ArrowRight', 'earth'], ['ArrowRight', 'solar'], ['ArrowLeft', 'earth'],
    ['Home', 'solar'], ['End', 'earth'], ['ArrowLeft', 'starship'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(tab(view)).toBeFocused();
    await expect(page.locator('[role=tab][tabindex="0"]')).toHaveId(view + '-tab');
    await expect(tab('starship')).toHaveAttribute('aria-selected', 'true');
  }
  await expect(page).toHaveURL(address);
  await page.keyboard.press('Home');
  await page.keyboard.press('Space');
  await expectView('solar');
  await expect(tab('solar')).toBeFocused();
  await expect(page).toHaveURL(url => !url.searchParams.has('tab') && url.hash === '#ships' && url.searchParams.get('renderScale') === '0.5');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expectView('starship');
  await fly('Kite').press('Enter');
  await expect(flight('callsign')).toHaveText('KITE', { timeout: 40_000 });
  await expectView('starship', true);
  await expect(page).toHaveURL(({ searchParams }) => searchParams.get('tab') === 'starship' && searchParams.get('flight') === 'kite');
  // The strip disappears under the pilot's hands. Focus moves on to the open tab.
  await flight('pause').focus();
  await page.goBack();
  await expectView('solar', true);
  await expect(tab('solar')).toBeFocused();
  expect(errors).toEqual([]);
});

for (const [query, model] of [['earthWorkspace=off', 'wgs84'], ['earthModel=legacy', 'legacy']]) {
  test(`fly without the Earth view (${query})`, async ({ page }) => {
    const { flight, tab, fly, range, expectView, errors } = await open(page, `&${query}&tab=earth`);
    await expect(page.locator('#space-canvas')).toHaveAttribute('data-earth-model', model);
    await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', 'solar');
    await expect(page.getByRole('tab')).toHaveText(['Solar System', 'Starship']);
    const solarRange = (await range.textContent())!;
    await tab('solar').press('End');
    await expect(tab('starship')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tab('solar')).toBeFocused();
    await tab('starship').click();
    await fly('Kite').click();
    await expect(flight('callsign')).toHaveText('KITE', { timeout: 40_000 });
    await tab('solar').click();
    await expect(flight('strip')).toBeHidden();
    await expect(range).toHaveText(solarRange);
    await expect(page.locator('#status-focus')).toHaveText('Focused · Sun');
    await tab('starship').click();
    await expect(flight('strip')).toBeVisible();
    await expect(page.locator('#status-focus')).toHaveText('Following · Kite');
    expect(errors).toEqual([]);
  });
}

test('Scirocco gallery links open the requested station and dropship bays in the workspace', async ({ page }) => {
  test.setTimeout(360_000); // Two WebGL launches and the lazy interior on software renderers.
  const { flight, tab, gallery, expectView, errors } = await open(page, '#ships');
  await tab('starship').click();
  await expectView('starship');
  const entry = await page.evaluate(() => history.state.workspaceEntry);
  const entries = await visits(page);
  const frame = gallery.frameLocator('iframe');
  async function selectPhoto(name: RegExp) {
    await gallery.getByRole('button', { name: 'Look inside Scirocco' }).click();
    await expect(gallery.locator('.shipyard-cover')).toHaveAttribute('data-state', 'ready', { timeout: 40_000 });
    await frame.getByRole('link', { name: 'Gallery' }).click();
    await expect(gallery.getByRole('link', { name: /Open Scirocco/ })).toHaveAttribute('href', /gallery\.html$/);
    await frame.getByRole('button', { name }).click();
    await frame.getByRole('link', { name: 'Fly', exact: true }).click();
    await expect(flight('strip')).toBeVisible({ timeout: 60_000 });
    await expect(flight('callsign')).toHaveText('SCIROCCO');
  }

  await selectPhoto(/Drive and propellant projectors/);
  await expect(page.locator('#aboard-deck')).toHaveValue('20', { timeout: 100_000 });
  await expect(page.locator('#aboard-stations [aria-pressed=true]')).toHaveText('Projectors');
  await page.locator('#aboard-close').click();
  await flight('end').click();
  await selectPhoto(/Dropship departure/);
  await expect(flight('carrier-bay')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('drop-launch')).toBeVisible();
  expect(await visits(page)).toBe(entries);
  expect(await page.evaluate(() => history.state.workspaceEntry)).toBe(entry);
  await expect(page).toHaveURL(url => url.hash === '#ships' && url.searchParams.get('flight') === 'scirocco'
    && !['view', 'aboard', 'deck', 'station'].some(key => url.searchParams.has(key)));
  expect(errors).toEqual([]);
});

test('a station from another deck cannot start a flight or leave a replayable URL', async ({ page }) => {
  const { gallery, expectView, errors } = await open(page, '&flight=scirocco&aboard=walk&deck=20&station=helm#ships');
  await expectView('starship');
  await expect(gallery.locator('.shipyard-roster .shipyard-note.is-error')).toBeVisible();
  await expect(page).toHaveURL(url => url.hash === '#ships' && url.searchParams.get('renderScale') === '0.5'
    && !['flight', 'aboard', 'deck', 'station'].some(key => url.searchParams.has(key)));
  expect(errors).toEqual([]);
});

test('a flight link opens the ship over any tab it names, without a history entry', async ({ page }) => {
  await page.addInitScript(() => history.replaceState({ workspaceEntry: 37, keep: true }, ''));
  const { flight, tab, expectView, errors } = await open(page, '&tab=earth&flight=ascraeus&view=map#route');
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', 'starship');
  await expect(flight('map-key')).toBeVisible({ timeout: 40_000 });
  await expect(flight('callsign')).toHaveText('ACHERON');
  await expect(page).toHaveURL(({ searchParams, hash }) => searchParams.get('tab') === 'starship'
    && searchParams.get('flight') === 'acheron' && !searchParams.has('view')
    && searchParams.get('renderScale') === '0.5' && hash === '#route');
  expect(await page.evaluate(() => history.state)).toMatchObject({ workspaceEntry: 37, keep: true });
  const entries = await visits(page);
  await tab('solar').click();
  expect(await visits(page)).toBe(entries + 1);
  await expectView('solar', true);
  await page.goBack();
  await expect(flight('map')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight('strip')).toBeVisible();
  // End on a later entry. The original flight URL must now open the empty gallery.
  await page.goForward();
  await expectView('solar', true);
  await tab('starship').click();
  await flight('end').click();
  await page.goBack();
  await expectView('solar');
  await page.goBack();
  await expectView('starship');
  await expect(flight('launch-ascraeus')).toBeEnabled();
  expect(errors).toEqual([]);
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  for (const [width, height] of [[390, 844], [844, 390], [195, 422]]) {
    test(`three tabs, the drawer and the ship fit ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const { flight, tab, fly, expectView, errors } = await open(page, '&flight=fleet');
      await expectView('starship');
      await expect(page.locator('#panel-toggle')).toHaveAttribute('aria-expanded', 'false');
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(1);
      for (const view of ['solar', 'starship', 'earth'] as const) {
        const rect = (await tab(view).boundingBox())!;
        expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width);
        // Labels wrap between words, never inside one.
        expect(await tab(view).evaluate(node => {
          const text = document.createRange();
          const words = node.textContent!.matchAll(/\S+/g);
          return [...words].every(({ index, 0: word }) => {
            text.setStart(node.firstChild!, index);
            text.setEnd(node.firstChild!, index + word.length);
            return text.getClientRects().length === 1;
          });
        })).toBe(true);
      }
      await fly('Kite').tap();
      await expect(flight('callsign')).toHaveText('KITE', { timeout: 40_000 });
      await expect(page.locator('#panel-toggle')).toHaveAttribute('aria-expanded', 'false');
      expect(await overflow()).toBeLessThanOrEqual(1);
      await tab('solar').tap();
      await expect(page.locator('#space-canvas')).toHaveAttribute('data-workspace', 'solar');
      await expect(flight('strip')).toBeHidden();
      await tab('starship').tap();
      await expectView('starship', true);
      expect(errors).toEqual([]);
    });
  }
});
