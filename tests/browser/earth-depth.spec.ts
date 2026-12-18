import { expect, test } from '@playwright/test';

// L9 is the installed base mesh. The hardware gate also covers the fine mesh
// (L11) and the sibling renderer's deliberately denser L13 stress case.
const levels = process.env.UI_HARDWARE_WEBGL === '1' ? [9, 11, 13] : [9];
for (const level of levels) {
  test(`a 1 m terrain lift and a crossing marker resolve at the 2 km horizon (L${level})`, async ({ browserName, page }) => {
    test.skip(browserName !== 'chromium', 'Exercise the host WebGL2 depth buffer with MSAA.');
    await page.route('**/earth-depth.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto('/earth-depth.html');
    const result = await page.evaluate(async meshLevel => {
      const moduleUrl = '/tests/browser/fixtures/earth-depth.ts';
      const { probeDepth } = await import(moduleUrl) as typeof import('./fixtures/earth-depth');
      return probeDepth(meshLevel);
    }, level);
    await test.info().attach('earth-depth', { contentType: 'application/json', body: JSON.stringify(result) });
    console.info('Earth depth', result);
    expect(result.error).toBe(0);
    expect(result.active).toBe(true);
    expect(result.level).toBe(level);
    expect(result.samples).toBeGreaterThan(0);
    expect(result.green).toBeGreaterThan(900_000);
    expect(result.red / (result.red + result.green)).toBeLessThanOrEqual(0.0005);
    expect(result.front).toBe(true);
    expect(result.back).toBe(false);
  });
}

test('failed depth link redraws the scene and Retry links a fresh program', async ({ browserName, page }) => {
  test.skip(browserName !== 'chromium', 'Exercise WebGL2 shader link and recovery.');
  await page.route('**/earth-depth.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/earth-depth.html');
  const result = await page.evaluate(async () => {
    const moduleUrl = '/tests/browser/fixtures/earth-depth.ts';
    const { probeDepthRecovery } = await import(moduleUrl) as typeof import('./fixtures/earth-depth');
    return probeDepthRecovery();
  });
  expect(result.fallback).toEqual({ state: 'fallback', green: 255, error: 0 });
  expect(result.retry).toEqual({ state: 'log', green: 255, error: 0 });
  expect(result.buttonRemoved).toBe(true);
});
