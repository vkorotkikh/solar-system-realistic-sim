// Capture live simulator views. Pass SIM_URL to select a dev or preview server.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.env.SIM_URL || 'http://127.0.0.1:5173';
const { DISPLAY, WAYLAND_DISPLAY, ...env } = process.env;
const browser = await chromium.launch({
  channel: 'chromium',
  ...(process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1' && {
    args: ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl-egl','--ozone-platform=headless'],
    env: { ...env, GALLIUM_DRIVER:'llvmpipe', LIBGL_ALWAYS_SOFTWARE:'1', EGL_PLATFORM:'surfaceless' },
  }),
});
try {
  const page = await browser.newPage({ viewport:{ width:1600, height:1000 }, reducedMotion:'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => {
    if (e.text().includes('[frame:') || e.text().includes('THREE.WebGLProgram')) errors.push(e.text());
  });
  const flight = id => page.locator('#flight-' + id);
  async function capture(name) {
    if (!process.argv.includes('--write')) return;
    await page.mouse.move(10,10);
    await page.waitForTimeout(700);
    const path = fileURLToPath(new URL('./views/' + name + '.jpg',import.meta.url));
    await page.screenshot({ path, quality:94 });
    console.log(name);
  }
  await page.goto(new URL('?flight=scirocco&renderScale=1&maxPixelRatio=1',base).href);
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout:85000 });
  const guide = await flight('guide').evaluate(link => link.href);
  await page.locator('[data-burn="0.38"]').click();
  await expect(flight('live-g')).toHaveText('0.38 g', { timeout:12000 });
  await capture('flight');
  await flight('board').click();
  await page.locator('#aboard-canvas').waitFor({ state:'visible' });
  const onboard = name => page.locator('#aboard').getByRole('button', { name }).click();
  await onboard('Walk');
  await expect(page.locator('#aboard-contact')).toContainText('On deck', { timeout:20000 });
  await capture('aboard');
  await onboard('Deck stack');
  await page.selectOption('#aboard-deck','11');
  await capture('aboard-stack');
  await onboard('Walk');
  await capture('aboard-troops');
  await page.locator('#aboard-close').click();
  await flight('reset').click();
  await flight('carrier-bay').click();
  await flight('drop-select').selectOption('2');
  await flight('drop-launch').click();
  // Stop as the second boat clears the collar, even on software WebGL.
  await page.waitForFunction(() => {
    if (parseFloat(document.querySelector('#flight-drop-range').innerText) < 49) return false;
    document.querySelector('#flight-pause').click();
    return true;
  });
  await expect(flight('state')).toHaveText('Paused');
  console.log(await flight('drop-range').innerText());
  await capture('bays');
  await flight('drop-follow').click();
  await capture('follow');
  await page.goto(guide);
  await expect(page.locator('#g')).toHaveAttribute('max','8');
  await capture('physics');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
