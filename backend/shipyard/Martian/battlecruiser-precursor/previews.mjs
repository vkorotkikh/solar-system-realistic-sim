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
  const axis = name => page.locator('[data-axis="' + name + '"]');
  const slice = page.locator('#slice');
  async function capture(still) {
    const path = fileURLToPath(new URL('./views/' + still + '.jpg', import.meta.url));
    await page.mouse.move(0, 0);
    await page.screenshot({ path, quality: 92 });
  }
  async function view(name, still, part) {
    await button(name).click();
    await selected(name);
    if (still) await capture(still);
    if (part) {
      await page.locator('canvas').click();
      assert.equal(await page.locator('output').textContent(), part);
    }
  }

  async function checkPorts(hash, tab, still) {
    await page.getByRole('button', { name: 'Gun close-up' }).click();
    await page.waitForURL('**#' + hash);
    await selected(tab);
    const ports = page.locator('#shutters');
    assert.equal(await ports.textContent(), 'Open gun ports');
    // Keep the changing button label outside the sample of the gun itself.
    const {x, y, width, height} = await page.locator('canvas').boundingBox();
    const sample = () => page.screenshot({clip: {x, y: y+80, width, height: height-80}});
    await page.mouse.move(0, 0);
    const closed = await sample();
    await ports.click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    assert.equal(await ports.textContent(), 'Close gun ports');
    assert.ok(!closed.equals(await sample()), 'The shutters should visibly move');
    if (still) await capture(still);
    await page.locator('#reset').click();
    assert.equal(await ports.textContent(), 'Open gun ports');
  }

  await page.goto(url.href);
  await view('quarter', 'quarter', 'Armored keel');
  await view('rails', 'rails');
  await checkPorts('ports', 'rails', 'ports');
  await view('bow');
  await page.getByRole('button', {name: 'Dorsal turret'}).click();
  await page.waitForURL('**#turret');
  await selected('bow');
  await capture('turret');
  await view('bow');
  await page.locator('#underbow-angle').click();
  await page.waitForURL('**#underbow');
  await capture('underbow');
  await view('stern', 'stern');
  await page.getByRole('button', {name: 'Aft hull'}).click();
  await page.waitForURL('**#plant');
  await capture('aft-hull');
  await view('profile');
  await page.goto(url.href + '#pods');
  await selected('wings');
  await view('wings', null, 'Port wing');
  await view('section', 'section', 'Pressure decks and twin lifts');
  assert.equal(new URL(page.url()).hash, '#section');
  assert.equal(await axis('longitudinal').getAttribute('aria-pressed'), 'true');
  await slice.press('ArrowRight');
  assert.equal(await slice.inputValue(), '0.5');
  await page.locator('#reset').click();
  assert.equal(await slice.inputValue(), '0');
  await axis('transverse').click();
  await capture('transverse');
  // A cabin visible through the cut must win over the clipped bow and hull.
  const canvas = page.locator('canvas');
  const { width, height } = await canvas.boundingBox();
  await canvas.click({ position: { x: width / 2 - height * .135, y: height * .395 } });
  assert.match(await page.locator('output').textContent(), /Crew quarters/);
  assert.equal(await slice.inputValue(), '261.5');
  await slice.press('ArrowLeft');
  assert.equal(await slice.inputValue(), '261');
  for (const [zone, station] of [['plant','66'], ['tanks','82'], ['ops','293'], ['cargo','217'], ['crew','261.5']]) {
    await page.locator('[data-zone=' + zone + ']').click();
    assert.equal(await slice.inputValue(), station);
    if (zone === 'cargo') await capture('cargo');
  }
  await page.locator('[data-ship=ascraeus]').click();
  await page.waitForURL('**#acheron/section');
  // The hash changes before the viewer has finished constructing the new ship.
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  assert.equal(await page.title(), 'Acheron · Martian Shipyard');
  assert.equal(await axis('transverse').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-zone=cargo]').isVisible(), false);
  await page.reload();
  await selected('section');
  assert.equal(await axis('longitudinal').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#section');
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  await view('compare');
  assert.equal(await slice.isVisible(), false);
  await page.locator('figure img').waitFor();
  assert.equal(await page.locator('figure img').evaluate(img => img.naturalWidth), 2000);
  await page.locator('#reset').click();
  await selected('quarter');

  // Historical bookmarks open the renamed ship. New links use #acheron.
  await page.goto(url.href + '#ascraeus');
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  assert.equal(await page.title(), 'Acheron · Martian Shipyard');
  assert.equal(await button('rails').isVisible(), false);
  await view('quarter', 'ascraeus');
  await view('profile');
  await view('wings', 'wings', 'Port wing');
  const angle = page.locator('#detail-angle');
  await angle.click();
  await page.waitForURL('**#acheron/span');
  await page.getByRole('button', {name: 'Port close-up'}).waitFor();
  await capture('ascraeus-plan');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#span');
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  await capture('wing-plan');
  await page.getByRole('button', {name: 'Cargo dock'}).click();
  await page.waitForURL('**#dock');
  await selected('wings');
  await capture('dock');
  await page.getByRole('button', {name: 'Stow the collar'}).click();
  await page.waitForURL('**#stowed');
  await page.getByRole('button', {name: 'Run the collar out'}).click();
  await page.waitForURL('**#dock');
  await page.getByRole('button', {name: 'Port close-up'}).click();
  await page.waitForURL('**#wings');
  await page.getByRole('button', {name: 'Launch bay'}).click();
  await page.waitForURL('**#launchers');
  await capture('launchers');
  await page.locator('[data-ship=ascraeus]').click();
  await page.waitForURL('**#acheron/edge');
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  await selected('wings');
  await capture('acheron-edge');
  await page.getByRole('button', {name: 'Port close-up'}).click();
  await page.waitForURL('**#acheron/wings');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#wings');
  await angle.click();
  await page.waitForURL('**#span');
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  await angle.click();
  await page.waitForURL('**#wings');
  await page.goto(url.href + '#ascraeus/pods');
  await selected('wings');
  await view('bow', null, 'Missile bank');
  await page.getByRole('button', {name: 'Bow detail'}).click();
  await page.waitForURL('**#acheron/sensors');
  await selected('bow');
  await capture('bow-detail');
  await page.getByRole('button', {name: 'Head-on view'}).click();
  await page.waitForURL('**#acheron/bow');
  await view('stern', 'acheron-stern');
  await page.getByRole('button', {name: 'Aft hull'}).click();
  await page.waitForURL('**#acheron/plant');
  await page.getByRole('button', {name: 'Thrusters'}).click();
  await page.waitForURL('**#acheron/thrusters');
  await selected('stern');
  await capture('acheron-thrusters');
  await view('ventral', null, 'Ventral 1');
  await view('battery', 'battery', 'Superstructure');
  assert.equal(new URL(page.url()).hash, '#acheron/battery');
  await page.reload();
  await selected('battery');
  // Acheron's guns fire through open slots, so there is nothing to open.
  await page.getByRole('button', {name: 'Gun close-up'}).click();
  await page.waitForURL('**#acheron/ports');
  await selected('battery');
  assert.equal(await page.locator('#shutters').isVisible(), false);
  await capture('ascraeus-ports');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#ports');
  await selected('rails');
  assert.equal(await page.locator('#shutters').textContent(), 'Open gun ports');
  await view('quarter');

  for (const [width, height] of [[375, 700], [320, 480], [740, 370]]) {
    await page.setViewportSize({ width, height });
    for (const id of ['pavonis', 'ascraeus']) {
      await page.locator('[data-ship=' + id + ']').click();
      await page.locator('[data-ship=' + id + '][aria-pressed=true]').waitFor();
      await selected('quarter');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await view('section');
      await axis('transverse').click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await page.locator('canvas').evaluate(canvas => canvas.clientHeight) > 120);
      await view('bow');
      await page.locator('#underbow-angle').click();
      await page.waitForURL('**#' + (id === 'pavonis' ? '' : 'acheron/') + 'underbow');
      await view('stern');
      await view('quarter');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
