import { expect, test, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 90_000 });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

async function focusAndMeasure(page: Page, id: string, turns = 0) {
  return page.evaluate(async ({ id, turns }) => {
    const list = document.querySelector<HTMLSelectElement>('#body-list')!;
    list.value = id;
    if (!list.value) throw new Error(`Missing body ${id}`);
    list.dispatchEvent(new Event('change'));
    document.getElementById('focus-body')!.click();

    const canvas = document.querySelector<HTMLCanvasElement>('#space-canvas')!;
    canvas.focus();
    for (let i = 0; i < turns; i++) canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await new Promise(requestAnimationFrame);
    const { width, height } = canvas;
    const gl = canvas.getContext('webgl2')!;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    function brightness(x: number, y: number) {
      const i = (y * width + x) * 4;
      return (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
    }
    let interior = 0, lit = 0, detail = 0, sky = 0, brightSky = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const radius = Math.hypot(x - width / 2, y - height / 2) / height;
      if (radius < 0.12) {
        // Compare against the local mean inside the limb to reject smooth lighting gradients.
        const mean = (brightness(x - 3, y) + brightness(x + 3, y) + brightness(x, y - 3) + brightness(x, y + 3)) / 4;
        if (Math.abs(brightness(x, y) - mean) > 3) detail++;
        if (brightness(x, y) > 25) lit++;
        interior++;
      } else if (radius > 0.38) {
        if (brightness(x, y) > 15) brightSky++;
        sky++;
      }
    }
    return { lit: lit / interior, detail: detail / interior, brightSky: brightSky / sky };
  }, { id, turns });
}

test('focused outer worlds retain surface detail and Pluto has clear sky after orbiting', async ({ page, baseURL, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebGL2 rendered pixels');
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' } }));
  // Near Pluto's crossing of the ecliptic the Kuiper density band otherwise fills the sky.
  await page.clock.setFixedTime(new Date('2018-05-01T00:00:00Z'));
  // Keep the completed frame available for readPixels even if Chromium already composited it.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(getContext, canvas, args) {
        if (canvas.id === 'space-canvas' && args[0] === 'webgl2') args[1] = { ...args[1], preserveDrawingBuffer: true };
        return Reflect.apply(getContext, canvas, args);
      },
    });
  });
  // A generated fallback can also have contrast. Verify delivery of the actual maps.
  const pending = new Set([
    'jupiter_clouds_svs_6000.jpg', 'moon_jupiter_europa_usgs_1024.jpg',
    'pluto_albedo_vtad_4096.png', 'charon_albedo_vtad_1264.png',
  ]);
  page.on('requestfinished', async request => {
    const file = request.url().split('/').pop()!;
    if (pending.has(file) && (await request.response())?.ok()) pending.delete(file);
  });
  await page.goto('/?uiWidth=288&uiHeight=288&renderScale=1&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 60_000 });
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-outer-maps', 'ready', { timeout: 60_000 });
  await expect.poll(() => [...pending]).toEqual([]);
  const minor = page.locator('#toggle-minor-moon-orbits');
  await expect(minor).not.toBeChecked();
  await expect(minor).toBeEnabled();
  await page.evaluate(async () => {
    for (const id of ['toggle-play', 'now-time', 'toggle-labels', 'toggle-orbits', 'toggle-realistic-scale']) document.getElementById(id)!.click();
    await new Promise(requestAnimationFrame); // Publish the paused positions before focusing.
  });

  await expect(minor).toBeDisabled();
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked();
  const jupiter = await focusAndMeasure(page, 'jupiter');
  const europa = await focusAndMeasure(page, 'moon-jupiter-europa');
  await page.locator('#toggle-realistic-scale').evaluate((input: HTMLInputElement) => input.click());
  // Orbit 30 degrees above Pluto to look toward the plane of the enabled Kuiper belt.
  await expect(page.locator('#toggle-kuiper')).toBeChecked();
  await expect(page.locator('#toggle-realistic-scale')).toBeChecked();
  const pluto = await focusAndMeasure(page, 'pluto', 6);
  const charon = await focusAndMeasure(page, 'moon-pluto-charon');
  console.info('Outer-world pixel fractions', { jupiter, europa, pluto, charon });
  for (const [id, view] of Object.entries({ jupiter, europa, pluto, charon })) {
    expect.soft(view.lit, id).toBeGreaterThan(0.5);
    expect.soft(view.detail, id).toBeGreaterThan(0.03);
  }
  expect(pluto.brightSky).toBeLessThan(0.05);
  const note = page.locator('#body-info-surface');
  await expect(note).toContainText('New Horizons');
  await focusAndMeasure(page, 'moon-uranus-miranda');
  await expect(note).toContainText('Simulated terrain');
  await page.locator('#toggle-orbits').evaluate((input: HTMLInputElement) => input.click());
  await expect(minor).toBeEnabled();
  await minor.evaluate((input: HTMLInputElement) => input.click());
  await expect(minor).toBeChecked();
});
