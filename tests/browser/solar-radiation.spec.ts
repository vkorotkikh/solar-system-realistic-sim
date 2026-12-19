import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import type { Points, Scene } from 'three';
import physics from '../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json' with { type: 'json' };
import type { RadiationSnapshot } from '../../src/frontend/features/solar/solarRadiationClient';
import { assertTextContrastReviewed } from './contrast-review';
import { thermalWindow } from './fixtures/solar-thermal';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 150_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL runs in Chromium');
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

const backend = 'http://127.0.0.1:9142';
const headers = { 'Access-Control-Allow-Origin': '*' };

async function openApp(page: Page, baseURL: string, radiation?: (route: Route) => Promise<void>) {
  const origin = new URL(baseURL).origin;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    // Chromium logs the intentional 503 responses and skipped high-resolution maps.
    if (message.text().startsWith('Failed to load resource')) {
      const url = new URL(message.location().url);
      if (url.origin === origin && url.pathname.startsWith('/textures/surfaces/')) return;
      if (url.origin === backend && ['/solar/realtime', '/solar/radiation'].includes(url.pathname)
          && message.text().includes('503')) return;
    }
    errors.push(message.text());
  });
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return url.pathname.startsWith('/textures/surfaces/') ? route.abort() : route.continue();
    if (url.origin === backend && request.method() === 'GET') {
      if (url.pathname === '/solar/physics') return route.fulfill({ headers, json: physics });
      if (url.pathname === '/solar/eruptions') return route.fulfill({ headers, json: thermalWindow(url) });
      if (url.pathname === '/solar/realtime') return route.fulfill({ headers, status: 503, json: {} });
      if (url.pathname === '/solar/radiation' && radiation) return radiation(route);
    }
    errors.push(`Unexpected ${request.method()} ${url.href}`);
    return route.abort();
  });
  // Noon UTC falls within the captured JD 2451552.00 TDB physics request interval.
  await page.addInitScript(() => { Date.now = () => Date.UTC(2000, 0, 8, 12); });
  await page.goto('/?uiWidth=500&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 120_000 });
  if (await page.locator('#panel-toggle').isVisible()) await page.locator('#panel-toggle').click();
  await page.locator('#toggle-play').press('Space');
  await page.locator('#now-time').press('Space');
  await expect(page.locator('#status-solar')).toHaveAttribute('data-solar-state', 'backend');
  return errors;
}

test('solar wind dots require opt-in at both scales with Parker lines present', async ({ page, baseURL }) => {
  // Observe the live scene through Three's devtools event without modifying rendering.
  await page.addInitScript(() => {
    const hook = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: hook });
    hook.addEventListener('observe', event => {
      const scene = (event as CustomEvent<Scene>).detail;
      if (scene?.isScene) Object.assign(window, { __solarScene: scene });
    });
  });
  const errors = await openApp(page, baseURL!);
  const parker = physics.heliosphere.parker_spiral.lines.length;
  const layers = () => page.evaluate(() => {
    const scene = (window as unknown as { __solarScene: Scene }).__solarScene;
    const children = scene.getObjectByName('Sun')!.children;
    const layer = (id: string) => children.find(item => item.userData.bodyId === id);
    const dots = layer('sun-solar-wind') as Points;
    const count = dots.geometry.drawRange.count;
    if (dots.visible && !(count > 0 && count <= dots.geometry.getAttribute('position').count)) {
      throw new Error('Visible wind must draw a nonempty range within the particle buffer');
    }
    return {
      // Realistic Sun focus fades the lines at close range. The admitted arms still exist.
      parker: layer('sun-parker-spiral')?.children.length,
      wind: dots.visible,
    };
  });
  await page.locator('summary[aria-controls="display-controls"]').press('Enter');
  const wind = page.getByRole('checkbox', { name: /solar wind/i });
  const count = page.locator('#solar-wind-count');
  const speed = page.locator('#solar-wind-motion');
  await expect(speed).toBeEmpty();
  await expect(count).toBeEmpty();
  const scale = page.locator('#toggle-realistic-scale');
  await expect(scale).not.toBeChecked();
  await expect(wind).not.toBeChecked();
  await expect.poll(layers).toEqual({ parker, wind: false });
  await page.locator('label:has(#toggle-realistic-scale)').click();
  await expect(scale).toBeChecked();
  await expect(wind).not.toBeChecked();
  await expect.poll(layers).toEqual({ parker, wind: false });
  await page.locator('label:has(#toggle-solar-wind)').click();
  await expect(wind).toBeChecked();
  await expect.poll(layers).toEqual({ parker, wind: true });
  await expect(count).toHaveText(/^[\d,]+ active tracers across all directions$/);
  await expect(speed).toContainText('km/s Parker mean');
  await expect(speed).toContainText('Reduced motion');
  const beforeScaleChange = await count.textContent();
  await page.locator('label:has(#toggle-realistic-scale)').click();
  await expect(scale).not.toBeChecked();
  await expect.poll(layers).toEqual({ parker, wind: true });
  await expect(count).toHaveText(beforeScaleChange!);
  await wind.press('Space');
  await expect(count).toBeEmpty();
  await expect(speed).toBeEmpty();
  await expect(wind).not.toBeChecked();
  await expect.poll(layers).toEqual({ parker, wind: false });
  expect(errors).toEqual([]);
});

