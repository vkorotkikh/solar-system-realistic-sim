import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';
import type { WebGLRenderer } from 'three';
import mini from './fixtures/shipyard-mini.json' with { type: 'json' };
import type {} from './fixtures/shipyard-host';
import { serveThree, shipyardPage } from './shipyardPage';
import { retireWebGlPage } from './webgl-cleanup';

const backend = 'http://127.0.0.1:9142';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Retry-After' };
const sizes = [[1440, 900], [1024, 768], [390, 844], [844, 390]] as const;

test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL runs in Chromium');
test.setTimeout(150_000);
test.afterEach(async ({ page }) => retireWebGlPage(page));

/** The app shell with the ship layer on it. The tab strip and flight controller are not needed. */
async function openShipyard(page: Page, query = '') {
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: "import '/tests/browser/fixtures/ui-shell.ts'; import '/tests/browser/fixtures/shipyard-host.ts';",
  }));
  await page.goto('/' + query);
  await page.waitForFunction(() => Boolean(window.__shipyard));
  await page.evaluate(() => document.fonts.ready);
}

/** Answer for both backend ships. Swap `reply` to change what the next request gets. */
async function serveModels(page: Page, reply: (route: Route) => Promise<void> = sendModel) {
  await serveThree(page);
  const server = { reply, requests: [] as string[] };
  await page.route(backend + '/shipyard/*', route => {
    server.requests.push(new URL(route.request().url()).pathname);
    return server.reply(route);
  });
  return server;
}
const sendModel = (route: Route) => route.fulfill({ contentType: 'text/html; charset=utf-8', headers: cors, body: shipyardPage(mini) });
const refuse = (status: number, headers = {}) => (route: Route) => route.fulfill({ status, headers: { ...cors, ...headers }, json: { detail: {} } });

const card = (page: Page, id: string) => page.locator(`[data-ship=${id}]`);
const lookInside = (page: Page, name: string) => page.getByRole('button', { name: 'Look inside ' + name });
const cover = (page: Page) => page.locator('.shipyard-cover');
const back = (page: Page) => page.getByRole('button', { name: 'All ships' });
const retry = (page: Page) => cover(page).getByRole('button', { name: /^Try again/ });
const ready = (page: Page) => expect(cover(page)).toBeHidden({ timeout: 60_000 });
const calls = (page: Page) => page.evaluate(() => window.__shipyard.calls);
const shipFrame = (page: Page) => page.locator('.shipyard-stage iframe');
const pressed = (page: Page) => page.getByRole('group', { name: 'View', exact: true }).locator('[aria-pressed=true]');

test('lists every ship, flies the five that can fly and leaves the scene alone when it goes', async ({ page }) => {
  await openShipyard(page);
  await expect(page.locator('.shipyard-card h3')).toHaveText([
    /^Hyperion Fiction$/, /^Pavonis Fiction$/, /^Acheron Fiction$/, /^Scirocco Fiction$/, /^Kite Fiction$/,
    /^Starship Block 3 Real$/, /^Drover Heavy Concept$/,
  ]);
  await expect(page.getByRole('button', { name: /^Look inside / })).toHaveCount(7);
  await expect(page.getByRole('button', { name: /^Fly / })).toHaveCount(5);
  for (const id of ['starship', 'drover']) await expect(card(page, id)).toContainText('Can’t be flown yet');

  // A 563 m ship and a 65 m one share a scale.
  const bar = async (id: string) => (await card(page, id).locator('.shipyard-bar').boundingBox())!.width;
  expect(await bar('kite') / await bar('arsia')).toBeCloseTo(65 / 563, 2);

  // The covered scene is out of the tab order; the toolbar is not.
  await expect(page.locator('#space-canvas')).toHaveJSProperty('inert', true);
  await expect(page.locator('.viewport-toolbar')).toHaveJSProperty('inert', false);
  const fly = page.getByRole('button', { name: 'Fly Hyperion' });
  await fly.focus();
  for (const name of ['Look inside Hyperion', 'Fly Pavonis', 'Look inside Pavonis', 'Fly Acheron']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name })).toBeFocused();
  }
  await page.keyboard.press('Enter');
  expect(await calls(page)).toEqual(['fly ascraeus']);

  await page.evaluate(() => window.__shipyard.shipyard.setActive(false));
  await expect(page.locator('#shipyard')).toBeHidden();
  await expect(page.locator('#shipyard')).toHaveJSProperty('inert', true);
  await expect(page.locator('#space-canvas')).toHaveJSProperty('inert', false);
  await page.evaluate(() => window.__shipyard.abort());
  await expect(page.locator('#shipyard')).toHaveCount(0);
});

