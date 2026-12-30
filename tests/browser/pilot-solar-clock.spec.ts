import { expect, test } from '@playwright/test';
import { Quaternion, type Points, type WebGLRenderer } from 'three';
import physics from '../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json' with { type: 'json' };
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.afterEach(async ({ page }) => retireWebGlPage(page));

interface SolarWindow extends Window {
  __THREE_DEVTOOLS__: EventTarget;
  __solarFrame: {
    pilot: boolean; wind: boolean; parker: boolean; leaked: boolean;
    particles: number; rotation: number[]; elapsed: number;
  };
}

// Record every draw so even a single frame of tracers when the pilot camera resumes is caught.
function observeSun() {
  const host = window as unknown as SolarWindow;
  host.__THREE_DEVTOOLS__ = new EventTarget();
  host.__THREE_DEVTOOLS__.addEventListener('observe', event => {
    const renderer = (event as CustomEvent<WebGLRenderer & { isWebGLRenderer: boolean }>).detail;
    if (!renderer?.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      const result = render.call(this, scene, camera);
      if (renderer.domElement.id !== 'space-canvas') return result;
      const sun = scene.getObjectByName('Sun');
      const spin = sun?.children.find(child => child.userData.solarFrameOwner === 'sunController');
      if (!sun || !spin) return result;
      const dots = sun.children.find(child => child.userData.bodyId === 'sun-solar-wind') as Points;
      const spiral = sun.children.find(child => child.userData.bodyId === 'sun-parker-spiral')!;
      const pilot = document.querySelector('#viewport-shell')!.hasAttribute('data-pilot');
      const time = document.querySelector('#flight-elapsed')!.textContent!;
      host.__solarFrame = {
        pilot, wind: dots.visible, parker: spiral.visible,
        leaked: host.__solarFrame?.leaked || (pilot && (dots.visible || spiral.visible)),
        particles: dots.geometry.drawRange.count, rotation: spin.quaternion.toArray(),
        elapsed: time.split(':').reduce((seconds, part) => 60 * seconds + Number(part), 0),
      };
      return result;
    };
  });
}

test('Hyperion at 1× shares the Sun clock and hides wind tracers only in the pilot seat', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|\[workspace\]|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // The captured Parker spiral admits real wind particles at this epoch.
  await page.clock.setFixedTime(new Date('2000-01-08T12:00:00Z'));
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => {
    if (new URL(route.request().url()).pathname === '/solar/physics') {
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: physics });
    }
    return route.abort();
  });
  await page.addInitScript(observeSun);
  const read = () => page.evaluate(() => (window as unknown as SolarWindow).__solarFrame);
  const expectLayers = (pilot: boolean) => expect.poll(read).toMatchObject({
    pilot, wind: !pilot, parker: !pilot, leaked: false,
  });
  const el = (id: string) => page.locator('#' + id);
  const slider = el('time-scale'), wind = el('toggle-solar-wind'), hold = el('flight-inspect-sun');
  await page.goto('/?flight=hyperion&view=pilot&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  await expect(el('pilot-hud')).toBeVisible({ timeout: 80_000 });
  await el('panel-toggle').click();
  await el('flight-rate').selectOption('1');
  await el('solar-tab').click();
  await el('now-time').click();
  await expect(el('status-solar')).toHaveAttribute('data-solar-state', 'backend');
  await expect(slider).toBeDisabled();
  await expect(slider).toHaveAttribute('aria-valuetext', 'Flight 1×');
  await expect(el('time-scale-value')).toHaveText('Flight 1×');
  await page.locator('summary[aria-controls="display-controls"]').press('Enter');
  await page.locator('label:has(#toggle-realistic-scale)').click();
  await expect(el('toggle-realistic-scale')).toBeChecked();
  await page.locator('label:has(#toggle-solar-wind)').click();
  await expectLayers(false);
  const before = await read();
  expect(before.particles).toBeGreaterThan(0);

  await el('starship-tab').click();
  await expect(el('pilot-hud')).toBeVisible();
  await expect(el('session-label')).toHaveText('Simulation · Flight 1×');
  await expect(wind).toBeChecked();
  await expectLayers(true);
  await expect(el('solar-wind-count')).toBeEmpty();
  await expect.poll(async () => (await read()).elapsed - before.elapsed, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
  const after = await read();
  // The IAU Sun turns 14.1844° per day. The ship's elapsed display truncates to whole seconds.
  const radians = new Quaternion().fromArray(before.rotation).angleTo(new Quaternion().fromArray(after.rotation));
  const solarSeconds = radians * 180 / Math.PI * 86_400 / 14.1844;
  expect(Math.abs(solarSeconds - (after.elapsed - before.elapsed))).toBeLessThan(1.01);

  await el('flight-map').click();
  await expectLayers(false);
  await el('flight-pilot').click();
  await expectLayers(true);
  await hold.click();
  await expect(hold).toHaveText('Return to Hyperion');
  await expect(slider).toBeEnabled();
  await expect(el('session-label')).toHaveText('Simulation · +4.0 d/s');
  await expect(wind).toBeChecked();
  await expectLayers(false);
  await hold.click();
  await expect(el('pilot-hud')).toBeVisible();
  await expect(el('session-label')).toHaveText('Simulation · Flight 1×');
  await expectLayers(true);
  expect(errors).toEqual([]);
});
