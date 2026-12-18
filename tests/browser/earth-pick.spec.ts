import { expect, test } from '@playwright/test';

test('Earth picks follow the displaced terrain while zooming from orbit to 100 m', async ({ browserName, page }) => {
  test.skip(browserName !== 'chromium', 'Exercise GPU terrain picking in Chromium WebGL2.');
  await page.route('**/earth-pick.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/earth-pick.html');
  const result = await page.evaluate(async () => {
    const url = '/tests/browser/fixtures/earth-pick.ts';
    const { probeEarthPick } = await import(url) as typeof import('./fixtures/earth-pick');
    return probeEarthPick();
  });
  await test.info().attach('earth-pick', { contentType: 'application/json', body: JSON.stringify(result) });
  expect(result.error).toBe(0);
  expect(result.restored).toBe(true);
  expect(result.missedSky).toBe(true);
  expect(result.releasedTextures).toBe(1);
  for (const sample of result.samples) {
    expect(sample.heightErrorKm, sample.name).toBeLessThan(0.002);
    expect(sample.reprojectionPx, sample.name).toBeLessThan(0.5);
  }
});
