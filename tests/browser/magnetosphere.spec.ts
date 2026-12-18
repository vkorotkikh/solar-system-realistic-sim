import { expect, test, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 90_000 });

// Read the canvas in the same animation frame as the real app's render. Count
// cyan field pixels outside the central globe, independently of the DOM toggles.
async function fieldPixels(page: Page) {
  return page.locator('#space-canvas').evaluate((canvas: HTMLCanvasElement) =>
    new Promise<number>(resolve => requestAnimationFrame(() => {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0);
      const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const x = (i / 4) % copy.width;
        if (Math.abs(x - copy.width / 2) < copy.width / 10) continue;
        if (data[i + 1] > 70 && data[i + 2] > 65 && data[i] < 0.55 * data[i + 1]) count++;
      }
      resolve(count);
    })));
}

test('Earth view compares real field geometry and straight tracks and restores the solar controls', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebGL2 rendered pixels');
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => {
    if (/Shader Error|THREE.WebGLProgram|\[frame:|\[visualization\]/.test(message.text())) problems.push(message.text());
  });
  await page.route('**/*', route => new URL(route.request().url()).port === (process.env.UI_TEST_PORT || '4175')
    ? route.continue()
    : route.fulfill({ status: 503, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }));
  try {
    await page.setViewportSize({ width: 1200, height: 680 });
    await page.goto('/?view=magnetosphere&renderScale=0.5');
    await expect(page.locator('#status-zoom')).toContainText('km', { timeout: 60_000 });
    await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
    await expect(page.locator('#time-scale')).toHaveAttribute('aria-valuetext', '+1 h/s');
    await expect(page.locator('#mag-source')).toContainText('unavailable');
    await expect(page.locator('#mag-nose')).toHaveText('10.90 Rₑ');
    await expect(page.locator('#toggle-realistic-scale')).toBeChecked();
    await expect(page.locator('#toggle-orbits')).not.toBeChecked();
    const smallTargets = await page.locator('#mag-panel :is(button,input), #mag-hud button').evaluateAll(elements =>
      elements.filter(el => {
        const { width, height } = el.getBoundingClientRect();
        return width < 44 || height < 44;
      }).map(el => el.id || el.outerHTML));
    expect(smallTargets).toEqual([]);
    await page.getByRole('radio', { name: 'Quiet' }).check();
    await expect(page.locator('#mag-nose')).toHaveText('11.43 Rₑ');
    await expect(page.locator('#mag-hits')).toHaveText('0 / 11');
    expect(await fieldPixels(page)).toBeGreaterThan(100);
    const field = page.getByRole('button', { name: 'Earth magnetic field' });
    await field.click();
    await expect(page.locator('#mag-lines')).toBeDisabled();
    await expect(page.locator('#mag-nose')).toHaveText('No field');
    await expect(page.locator('#mag-hits')).toHaveText('5 / 11');
    expect(await fieldPixels(page)).toBeLessThan(20);
    await field.click();
    await page.getByRole('radio', { name: 'Storm' }).check();
    await expect(page.locator('#mag-nose')).toHaveText('5.97 Rₑ');
    await page.getByRole('radio', { name: '1 GeV' }).check();
    await page.locator('#mag-lines').uncheck();
    await page.getByRole('button', { name: 'Belt view' }).click();
    await expect(page.locator('#mag-belts')).toBeChecked();
    await page.locator('#mag-exit').click();
    await expect(page.locator('#mag-hud')).toBeHidden();
    await expect(page.locator('#mag-panel')).toHaveCount(0);
    await expect(page.locator('#status-focus')).toHaveText('Focused · Sun');
    await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked();
    await expect(page.locator('#toggle-orbits')).toBeChecked();
    await expect(page.locator('#toggle-labels')).toBeChecked();
    await expect(page.locator('#time-scale')).toHaveAttribute('aria-valuetext', '+4.0 d/s');
    await expect(page).toHaveURL(/\/\?renderScale=0\.5$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#panel-toggle').click();
    await page.getByRole('button', { name: 'Earth magnetosphere' }).click();
    await expect(page.locator('#control-panel')).toHaveAttribute('aria-hidden', 'true');
    await expect(field).toBeInViewport();
    await field.click();
    await expect(page.locator('#mag-hits')).toHaveText('5 / 11');
    await page.locator('#panel-toggle').click();
    await expect(page.locator('#mag-lines')).not.toBeChecked();
    await expect(page.getByRole('radio', { name: 'Storm' })).toBeChecked();
    expect(await page.locator('#control-panel').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  } finally {
    await retireWebGlPage(page);
  }
});
