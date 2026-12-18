import { expect, test, type Locator, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 180_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL and two-finger CDP input');
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

type Input = 'wheel' | 'keyboard' | 'buttons' | 'pinch';

// Exercise actual browser input. In particular, Ctrl+wheel does not test the
// pointer IDs, midpoint and capture lifetime of a two-finger gesture.
async function zoomDriver(page: Page, canvas: Locator, input: Input) {
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (input === 'pinch') {
    const session = await page.context().newCDPSession(page);
    const fingers = (halfWidth: number) => [-1, 1].map((sign, id) => ({ id, x: x + sign * halfWidth, y }));
    return async (steps: number) => {
      const wide = 30 / .95 ** Math.abs(steps);
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(steps > 0 ? 30 : wide) });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(steps > 0 ? wide : 30) });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
  }
  if (input === 'buttons') {
    await page.locator('#camera-tools summary').click();
    return async (steps: number) => {
      const button = page.getByRole('button', { name: steps > 0 ? 'Zoom in' : 'Zoom out', exact: true });
      await button.click();
      await expect(button).toBeFocused();
      for (let i = 1; i < Math.abs(steps); i++) await page.keyboard.press('Enter');
    };
  }
  if (input === 'keyboard') {
    await canvas.focus();
    return async (steps: number) => {
      for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? '+' : '-');
    };
  }
  return async (steps: number) => {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, -100 * steps);
  };
}