// Captured from sim.solar_radiation.radiation_state at the paused epoch.
// Reuse the identical source and incident beams, varying only surface projection.
const epoch = 2451552.000742872;

function snapshot(mu: number): RadiationSnapshot {
  type Receiver = RadiationSnapshot['receivers'][number];
  function receiver(
    body: Receiver['body'], distance_au: number, light_time_s: number,
    xray: number, euv: number, dailyEuv: number,
  ): Receiver {
    function band(normal_w_m2: number, transmission_upper: number): Receiver['xray'] {
      return {
        normal_w_m2, transmission_upper, kind: body === 'moon' ? 'airless' : 'upper_bound',
        upper_w_m2: normal_w_m2 * Math.max(0, mu) * transmission_upper,
      };
    }
    return {
      body, distance_au, light_time_s, emission_jd_tdb: epoch - light_time_s / 86_400,
      xray: band(xray, body === 'moon' ? 1 : body === 'mars' ? 1e-6 : 1e-30),
      euv: band(euv, body === 'moon' ? 1 : 1e-30),
      daily_euv: band(dailyEuv, body === 'moon' ? 1 : 1e-30),
    };
  }
  return {
    model: 'synthetic-thermal-continuum-v1', epoch_jd_tdb: epoch, mu,
    source: {
      active_regions: 69, temperature_k: 1025442.6905709279, magnetic_j: 2.2671438484777399e24,
      injected_j: 7.803702642273604e22, thermal_excess_j: 1.2930623325092466e20,
      radiated_j: 2.3726262034117616e21, conducted_j: 7.5535093986073405e22,
      xray_w: 4566987847.294173, euv_w: 1.6686429885603888e17,
    },
    receivers: [
      receiver('earth', 0.983376820815223, 490.7097379003871,
        1.681724931664549e-14, 6.135441381223906e-7, 0.002836081497123122),
      receiver('moon', 0.9808416732558434, 489.444687140526,
        1.6904232194088258e-14, 6.167199117083662e-7, 0.0028507610871234697),
      receiver('mars', 1.3951372022025912, 696.180138006884,
        8.360392715103553e-15, 3.048209402360539e-7, 0.001409044801235512),
    ],
  };
}

