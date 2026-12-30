import { expect, test } from '@playwright/test';
import type { measureWindProjection } from './fixtures/wind-projection';

// Regression: ISSUE-001 — nearly end-on wind looked stationary in close Sun views.
// Found by /qa on 2026-12-30. Report in .gstack/qa-reports/run-20261230T074300Z.
test('wind fades along the sightline while transverse flow stays legible', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebGL2 rendered pixels');
  await page.route('**/wind-probe', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/wind-probe');
  const result: ReturnType<typeof measureWindProjection> = await page.evaluate(
    async path => (await import(path)).measureWindProjection(), '/tests/browser/fixtures/wind-projection.ts');
  console.info('Wind WebGL peaks', result);
  expect(result.error).toBe(0);
  expect(result.across).toBeGreaterThan(20);
  expect(result.near).toBeGreaterThan(20);
  expect(result.illustrative).toBeGreaterThan(0);
  expect(result.away).toBe(0);
  expect(result.toward).toBe(0);
  expect(result.oblique).toBeGreaterThan(0);
  expect(result.oblique).toBeLessThan(result.across);
});
