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

  await page.goto(url.href);
  await expect(page.locator('[data-view=overview]')).toHaveAttribute('aria-pressed', 'true');
  await view('profile');
  await view('overview');
  await capture('overview');
  const wireframe = page.locator('#wireframe');
  const shaded = await canvas.screenshot();
  await wireframe.click();
  await expect(wireframe).toHaveAttribute('aria-pressed','true');
  assert.ok(!(await canvas.screenshot()).equals(shaded));
  await capture('wireframe');
  await wireframe.click();
  assert.ok((await canvas.screenshot()).equals(shaded));
  await view('dorsal');
  await view('bow');
  await capture('bow');
  await view('stern');
  await capture('stern');
  await view('pods');
  await view('bay');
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

  await view('section');
  await expect(axis('longitudinal')).toHaveAttribute('aria-pressed', 'true');
  await capture('section');
  await slice.press('ArrowRight');
  await expect(slice).toHaveValue('0.5');
  await page.locator('#reset').click();
  await expect(slice).toHaveValue('0');
  await axis('transverse').click();
  await expect(axis('transverse')).toHaveAttribute('aria-pressed', 'true');
  for (const [zone, metres] of [['tanks', 72], ['crew', 153], ['bridge', 163], ['troops', 109]]) {
    const button = page.locator(`[data-zone="${zone}"]`);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(slice).toHaveValue(String(metres));
  }
  await capture('troops');
  await slice.press('ArrowLeft');
  await expect(slice).toHaveValue('108.5');
  await axis('longitudinal').click();
  await expect(slice).toHaveValue('0');

  for (const [width, height] of [[375, 700], [390, 800], [320, 480], [740, 370]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['overview', 'bay', 'section']) {
      await view(name);
      if (name === 'section') await axis('transverse').click();
      const size = await page.locator('html').evaluate(el => [el.scrollWidth, el.scrollHeight]);
      assert.deepEqual(size, [width, height], `${name} overflows at ${width}×${height}`);
      assert.ok((await canvas.boundingBox()).height > 120);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
