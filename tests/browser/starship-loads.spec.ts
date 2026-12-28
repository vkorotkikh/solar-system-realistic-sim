import { expect, test, type Page } from '@playwright/test';

declare const window: Window & {
  finish(outcome: 'ok' | 'load error' | 'camera error'): void;
  disposed: string[];
  boardStates: boolean[];
  refresh(): void;
  destination?: unknown[];
};

// Exercise the real workspace, controller, DOM and flight model. Replace just
// the GPU view and lazy interior so each promise settles on a chosen visit.
test.beforeEach(async ({ page }) => {
  await page.route(/\/flight\/flightView\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      const queue = [];
      window.disposed = [];
      window.finish = outcome => queue.shift()(outcome);
      export function loadFlightView(camera, controls, vehicle) {
        return new Promise((resolve, reject) => queue.push(outcome => {
          if (outcome === 'load error') return reject(new Error('load failed'));
          resolve({
            root: {}, mode: 'free', update() {},
            select(mode) {
              if (outcome === 'camera error') throw new Error('camera unavailable');
              this.mode = mode;
            },
            dispose() { window.disposed.push(vehicle.id); },
          });
        }));
      }
    `,
  }));
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      import { createWorkspace } from '/src/frontend/app/workspace.ts';
      import { createFlightController } from '/src/frontend/features/flight/flightController.ts';
      import { createSolarSystemCatalog } from '/src/sim/catalog.ts';
      import { SolarSystemModel } from '/src/sim/solarSystemModel.ts';
      const catalog = createSolarSystemCatalog();
      const canvas = document.getElementById('space-canvas');
      const flight = createFlightController({
        canvas, signal: new AbortController().signal, state: { julianDate: 2451545 },
        model: new SolarSystemModel(catalog), bodies: new Map(catalog.bodies.map(b => [b.id, b])),
        scale: document.getElementById('toggle-realistic-scale'),
        parent: { add(root) { root.parent = this; } }, time: { setFlightRate() {} },
        openView: view => workspace.select(view), onLoading() {}, onFlightChange() {},
        focusMars() {}, setMobilePanel() {},
      });
      const workspace = createWorkspace({ canvas, views: { solar: { enter() {} }, starship: flight } });
      workspace.start();
      flight.startFromUrl(new URLSearchParams(location.search));
      window.refresh = flight.update;
      window.boardStates = [];
    `,
  }));
});

async function start(page: Page, modifiers = '') {
  await page.goto('/?tab=starship&flight=scirocco' + modifiers);
  await page.evaluate(() => window.finish('ok'));
  await expect(page.locator('#flight-callsign')).toHaveText('SCIROCCO');
}

test('a direct station link boards once, preserving the page and unrelated settings', async ({ page }) => {
  await page.route(/\/interior\/carrierBoard\.ts(?:\?.*)?$/, route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      export function openCarrierInterior(options, ...destination) {
        window.destination = destination;
        return { dispose() {} };
      }
    `,
  }));
  await start(page, '&aboard=walk&deck=13&station=goliath&keep=1&keep=2#ships');
  await expect.poll(() => page.evaluate(() => window.destination)).toEqual(['walk', 13, 'goliath']);
  await expect(page).toHaveURL(({ searchParams, hash }) => hash === '#ships'
    && searchParams.getAll('keep').join() === '1,2' && searchParams.get('flight') === 'scirocco'
    && !['aboard', 'deck', 'station'].some(key => searchParams.has(key)));
  await page.evaluate(() => { delete window.destination; });
  await page.locator('#solar-tab').click();
  await page.goBack();
  await expect(page.locator('#starship-tab')).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => window.destination)).toBeUndefined();
});

async function revisit(page: Page) {
  await page.locator('#solar-tab').click();
  await page.locator('#starship-tab').click();
}

test('a late replacement cannot take over, report failure or unblock a newer load', async ({ page }) => {
  await start(page);
  const toggle = page.locator('#flight-fleet-toggle');
  const launch = page.locator('#flight-launch-kite');
  await page.locator('[data-burn="0.38"]').click();
  await toggle.click();
  for (let i = 0; i < 2; i++) {
    await launch.click();
    await revisit(page);
    await expect(launch).toBeEnabled();
  }
  await launch.click();
  await page.evaluate(() => {
    window.finish('ok');
    window.finish('load error');
  });
  expect(await page.evaluate(() => window.disposed)).toEqual(['kite']);
  await expect(page.locator('#flight-message')).toContainText('Loading Kite');
  await expect(toggle).toBeDisabled();

  // Only the third request is current. It must leave the original craft operable.
  await page.evaluate(() => window.finish('load error'));
  await expect(page.locator('#flight-message')).toContainText('Unable to start flight');
  await expect(toggle).toBeEnabled();
  await expect(launch).toBeEnabled();
  await expect(page.locator('#flight-callsign')).toHaveText('SCIROCCO');
  await expect(page.locator('#flight-live-g')).toHaveText('0.38 g');
  await expect(page).toHaveURL(url => url.searchParams.get('flight') === 'scirocco');
  expect(await page.evaluate(() => window.disposed)).toEqual(['kite']);
});

test('a failure activating the new camera restores the original controls', async ({ page }) => {
  await start(page);
  await page.locator('#flight-target').selectOption('Venus');
  await page.locator('[data-burn="0.38"]').click();
  await page.locator('#flight-fleet-toggle').click();
  await page.locator('#flight-launch-kite').click();
  await page.evaluate(() => window.finish('camera error'));
  await expect(page.locator('#flight-message')).toContainText('Unable to start flight');
  await expect(page.locator('#flight-callsign')).toHaveText('SCIROCCO');
  await expect(page.locator('#flight-live-g')).toHaveText('0.38 g');
  await expect(page.locator('#flight-acceleration')).toHaveValue('0.38');
  await expect(page.locator('#flight-target')).toHaveValue('Venus');
  await expect(page.locator('#flight-board')).toBeEnabled();
  expect(await page.evaluate(() => window.disposed)).toEqual(['kite']);
});

for (const outcome of ['opened', 'failed', 'retried']) {
  test(`a stale deck import cannot change the current visit (${outcome})`, async ({ page }) => {
    await start(page);
    const pattern = /\/interior\/carrierBoard\.ts(?:\?.*)?$/;
    const board = page.locator('#flight-board');
    const request = page.waitForRequest(pattern);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(pattern, async route => {
      await gate;
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          if (${outcome === 'failed'}) throw new Error('late deck failure');
          export function openCarrierInterior() {
            window.boardStates.push(document.getElementById('flight-board').disabled);
            return { dispose() {} };
          }
        `,
      });
    });
    await board.click();
    const url = (await request).url();
    try {
      await revisit(page);
      await expect(board).toBeEnabled();
      if (outcome === 'retried') await board.click();
    } finally {
      release();
    }
    // A second import of the same module settles after the controller's await.
    await page.evaluate(async url => {
      await import(url).catch(() => {});
      window.refresh();
    }, url);
    // A stale finally must not enable Board before the new attempt finishes.
    expect(await page.evaluate(() => window.boardStates)).toEqual(outcome === 'retried' ? [true] : []);
    await expect(board).toBeEnabled();
    await expect(page.locator('#flight-message')).not.toContainText('Unable to board');
  });
}
