import { test, expect, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

test.describe.configure({ timeout: 240_000 });
/** Longest wait for a frame of the close-up, which a software renderer draws slowly: the Earth fills the view from 400 km up. */
const CLOSE_UP_FRAME_MS = 60_000;
test.beforeEach(({ browserName }) => { test.skip(browserName !== 'chromium', 'Needs the rendered app; real WebGL runs in Chromium'); });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

async function openApp(page: Page) {
  const origin = `http://127.0.0.1:${process.env.UI_TEST_PORT || '4175'}`;
  // Same-origin assets only: CelesTrak is unreachable, so the three built-in sample orbits are drawn.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/textures/surfaces/')) return route.abort();
    return route.continue();
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // A frame stage that throws is caught and logged once; a shader that fails to build is logged by three.js.
  page.on('console', entry => {
    if (entry.text().includes('[frame:') || entry.text().includes('THREE.WebGLProgram')) errors.push(entry.text());
  });
  // A small, half-resolution canvas, as the Earth zoom tests use: the close-up is drawn in software.
  await page.goto('/?uiWidth=600&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 120_000 });
  return errors;
}

/** Waits for the panel's message during a close-up. A frame stage that failed meanwhile is reported in its place. */
async function expectMessage(page: Page, errors: string[], text: string | RegExp) {
  await expect(async () => {
    expect(errors).toEqual([]);
    await expect(page.locator('#satellite-message')).toContainText(text, { timeout: 1_000 });
  }).toPass({ timeout: CLOSE_UP_FRAME_MS });
}

test('the satellite panel reads out the forces, follows a 3D model and hands the camera back', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#satellite-panel > summary').click();
  await expect(page.locator('#satellite-select')).toBeDisabled();
  await expect(page.locator('#satellite-follow')).toBeDisabled();
  await expect(page.locator('#satellite-readout')).toBeHidden();

  await page.locator('summary[aria-controls="display-controls"]').click();
  await page.locator('label:has(#toggle-earth-satellites)').click();
  await expect(page.locator('#status-satellites')).toHaveText(/^Earth satellites · sample orbits, not current data \(/);
  // The first frame with the satellites in it builds their markers and lines, which a software renderer does
  // slowly. A frame stage that failed meanwhile is reported in place of a bare timeout.
  await expect(async () => {
    expect(errors).toEqual([]);
    await expect(page.locator('#satellite-select')).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: CLOSE_UP_FRAME_MS });
  await expect(page.locator('#satellite-select option')).toHaveCount(3);
  await expect(page.locator('#satellite-select option:checked')).toHaveText('ISS (fallback)');
  await expect(page.locator('#satellite-message')).toContainText('3 satellites · 0 drawn as 3D models.');
  // Government satellites are the default picture; the three samples are all government ones, so none is hidden.
  await expect(page.locator('#satellite-show-all')).toBeEnabled();
  await expect(page.locator('#satellite-show-all')).not.toBeChecked();
  await expect(page.locator('#satellite-message')).not.toContainText('hidden');
  await expect(page.locator('#satellite-owner')).toHaveText(
    'Owner: NASA, Roscosmos, ESA, JAXA and CSA · intergovernmental · International Space Station'
  );

  // A low orbit: gravity near 8.6 m/s², drag some ten-millionths of that, and a decaying orbit.
  await expect(page.locator('#satellite-model-name')).toHaveText('International Space Station');
  await expect(page.locator('#satellite-altitude')).toHaveText(/^4\d\d\.\d km$/);
  await expect(page.locator('#satellite-force-central')).toHaveText(/^8\.\d\d$/);
  await expect(page.locator('#satellite-force-drag')).toHaveText(/^\d\.\d × 10⁻[⁶⁷]$/);
  await expect(page.locator('#satellite-decay')).toHaveText(/^−\d+(\.\d+)? m\/day$/);

  // Its control hardware is listed. Drawn as a dot it keeps to its steering law and takes no commands.
  await expect(page.locator('#satellite-control-hardware')).toHaveText('4 control moment gyros · 36 thrusters');
  await expect(page.locator('#satellite-control-mode')).toHaveText('On its steering law: follow it to fly its control system');
  await expect(page.locator('#satellite-propellant')).toHaveText('860.0 kg');
  await expect(page.locator('#satellite-knock')).toBeDisabled();
  await expect(page.locator('#satellite-deployment')).toBeEnabled();

  // Its size is measured from the model. As a dot it has no level of detail, and the station has no hull to open.
  await expect(page.locator('#satellite-size')).toHaveText('59 × 109 × 73 m along its own x, y and z');
  await expect(page.locator('#satellite-detail')).toHaveText('A dot: too small on screen for its model');
  await expect(page.locator('#satellite-open-hull')).toBeDisabled();
  await expect(page.locator('#satellite-open-hull-note')).toHaveText('This model is not built down to what is inside its hull.');

  // The geostationary belt: no air at all.
  await page.locator('#satellite-select').selectOption({ label: 'GOES-16 (fallback)' });
  await expect(page.locator('#satellite-owner')).toHaveText('Owner: NOAA, with NASA (United States) · civil government · GOES-R series');
  await expect(page.locator('#satellite-force-drag')).toHaveText('0');
  await expect(page.locator('#satellite-density')).toHaveText('none modelled');
  // GOES-R is built down to what is inside it: its hull can be opened, and its size is the model's own.
  await expect(page.locator('#satellite-size')).toHaveText('13 × 11 × 6.1 m along its own x, y and z');
  await expect(page.locator('#satellite-control-hardware')).toHaveText('6 reaction wheels · 31 thrusters');
  await expect(page.locator('#satellite-open-hull')).toBeEnabled();
  await expect(page.locator('#satellite-open-hull-note'))
    .toHaveText('Leaves off the outer panels and blankets to show the tanks, wheels and equipment inside.');
  await expect(page.locator('#satellite-force-central')).toHaveText(/^0\.22\d$/);
  // It has no hull to hit yet.
  await expect(page.locator('#impact-section')).toBeHidden();
  await page.locator('#satellite-select').selectOption({ label: 'ISS (fallback)' });

  // Particles can be fired at its modules, drawn as a model or not. Destiny's stuffed shield stops what holes Zvezda.
  await expect(page.locator('#impact-section')).toBeVisible();
  await expect(page.locator('#impact-module option')).toHaveCount(25);
  await expect(page.locator('#impact-size-value')).toHaveText('10 mm');
  await expect(page.locator('#impact-hatches')).toBeDisabled();
  // At the opening clock speed a holed station would be empty within a frame.
  await page.getByRole('button', { name: 'Pause simulation', exact: true }).click();
  await page.locator('#impact-module').selectOption({ label: 'Destiny' });
  await page.locator('#impact-fire').click();
  await expect(page.locator('#impact-message')).toHaveText(
    'Destiny held. A 10 mm particle at 10 km/s went through the outer plate and was stopped behind it.'
  );
  await expect(page.locator('#impact-shield')).toHaveText('NASA stuffed Whipple');
  await page.locator('#impact-module').selectOption({ label: 'Zvezda' });
  await page.locator('#impact-fire').click();
  await expect(page.locator('#impact-message')).toHaveText(
    'Zvezda is holed. A 10 mm particle at 10 km/s went through its shield. Follow the 3D model to slow the clock and watch the leak.'
  );
  await expect(page.locator('#impact-holes')).toHaveText('1 open');
  await expect(page.locator('#impact-falling')).toHaveText(/^\d+ mmHg an hour$/);
  await expect(page.locator('#impact-risk')).toHaveText('One beaten shield in about 120 years');
  // Its hatches shut, the rest of the station keeps its air.
  await page.locator('#impact-hatches').click();
  await expect(page.locator('#impact-hatches')).toHaveText('Open its hatches');
  await page.locator('#impact-module').selectOption({ label: 'Destiny' });
  await expect(page.locator('#impact-falling')).toHaveText('Not falling');
  await page.locator('#impact-clear').click();
  await expect(page.locator('#impact-hits')).toHaveText('0 here · 0 in all');
  await expect(page.locator('#impact-look')).toBeDisabled();
  await page.getByRole('button', { name: 'Resume simulation', exact: true }).click();

  // Mir left orbit in 2001: at today's date it is not listed until its switch is on, and then on a labelled orbit.
  await page.locator('label:has(#satellite-show-mir)').click();
  await expect(page.locator('#satellite-select option')).toHaveCount(4);
  await expect(page.locator('#satellite-message')).toContainText('4 satellites · 0 drawn as 3D models.');
  await page.locator('#satellite-select').selectOption({ label: 'MIR (representative orbit)' });
  await expect(page.locator('#satellite-model-name')).toHaveText('Mir');
  await expect(page.locator('#satellite-mass')).toHaveText('129,700 kg');
  await expect(page.locator('#satellite-altitude')).toHaveText(/^(39|40)\d\.\d km$/);
  await expect(page.locator('#satellite-assumptions')).toContainText('Mir was not in orbit on this date');
  await page.locator('label:has(#satellite-show-mir)').click();
  await expect(page.locator('#satellite-select option')).toHaveCount(3);
  await expect(page.locator('#satellite-select option:checked')).toHaveText('ISS (fallback)');
  await expect(page.locator('#satellite-message')).toContainText('3 satellites · 0 drawn as 3D models.');

  // From here the page may be busy drawing the close-up, so every check allows for a slow frame.
  const slow = { timeout: CLOSE_UP_FRAME_MS };
  await page.locator('#satellite-follow').click();
  await expect(page.locator('#status-focus')).toHaveText('Following · ISS (fallback)', slow);
  await expect(page.locator('#satellite-follow')).toHaveAttribute('aria-pressed', 'true', slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeChecked(slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeDisabled(slow);
  await expectMessage(page, errors, '3 satellites · 1 drawn as 3D models.');
  await expect(page.locator('#status-focus')).toHaveText('Following · ISS (fallback)', slow);
  // The model drawn is flown by its gyros, unless a slow frame has carried the clock too far for them to follow.
  await expect(page.locator('#satellite-control-mode'))
    .toHaveText(/^(Holding its attitude|On its steering law: the clock is too fast to follow its dynamics)$/, slow);
  // Drawn, it says at which level of detail, and its size follows its arrays and radiators as they turn.
  await expect(page.locator('#satellite-detail'))
    .toHaveText(/^(A plain stand-in, while it is small on screen|The full model|The full model with its fine detail)$/, slow);
  await expect(page.locator('#satellite-size')).toHaveText(/^\d+ × \d+ × \d+ m along its own x, y and z, as its arrays stand now$/, slow);

  // A hit on the followed station is marked on its model, and the camera can be turned to it.
  await page.locator('#impact-module').selectOption({ label: 'Columbus' });
  await page.locator('#impact-fire').click();
  await expect(page.locator('#impact-look')).toBeEnabled(slow);
  await page.locator('#impact-look').click();
  await page.locator('#impact-clear').click();

  await page.locator('#satellite-orbit-model').selectOption('drift');
  await expectMessage(page, errors, 'Free drift began on ');
  await page.locator('#satellite-orbit-model').selectOption('catalogue');
  await expectMessage(page, errors, /drawn as 3D models\.$/);

  await page.locator('#satellite-release').click();
  await expect(page.locator('#status-focus')).toHaveText('Focused · Earth', slow);
  await expect(page.locator('#satellite-follow')).toHaveAttribute('aria-pressed', 'false', slow);
  await expect(page.locator('#toggle-realistic-scale')).toBeEnabled(slow);
  await expect(page.locator('#toggle-realistic-scale')).not.toBeChecked(slow);
  await expectMessage(page, errors, '3 satellites · 0 drawn as 3D models.');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
