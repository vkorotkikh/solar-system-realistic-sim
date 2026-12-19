import { expect, test, type Page } from '@playwright/test';
import type { InstancedBufferGeometry, Scene, WebGLRenderer } from 'three';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 180_000 });
test.use({ reducedMotion: 'no-preference', viewport: { width: 1200, height: 680 } });
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium WebGL particle buffers');
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

interface ProbeWindow extends Window {
  frameMs?: number;
  solarFrame: { scene: Scene; renderer: WebGLRenderer };
}

async function observeRenderer(page: Page) {
  await page.addInitScript(() => {
    // Use a starting date well away from the first ray's replacement.
    Date.now = () => Date.UTC(2026, 9, 24);
    // Keep delivering real frames and input events on slow software GPUs.
    // After startup only the supplied frame timestamp advances on demand.
    const probe = window as unknown as ProbeWindow;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => raf(ms => callback(probe.frameMs ?? ms));
    const hook = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: hook });
    hook.addEventListener('observe', event => {
      const renderer = (event as CustomEvent<WebGLRenderer & { isWebGLRenderer: boolean }>).detail;
      if (!renderer.isWebGLRenderer || renderer.domElement.id !== 'space-canvas') return;
      const render = renderer.render;
      renderer.render = function (scene, camera) {
        render.call(this, scene, camera);
        if (!this.getRenderTarget()) probe.solarFrame = { scene: scene as Scene, renderer };
      };
    });
  });
}

async function sample(page: Page, advanceMs = 0) {
  return page.evaluate(async ms => {
    const probe = window as unknown as ProbeWindow;
    probe.frameMs = (probe.frameMs ?? performance.now()) + ms;
    await new Promise(requestAnimationFrame);
    const { scene, renderer } = probe.solarFrame;
    const { transparent } = renderer.renderLists.get(scene, 0);
    const geometry = (name: string) => transparent.find(({ object }) => object.name === name)!.geometry!;
    const beads = geometry('Proton markers').getAttribute('position');
    const wind = geometry('Bulk solar wind tracers') as InstancedBufferGeometry;
    const head = wind.getAttribute('head');
    return {
      markers: [0, 1].map(i => [beads.getX(i), beads.getY(i), beads.getZ(i)]),
      windX: Array.from({ length: wind.instanceCount }, (_, i) => head.getX(i)),
    };
  }, advanceMs);
}

type Sample = Awaited<ReturnType<typeof sample>>;

function checkTravel(before: Sample, after: Sample, simulatedSeconds: number, illustrative = false) {
  // The first marker stays upstream. It travels at most 6.82 Rₑ per sample,
  // below half the 32 Rₑ spacing, even if a new marker takes index zero.
  const [x, y, z] = before.markers[0];
  const nearest = after.markers.map(([a, b, c]) => Math.sign(x - a) * Math.hypot(x - a, y - b, z - c))
    .sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  // Follow the same wind particle well clear of both recycling boundaries.
  const i = before.windX.findIndex(x => x > 5 && x < 25);
  expect(i).toBeGreaterThanOrEqual(0);
  const protonKm = nearest * 6371.2;
  const windKm = (before.windX[i] - after.windX[i]) * 6371.2;
  const speedKmS = 299792.458 * Math.sqrt(1 - (1 + 10 / 938.27208943) ** -2);
  const protonRate = speedKmS / (illustrative ? 14_400 : 1);
  const windRate = 350 / (illustrative ? 50 : 1);
  // Two rounded endpoints cost up to one Float32 position step and
  // one Julian date step (~40 µs) in their difference.
  expect(Math.abs(protonKm - simulatedSeconds * protonRate), `10 MeV proton moved ${protonKm} km`)
    .toBeLessThan(0.06 + 0.000041 * protonRate);
  expect(Math.abs(windKm - simulatedSeconds * windRate), `Quiet wind moved ${windKm} km`)
    .toBeLessThan(0.06 + 0.000041 * windRate);
  return { simulatedSeconds, protonKm, windKm };
}

test('Earth particles follow real time, +20 s/s and pause across timing modes', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route =>
    route.fulfill({ status: 503, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await observeRenderer(page);
  await page.goto('/?view=magnetosphere&uiWidth=500&uiHeight=500&renderScale=0.5');
  await expect(page.locator('#status-zoom')).toContainText('km', { timeout: 60_000 });
  const speed = page.locator('#time-scale'), play = page.locator('#toggle-play');
  const physical = page.locator('input[name=mag-timing][value=physical]');
  await expect(physical).toBeChecked();
  await expect(speed).toHaveAttribute('aria-valuetext', 'Real time');
  await page.getByRole('radio', { name: 'Quiet' }).press('Space');
  await expect(page.locator('#mag-speed')).toHaveText('350 km/s');
  await page.getByRole('radio', { name: '10 MeV', exact: true }).press('Space');
  await expect(page.locator('#mag-proton-speed')).toHaveText('43,423 km/s');
  await page.locator('#mag-field').press('Enter'); // straight paths for both populations

  const start = await sample(page);
  const real = await sample(page, 50);
  const slowFrame = await sample(page, 250);
  const realTime = checkTravel(start, real, 0.05);
  const slowRender = checkTravel(real, slowFrame, 0.25);
  await speed.press('ArrowRight');
  await expect(speed).toHaveAttribute('aria-valuetext', '+20 s/s');
  const fast = await sample(page, 50);
  const accelerated = checkTravel(slowFrame, fast, 1);

  await play.press('Enter');
  expect(await sample(page, 50)).toEqual(fast);
  await page.locator('input[name=mag-timing][value=illustrative]').press('Space');
  await expect(page.locator('#mag-proton-speed')).toHaveText('43,423 km/s');
  await expect(page.locator('#mag-speed')).toHaveText('350 km/s');
  expect(await sample(page, 50)).toEqual(fast);
  await play.press('Enter');
  const scaled = await sample(page, 50);
  const illustrative = checkTravel(fast, scaled, 1, true);
  await play.press('Enter');
  await physical.press('Space');
  expect(await sample(page, 50)).toEqual(scaled);
  await play.press('Enter');
  const resumed = checkTravel(scaled, await sample(page, 50), 1);
  await test.info().attach('particle-distances', {
    contentType: 'application/json', body: JSON.stringify({ realTime, slowRender, accelerated, illustrative, resumed }),
  });
});
