import { expect, test, type Page } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
if (process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1') {
  test.use({ deviceScaleFactor: .5, viewport: { width: 1100, height: 720 } });
}
test.describe.configure({ timeout: 150_000 });
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'Uses the flight WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

async function enterWatch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (/\[frame:|THREE\.WebGLProgram/.test(entry.text())) errors.push(entry.text());
  });
  const aboard = (id: string) => page.locator('#aboard-' + id);
  await page.goto('/?renderScale=0.5&maxPixelRatio=1&flight=scirocco&aboard=walk&deck=9&station=watch');
  await expect(page.locator('#flight-callsign')).toHaveText('SCIROCCO', { timeout: 80_000 });
  await expect(aboard('canvas')).toBeVisible({ timeout: 25_000 });
  await expect(aboard('stations').getByRole('button', { name: 'Watch' })).toHaveAttribute('aria-pressed', 'true');
  await expect(aboard('suit')).toBeHidden();
  await expect(aboard('g')).toHaveText('0.0000 g');
  await expect(aboard('contact')).toContainText('On deck · 0.00 m/s · Eye 4.30 m');
  await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'true');
  return { aboard, errors };
}

test('walk the Watch stairs both ways while coasting and recover after releasing the boots', async ({ page }) => {
  const { aboard, errors } = await enterWatch(page);
  const contact = aboard('contact');
  const canvas = aboard('canvas');
  await expect(aboard('boots')).toHaveAttribute('aria-keyshortcuts', 'B');
  await expect(aboard('boots')).toBeVisible();
  await canvas.focus();

  await test.step('Crouch and lean from the gallery without leaving the deck', async () => {
    await canvas.press('x');
    await expect(contact).toContainText('On deck · 0.00 m/s · Eye 3.78 m');
    for (const key of ['q','e']) {
      await page.keyboard.down(key);
      await expect(contact).toContainText(/On deck.*Eye 3\.(?:69|7[0-6]) m/);
      await page.keyboard.up(key);
      await expect(contact).toContainText('Eye 3.78 m');
    }
    await canvas.press('x');
    await expect(contact).toContainText('Eye 4.30 m');
  });

  // Check a grounded intermediate tread in each direction, so simply stepping
  // off the raised platform or resetting to a different station cannot pass.
  for (const [key, height] of [['w', '1.65'], ['s', '4.30']]) {
    await page.keyboard.down(key);
    await expect.poll(() => contact.textContent(), { intervals: [50], timeout: 20_000 })
      .toMatch(/On deck.*Eye [23]\./);
    await expect(contact).toContainText('Eye ' + height + ' m', { timeout: 20_000 });
    await page.keyboard.up(key);
    await expect(contact).toContainText('On deck · 0.00 m/s · Eye ' + height + ' m');
  }
  await expect(aboard('g')).toHaveText('0.0000 g');

  // Command has enough headroom to observe the return even when software
  // WebGL advances a full second of flight between rendered frames.
  await aboard('stations').getByRole('button', { name: 'Command' }).click();
  await expect(contact).toContainText('On deck · 0.00 m/s · Eye 1.65 m');
  await canvas.press('b');
  await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'false');
  await expect(contact).toContainText('Floating');
  await page.keyboard.down('Space');
  await expect(contact).toContainText(/Floating.*Eye [56]\./, { timeout: 20_000 });
  await page.keyboard.up('Space');
  await aboard('pause').click();
  await expect(aboard('running')).toHaveText('Paused');
  await expect(aboard('subtitle')).toContainText(/Paused.*Floating.*m clear/);
  const suspended = await contact.innerText();
  await canvas.press('b');
  await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'true');
  await expect(contact).toHaveText(suspended);
  await aboard('pause').click();
  await expect.poll(() => contact.textContent(), { intervals: [50], timeout: 20_000 })
    .toMatch(/Floating.*Eye [234]\./);
  await expect(contact).toContainText('On deck · 0.00 m/s · Eye 1.65 m', { timeout: 20_000 });
  await expect(aboard('g')).toHaveText('0.0000 g');

  // Under thrust the deck supports the crew even with the magnets off.
  await canvas.press('b');
  await expect(contact).toContainText('Floating');
  await aboard('thrust').click();
  await expect(aboard('g')).toHaveText('0.3800 g');
  await expect(contact).toContainText('On deck');
  await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.down('Space');
  await expect(contact).toContainText(/Floating.*Eye 2\./, { timeout: 20_000 });
  await page.keyboard.up('Space');
  await expect(contact).toContainText('On deck · 0.00 m/s · Eye 1.65 m', { timeout: 20_000 });
  await aboard('thrust').click();
  await expect(contact).toContainText('Floating');

  await test.step('Take the Navigator seat and return to the raised Watch on foot', async () => {
    await canvas.press('b');
    await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'true');
    await aboard('stations').getByRole('button', { name: 'Navigator' }).click();
    await expect(contact).toContainText('On deck · 0.00 m/s · Eye 4.30 m');
    const seat = aboard('seat');
    const strap = aboard('strap');
    await expect(seat.locator('option:checked')).toHaveText('Navigator');
    expect(await seat.locator('option').allTextContents()).toEqual(expect.arrayContaining(['Pilot', 'Flight director']));
    await expect(strap).toHaveText('Take seat');
    await expect(strap).toHaveAttribute('aria-keyshortcuts', 'F');
    await canvas.press('f');
    await expect(strap).toHaveText('Release');
    await expect(aboard('boots')).toBeHidden();
    await expect(contact).toContainText('Strapped in · 0.00 m/s · Eye 4.14 m');
    await canvas.press('x');
    await expect(contact).toContainText('Eye 4.14 m');
    await canvas.press('f');
    await expect(contact).toContainText('On deck · 0.00 m/s · Eye 4.30 m');
    await expect(aboard('boots')).toBeVisible();
    await expect(aboard('boots')).toHaveAttribute('aria-pressed', 'true');
  });
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('release and reconnect crew boots by touch without Goliath', async ({ page }) => {
    const { aboard, errors } = await enterWatch(page);
    const boots = aboard('boots');
    await expect(boots).toBeInViewport({ ratio: .99 });
    await expect(aboard('hint')).toBeInViewport({ ratio: .99 });
    await expect(aboard('keys')).toBeInViewport({ ratio: .99 });
    await expect(aboard('keys').getByRole('button', { name:'Lean right' })).toBeInViewport({ ratio:.99 });
    await aboard('crouch').tap();
    await expect(aboard('contact')).toContainText('Eye 3.78 m');
    await aboard('crouch').tap();
    await expect(aboard('contact')).toContainText('Eye 4.30 m');
    await boots.tap();
    await expect(boots).toHaveAttribute('aria-pressed', 'false');
    await expect(aboard('contact')).toContainText('Floating');

    // A tap alone cannot exercise the hold-and-release movement controls.
    const finger = await page.context().newCDPSession(page);
    for (const [key, eye] of [['Space', /Eye [56]\./], ['KeyC', /0\.00 m\/s.*Eye 4\.30/]] as const) {
      const button = aboard('keys').locator('[data-code="' + key + '"]');
      const point = await button.evaluate(el => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
      });
      await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await expect(aboard('contact')).toContainText(eye, { timeout: 20_000 });
      await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await finger.detach();
    await expect(aboard('contact')).toContainText('Floating');
    await boots.tap();
    await expect(boots).toHaveAttribute('aria-pressed', 'true');
    await expect(aboard('contact')).toContainText('On deck · 0.00 m/s · Eye 4.30 m');
    await expect(aboard('g')).toHaveText('0.0000 g');
    expect(errors).toEqual([]);
  });
});
