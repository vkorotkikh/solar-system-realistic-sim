import { expect, test } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.skip(({ browserName }) => browserName !== 'chromium', 'Exercise the live WebGL drawing buffer');
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

test('resolution changes the drawing buffer in place and survives a reload', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  const setting = page.getByRole('combobox', { name: 'Resolution', exact: true });
  const canvas = page.locator('#space-canvas');
  await page.goto('/?uiWidth=480&uiHeight=540&maxPixelRatio=1#view', { waitUntil: 'domcontentloaded' });
  await expect(setting).toBeEnabled({ timeout: 60_000 });
  const original = page.url();
  await expect(setting).toHaveValue('1');
  const gl = await canvas.evaluateHandle((node: HTMLCanvasElement) => node.getContext('webgl2')!);
  const dimensions = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const context = node.getContext('webgl2')!;
    return [node.clientWidth, node.clientHeight, context.drawingBufferWidth, context.drawingBufferHeight];
  });
  expect(await dimensions()).toEqual([480, 540, 480, 540]);
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 60_000 });
  const zoom = await page.locator('#status-zoom').textContent();
  await setting.selectOption({ label: 'Enhanced' });
  expect(await dimensions()).toEqual([480, 540, 960, 1080]);
  expect(await canvas.evaluate((node: HTMLCanvasElement, original) => node.getContext('webgl2') === original, gl)).toBe(true);
  await expect(page.locator('#resolution-size')).toHaveText('960 × 1080');
  await expect(page.locator('#status-zoom')).toHaveText(zoom!);
  expect(page.url()).toBe(original);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(setting).toBeEnabled({ timeout: 60_000 });
  await expect(setting).toHaveValue('2');
  expect(await dimensions()).toEqual([480, 540, 960, 1080]);
  await setting.selectOption({ label: 'Standard' });
  expect(await dimensions()).toEqual([480, 540, 480, 540]);
  await expect(page.locator('#renderer-unavailable')).toBeHidden();
  await setting.selectOption('2');
  expect(await page.evaluate(() => localStorage.getItem('solar-system.graphics-resolution'))).toBe('enhanced');
  await canvas.dispatchEvent('webglcontextlost');
  await expect(setting).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('solar-system.graphics-resolution'))).toBeNull();
});
