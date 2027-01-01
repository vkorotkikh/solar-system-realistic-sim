import { expect, test, type Page } from '@playwright/test';
import type { WebGLRenderer } from 'three';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 180_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL scene');
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function launch(page: Page, query: string) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  await page.goto('/?flight=' + query + '&renderScale=0.5&maxPixelRatio=1');
  const flight = (id: string) => page.locator('#flight-' + id);
  if (query.includes('view=pilot')) {
    await expect(page.locator('#pilot-hud')).toBeVisible({ timeout: 80_000 });
    await page.locator('#panel-toggle').click();
  }
  await expect(flight('strip')).toBeVisible({ timeout: 80_000 });
  return { flight, errors, hud: page.locator('#pilot-hud'), canvas: page.locator('#space-canvas') };
}

interface PilotWindow extends Window {
  __THREE_DEVTOOLS__: EventTarget;
  __pilotDraw?: { aligned: boolean; hull: boolean; bankedFrames: number; orientation: number[]; focalY: number };
}

// Observe the real camera after all frame stages. An OrbitControls update can
// level the camera even with user input disabled, leaving the HUD looking fine.
function observeCamera() {
  const host = window as unknown as PilotWindow;
  host.__THREE_DEVTOOLS__ = new EventTarget();
  host.__THREE_DEVTOOLS__.addEventListener('observe', event => {
    const renderer = (event as CustomEvent<WebGLRenderer & { isWebGLRenderer: boolean }>).detail;
    if (!renderer?.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      const result = render.call(this, scene, camera);
      if (renderer.domElement.id !== 'space-canvas') return result;
      const craft = scene.getObjectByName('Hyperion flight')?.getObjectByName('Main drive plumes')?.parent;
      if (!craft) return result;
      // Model +Y is the bow and −Z is dorsal. Camera −Z is forward and +Y is up.
      const bow = craft.position.clone().setFromMatrixColumn(craft.matrixWorld, 1).normalize();
      const dorsal = craft.position.clone().setFromMatrixColumn(craft.matrixWorld, 2).normalize().negate();
      const forward = camera.position.clone().setFromMatrixColumn(camera.matrixWorld, 2).negate();
      const up = camera.position.clone().setFromMatrixColumn(camera.matrixWorld, 1);
      const aligned = !craft.visible && forward.dot(bow) > .99999 && up.dot(dorsal) > .99999;
      const bankedFrames = aligned && Math.abs(up.z) < .35 ? (host.__pilotDraw?.bankedFrames ?? 0) + 1 : 0;
      host.__pilotDraw = { aligned, hull: craft.visible, bankedFrames,
        orientation: camera.quaternion.toArray(), focalY: camera.projectionMatrix.elements[5] };
      return result;
    };
  });
}

async function expectCue(page: Page, id: string, downDegrees = 0) {
  const cue = page.locator('#pilot-' + id);
  await expect(cue).toBeVisible();
  await expect.poll(() => cue.evaluate((group: SVGGElement, degrees) => {
    const box = document.querySelector('#space-canvas')!.getBoundingClientRect();
    const center = group.getScreenCTM()!;
    const down = degrees ? box.height / 2 * Math.tan(degrees * Math.PI / 180)
      * (window as unknown as PilotWindow).__pilotDraw!.focalY : 0;
    return Math.hypot(center.e - box.left - box.width / 2, center.f - box.top - box.height / 2 - down);
  }, downDegrees)).toBeLessThanOrEqual(1);
}

