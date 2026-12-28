// Run after build.mjs. Add --write to refresh the shipyard stills.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });

  const url = new URL('./index.html', import.meta.url);
  const canvas = page.locator('canvas');
  const deploy = page.locator('#deploy');
  const slice = page.locator('#slice');
  const axis = name => page.locator(`[data-axis="${name}"]`);
  async function view(name) {
    if (!(await page.locator(`[data-view="${name}"]`).isVisible())) await page.locator('#exterior').click();
    await page.locator(`[data-view="${name}"]`).click();
    await page.waitForURL(url.href + '#' + name);
    await expect(page.locator('[data-view][aria-pressed=true]')).toHaveAttribute('data-view', name);
    assert.equal(await deploy.isVisible(), name === 'bay');
    assert.equal(await slice.isVisible(), name === 'section');
  }
  async function capture(name) {
    if (!process.argv.includes('--write')) return;
    await page.mouse.move(0, 0);
    const path = fileURLToPath(new URL(`./views/${name}.jpg`, import.meta.url));
    await page.screenshot({ path, quality: 95 });
  }
  async function render(name) {
    if (!process.argv.includes('--write')) return;
    await page.mouse.move(0, 0);
    const path = fileURLToPath(new URL(`./views/${name}.jpg`, import.meta.url));
    await page.locator('main').screenshot({
      path, quality: 96, style: '.meta, #scale, output {visibility:hidden!important}',
    });
  }

  await page.goto(url.href);
  await expect(page.locator('[data-view=overview]')).toHaveAttribute('aria-pressed', 'true');
  await view('profile');
  await view('overview');
  await capture('overview');
  await render('carrier');
  const wireframe = page.locator('#wireframe');
  const shaded = await canvas.screenshot();
  await wireframe.click();
  await expect(wireframe).toHaveAttribute('aria-pressed','true');
  assert.ok(!(await canvas.screenshot()).equals(shaded));
  await capture('wireframe');
  await wireframe.click();
  assert.ok((await canvas.screenshot()).equals(shaded));
  for (const name of ['profile','dorsal','ventral','port','shoulders','pods','bow','forecastle',
    'underbow','sensors','cells','stern','reactor','night']) {
    await view(name);
    // Give end-on stills room for the full width and height of the ship.
    const endOn = name === 'bow' || name === 'stern';
    if (endOn) await page.setViewportSize({ width: 1600, height: 1740 });
    await render(name);
    if (endOn) await page.setViewportSize({ width: 1440, height: 900 });
  }
  await view('bay');
  await render('docked');
  await expect(deploy).toHaveText('Separate dropships');
  // Sample the model, excluding the changing label, scale and footer.
  const { x, y, width, height } = await canvas.boundingBox();
  const sample = () => page.screenshot({ clip: { x, y: y + 90, width, height: height - 160 } });
  const docked = await sample();
  await deploy.click();
  await expect(deploy).toHaveText('Return to bay');
  let previous = docked;
  await expect.poll(async () => {
    const frame = await sample();
    const settled = !frame.equals(docked) && frame.equals(previous);
    previous = frame;
    return settled;
  }, { timeout: 15000, message: 'Dropships should move clear and stop' }).toBe(true);
  await capture('bay');
  await deploy.click();
  await expect(deploy).toHaveText('Separate dropships');
  await expect.poll(async () => docked.equals(await sample()), { timeout: 15000 }).toBe(true);

  await view('boat');
  await expect(page.locator('#annotations span')).toHaveCount(7);
  await capture('boat');
  await view('landing');
  await expect(page.locator('#scale')).toBeHidden();
  await render('landing');
  await page.locator('#bay-return').click();
  await expect(deploy).toBeVisible();
  await view('section');
  await expect(page.locator('#annotations a')).toHaveCount(9);
  await expect(page.locator('#annotations a[href="#boat"]')).toBeVisible();
  await expect(axis('longitudinal')).toHaveAttribute('aria-pressed', 'true');
  await capture('section');
  await slice.press('ArrowRight');
  await expect(slice).toHaveValue('0.5');
  await expect(page.locator('#annotations a')).toHaveCount(0);
  await page.locator('#reset').click();
  await expect(slice).toHaveValue('0');
  await axis('transverse').click();
  await expect(axis('transverse')).toHaveAttribute('aria-pressed', 'true');
  for (const [zone, metres] of [['tanks', 93], ['crew', 185.5], ['bridge', 192.5], ['flight', 199.5], ['recon', 145.5], ['troops', 153.5]]) {
    const button = page.locator(`[data-zone="${zone}"]`);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(slice).toHaveValue(String(metres));
    if (zone === 'tanks') await capture('tankage');
  }
  await capture('troops');
  await slice.press('ArrowLeft');
  await expect(slice).toHaveValue('153');
  await axis('longitudinal').click();
  await expect(slice).toHaveValue('0');

  await view('stack');
  await expect(page.locator('#schedule option')).toHaveCount(20);
  await capture('stack');
  await view('plan');
  await capture('plan');
  await page.selectOption('#schedule','D01');
  await expect(page.locator('#level')).toContainText('193 m from stern');
  await capture('flight-plan');
  await page.selectOption('#schedule','D13');
  await expect(page.locator('#level')).toContainText('142 m from stern');
  await capture('recon-plan');
  await page.selectOption('#schedule','D20');
  await expect(page.locator('#floor')).toHaveValue('20');
  await capture('engineering-plan');
  await page.selectOption('#schedule','D02');
  await expect(page.locator('#floor')).toHaveValue('2');
  await capture('bridge');
  await view('stack');
  await expect(page.locator('#schedule')).toHaveValue('D02');
  await view('propulsion');
  await page.locator('[data-g="8"]').click();
  await expect(page.locator('#burn-g')).toHaveValue('8');
  await capture('propulsion');
  await page.locator('[data-g="0"]').click();
  await expect(page.locator('#burn-g')).toHaveValue('0');
  await view('pdc');
  await expect(page.locator('#pdc-marks button')).toHaveCount(12);
  await capture('pdc');
  for (let i=1;i<=12;i++) await page.selectOption('#pdc-station',String(i));
  await page.click('#pdc-all');
  await view('night');
  await page.click('#exterior');
  await expect(page.locator('[data-view=overview]')).toHaveAttribute('aria-pressed', 'true');
  await page.goto(url.href + '#plan/D02');
  await expect(page.locator('#floor')).toHaveValue('2');
  await page.goto(url.href + '#section/troops');
  await expect(slice).toHaveValue('153.5');
  await page.goto(url.href + '#propulsion/8');
  await expect(page.locator('#burn-g')).toHaveValue('8');
  await page.goto(url.href + '#bay/separated');
  await expect(deploy).toHaveText('Return to bay');
  await page.goto(url.href + '#overview/wireframe');
  await expect(wireframe).toHaveAttribute('aria-pressed', 'true');
  await wireframe.click();
  await page.click('#exterior');

  for (const [width, height] of [[375, 700], [390, 800], [320, 480], [740, 370]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['overview', 'bay', 'boat', 'landing', 'section', 'plan', 'propulsion', 'pdc']) {
      await view(name);
      if (name === 'section') await axis('transverse').click();
      const size = await page.locator('html').evaluate(el => [el.scrollWidth, el.scrollHeight]);
      assert.deepEqual(size, [width, height], `${name} overflows at ${width}×${height}`);
      assert.ok((await canvas.boundingBox()).height > 120);
    }
  }
  await page.goto(new URL('./gallery.html', import.meta.url).href);
  const tiles = page.locator('.tile');
  await expect(tiles).toHaveCount(71);
  await tiles.locator('img').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = 'eager';
    return image.decode();
  })));
  for (const [width, height] of [[320,480],[1440,900]]) {
    await page.setViewportSize({width,height});
    await tiles.first().click();
    await expect(page.locator('#inspect')).toHaveAttribute('href','index.html#overview');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#caption')).toContainText('71 / 71');
    await page.click('#next');
    await expect(page.locator('#download')).toHaveAttribute('href','views/carrier.jpg');
    assert.equal(await page.locator('html').evaluate(el => el.scrollWidth),width);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog')).toBeHidden();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