test('says on the card that a flight is loading or failed', async ({ page }) => {
  await openShipyard(page);
  const fly = page.getByRole('button', { name: 'Fly Scirocco' });
  const busy = (message?: string, failed?: boolean) => page.evaluate(([message, failed]) =>
    window.__shipyard.shipyard.setBusy(message as string | undefined, failed as boolean | undefined), [message, failed]);
  await fly.click();
  await busy('Loading Scirocco…');
  await expect(card(page, 'scirocco')).toContainText('Loading Scirocco…');
  for (const start of await page.getByRole('button', { name: /^Fly / }).all()) await expect(start).toHaveAttribute('aria-disabled', 'true');
  await expect(fly).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await calls(page)).toEqual(['fly scirocco']);
  await busy('Scirocco could not load. Try again.', true);
  await expect(card(page, 'scirocco').getByText('could not load')).toBeVisible();
  await expect(fly).not.toHaveAttribute('aria-disabled');
  await busy();
  await expect(card(page, 'scirocco').getByText('could not load')).toBeHidden();
});

for (const [width, height] of sizes) {
  test(`fits ${width}x${height} and passes axe`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await serveModels(page, refuse(500));
    await openShipyard(page);
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
    const toolbar = await box('.viewport-toolbar'), layer = await box('#shipyard');
    expect(layer.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    expect(layer.y + layer.height).toBeLessThanOrEqual(height + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    const targets = page.locator('#shipyard button:visible, #shipyard a:visible');
    async function checkTargets() {
      for (const target of await targets.all()) {
        const { width, height } = (await target.boundingBox())!;
        expect(Math.min(width, height), await target.innerText()).toBeGreaterThanOrEqual(44);
      }
    }
    await checkTargets();
    // All seven at a glance on a desktop. Phones scroll inside the layer.
    if (width >= 1024) await expect(card(page, 'drover')).toBeInViewport({ ratio: 1 });
    await lookInside(page, 'Drover Heavy').scrollIntoViewIfNeeded();
    await expect(lookInside(page, 'Drover Heavy')).toBeInViewport({ ratio: 1 });
    await audit(page, info, `gallery-${width}`);

    await lookInside(page, 'Drover Heavy').click();
    await expect(retry(page)).toBeInViewport({ ratio: 1 });
    await checkTargets();
    await audit(page, info, `inspector-${width}`);
  });
}

async function audit(page: Page, info: TestInfo, state: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  await info.attach('axe-' + state, { contentType: 'application/json', body: JSON.stringify(results, null, 2) });
  expect(results.passes.map(rule => rule.id)).toContain('color-contrast');
  expect(results.violations, state).toEqual([]);
  // Axe also compares what is under the layer, such as the camera tools. The layer
  // hides that only while it is opaque, so check that, then measure the colours directly.
  for (const { target, any } of results.incomplete.filter(rule => rule.id === 'color-contrast').flatMap(rule => rule.nodes)) {
    expect(any.map(check => check.data?.messageKey), String(target)).toEqual(['elmPartiallyObscuring']);
    expect(await page.locator('#shipyard').locator(String(target)).evaluate(text => {
      const channels = (color: string) => color.match(/[\d.]+/g)!.map(Number);
      const luminance = (color: string) => channels(color).slice(0, 3)
        .map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
        .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
      let surface: Element = text;
      while (['transparent', 'rgba(0, 0, 0, 0)'].includes(getComputedStyle(surface).backgroundColor)) surface = surface.parentElement!;
      const { backgroundColor } = getComputedStyle(surface);
      if ((channels(backgroundColor)[3] ?? 1) < 1 || !surface.closest('#shipyard')) return 0;
      const [dark, light] = [luminance(getComputedStyle(text).color), luminance(backgroundColor)].sort((a, b) => a - b);
      return (light + .05) / (dark + .05);
    }), String(target)).toBeGreaterThanOrEqual(4.5);
  }
}

test('opens each Martian ship from our own pages, one frame at a time', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await serveModels(page);
  await openShipyard(page);
  // A model page first: nothing may reach into its sandboxed frame when the next ship opens.
  await lookInside(page, 'Starship Block 3').click();
  await ready(page);
  await back(page).click();
  const history = await page.evaluate(() => window.history.length);
  for (const [name, hash] of [['Hyperion', '#stack'], ['Pavonis', '#section'], ['Acheron', '#ascraeus/section'], ['Scirocco', '#section'], ['Kite', '#kite']]) {
    await lookInside(page, name).click();
    await expect(back(page)).toBeFocused();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await ready(page);
    await expect(shipFrame(page)).toHaveCount(1);
    await expect(shipFrame(page)).toHaveAttribute('title', name + ' in 3D');
    await expect(page.getByRole('link', { name: `Open ${name} in a new tab` })).toHaveAttribute('href', new RegExp(hash + '$'));
    if (name === 'Kite') await expect(page.getByRole('group', { name: 'View', exact: true })).toBeHidden();
    else await expect(pressed(page)).toHaveText('Cutaway');
    await page.keyboard.press('Escape');
    await expect(shipFrame(page)).toHaveCount(0);
    await expect(lookInside(page, name)).toBeFocused();
  }
  expect(await page.evaluate(() => window.history.length)).toBe(history);
  expect(await page.locator('#space-canvas').evaluate(canvas => (canvas as HTMLCanvasElement).getContext('webgl2')!.isContextLost())).toBe(false);
  expect(errors).toEqual([]);
});

