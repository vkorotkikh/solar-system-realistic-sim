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
    const paths = geometry('Proton paths');
    const positions = paths.getAttribute('position'), rays = paths.getAttribute('rayIndex');
    // The first vertex of each ray records its launch, independent of bends
    // from the rotating field and the positions of markers along its length.
    const launches: [number, number][] = [];
    for (let i = 0; i < paths.drawRange.count; i++) {
      launches[rays.getX(i)] ??= [positions.getY(i), positions.getZ(i)];
    }
    const wind = geometry('Bulk solar wind tracers') as InstancedBufferGeometry;
    const head = wind.getAttribute('head');
    return {
      launches,
      markers: [0, 1].map(i => [beads.getX(i), beads.getY(i), beads.getZ(i)]),
      windX: Array.from({ length: wind.instanceCount }, (_, i) => head.getX(i)),
    };
  }, advanceMs);
}

type Sample = Awaited<ReturnType<typeof sample>>;

const playback = {
  physical: { proton: 1, wind: 1 },
  cinematic: { proton: 0.5, wind: 3 },
  illustrative: { proton: 1 / 14_400, wind: 1 / 50 },
};

function checkTravel(before: Sample, after: Sample, simulatedSeconds: number, mode: keyof typeof playback = 'physical') {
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
  const protonRate = speedKmS * playback[mode].proton;
  const windRate = 350 * playback[mode].wind;
  // Two rounded endpoints cost up to one Float32 position step and
  // one Julian date step (~40 µs) in their difference.
  expect(Math.abs(protonKm - simulatedSeconds * protonRate), `10 MeV proton moved ${protonKm} km`)
    .toBeLessThan(0.06 + 0.000041 * protonRate);
  expect(Math.abs(windKm - simulatedSeconds * windRate), `Quiet wind moved ${windKm} km`)
    .toBeLessThan(0.06 + 0.000041 * windRate);
  return { simulatedSeconds, protonKm, windKm };
}

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route =>
    route.fulfill({ status: 503, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await observeRenderer(page);
});

test('Cinematic link advances the 11 staggered proton paths ten times faster at +1 h/s', async ({ page }) => {
  await page.goto('/?view=magnetosphere&timing=cinematic&uiWidth=500&uiHeight=500&renderScale=0.5');
  await expect(page.locator('#status-zoom')).toContainText('km', { timeout: 60_000 });
  await expect(page.locator('#mag-playback')).toHaveText('Cinematic');
  await expect(page.getByRole('radio', { name: 'Cinematic', exact: true })).toBeChecked();
  await sample(page); // hold the clock while selecting a rate
  const speed = page.locator('#time-scale');
  await expect(speed).toHaveAttribute('aria-valuetext', 'Real time');
  await speed.press('ArrowRight');
  await speed.press('ArrowRight');
  await expect(speed).toHaveAttribute('aria-valuetext', '+1 h/s');

  const changed = (a: Sample, b: Sample) => b.launches.filter(([y, z], i) =>
    a.launches[i][0] !== y || a.launches[i][1] !== z).length;
  // Four simulated hours replace all rays. At 10× this takes 400 ms of
  // playback. The starting phase determines which ray changes first.
  const start = await sample(page);
  expect(start.launches).toHaveLength(11);
  const halfway = await sample(page, 200);
  expect([5, 6]).toContain(changed(start, halfway));
  const full = await sample(page, 200);
  expect(changed(start, full)).toBe(11);
  await page.getByRole('radio', { name: 'Realistic', exact: true }).press('Space');
  const realistic = await sample(page);
  expect(realistic.launches).toEqual(full.launches);
  expect([1, 2]).toContain(changed(realistic, await sample(page, 400)));
});

test('Earth particles follow real time, +20 s/s and pause across timing modes', async ({ page }) => {
  await page.goto('/?view=magnetosphere&uiWidth=500&uiHeight=500&renderScale=0.5');
  await expect(page.locator('#status-zoom')).toContainText('km', { timeout: 60_000 });
  const speed = page.locator('#time-scale'), play = page.locator('#toggle-play');
  await expect(page.getByRole('radio', { name: 'Realistic', exact: true })).toBeChecked();
  await expect(speed).toHaveAttribute('aria-valuetext', 'Real time');
  await page.getByRole('radio', { name: 'Quiet' }).press('Space');
  await expect(page.locator('#mag-speed')).toHaveText('350 km/s');
  await page.getByRole('radio', { name: '10 MeV', exact: true }).press('Space');
  await expect(page.locator('#mag-proton-speed')).toHaveText('43,423 km/s');
  await page.locator('#mag-field').press('Enter'); // straight paths for both populations

  async function switchWhilePaused(before: Sample, name: 'Realistic' | 'Cinematic' | 'Illustrative') {
    await play.press('Enter');
    expect(await sample(page, 50)).toEqual(before);
    await page.getByRole('radio', { name, exact: true }).press('Space');
    await expect(page.locator('#mag-playback')).toHaveText(name);
    // Playback changes the visual pace while the physical readouts stay fixed.
    await expect(page.locator('#mag-proton-speed')).toHaveText('43,423 km/s');
    await expect(page.locator('#mag-speed')).toHaveText('350 km/s');
    expect(await sample(page, 50)).toEqual(before);
    await play.press('Enter');
  }

  const start = await sample(page);
  const real = await sample(page, 50);
  const slowFrame = await sample(page, 250);
  const realTime = checkTravel(start, real, 0.05);
  const slowRender = checkTravel(real, slowFrame, 0.25);
  await switchWhilePaused(slowFrame, 'Cinematic');
  const film = await sample(page, 50);
  const cinematic = checkTravel(slowFrame, film, 0.05, 'cinematic');
  await speed.press('ArrowRight');
  await expect(speed).toHaveAttribute('aria-valuetext', '+20 s/s');
  const filmFast = await sample(page, 50);
  const cinematicFast = checkTravel(film, filmFast, 1, 'cinematic');

  await switchWhilePaused(filmFast, 'Realistic');
  const fast = await sample(page, 50);
  const accelerated = checkTravel(filmFast, fast, 1);

  await switchWhilePaused(fast, 'Illustrative');
  const scaled = await sample(page, 50);
  const illustrative = checkTravel(fast, scaled, 1, 'illustrative');
  await switchWhilePaused(scaled, 'Realistic');
  const resumed = checkTravel(scaled, await sample(page, 50), 1);
  await test.info().attach('particle-distances', {
    contentType: 'application/json',
    body: JSON.stringify({ realTime, slowRender, cinematic, cinematicFast, accelerated, illustrative, resumed }),
  });
});