for (const input of ['wheel', 'keyboard', 'buttons', 'pinch'] as const) {
  test(`Solar System ${input} descends from 20R to the no-data floor and back without the Earth tab`, async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (/THREE\.WebGLProgram|Shader Error|GL_INVALID_OPERATION/.test(message.text())) errors.push(message.text());
    });
    await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
    await page.route('**/terrain/base/terrain-base.json', route => route.fulfill({ status: 204 }));
    await page.goto('/?earthWorkspace=off&uiWidth=600&uiHeight=700&renderScale=0.5&maxPixelRatio=1#direct');
    const canvas = page.locator('#space-canvas');
    await expect(canvas).toHaveAttribute('data-earth-model', 'wgs84', { timeout: 60_000 });
    await expect(canvas).toHaveAttribute('data-terrain', 'none', { timeout: 60_000 });
    await expect(page.locator('#earth-tab')).toHaveCount(0);
    await page.getByRole('button', { name: 'Pause simulation' }).click();
    await expect(page.locator('#session-label')).toHaveText('Paused');
    const date = await page.locator('#time-date').textContent();
    const url = page.url();
    const realistic = input === 'buttons' || input === 'pinch';
    if (realistic) {
      await page.locator('summary[aria-controls="display-controls"]').click();
      await page.locator('label:has(#toggle-realistic-scale)').click();
    }
    await page.locator('#body-list').selectOption('earth');
    await page.locator('#follow-body').click();
    const height = () => canvas.evaluate(node => Number(node.dataset.earthHeightKm));
    // These are independent ranges in km. They catch a second dolly from
    // OrbitControls and a stale enlarged-scale AU minimum at either handoff.
    const at = async (low: number, high: number) => {
      await expect.poll(height, { timeout: 20_000 }).toBeLessThan(high);
      expect(await height()).toBeGreaterThan(low);
    };
    await at(120_000, 122_000);
    await expect(canvas).toHaveAttribute('data-earth-depth', 'orbital');
    // Retain the worst clearance over *all* published close-ups, including
    // intermediate frames that Playwright's polling would otherwise miss.
    const safety = await canvas.evaluateHandle(node => {
      const state = { margin: Infinity };
      const observer = new MutationObserver(() => {
        const { earthCamera, earthClearanceKm, earthFloorKm } = node.dataset;
        if (earthCamera !== 'orbit') state.margin = Math.min(state.margin, Number(earthClearanceKm) - Number(earthFloorKm));
      });
      observer.observe(node, { attributes: true, attributeFilter: ['data-earth-camera', 'data-earth-clearance-km', 'data-earth-floor-km'] });
      return () => { observer.disconnect(); return state.margin; };
    });
    const zoom = await zoomDriver(page, canvas, input);
    await zoom(37);
    await at(11_800, 13_700); // 3R
    await zoom(8);
    await at(5_800, 7_000);   // 2R
    await zoom(20);
    await at(650, 1_000);
    await expect(canvas).toHaveAttribute('data-earth-camera', 'ground');
    await expect(canvas).toHaveAttribute('data-earth-depth', 'log');
    await zoom(16);
    await at(399.99, 401);
    expect(Number(await canvas.getAttribute('data-earth-floor-km'))).toBe(400);
    expect(Number(await canvas.getAttribute('data-earth-clearance-km'))).toBeGreaterThanOrEqual(399.99);

    if (input === 'wheel') {
      await page.locator('summary[aria-controls="display-controls"]').click();
      for (const enabled of [true, false]) {
        await page.locator('label:has(#toggle-realistic-scale)').click();
        await expect(page.locator('#toggle-realistic-scale')).toBeChecked({ checked: enabled });
        await expect(canvas).toHaveAttribute('data-earth-camera', 'ground');
        expect(await height()).toBeCloseTo(400, 2);
      }
      await page.locator('#camera-tools summary').click();
      const flight = page.getByRole('button', { name: 'Free flight', exact: true });
      await flight.click();
      await expect(canvas).toHaveAttribute('data-earth-camera', 'free');
      await expect(flight).toHaveAttribute('aria-pressed', 'true');
      await canvas.focus();
      await page.keyboard.down('PageUp');
      await expect.poll(height).toBeGreaterThan(405);
      await page.keyboard.up('PageUp');
      await page.keyboard.down('PageDown');
      await at(399.99, 401);
      await page.keyboard.up('PageDown');
      await flight.click();
      await expect(canvas).toHaveAttribute('data-earth-camera', 'ground');
      await page.locator('#camera-tools summary').click();
    }

    await zoom(-20);
    await expect(canvas).toHaveAttribute('data-earth-camera', 'orbit', { timeout: 20_000 });
    expect(await height()).toBeGreaterThan(1_200);
    await zoom(-30);
    await expect.poll(height).toBeGreaterThan(12_000);
    await expect(canvas).toHaveAttribute('data-earth-depth', 'orbital');
    const worstMargin = await safety.evaluate(stop => stop());
    expect(worstMargin).toBeGreaterThanOrEqual(-0.001);
    expect(worstMargin).toBeLessThan(0.01);
    await expect(page.locator('#toggle-realistic-scale')).toBeChecked({ checked: realistic });
    await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
    await expect(page.locator('#body-list')).toHaveValue('earth');
    await expect(page.locator('#toggle-play')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#time-date')).toHaveText(date!);
    await expect(page).toHaveURL(url);
    await expect(page.locator('#renderer-unavailable')).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test('legacy rollback retains the original realistic-scale Earth approach without new data or tabs', async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  const optional: string[] = [];
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (/^\/(terrain\/|data\/atmosphere-table|textures\/surfaces\/earth_night)/.test(pathname)) optional.push(pathname);
  });
  await page.goto('/?earthModel=legacy&tab=earth&uiWidth=600&uiHeight=700&renderScale=0.5');
  const canvas = page.locator('#space-canvas');
  await expect(canvas).toHaveAttribute('data-earth-model', 'legacy', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-surface-maps', 'ready', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Pause simulation' }).click();
  await page.locator('summary[aria-controls="display-controls"]').click();
  await page.locator('label:has(#toggle-realistic-scale)').click();
  await page.locator('#body-list').selectOption('earth');
  await page.locator('#follow-body').click();
  await expect(page.locator('#status-zoom')).toHaveText('Range · 127420 km');
  await canvas.hover();
  await page.mouse.wheel(0, -9000);
  await expect(page.locator('#status-zoom')).toHaveText('Range · 7008 km');
  await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
  await expect(page.locator('#earth-tab')).toHaveCount(0);
  expect(optional).toEqual([]);
});