test('follows the views and links inside a Martian page', async ({ page }) => {
  await openShipyard(page);
  await lookInside(page, 'Scirocco').click();
  await ready(page);
  const ship = page.frameLocator('.shipyard-stage iframe');
  const history = await page.evaluate(() => window.history.length);
  await ship.locator('a[href="#stern"], button', { hasText: /^Stern$/ }).first().click();
  await expect(pressed(page)).toHaveText('Explorer');
  await page.getByRole('button', { name: 'Cutaway', exact: true }).click();
  await expect(pressed(page)).toHaveText('Cutaway');
  await expect(page.getByRole('link', { name: 'Open Scirocco in a new tab' })).toHaveAttribute('href', /#section$/);
  expect(await page.evaluate(() => window.history.length)).toBe(history);

  // The page's own link would start a second simulator inside the frame.
  await ship.getByRole('link', { name: /Fly/ }).first().click();
  expect(await calls(page)).toEqual(['fly scirocco']);
  await ship.locator('body').press('Escape');
  await expect(page.locator('.shipyard-inspector')).toBeHidden();
  await expect(shipFrame(page)).toHaveCount(0);
});

test('every Scirocco gallery flight tile preserves its destination through the shipyard', async ({ page }) => {
  await openShipyard(page);
  await lookInside(page, 'Scirocco').click();
  await ready(page);
  const ship = shipFrame(page).contentFrame();
  await ship.getByRole('link', { name: 'Gallery' }).click();
  await expect(page.getByRole('link', { name: /Open Scirocco/ })).toHaveAttribute('href', /gallery\.html$/);

  // Exercise the actual generated URLs, including multiple photos of the same stop.
  const expected = await ship.locator('body').evaluate(body => {
    const inspect = body.querySelector<HTMLAnchorElement>('#inspect')!;
    const flights = [];
    for (const tile of body.querySelectorAll<HTMLButtonElement>('.tile')) {
      tile.click();
      const query = new URL(inspect.href).searchParams;
      if (query.has('flight')) {
        const { flight, deck, ...rest } = Object.fromEntries(query);
        flights.push({ id: flight, ...rest, ...(deck && { deck: Number(deck) }) });
        inspect.click();
      }
      body.querySelector('dialog')!.close();
    }
    return flights;
  });
  expect(expected.length).toBeGreaterThanOrEqual(43);
  expect(expected.filter(link => Object.keys(link).length === 1)).toHaveLength(2);
  expect(await page.evaluate(() => window.__shipyard.launches)).toEqual(expected);

  // Rejected flight links must neither escape the frame nor launch a default ship.
  const prevented = await ship.locator('body').evaluate(body => {
    const link = body.querySelector<HTMLAnchorElement>('#fly')!;
    return ['https://foreign.test/', '/wrong/', '/?flight=kite', '/?flight=unknown', '/?flight=scirocco&burn=5',
      '/?flight=scirocco&aboard=walk&deck=9&station=goliath'].map(href => {
      link.href = href.includes('?') ? href : href + '?flight=scirocco';
      return !link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
  });
  expect(prevented.every(Boolean)).toBe(true);
  expect(await page.evaluate(() => window.__shipyard.launches)).toEqual(expected);
});

test('keeps a model page for the next visit, but not its drawing', async ({ page }) => {
  const server = await serveModels(page);
  await openShipyard(page);
  await lookInside(page, 'Drover Heavy').click();
  await ready(page);
  await expect(shipFrame(page)).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(page.getByRole('button', { name: 'Fly Drover Heavy' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /new tab/ })).toHaveAttribute('href', backend + '/shipyard/drover#crew-cutaway');
  const frame = page.frames().find(frame => frame.url().startsWith('blob:'))!;
  const drawn = () => frame.evaluate(() =>
    (window as unknown as { shipViewer: { renderer: WebGLRenderer } }).shipViewer.renderer.info.render.frame);
  const settled = async () => {
    const before = await drawn();
    await page.waitForTimeout(400);
    return await drawn() - before;
  };
  await expect.poll(drawn).toBeGreaterThan(0);
  await frame.locator('body').press('Escape');
  await expect(page.locator('.shipyard-inspector')).toBeHidden();
  await expect.poll(settled).toBe(0);
  await lookInside(page, 'Drover Heavy').click();
  await ready(page);
  expect(server.requests).toEqual(['/shipyard/drover']);

  // Losing the graphics is an error with a way out, from the page already here.
  await frame.evaluate(() => (window as unknown as { shipViewer: { renderer: WebGLRenderer } }).shipViewer.renderer.forceContextLoss());
  await expect(cover(page)).toContainText('graphics connection');
  await expect(shipFrame(page)).toHaveCount(0);
  await retry(page).click();
  await ready(page);
  expect(server.requests).toHaveLength(1);

  await page.evaluate(() => window.__shipyard.shipyard.setActive(false));
  await expect(page.locator('#shipyard')).toBeHidden();
  expect(await page.evaluate(() => window.__shipyard.shipyard.inspecting)).toBe(false);
});

test('explains each failure and recovers on another try', async ({ page }) => {
  const server = await serveModels(page);
  await openShipyard(page);
  const malformed = (route: Route) => route.fulfill({ headers: cors, contentType: 'text/html', body: '<h1>Proxy sign-in</h1>' });
  server.reply = refuse(401);
  await lookInside(page, 'Starship Block 3').click();
  for (const [reply, words] of [
    [refuse(403), 'sign-in'], [refuse(404), 'refused'], [refuse(500), 'no model of Starship Block 3'],
    [malformed, 'could not build'], [(route: Route) => route.abort(), 'can’t be shown'], [sendModel, 'No answer from the backend'],
  ] as const) {
    await expect(cover(page).getByRole('status')).toContainText(words);
    server.reply = reply;
    await retry(page).click();
  }
  await ready(page);
  expect(server.requests).toHaveLength(7);
});

test('waits out a rate limit and gives up after a minute', async ({ page }) => {
  await page.clock.install();
  const server = await serveModels(page, refuse(429, { 'Retry-After': '30' }));
  await openShipyard(page);
  await lookInside(page, 'Starship Block 3').click();
  await expect(cover(page)).toContainText('Too many');
  await expect(retry(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(retry(page)).toHaveText(/^Try again in \d+ s$/);
  await retry(page).press('Enter');
  expect(server.requests).toHaveLength(1);
  server.reply = () => new Promise(() => {});
  await page.clock.fastForward(31_000);
  await expect(retry(page)).toHaveText('Try again');
  await retry(page).click();
  await expect(cover(page)).toContainText('Loading Starship Block 3');
  await expect.poll(() => server.requests.length).toBe(2);
  await page.clock.fastForward(60_000);
  await expect(cover(page)).toContainText('did not open within 60 seconds');
});

test('without a backend only the two model ships are missing', async ({ page }) => {
  // An unset VITE_BACKEND_ORIGIN resolves to the page's own origin.
  await openShipyard(page, '?backend=' + encodeURIComponent(new URL(test.info().project.use.baseURL!).origin));
  await lookInside(page, 'Drover Heavy').click();
  await expect(cover(page)).toContainText('Drover Heavy needs the simulation backend');
  await back(page).click();
  await lookInside(page, 'Kite').click();
  await ready(page);
});
