// Screenshots of the running app focused on Earth, where the catalog Starship flies its departure
// burn (a 200 km circular orbit). The app cannot draw a ship yet, so this records what a viewer
// sees there today and how close the camera can come.
//
// Run from this checkout with a dev stack of the checkout under test already serving:
//   APP_URL=http://127.0.0.1:5191/ APP_COMMIT=<sha> node measurements/2026-11-25-starship-focus/capture.mjs
// CAPTURE_SUFFIX=-name keeps a second set beside the first. WAIT_SURFACE_MAPS=1 waits for a build that
// marks its measured surface maps ready on the canvas (the Earth imagery branch does).
import { writeFileSync } from 'node:fs';
import { assertRenderer, launch, loadAverage } from '../lib/headless-gpu.mjs';

const url = process.env.APP_URL ?? 'http://127.0.0.1:5191/';
const here = new URL('.', import.meta.url).pathname;
const viewport = { width: 1600, height: 900 };
const suffix = process.env.CAPTURE_SUFFIX ?? '';
const log = [];
const note = (line) => { log.push(line); console.log(line); };

const browser = await launch();
const page = await browser.newPage({ viewport });
note(`renderer: ${await assertRenderer(page)}`);
note(`app commit: ${process.env.APP_COMMIT ?? 'unknown'} | node ${process.version} | load average ${await loadAverage()}`);
note(`viewport: ${viewport.width} x ${viewport.height} CSS px, camera field of view 58 degrees vertical`);

await page.goto(url);
await page.waitForFunction(() => document.querySelector('#space-canvas')?.dataset.orbitalWorker === 'ready', null,
  { timeout: 90_000 });
if (process.env.WAIT_SURFACE_MAPS === '1') {
  await page.waitForFunction(() => document.querySelector('#space-canvas')?.dataset.surfaceMaps === 'ready', null,
    { timeout: 120_000 });
  note('measured surface maps: ready');
}
await page.waitForTimeout(4_000); // textures and the first solar state

// Hold the clock still, so Earth stays where the camera was pointed.
const play = page.locator('#toggle-play');
if ((await play.textContent()).includes('Pause')) await play.click();

// Realistic scale, and Earth's satellites: the only spacecraft the app draws today.
const display = page.locator('summary[aria-controls="display-controls"]');
await display.click();
for (const id of ['toggle-realistic-scale', 'toggle-earth-satellites']) {
  if (!(await page.locator(`#${id}`).isChecked())) await page.locator(`label:has(#${id})`).click();
  note(`${id}: ${await page.locator(`#${id}`).isChecked() ? 'on' : 'OFF'}`);
}
await display.click();
await page.waitForTimeout(8_000); // the satellite download

await page.selectOption('#body-list', 'earth');
await page.locator('#focus-body').click();
await page.waitForTimeout(3_000);

// The app's own readouts: the camera's range to Earth's centre and the satellite source.
async function shot(name, caption) {
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: `${here}${name}${suffix}.png` });
  const readouts = await page.locator('#viewport-shell').getByText(/^(Range|Focused|Earth satellites) ·/).allTextContents();
  note(`${name}${suffix}.png: ${caption}`);
  note(`  app readout: ${[...new Set(readouts.map((text) => text.replace(/\s+/g, ' ').trim()))].join(' | ')}`);
}

// Zoom in with the app's own keyboard zoom: each press multiplies the distance by 0.95,
// and the controls stop it at 1.1 Earth radii from the centre (planetViewDistances).
async function zoomIn(presses) {
  await page.locator('#space-canvas').focus();
  for (let i = 0; i < presses; i += 1) {
    await page.keyboard.press('+');
    await page.waitForTimeout(30);
  }
}

await shot('01-earth-focus', 'Focus on Earth, realistic scale: the focus distance, 20 Earth radii');
await zoomIn(37);
await shot('02-earth-near', '37 zoom presses: 0.95^37 of that, about 3 Earth radii');
await zoomIn(40);
await shot('03-earth-closest', '40 more presses: stopped by the camera limit, 1.1 Earth radii');

await browser.close();
writeFileSync(`${here}output-capture${suffix}.txt`, `${log.join('\n')}\n`);
