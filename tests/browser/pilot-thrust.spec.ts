import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
});
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function launch(page: Page, query: string) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => {
    if (/THREE\.WebGLProgram|\[frame:|\[workspace\]/.test(e.text())) errors.push(e.text());
  });
  await page.goto('/?flight=' + query + '&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  const el = (id: string) => page.locator('#' + id);
  await expect(el(query.includes('view=pilot') ? 'pilot-hud' : 'flight-strip')).toBeVisible({ timeout: 80_000 });
  await expect(el('panel-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(el('control-panel')).toHaveAttribute('inert', '');
  return { el, errors };
}

for (const ship of ['Hyperion', 'Pavonis', 'Acheron', 'Scirocco', 'Kite']) {
  test(`${ship} adjusts, cuts and resumes thrust with the flight drawer closed`, async ({ page }) => {
    const { el, errors } = await launch(page, ship.toLowerCase() + '&view=pilot');
    await expect(el('flight-callsign')).toHaveText(ship.toUpperCase());
    const toggle = el('pilot-toggle'), mix = el('pilot-mix');
    await expect(el('pilot-power')).toBeInViewport({ ratio: .99 });
    await expect(el('pilot-less')).toBeDisabled();
    await expect(toggle).toContainText('Burn');
    await toggle.click();
    await expect(el('pilot-g')).toHaveText('+0.38 g');
    if (ship === 'Kite') await expect(mix).toBeHidden();
    else {
      await expect(mix).toHaveAttribute('aria-pressed', 'true');
      await expect(el('pilot-mix-status')).toHaveText('On');
      await mix.click();
      await expect(mix).toHaveAttribute('aria-pressed', 'false');
      await expect(el('pilot-mix-status')).toHaveText('Off');
      await mix.click();
      await expect(mix).toHaveAttribute('aria-pressed', 'true');
    }
    if (ship !== 'Hyperion') await expect(el('pilot-brake')).toBeHidden();
    await el('pilot-less').click();
    await expect(el('pilot-demand')).toHaveText('+0.28 g');
    await expect(el('flight-live-g')).toHaveText('0.28 g');
    await el('pilot-more').click();
    await expect(el('pilot-g')).toHaveText('+0.38 g');
    await el('pilot-more').click();
    await expect(el('flight-acceleration')).toHaveValue('0.48');
    await expect(toggle).toContainText('Cut');
    await toggle.click();
    await expect(el('pilot-g')).toHaveText('0.00 g');
    await toggle.click();
    await expect(el('pilot-g')).toHaveText('+0.48 g');
    await expect(el('space-canvas')).toBeFocused();
    await page.keyboard.press('x');
    await expect(el('flight-live-g')).toHaveText('0.00 g');
    await expect(el('panel-toggle')).toHaveAttribute('aria-expanded', 'false');
    expect(errors).toEqual([]);
  });
}

for (const [direction, demand, contribution] of [
  ['forward', '+0.38 g', 'Brakes 2.00 g'],
  ['reverse', '-1.90 g', 'Mains 0.10 g'],
] as const) {
  test(`Hyperion displays steering assistance while holding a ${direction} burn`, async ({ page }) => {
    const { el, errors } = await launch(page, 'hyperion&view=pilot&approach=mars');
    const mix = el('pilot-mix'), status = el('pilot-mix-status');
    await expect(el('flight-state')).toHaveText('Paused');
    await el('panel-toggle').click();
    await el('flight-rate').selectOption('1');
    await el('panel-close').click();
    const reverse = direction === 'reverse';
    await el(reverse ? 'pilot-brake' : 'pilot-toggle').click();
    if (reverse) await el('pilot-less').click(); // Leave 0.10 g of shoulder capacity for the mains to offset.
    // Queue a turn large enough to need both banks after the doors open.
    for (let i = 0; i < 18; i++) await page.keyboard.press('Shift+d');
    await expect(el('flight-turn')).toHaveText('90.0°');
    await expect(status).toHaveText('On');
    await page.keyboard.press('Space');
    await expect(status).toHaveText(contribution, { timeout: 30_000 });
    await expect(el('pilot-holo')).toHaveAttribute('aria-label',
      reverse ? /reverse thrust with main engine assist/ : /main thrust with shoulder brake assist/);
    await expect(mix).toHaveAttribute('aria-pressed', 'true');
    await expect(el('pilot-brake')).toHaveAttribute('aria-pressed', String(reverse));
    await expect(el('pilot-demand')).toHaveText(demand);
    await expect(el('pilot-g')).toHaveText(demand);
    await mix.click();
    await expect(status).toHaveText('Off');
    await expect(el('pilot-g')).toHaveText(demand);
    expect(errors).toEqual([]);
  });
}

test('moving the throttle leaves the helm alone and a queued route keeps control', async ({ page }) => {
  const { el, errors } = await launch(page, 'hyperion&view=pilot&approach=mars');
  const canvas = el('space-canvas'), power = el('pilot-power');
  await expect(el('flight-route')).toBeVisible();
  const before = (await power.boundingBox())!;
  const plus = (await el('pilot-more').boundingBox())!;
  const x = plus.x + plus.width / 2, y = plus.y + plus.height / 2;
  const dx = x < page.viewportSize()!.width / 2 ? 90 : -90;
  await page.keyboard.down('Shift');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.keyboard.up('Shift');
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await power.boundingBox())!.x - before.x - dx)).toBeLessThan(2);
  await expect(el('pilot-gaze')).toBeHidden();
  await expect(el('pilot-demand')).toHaveText('0.00 g');
  await el('flight-route').click();
  for (const id of ['less', 'more', 'toggle', 'mix', 'brake']) await expect(el('pilot-' + id)).toBeDisabled();
  await expect(el('pilot-mix-status')).toHaveText('Locked');
  await canvas.press('=');
  await expect(el('flight-nav-phase')).toContainText('Flying avoidance route');
  await expect(el('pilot-demand')).toHaveText('0.00 g');
  await canvas.press('x');
  await expect(el('pilot-mix-status')).toHaveText('On');
  await canvas.press('Shift+=');
  await expect(el('pilot-demand')).toHaveText('+0.10 g');
  await canvas.press('-');
  await expect(el('pilot-demand')).toHaveText('0.00 g');
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('Hyperion shows requested and delivered braking separately during the Mars drill', async ({ page }) => {
    const { el, errors } = await launch(page, 'hyperion&view=pilot&approach=mars');
    await expect(el('pilot-risk')).toContainText(/Mars.*impact/i);
    await expect(el('flight-state')).toHaveText('Paused');
    for (const [width, height] of [[320, 480], [360, 740], [844, 390], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(el('pilot-power')).toBeInViewport({ ratio: .99 });
      // Leave the middle of the viewport clear for the flight sight.
      await expect.poll(async () => {
        const box = (await el('pilot-advisory').boundingBox())!;
        const canvas = (await el('space-canvas').boundingBox())!;
        const centre = canvas.y + canvas.height / 2;
        return box.y + box.height < centre - 16 || box.y > centre + 16;
      }).toBe(true);
    }
    await expect(el('pilot-brake-limit')).toHaveText('≤2.00 g');
    await el('pilot-brake').tap();
    await expect(el('pilot-brake')).toHaveAttribute('aria-pressed', 'true');
    await expect(el('pilot-demand')).toHaveText('-2.00 g');
    await expect(el('pilot-more')).toBeDisabled();
    await expect(el('pilot-g')).toHaveText('0.00 g');
    await el('pilot-less').tap();
    await expect(el('pilot-demand')).toHaveText('-1.90 g');
    await el('space-canvas').press('Space');
    await expect(el('pilot-g')).toHaveText('-1.90 g', { timeout: 30_000 });
    await el('pilot-more').tap();
    await expect(el('pilot-g')).toHaveText('-2.00 g');
    await expect(el('pilot-mix-status')).toHaveText('On');
    await el('pilot-toggle').tap();
    await expect(el('pilot-g')).toHaveText('0.00 g');
    await expect(el('pilot-brake')).toHaveAttribute('aria-pressed', 'false');
    await expect(el('pilot-demand')).toHaveText('0.00 g');
    await expect(el('panel-toggle')).toHaveAttribute('aria-expanded', 'false');
    expect(errors).toEqual([]);
  });

  test('the exterior strip and pilot seat share thrust and assist settings', async ({ page }) => {
    const { el, errors } = await launch(page, 'hyperion');
    await expect(el('pilot-power')).toBeHidden();
    await el('flight-more').tap();
    await expect(el('flight-live-g')).toHaveText('0.10 g');
    await el('space-canvas').press('=');
    await expect(el('flight-live-g')).toHaveText('0.10 g');
    await el('flight-more').tap();
    await expect(el('flight-live-g')).toHaveText('0.20 g');
    await el('flight-less').tap();
    await expect(el('flight-live-g')).toHaveText('0.10 g');
    await expect(el('flight-mix')).toHaveAttribute('aria-pressed', 'true');
    await expect(el('flight-mix-status')).toHaveText('On');
    await el('flight-mix').tap();
    await expect(el('flight-mix')).toHaveAttribute('aria-pressed', 'false');
    await el('flight-cut').tap();
    await expect(el('flight-live-g')).toHaveText('0.00 g');
    await el('flight-burn').tap();
    await expect(el('flight-live-g')).toHaveText('0.10 g');
    await el('panel-toggle').tap();
    await el('flight-pilot').tap();
    await expect(el('panel-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(el('pilot-mix')).toHaveAttribute('aria-pressed', 'false');
    await expect(el('pilot-mix-status')).toHaveText('Off');
    await expect(el('pilot-demand')).toHaveText('+0.10 g');
    await el('space-canvas').press('d');
    await expect(el('flight-heading')).toHaveValue('manual');
    await expect(el('pilot-g')).toHaveText('+0.10 g');
    await el('pilot-mix').tap();
    await expect(el('pilot-mix')).toHaveAttribute('aria-pressed', 'true');
    await el('pilot-toggle').tap();
    await expect(el('flight-live-g')).toHaveText('0.00 g');
    await expect(el('flight-mix-status')).toHaveText('On');
    expect(errors).toEqual([]);
  });
});
