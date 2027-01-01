import { test, expect, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 240_000 });
/** Longest wait for a frame of the close-up, which a software renderer draws slowly: the Earth fills the view from 400 km up. */
const CLOSE_UP_FRAME_MS = 60_000;
test.beforeEach(({ browserName }) => { test.skip(browserName !== 'chromium', 'Needs the rendered app; real WebGL runs in Chromium'); });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

async function openApp(page: Page) {
  const origin = `http://127.0.0.1:${process.env.UI_TEST_PORT || '4175'}`;
  // Same-origin assets only: CelesTrak is unreachable, so the three built-in sample orbits are drawn.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/textures/surfaces/')) return route.abort();
    return route.continue();
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // A frame stage that throws is caught and logged once; a shader that fails to build is logged by three.js.
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  // A small, half-resolution canvas, as the Earth zoom tests use: the close-up is drawn in software.
  await page.goto('/?uiWidth=600&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 120_000 });
  return errors;
}

/** Waits for the panel's message during a close-up. A frame stage that failed meanwhile is reported in its place. */
async function expectMessage(page: Page, errors: string[], text: string | RegExp) {
  await expect(async () => {
    expect(errors).toEqual([]);
    await expect(page.locator('#satellite-message')).toContainText(text, { timeout: 1_000 });
  }).toPass({ timeout: CLOSE_UP_FRAME_MS });
}

test('the satellite panel reads out the forces, follows a 3D model and hands the camera back', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#satellite-panel > summary').click();
  await expect(page.locator('#satellite-select')).toBeDisabled();
  await expect(page.locator('#satellite-follow')).toBeDisabled();
  await expect(page.locator('#satellite-readout')).toBeHidden();

  await page.locator('summary[aria-controls="display-controls"]').click();
  // Following a satellite forces true scale only for the duration of the close-up.
  await page.locator('label:has(#toggle-realistic-scale)').click();
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked();
  await page.locator('label:has(#toggle-earth-satellites)').click();
  await expect(page.locator('#status-satellites')).toHaveText(/^Earth satellites · sample orbits, not current data \(/);
  await expect(page.locator('#satellite-select')).toBeEnabled();
  await expect(page.locator('#satellite-select option')).toHaveCount(3);
  await expect(page.locator('#satellite-select option:checked')).toHaveText('ISS (fallback)');
  await expect(page.locator('#satellite-message')).toContainText('3 satellites · 0 drawn as 3D models.');

  // A low orbit: gravity near 8.6 m/s², drag some ten-millionths of that, and a decaying orbit.
  await expect(page.locator('#satellite-model-name')).toHaveText('International Space Station');
  await expect(page.locator('#satellite-altitude')).toHaveText(/^4\d\d\.\d km$/);
  await expect(page.locator('#satellite-force-central')).toHaveText(/^8\.\d\d$/);
  await expect(page.locator('#satellite-force-drag')).toHaveText(/^\d\.\d × 10⁻[⁶⁷]$/);
  await expect(page.locator('#satellite-decay')).toHaveText(/^−\d+(\.\d+)? m\/day$/);

  // The geostationary belt: no air at all.
  await page.locator('#satellite-select').selectOption({ label: 'GOES-16 (fallback)' });
  await expect(page.locator('#satellite-force-drag')).toHaveText('0');
  await expect(page.locator('#satellite-density')).toHaveText('none modelled');
  await expect(page.locator('#satellite-force-central')).toHaveText(/^0\.22\d$/);
  await page.locator('#satellite-select').selectOption({ label: 'ISS (fallback)' });

  // From here the page may be busy drawing the close-up, so every check allows for a slow frame.
  const slow = { timeout: CLOSE_UP_FRAME_MS };
  await page.locator('#satellite-follow').click();
  await expect(page.locator('#status-focus')).toHaveText('Following · ISS (fallback)', slow);
  await expect(page.locator('#satellite-follow')).toHaveAttribute('aria-pressed', 'true', slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeChecked(slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeDisabled(slow);
  await expectMessage(page, errors, '3 satellites · 1 drawn as 3D models.');
  await expect(page.locator('#status-focus')).toHaveText('Following · ISS (fallback)', slow);

  await page.locator('#satellite-orbit-model').selectOption('drift');
  await expectMessage(page, errors, 'Free drift began on ');
  await page.locator('#satellite-orbit-model').selectOption('catalogue');
  await expectMessage(page, errors, /drawn as 3D models\.$/);

  await page.locator('#satellite-release').click();
  await expect(page.locator('#status-focus')).toHaveText('Focused · Earth', slow);
  await expect(page.locator('#satellite-follow')).toHaveAttribute('aria-pressed', 'false', slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeEnabled(slow);
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked(slow);
  await expectMessage(page, errors, '3 satellites · 0 drawn as 3D models.');

  // The Starship view takes the camera, the clock and the scale switch, so the close-up lets go first.
  await page.locator('#satellite-follow').click();
  await expect(page.locator('#toggle-realistic-scale')).toBeDisabled(slow);
  await page.locator('#starship-tab').click();
  await expect(page.locator('#starship-tab')).toHaveAttribute('aria-selected', 'true', slow);
  await expect(page.locator('#satellite-follow')).toHaveAttribute('aria-pressed', 'false', slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeEnabled(slow);
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked(slow);
  await page.locator('#solar-tab').click();
  await expect(page.locator('#status-focus')).toHaveText(/^Free camera/, slow);
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
