import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';

useMesaWebGl();

test('inspect the near turret and hangar doors from matching side and ventral elevations', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  const url = pathToFileURL(file).href;
  await page.goto(url + '#bow');
  await expect(page.getByRole('button', { name: 'Bow', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goto(url + '#forecastle');
  await expect(page.getByRole('button', { name: 'Forecastle' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto(url + '#underbow');
  await expect(page.getByRole('button', { name: 'Underbow' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Sensors', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sensors', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goto(url + '#side');
  const canvas = page.locator('canvas');
  const profile = page.getByRole('button', { name: 'Profile', exact: true });
  await expect(profile).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#length')).toHaveText('563 M');
  // Sample the housing at 365 m, just aft of its 374.5 m pivot. A perspective
  // camera shifts it toward the bow and exposes the shoulder here.
  const broadside = await canvas.evaluate(c => c.getBoundingClientRect().toJSON());
  const axis = broadside.height / 2 + 18; // Desktop framing clears the toolbar.
  await canvas.click({ position: { x: broadside.width * (.05 + .9 * 365 / 563), y: axis } });
  await expect(page.locator('#picked')).toHaveText('Main battery housings');
  await page.goto(url + '#ventral');
  const ventral = page.getByRole('button', { name: 'Ventral', exact: true });
  await expect(ventral).toHaveAttribute('aria-pressed', 'true');
  const inspectBay = async () => {
    // At desktop width the profile spans 90% of the viewport. The bay is
    // 147.5 m forward of the nozzles and remains on the left after a reset.
    const { width, height } = await canvas.evaluate(c => c.getBoundingClientRect().toJSON());
    await canvas.click({ position: { x: width * (.05 + .9 * 147.5 / 563), y: height / 2 } });
    await expect(page.locator('#picked')).toHaveText(/hangar door/i);
  };
  await inspectBay();
  await page.getByRole('button', { name: 'Rear hangar' }).click();
  const night = page.getByRole('button', { name: 'Night' });
  await night.click();
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#doors').click();
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await night.click();
  await expect(night).toHaveAttribute('aria-pressed', 'false');
  await ventral.click();
  await inspectBay();
});

test('running lights and stern inspection work offline with the drives off', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  await page.context().setOffline(true);
  const url = pathToFileURL(resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html')).href;
  const night = page.getByRole('button', { name: 'Night' });
  await page.goto(url + '#ports-night');
  await expect(page.locator('[data-view=ports]')).toHaveAttribute('aria-pressed', 'true');
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-view=bow]').click();
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await page.goto(url + '#stern-coast');
  await expect(page.locator('[data-view=stern]')).toHaveAttribute('aria-pressed', 'true');
  await expect(night).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#flow')).toHaveText('0.00 kg/s');
  await page.goto(url + '#stern-coast-night');
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  const nacelle = page.getByRole('button', { name: 'Nacelle', exact: true });
  await nacelle.click();
  await expect(nacelle).toHaveAttribute('aria-pressed', 'true');
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#flow')).toHaveText('0.00 kg/s');
});

test('open the spherical reactor and pick the exposed core from below', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  await page.goto(pathToFileURL(file).href + '#reactor');
  await expect(page.getByRole('button', { name: 'Reactor', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#reactor-station')).toContainText('81.0 m');
  const canvas = page.locator('canvas');
  await page.getByRole('button', { name: 'Core', exact: true }).click();
  await canvas.click();
  await expect(page.locator('#picked')).toHaveText(/reactor core/i);
  await page.getByRole('button', { name: 'Vessel', exact: true }).click();
  await canvas.click();
  await expect(page.locator('#picked')).toHaveText('Reactor casing bands');
});

test('the parts inspector exposes the reactor core in a lengthwise section', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL parts inspector');
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/views/shipyard.html');
  await page.goto(pathToFileURL(file).href + '#reactor');
  await expect(page.getByRole('button', { name: 'Reactor', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Lengthwise' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('canvas').click();
  await expect(page.locator('#inspect strong')).toHaveText(/reactor core/i);
  await page.getByRole('button', { name: 'No cut' }).click();
  await page.locator('canvas').click();
  await expect(page.locator('#inspect strong')).toHaveText(/shield locks|service hatches/i);
});

test('draw on Kite offline and track the viewing angle when orbiting', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  await page.goto(pathToFileURL(file).href + '#kite');
  const aspect = page.locator('.kite-aspect');
  const strokes = page.locator('.kite-ink polyline');
  const tool = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(aspect).toHaveText('Ventral');
  const { x, y, width, height } = await page.locator('canvas').evaluate(c => c.getBoundingClientRect().toJSON());
  // The same horizontal drag rotates the ship by an eighth turn with drawing off.
  async function drag(row: number) {
    const start = x + width / 2 - height / 16;
    await page.mouse.move(start, y + height * row);
    await page.mouse.down();
    await page.mouse.move(start + height / 8, y + height * row, { steps: 5 });
    await page.mouse.up();
  }
  await tool('Draw').click();
  await tool('Red').click();
  await drag(.45);
  await expect(strokes).toHaveAttribute('stroke', '#ff4747');
  await tool('Blue').click();
  await drag(.55);
  await expect(strokes).toHaveCount(2);
  await expect(strokes.last()).toHaveAttribute('stroke', '#3692ff');
  await expect(aspect).toHaveText('Ventral');
  await tool('Undo').click();
  await expect(strokes).toHaveAttribute('stroke', '#ff4747');
  await tool('Clear').click();
  await expect(strokes).toHaveCount(0);
  await drag(.5);
  await tool('Draw').click();
  await expect(strokes).toHaveCount(1);
  await drag(.5);
  await expect(aspect).toHaveText('Port · Ventral');
  await expect(strokes).toHaveCount(0);
});

test('inspect Kite and play the launch in the standalone offline shipyard', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  test.setTimeout(110_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  await page.goto(pathToFileURL(file).href + '#kite');
  const lengthM = 67.5;
  await expect(page.locator('#kite-length')).toHaveText(`${lengthM} m`);
  const canvas = page.locator('canvas');
  const camera = page.getByRole('combobox', { name: 'Kite camera' });
  const decks = page.getByRole('combobox', { name: 'Highlight Kite deck' });
  const view = page.locator('#kite-data').getByRole('status');
  const aspect = page.locator('.kite-aspect');
  const picked = page.locator('#picked');
  const pdc = page.locator('#kite-pdc');
  await pdc.click();
  await expect(pdc).toHaveAttribute('aria-pressed', 'false');
  await pdc.click();
  await expect(pdc).toHaveAttribute('aria-pressed', 'true');
  await expect(camera).toHaveValue('front');
  await expect(decks.locator('option:enabled')).toHaveCount(11); // All decks and ten compartments.
  await expect(decks).toHaveAccessibleDescription(/ventral stairs.*D02–D10.*inclined ladder.*D02.*D01/);
  await expect(view).toHaveText('All decks');
  await canvas.click();
  await expect(decks).not.toHaveValue('');
  const rooms = [
    'Pilot station', 'Command bridge', 'Airlock and armoury', 'Medbay and lab', 'Galley and mess', 'Officer quarters',
    'Crew bunks', 'Magazine and equipment', 'Engineering and shop', 'Cargo hold',
  ];
  for (const [index, room] of rooms.entries()) {
    const number = String(index + 1).padStart(2, '0');
    await decks.selectOption({ label: number + ' · ' + room });
    await expect(decks).toHaveValue(String(index));
    await expect(view).toHaveText('D' + number);
  }
  // The selected room should now occupy the centre of the canvas.
  await decks.selectOption({ label: '01 · Pilot station' });
  await canvas.click();
  await expect(picked).toHaveText('01 · Pilot station');
  await decks.selectOption('');
  await expect(view).toHaveText('All decks');

  // A true side elevation shows the aft dorsal and ventral guns in silhouette.
  // The midship pair defines the beam only in the front elevation.
  const { width, height: fullHeight, top } = await canvas.evaluate(el => ({
    width: el.clientWidth, height: el.clientHeight, top: document.getElementById('views')!.offsetHeight + 28,
  }));
  const scale = (fullHeight - top - 32) * .95 / lengthM;
  const probe = (x: number, z: number) => canvas.click({ position: {
    x: width / 2 + scale * x, y: (fullHeight + top - 32) / 2 - scale * z,
  } });
  await decks.selectOption({ label: '08 · Magazine and equipment' });
  await camera.selectOption({ label: 'Perspective' });
  await expect(view).toHaveText('D08');
  await expect(aspect).toHaveText('Ventral');
  await camera.selectOption({ label: 'Side profile' });
  await expect(aspect).toHaveText('Starboard');
  await expect(decks).toBeDisabled();
  await expect(view).toHaveText('Hull');
  // The flat side of the shoulder continues aft to z = −3.54 m.
  await probe(7.2, -3.4);
  await expect(picked).toContainText('Airframe and drive');
  await probe(7.9, -3.4);
  await expect(picked).toBeHidden();
  await probe(9.1, -13.17);
  await expect(picked).toContainText('Kite PDC battery');
  await probe(-9.1, -13.17);
  await expect(picked).toContainText('Kite ventral PDC');
  await probe(11, 2.16);
  await expect(picked).toBeHidden();
  await page.getByRole('button', { name: 'Show cutaway' }).click();
  await expect(camera).toHaveValue('front');
  await expect(aspect).toHaveText('Ventral');
  await expect(decks).toBeEnabled();
  await expect(view).toHaveText('D08');
  await page.getByRole('button', { name: 'Show hull' }).click();
  await expect(decks).toBeDisabled();
  await expect(view).toHaveText('Hull');
  await probe(11, 2.16);
  await expect(picked).toContainText('Kite PDC battery');
  await pdc.click();
  await probe(11, 2.16);
  await expect(picked).toBeHidden();
  await probe(9.1, -13.17);
  await expect(picked).toBeHidden();
  // A wrapped camera strip used to squeeze Kite down to a single pixel in landscape.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('button', { name: 'Kite', exact: true, pressed: true })).toBeInViewport({ ratio: 1 });
  await expect(aspect).toBeInViewport({ ratio: 1 });
  const height = await page.locator('#kite').evaluate(panel =>
    panel.getBoundingClientRect().top - document.getElementById('views')!.getBoundingClientRect().bottom);
  expect(height).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Rear hangar' }).click();
  await expect(aspect).toBeHidden();
  await expect(page.getByRole('button', { name: 'Draw', exact: true })).toBeHidden();
  await expect(page.locator('#levels')).toHaveText('12 levels · 72 m high');
  await expect(page.locator('#aperture')).toHaveText('38.25 × 63 m');
  await page.setViewportSize({ width: 390, height: 844 });
  const status = page.locator('#bay-state');
  await expect(status).toBeVisible();
  await page.locator('#doors').click();
  await expect(page.locator('#doors')).toHaveText('Show doors');
  await page.locator('#preview').click();
  await expect(page.locator('#doors')).toBeDisabled();
  await expect(status).toContainText('Turning Kite', { timeout: 25_000 });
  await expect(status).toContainText('Kite departing', { timeout: 45_000 });
  await expect(status).toBeInViewport({ ratio: 1 });
  expect(await status.evaluate(el => el.getBoundingClientRect().bottom <=
    document.getElementById('preview')!.getBoundingClientRect().top)).toBe(true);
  await expect(status).toContainText('Kite launched', { timeout: 65_000 });
  await page.getByRole('button', { name: 'Reset bay' }).click();
  await expect(page.locator('#doors')).toBeEnabled();
  await page.locator('#doors').click();
  await expect(page.locator('#doors')).toHaveText('Show interior');
  expect(errors).toEqual([]);
});

test('each stern nozzle blooms when firing and goes dark on coast', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  await page.goto(pathToFileURL(file).href + '#stern');
  // The inspector excludes the 204 t crew and 2,500 t Kite included in live flight.
  await expect(page.locator('#flow')).toHaveText('5.03 kg/s');
  // Read the same frame as the yard draw, before WebGL releases the back
  // buffer. Each quadrant should contain a broad white core when the drives fire.
  const brightPixels = (g: number) => page.locator('[data-g="' + g + '"]').evaluate(button => {
    (button as HTMLButtonElement).click();
    return new Promise<number[]>(resolve => requestAnimationFrame(() => {
      const source = document.querySelector('canvas')!;
      const size = Math.min(source.width, source.height);
      const sample = document.createElement('canvas');
      sample.width = sample.height = 128;
      const ctx = sample.getContext('2d')!;
      ctx.drawImage(source, (source.width - size) / 2, (source.height - size) / 2, size, size, 0, 0, 128, 128);
      const { data } = ctx.getImageData(0, 0, 128, 128);
      const counts = [0, 0, 0, 0];
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          const i = 4 * (128 * y + x);
          if (Math.min(data[i], data[i + 1], data[i + 2]) > 240) {
            counts[(x < 64 ? 0 : 1) + (y < 64 ? 0 : 2)]++;
          }
        }
      }
      resolve(counts);
    }));
  });
  for (const n of await brightPixels(1)) expect(n).toBeGreaterThan(150);
  for (const n of await brightPixels(0)) expect(n).toBeLessThan(40);
  await expect(page.locator('#flow')).toHaveText('0.00 kg/s');
  await page.locator('#brakes').click();
  // The 70 m tower needs an 18° cant in both projections, leaving 90.87% axial thrust.
  await expect(page.locator('#flow')).toHaveText('14.58 kg/s');
});

test('inspect the bow and rail PDCs and restore both original layouts offline', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  test.setTimeout(80_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.context().setOffline(true);
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  const url = pathToFileURL(file).href;
  await page.goto(url + '#forward');
  const total = page.locator('#mount-count');
  await expect(total).toHaveText('67 mounts');
  await expect(page.locator('#angle')).toHaveValue('forward');
  await page.locator('#forward-kit').uncheck();
  await expect(total).toHaveText('59 mounts');
  await page.locator('#variant').uncheck();
  await expect(total).toHaveText('58 mounts');
  await page.getByRole('button', { name: 'Inspect PDC' }).click();
  const station = page.locator('#station');
  await expect(station.locator('option:enabled')).toHaveCount(58);
  await expect(station).toHaveValue('pdc-cyan-8');
  await page.locator('#map-back').click();
  await page.locator('#forward-kit').check();
  await page.locator('#variant').check();
  await page.goto(url + '#bow-pair');
  await expect(page.locator('#angle')).toHaveValue('bow-pair');
  await page.goto(url + '#shoulder');
  await expect(page.locator('#angle')).toHaveValue('shoulder');
  await page.goto(url + '#pdc-close');
  await expect(page.locator('#caliber')).toHaveText('40 mm');
  await expect(station.locator('option:enabled')).toHaveCount(67);
  await station.selectOption('pdc-forward-2');
  await page.locator('#mount-view').selectOption('profile');
  await page.locator('#slow').click();
  const burst = page.locator('#burst');
  await burst.click();
  await expect(burst).toHaveText('Stop');
  await station.selectOption('pdc-bow-1');
  await expect(burst).toHaveText('Fire burst');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('#slow').click();
  await burst.click();
  await expect(burst).toHaveText('Fire burst', { timeout: 20_000 });
  await page.locator('#map-back').click();
  await expect(total).toHaveText('67 mounts');
  await page.getByRole('button', { name: 'Exterior', exact: true }).click();
  await expect(page.locator('#pdc-close')).toBeHidden();
  expect(errors).toEqual([]);
});

test('inspect the pressure hull and peel back the protected command levels', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'Uses the WebGL shipyard');
  await page.context().setOffline(true);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const file = resolve('backend/shipyard/Martian/battlecruiser-heavy-v3/index.html');
  await page.goto(pathToFileURL(file).href + '#command');
  const directory = page.locator('#schedule');
  const view = (name: string) => page.locator('[data-view="' + name + '"]');
  async function inspectDrawing(deck: 16 | 17) {
    const link = page.locator('#drawing');
    await expect(link).toHaveAttribute('href', 'plans/deck-' + deck + '.svg');
    const [sheet] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    await expect(sheet.locator('svg')).toContainText('56 m across flats');
    // The visible slab should end at |x| + |y| = 47 on all four corners.
    const corners = await sheet.locator(deck === 16 ? '#command-aprons' : '#floors')
      .evaluate((path: SVGPathElement) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) =>
        [23.45, 23.55].map(r => path.isPointInFill(new DOMPoint(x * r, y * r)))));
    expect(corners).toEqual(Array(4).fill([true, false]));
    const doors = await sheet.locator('#lift-doors').evaluate((path: SVGPathElement) =>
      [-24.56, 0, 24.56].map(x => path.isPointInFill(new DOMPoint(x, .5))));
    expect(doors).toEqual([true, false, true]);
    if (deck === 16) {
      await expect(sheet.locator('svg')).toContainText('8.30 m');
      // Sample both sides of the seam and the outer edge of the new landing.
      const section = (id: string) => sheet.locator(id).evaluate((path: SVGPathElement) =>
        [[-18.06, 0], [-18.04, 0], [-19.17, 2.99], [-19.17, 3.01]]
          .map(([x, y]) => path.isPointInFill(new DOMPoint(x, y))));
      expect(await section('#command-landing-16')).toEqual([true, false, true, false]);
      expect(await section('#command-bridges-16')).toEqual([false, true, false, false]);
    }
    await sheet.close();
  }
  await expect(directory).toHaveValue('14');
  await expect(view('command')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#detail')).toContainText('56 m across flats');
  await page.locator('#next').click();
  await expect(directory).toHaveValue('15');
  await expect(page.locator('#detail')).toContainText('GNC opens onto the first crossing');
  await expect(page.locator('#detail')).toContainText('Gunnery spur');
  await page.locator('#next').click();
  await inspectDrawing(16);
  await expect(page.locator('#detail')).toContainText('either side catwalk to lift A');
  await view('cic').click();
  await expect(page.locator('#detail')).toContainText('one entrance. Return through the vestibule');
  await directory.selectOption('17');
  await expect(view('plan')).toHaveAttribute('aria-pressed', 'true');
  await inspectDrawing(17);
  await expect(page.locator('#detail')).toContainText('Both hatches facing lift B open into one medical receiving room');
  await expect(page.locator('#detail')).toContainText('56 m across flats');
  await view('stack').click();
  await expect(page.locator('#detail')).toContainText('56 m across flats');
  await expect(directory.locator('option')).toHaveCount(32);
  await view('exterior').click();
  await expect(directory).toBeHidden();
  expect(errors).toEqual([]);
});
