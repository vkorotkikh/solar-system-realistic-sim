import { expect, test } from '@playwright/test';
import type { measureSun } from './fixtures/solar-disc';

test('solar contrast survives zoom and four flares stay localized', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebGL2 rendered pixels');
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('**/solar-probe', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/solar-probe');
  const result: ReturnType<typeof measureSun> = await page.evaluate(async path => (await import(path)).measureSun(),
    '/tests/browser/fixtures/solar-disc.ts');
  console.info('Solar WebGL measurements', result);
  expect(errors).toEqual([]);
  expect(result.error).toBe(0);
  // Neckel & Labs (1994), Table I at 641, 542 and 457 nm. Allow texture and rasterization differences.
  [0.748, 0.704, 0.651].forEach((value, i) => expect.soft(Math.abs(result.ratio[i] - value)).toBeLessThan(0.04));
  expect.soft(result.spotDepth).toBeGreaterThan(70);
  expect.soft(result.faculae).toBeGreaterThan(10);
  expect.soft(result.mirrorRatio).toBeGreaterThan(0.7);
  expect.soft(result.mirrorRatio).toBeLessThan(1.4);
  // The regular lattice scored 0.114. Leave room for GPU rounding and natural mottling.
  expect.soft(result.rings).toBeLessThan(0.07);
  // Large time steps should renew the cells without a fade or a change in exposure.
  // The green channel is a broad display proxy for the ~19% quiet-Sun continuum contrast.
  // Wedemeyer-Böhm & Rouppe van der Voort (2009), https://arxiv.org/abs/0905.0705
  for (const contrast of [result.granules.contrast, result.granules.lateContrast]) {
    expect.soft(contrast).toBeGreaterThan(0.15);
    expect.soft(contrast).toBeLessThan(0.24);
  }
  expect.soft(result.granules.step).toBeGreaterThan(0.99);
  expect.soft(Math.abs(result.granules.persistence)).toBeLessThan(0.4);
  expect.soft(Math.abs(result.granules.brightness - 1)).toBeLessThan(0.05);
  expect.soft(result.granules.unresolved).toBe(0);
  expect.soft(result.near).toBeGreaterThan(4);
  expect.soft(result.full).toBeGreaterThan(0.5);
  expect.soft(result.full).toBeLessThan(result.near * 0.6);
  expect.soft(result.drift).toBeLessThan(result.near * 0.15);
  expect.soft(result.evolution).toBeGreaterThan(1);
  expect.soft(result.seamDetail).toBeGreaterThan(4);
  expect.soft(result.seamJump).toBeLessThan(1.6 * result.seamDetail);
  expect.soft(result.poleDetail / result.near).toBeGreaterThan(0.65);
  expect.soft(result.poleDetail / result.near).toBeLessThan(1.5);
  expect.soft(result.right).toBeGreaterThan(500);
  expect.soft(result.left).toBe(0);
  expect.soft(result.scaleError).toBeLessThan(0.5);
  for (const view of [result, result.tilted]) {
    expect.soft(view.interior).toBeGreaterThan(70);
    expect.soft(view.darkened).toBe(0);
    expect.soft(view.launch).toBeLessThan(0.01);
    expect.soft(view.peak).toBeGreaterThan(4 * view.launch);
    expect.soft(view.peak).toBeLessThan(0.04);
    expect.soft(view.frontPixels).toBeGreaterThan(50);
    expect.soft(view.arcadePixels).toBeGreaterThan(50);
  }
  // In the tilted view every quadrant must contain all three layers.
  expect.soft(result.tilted.minFront).toBeGreaterThan(50);
  expect.soft(result.tilted.minArcade).toBeGreaterThan(10);
  expect.soft(result.tilted.minFlash).toBeGreaterThan(5);
});
