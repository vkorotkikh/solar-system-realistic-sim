// Exercise the self-contained viewer and render the shipyard stills.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  await page.goto(new URL('./index.html', import.meta.url).href);
  const button = name => page.locator('[data-view="' + name + '"]');
  async function selected(name) {
    await page.locator('[data-view="' + name + '"][aria-pressed=true]').waitFor();
  }
  for (const name of ['quarter', 'rails', 'bow', 'stern', 'profile']) {
    await button(name).click();
    await selected(name);
    if (['quarter', 'rails', 'stern'].includes(name)) {
      const path = fileURLToPath(new URL('./views/' + name + '.jpg', import.meta.url));
      await page.screenshot({ path, quality: 92 });
    }
  }
  await page.locator('canvas').click();
  assert.equal(await page.locator('output').textContent(), 'Armored keel');
  await button('compare').click();
  await selected('compare');
  await page.locator('figure img').waitFor();
  assert.equal(await page.locator('figure img').evaluate(img => img.naturalWidth), 2000);
  await page.locator('#reset').click();
  await selected('quarter');
  for (const [width, height] of [[375, 700], [320, 480], [740, 370]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await button('stern').click();
    await selected('stern');
    await button('quarter').click();
    await selected('quarter');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
