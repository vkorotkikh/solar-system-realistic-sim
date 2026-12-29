import { expect, test, type Page } from '@playwright/test';
import type { Mesh, Scene, ShaderMaterial } from 'three';
import type { ThermalEvent } from '../../src/frontend/features/solar/solarThermalClient';
import { thermalWindow } from './fixtures/solar-thermal';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 180_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL runs in Chromium');
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

// Synthetic controller fixture. Noon UTC on the demo day lies inside its first window.
const noon = Date.UTC(2024, 9, 1, 12);
const pulse: ThermalEvent = {
  event_id: 'ar-001@2460567.000800722', start_jd_tdb: 2460585.000800722,
  duration_s: 200, energy_j: 1e23, rotation_rad_day: 0.25,
  negative: [Math.cos(0.08), -Math.sin(0.08), 0], positive: [Math.cos(0.08), Math.sin(0.08), 0],
  samples: [
    { age_s: 0, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 0, euv_w: 0 },
    { age_s: 200, temperature_k: 7e6, thermal_excess_j: 8e22, xray_w: 6e14, euv_w: 8e15 },
    { age_s: 400, temperature_k: 2e6, thermal_excess_j: 1e22, xray_w: 1e10, euv_w: 2e14 },
    { age_s: 600, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 0, euv_w: 0 },
  ],
};

// Inspect the live material through Three's devtools observer, independently of panel text.
async function arcs(page: Page) {
  return page.evaluate(() => {
    const scene = (window as unknown as { __solarScene: Scene }).__solarScene;
    const layer = scene.getObjectByName('Sun')!.children.find(node => node.userData.bodyId === 'sun-thermal-eruptions')!;
    return layer.children.filter(node => layer.visible && node.visible).map(node => ({
      name: node.name,
      intensity: ((node as Mesh).material as ShaderMaterial).uniforms.uIntensity.value as number,
    }));
  });
}

test('thermal replay and closed-panel seeks drive the same solar arcade, even without receiver data', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const requests: number[] = [];
  const headers = { 'Access-Control-Allow-Origin': '*' };
  const origin = new URL(baseURL!).origin;
  let offline = false;
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return url.pathname.startsWith('/textures/surfaces/') ? route.abort() : route.continue();
    if (url.origin === 'http://127.0.0.1:9142' && route.request().method() === 'GET') {
      if (url.pathname === '/solar/eruptions') {
        requests.push(Number(url.searchParams.get('jd_tdb')));
        if (!offline) return route.fulfill({ headers, json: thermalWindow(url, [pulse]) });
        return route.abort('internetdisconnected');
      }
      if (['/solar/physics', '/solar/realtime', '/solar/radiation'].includes(url.pathname)) {
        return route.fulfill({ status: 503, headers, json: {} });
      }
    }
    errors.push(`Unexpected request ${url.href}`);
    return route.abort();
  });
  await page.addInitScript(start => {
    Date.now = () => start;
    const hook = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: hook });
    hook.addEventListener('observe', event => {
      const scene = (event as CustomEvent<Scene>).detail;
      if (scene?.isScene) Object.assign(window, { __solarScene: scene });
    });
  }, noon - 60_000);
  const seek = async (age: number) => {
    await page.evaluate(ms => { Date.now = () => ms; }, noon + age * 1000);
    await page.locator('#now-time').press('Space');
  };
  await page.goto('/?view=thermal&uiWidth=500&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 90_000 });
  const play = page.locator('#toggle-play');
  const panel = page.locator('#solar-thermal-content');
  const summary = page.locator('#solar-radiation summary');
  const replay = panel.getByRole('button', { name: 'Replay pulse' });
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('No active pulses');
  expect(requests).toEqual([2460584.884262587 + 200 / 86_400]);
  expect(await arcs(page)).toEqual([]);

  await replay.press('Enter');
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  const speed = page.locator('#time-scale');
  await expect(speed).toHaveAttribute('aria-valuetext', '+20 s/s');
  await expect(panel).toContainText('1 heating');
  await expect.poll(async () => (await arcs(page))[0]?.intensity).toBeGreaterThan(0);
  await play.press('Space');
  await expect(page.locator('#session-label')).toHaveText('Paused');
  const paused = await arcs(page);
  expect(paused.map(arc => arc.name)).toEqual([pulse.event_id]);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await arcs(page)).toEqual(paused);

  await summary.press('Enter');
  await expect(panel).toBeHidden();
  await seek(-60);
  await expect.poll(() => arcs(page)).toEqual([]);
  await seek(100);
  await expect.poll(async () => (await arcs(page))[0]?.intensity).toBeGreaterThan(0);
  const heating = await arcs(page);
  await seek(400);
  await expect.poll(async () => (await arcs(page))[0]?.intensity).toBeLessThan(heating[0].intensity);
  await summary.press('Enter');
  await expect(panel).toContainText('1 cooling');
  await expect(panel.locator('dd')).toHaveText(['2.00 MK', '1.00×10¹⁰ W', '2.00×10¹⁴ W']);
  await seek(601);
  await expect(panel).toContainText('No active pulses');
  expect(await arcs(page)).toEqual([]);
  await seek(100);
  await expect(panel.locator('dd')).toHaveText(['4.00 MK', '3.00×10¹⁴ W', '4.00×10¹⁵ W']);
  expect(await arcs(page)).toEqual(heating);
  expect(requests).toHaveLength(1);

  // Traverse real time and zero to reverse at the same magnitude.
  for (let i = 0; i < 3; i++) await speed.press('ArrowLeft');
  await expect(speed).toHaveAttribute('aria-valuetext', '-20 s/s');
  await play.press('Space');
  await expect.poll(async () => (await arcs(page))[0]?.intensity).toBeLessThan(heating[0].intensity);
  await play.press('Space');
  await expect(page.locator('#session-label')).toHaveText('Paused');

  // Leave the cached interval. A failed fetch must retire the previous pulse.
  offline = true;
  await seek(10 * 86_400);
  await expect(panel).toContainText('unavailable', { timeout: 20_000 });
  await expect(panel.locator('dd')).toHaveText(['—', '—', '—']);
  expect(await arcs(page)).toEqual([]);
  expect(requests.at(-1)).toBeCloseTo(pulse.start_jd_tdb + 10, 6);

  // Returning to the cached epoch should restore both views without a network retry.
  const attempts = requests.length;
  await seek(100);
  await expect(panel).toContainText('1 heating');
  expect(await arcs(page)).toEqual(heating);
  expect(requests).toHaveLength(attempts);
  expect(errors).toEqual([]);
});