test('Hyperion holds the sight still for queued steering, then banks with the hull', async ({ page }) => {
  await page.addInitScript(observeCamera);
  const draw = () => page.evaluate(() => (window as unknown as PilotWindow).__pilotDraw);
  const { flight, errors, hud, canvas } = await launch(page, 'arsia&view=pilot');
  await expect(flight('pilot')).toHaveAttribute('aria-pressed', 'true');
  await flight('pause').click();
  await expect(flight('state')).toHaveText('Paused');
  const elapsed = await flight('elapsed').innerText();
  const fuel = () => flight('propellant').evaluate((bar: HTMLProgressElement) => bar.value);
  const remaining = await fuel();
  await page.locator('[data-burn="0.38"]').click();
  await expect(page.locator('#pilot-velocity')).toBeVisible();
  await expect.poll(async () => (await draw())?.aligned).toBe(true);
  const paused = await draw();
  await canvas.focus();
  for (let i = 0; i < 18; i++) await page.keyboard.press('e');
  await expect(page.locator('#pilot-roll')).toContainText('90');
  await expect(page.locator('#pilot-roll')).not.toContainText('TO AIM');
  await expect(page.locator('#pilot-aim')).toBeHidden();
  await page.keyboard.press('d');
  await expectCue(page, 'aim', 1);
  await page.keyboard.press('Shift+d');
  await expectCue(page, 'aim', 6);
  await expect(page.locator('#pilot-roll')).toHaveText(/6\.0° TO AIM.*ROLL.*90\.0°/);
  await expect(page.locator('#pilot-motion-description')).toContainText('turn to aim 6.0°');
  expect((await draw())?.orientation).toEqual(paused!.orientation);

  await flight('board').click();
  await expect(page.locator('#aboard-canvas')).toBeVisible({ timeout: 25_000 });
  await expect(hud).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(hud).toBeVisible();
  await flight('inspect-sun').click();
  await expect(hud).toBeHidden();
  await flight('inspect-sun').click();
  await expect(hud).toBeVisible();
  await expect(flight('live-g')).toHaveText('0.38 g');
  await expect(flight('elapsed')).toHaveText(elapsed);
  expect(await fuel()).toBe(remaining);
  await canvas.press('x');
  await canvas.press('x');
  await expect(flight('live-g')).toHaveText('0.00 g');
  await flight('pause').click();
  await expect.poll(async () => (await draw())?.bankedFrames, { timeout: 30_000 }).toBeGreaterThan(2);

  await flight('map').click();
  await expect(hud).toBeHidden();
  await expect(flight('map-key')).toBeVisible();
  await flight('aft').click();
  await expect.poll(async () => (await draw())?.hull).toBe(true);
  await flight('pilot').click();
  await expect(hud).toBeVisible();
  await flight('end').click();
  await expect(hud).toBeHidden();
  await expect(page.locator('#time-scale')).toBeEnabled();
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

  test('Kite keeps automatic guidance until takeover, rotates and exits through Flight', async ({ page }) => {
    const { flight, errors, hud, canvas } = await launch(page, 'kite');
    const panel = page.locator('#panel-toggle');
    await expect(hud).toBeHidden();
    await flight('pause').tap();
    await flight('auto-turn').tap();
    await panel.tap();
    await flight('pilot').tap();
    await expect(panel).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas).toBeFocused();
    await expect(flight('nav-phase')).toContainText('Auto turn');
    await page.keyboard.press('d');
    await expect(flight('nav-phase')).toContainText('Auto turn');
    await canvas.press('x');
    await expect(flight('nav-phase')).toContainText('Manual');
    await canvas.press('d');
    await expect(flight('turn')).toHaveText('1.0°');
    await expect(page.locator('#pilot-roll')).toHaveText('1.0° TO AIM');
    await expectCue(page, 'bow');
    await page.setViewportSize({ width: 740, height: 360 });
    await expectCue(page, 'bow');
    await expect(page.locator('#pilot-roll')).toBeInViewport({ ratio: 1 });
    await panel.tap();
    await flight('pilot-exit').tap();
    await expect(hud).toBeHidden();
    await expect(flight('chase')).toHaveAttribute('aria-pressed', 'true');
    await expect(flight('state')).toHaveText('Paused');
    expect(errors).toEqual([]);
  });
});
