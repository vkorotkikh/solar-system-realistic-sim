import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.describe.configure({ timeout: 150_000 });
test.skip(({ browserName }) => browserName !== 'chromium', 'Real WebGL and Chromium touch input');
test.afterEach(async ({ page }) => retireWebGlPage(page));

// OrbitControls maps a horizontal drag of a quarter canvas height to a 90° turn.
// Use the same gesture for drawing, so any leaked input would change the aspect.
async function drag(page: Page, touch: boolean, offset = 0, surface = page.locator('#aboard-canvas')) {
  const box = (await surface.boundingBox())!;
  const width = box.height / 4;
  const x = box.x + (box.width - width) / 2;
  const y = box.y + box.height / 2 + offset;
  if (touch) {
    const session = await page.context().newCDPSession(page);
    try {
      // Hold briefly at the endpoint so Chromium won't suppress the next tap as a fling.
      const end = Date.now() / 1000;
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: end - .3, touchPoints: [{ x, y }] });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove', timestamp: end - .12, touchPoints: [{ x: x + width, y: y + 8 }],
      });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: end, touchPoints: [] });
    } finally {
      await session.detach();
    }
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + width, y + 8, { steps: 5 });
    await page.mouse.up();
  }
  return { x, y, width };
}

test('mark the Kite comparison sheet, switch scale drawings and return to the 3D bridge', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?flight=kite&aboard=kite-fit&renderScale=0.5&maxPixelRatio=1');
  const section = page.locator('#aboard-kite-section');
  const sheet = page.locator('#aboard-kite-sheet');
  const image = sheet.locator('img');
  const canvas = page.locator('#aboard-canvas');
  const aspect = page.locator('.kite-aspect');
  const lines = page.locator('.kite-ink polyline');
  const draw = page.getByRole('button', { name: 'Draw', exact: true });
  await expect(section).toBeVisible({ timeout: 80_000 });

  const checkSheet = async (label: string, file: RegExp) => {
    await expect(section).toHaveValue(label);
    await expect(canvas).toBeHidden();
    await expect(image).toBeVisible();
    await expect(image).toHaveAccessibleName(label);
    await expect(aspect).toHaveText(label);
    await expect(lines).toHaveCount(0);
    const { src, width } = await image.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return { src: img.currentSrc, width: img.naturalWidth };
    });
    expect(src).toMatch(file);
    expect(width).toBeGreaterThanOrEqual(1000);
    await expect(sheet).toHaveJSProperty('href', src);
  };

  await checkSheet('Bridge fit · X and Y', /kite-bridge-sections\.svg/);
  await draw.click();
  await drag(page, false, 0, image);
  await expect(lines).toBeVisible();
  await expect(lines).toHaveAttribute('stroke', '#ff4747');
  await section.selectOption({ label: 'Bridge plan and stairs' });
  await checkSheet('Bridge plan and stairs', /kite-bridge\.svg/);
  await section.selectOption({ label: 'Flight, Ops and boarding' });
  await checkSheet('Flight, Ops and boarding', /kite-upper-decks\.svg/);
  await section.selectOption({ label: 'Lower decks · D04–10' });
  await checkSheet('Lower decks · D04–10', /kite-lower-decks\.svg/);
  await section.selectOption({ label: 'Hull elevations' });
  await checkSheet('Hull elevations', /kite-hull-fit\.svg/);
  await section.selectOption({ label: 'Room view' });
  await expect(sheet).toBeHidden();
  await expect(canvas).toBeVisible();
  await expect(page.locator('#aboard-subtitle')).toHaveText('D02 · Command bridge');
  await expect(aspect).toHaveText('Dorsal');
  expect(errors).toEqual([]);
});

for (const touch of [false, true]) {
  test.describe(touch ? 'phone' : 'desktop', () => {
    test.use(touch
      ? { hasTouch: true, deviceScaleFactor: 2, viewport: { width: 390, height: 844 } }
      : { viewport: { width: 1152, height: 720 } });

    test('mark the hull in two colours, then orbit and read the new aspect', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('/?flight=kite&aboard=kite-hull&renderScale=0.5&maxPixelRatio=1');
      const aspect = page.locator('.kite-aspect');
      const camera = page.locator('#aboard-kite-camera');
      const lines = page.locator('.kite-ink polyline');
      const button = (name: string) => page.locator('.kite-tools').getByRole('button', { name, exact: true });
      const press = (name: string) => touch ? button(name).tap() : button(name).click();
      await expect(aspect).toBeVisible({ timeout: 80_000 });
      await camera.selectOption({ label: 'Dorsal · docking side' });
      await expect(aspect).toHaveText('Dorsal');
      await camera.selectOption({ label: 'Ventral · railgun' });
      await expect(aspect).toHaveText('Ventral');
      await press('Draw');
      await expect(button('Draw')).toHaveAttribute('aria-pressed', 'true');
      for (const tool of ['Red', 'Blue', 'Undo', 'Clear']) await expect(button(tool)).toBeInViewport({ ratio: .99 });

      await press('Red');
      const stroke = await drag(page, touch);
      await expect(lines).toHaveAttribute('stroke', '#ff4747');
      await expect(lines).toBeVisible();
      const ink = await lines.evaluate(line => {
        const { x, y, width } = line.getBoundingClientRect();
        return { x, y, width };
      });
      expect(Math.abs(ink.x - stroke.x)).toBeLessThan(2);
      expect(Math.abs(ink.y - stroke.y)).toBeLessThan(2);
      expect(Math.abs(ink.width - stroke.width)).toBeLessThan(2);
      await press('Blue');
      await drag(page, touch, 32);
      await expect(lines).toHaveCount(2);
      await expect(lines.last()).toHaveAttribute('stroke', '#3692ff');
      await expect(aspect).toHaveText('Ventral');
      await press('Undo');
      await expect(lines).toHaveCount(1);
      await expect(lines).toHaveAttribute('stroke', '#ff4747');
      await press('Clear');
      await expect(lines).toHaveCount(0);

      await drag(page, touch);
      await press('Draw');
      await expect(button('Draw')).toHaveAttribute('aria-pressed', 'false');
      await expect(lines).toHaveCount(1);
      await drag(page, touch);
      await expect(aspect).toHaveText('Port');
      await expect(lines).toHaveCount(0);
      await page.locator('#aboard-frame').click();
      await expect(aspect).toHaveText('Ventral');
      await camera.selectOption({ label: 'Side profile' });
      await expect(aspect).toHaveText('Starboard');
      await page.locator('#aboard-exit').click();
      await expect(page.locator('.kite-markup')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}