test('radiation loads on demand, projects both bands and hides failed readings', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const queries: { epoch: number; mu: number }[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let reply: 'success' | 'invalid' | 'offline' | 'legacy' = 'success';
  const errors = await openApp(page, baseURL!, async route => {
    const params = new URL(route.request().url()).searchParams;
    const mu = Number(params.get('mu'));
    queries.push({ epoch: Number(params.get('jd_tdb')), mu });
    if (queries.length === 1) await gate;
    const json = snapshot(mu);
    if (reply === 'legacy') {
      for (const receiver of json.receivers) delete receiver.daily_euv;
    }
    if (reply === 'invalid') json.receivers[1].euv.upper_w_m2 = -1;
    await route.fulfill({ headers, json, status: reply === 'offline' ? 503 : 200 });
  });

  const inspector = page.locator('#solar-radiation');
  const summary = inspector.locator('summary');
  const status = inspector.getByRole('status');
  const slider = inspector.getByRole('slider', { name: 'Sun elevation' });
  try {
    await expect(inspector).toHaveJSProperty('open', false);
    expect(queries).toEqual([]);
    await summary.press('Enter');
    await expect(status).toContainText('Loading');
    await expect.poll(() => queries).toEqual([{ epoch, mu: 1 }]);
  } finally {
    release();
  }
  await expect(inspector.getByRole('heading', { name: 'Synthetic thermal continuum' })).toBeVisible();
  await expect(slider).toHaveValue('1');
  await expect(inspector.locator('time')).toContainText('UTC');
  await expect(inspector.getByRole('heading', { name: /W\/m²/ })).toBeVisible();
  const moon = inspector.getByRole('table', { name: /Moon.*airless/i });
  const daily = inspector.getByRole('table', { name: /full-disk daily EUV.*mW\/m²/i });
  const dailyMoon = daily.getByRole('row', { name: /Moon/ }).getByRole('cell');
  await expect(daily.getByRole('rowheader')).toHaveText(['Earth', 'Moon', 'Mars']);
  await expect(dailyMoon).toHaveText(['2.9', '2.9']);
  await expect(inspector).toContainText(/do not add/i);
  const beams = ['1.69×10⁻¹⁴', '6.17×10⁻⁷'];
  await expect(moon.getByRole('cell')).toHaveText([beams[0], beams[0], beams[1], beams[1]]);
  for (const body of [/Earth/, /Mars/]) {
    const table = inspector.getByRole('table', { name: body });
    await expect(table.getByRole('rowheader')).toHaveText(['Soft X-ray', 'EUV']);
    await expect(table.getByRole('cell')).toHaveText([/^[1-9]/, /^≤ [1-9]/, /^[1-9]/, /^≤ [1-9]/]);
  }
  expect(await page.locator('#solar-radiation-content').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(audit.passes.length).toBeGreaterThan(0);
  expect(audit.violations).toEqual([]);
  expect(audit.incomplete.filter(rule => rule.id === 'aria-prohibited-attr')).toEqual([]);
  await assertTextContrastReviewed(page, test.info(), 'radiation', audit);

  await slider.press('PageDown');
  await expect(moon.getByRole('cell')).toHaveText([beams[0], '1.35×10⁻¹⁴', beams[1], '4.93×10⁻⁷']);
  await expect(dailyMoon).toHaveText(['2.9', '2.3']);
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', /-90°/);
  await expect(moon.getByRole('cell')).toHaveText([beams[0], '0', beams[1], '0']);
  await expect(inspector.getByRole('cell')).toHaveText(Array.from({ length: 9 }, () => [/^[1-9]/, '0']).flat());

  for (const failure of ['invalid', 'offline'] as const) {
    reply = failure;
    await slider.press('End');
    await expect(status).toContainText('unavailable');
    await expect(inspector.getByRole('table')).toHaveCount(0);
    // Older responses omit the daily estimate. Restore the continuum alone in that case.
    reply = failure === 'invalid' ? 'legacy' : 'success';
    await slider.press('Home');
    await expect(moon).toBeVisible();
    await expect(daily).toBeVisible({ visible: reply === 'success' });
  }
  await summary.click();
  await expect(inspector).toHaveJSProperty('open', false);
  // Move the simulation date past a poll while closed.
  await page.evaluate(() => { Date.now = () => Date.UTC(2000, 0, 8, 12, 3); });
  await page.locator('#now-time').press('Space');
  await page.waitForTimeout(3_500);
  expect(queries).toEqual([1, 0.8, -1, 1, -1, 1, -1].map(mu => ({ epoch, mu })));
  expect(errors).toEqual([]);
});
