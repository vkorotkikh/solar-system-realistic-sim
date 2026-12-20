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
  const url = new URL('./index.html', import.meta.url);
  const button = name => page.locator('[data-view="' + name + '"]');
  async function selected(name) {
    await page.locator('[data-view="' + name + '"][aria-pressed=true]').waitFor();
  }
  async function view(name, still, part) {
    await button(name).click();
    await selected(name);
    if (still) {
      const path = fileURLToPath(new URL('./views/' + still + '.jpg', import.meta.url));
      await page.mouse.move(0, 0);
      await page.screenshot({ path, quality: 92 });
    }
    if (part) {
      await page.locator('canvas').click();
      assert.equal(await page.locator('output').textContent(), part);
    }
  }

  await page.goto(url.href);
  await view('quarter', 'quarter', 'Armored keel');
  await view('rails', 'rails');
  await view('bow');
  await view('stern', 'stern');
  await view('profile');
  await view('pods', 'pods', 'Port pod');
  await view('compare');
  await page.locator('figure img').waitFor();
  assert.equal(await page.locator('figure img').evaluate(img => img.naturalWidth), 2000);
  await page.locator('#reset').click();
  await selected('quarter');

  await page.goto(url.href + '#ascraeus');
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  assert.equal(await button('rails').isVisible(), false);
  await view('quarter', 'ascraeus');
  await view('profile');
  await view('pods', null, 'Port pod');
  await view('bow', null, 'Missile bank');
  await view('ventral', null, 'Ventral 1');
  await view('battery', 'battery', 'Dorsal 2');
  assert.equal(new URL(page.url()).hash, '#ascraeus/battery');
  await page.reload();
  await selected('battery');

  for (const [width, height] of [[375, 700], [320, 480], [740, 370]]) {
    await page.setViewportSize({ width, height });
    for (const id of ['pavonis', 'ascraeus']) {
      await page.locator('[data-ship=' + id + ']').click();
      await page.locator('[data-ship=' + id + '][aria-pressed=true]').waitFor();
      await selected('quarter');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await view('stern');
      await view('quarter');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
