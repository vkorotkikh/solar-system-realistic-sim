// Run after node physics.mjs. Exercise the generated file with the network disabled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

test('the standalone guide works offline from phone to desktop', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) errors.push(request.url());
  });
  await page.goto(new URL('./flight-physics.html', import.meta.url).href);
  const read = id => page.locator('#' + id).textContent();
  const number = async id => Number((await read(id)).replaceAll(',', ''));
  const trace = () => page.locator('#nozzle').getAttribute('points');
  const original = await trace();
  assert.ok(original);
  assert.equal(await number('dv'), 6778.36);
  for (const width of [1440, 940, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  const initial = await number('startMass');
  for (let i = 1; i <= 3; i++) {
    await page.click('[data-drop="' + i + '"]');
    assert.equal(await number('startMass'), initial - 300 * i);
    assert.equal(await page.getAttribute('#lander' + i, 'opacity'), '.12');
  }
  await page.click('[data-g="0"]');
  assert.equal(await number('dv'), 0);
  assert.equal(await number('used'), 0);
  await page.click('[data-g="8"]');
  await page.fill('#fuel', '0.1');
  assert.equal(await number('propellant'), 0);
  assert.match(await read('status'), /Tanks empty after/);
  assert.notEqual(await trace(), original);
  await page.fill('#fuel', '0');
  assert.equal(await number('dv'), 0);
  await page.click('#reset');
  assert.equal(await number('startMass'), initial);
  assert.equal(await trace(), original);
  assert.deepEqual(errors, []);
});
