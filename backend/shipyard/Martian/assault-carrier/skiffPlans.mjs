// Run node skiffPlans.mjs to render and check the Chariot drawings.
// Add --write to refresh the gallery JPEGs and full-size review PNGs.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const write = process.argv.includes('--write');
const views = new URL('./views/', import.meta.url);
const review = new URL('../../../../artifacts/chariot/', import.meta.url);
if (write) {
  mkdirSync(views, { recursive:true });
  mkdirSync(review, { recursive:true });
}

const script = buildSync({
  entryPoints:[fileURLToPath(new URL('./skiffDrawing.mjs', import.meta.url))],
  bundle:true, format:'iife', globalName:'skiff', write:false,
}).outputFiles[0].text;
const browser = await chromium.launch({
  executablePath:process.env.CHROME_BINARY, args:['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline:true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  await page.addScriptTag({ content:script });
  assert.deepEqual(errors, []);
  for (const name of ['flight-deck', 'section', 'beam', 'profile', 'turnaround', 'marine-cabin', 'overlay']) {
    const { png, jpg } = await page.evaluate(sheet => {
      const drawing = skiff.draw(sheet);
      return { png:drawing.toDataURL('image/png'), jpg:drawing.toDataURL('image/jpeg', .98) };
    }, name);
    assert.deepEqual(errors, []);
    assert.ok(png.startsWith('data:image/png;base64,') && jpg.startsWith('data:image/jpeg;base64,'), name);
    if (write) {
      writeFileSync(new URL('skiff-' + name + '.jpg', views), Buffer.from(jpg.split(',')[1], 'base64'));
      writeFileSync(new URL('skiff-' + name + '.png', review), Buffer.from(png.split(',')[1], 'base64'));
    }
    console.log((write ? 'Wrote ' : 'Checked ') + 'skiff-' + name);
  }
} finally {
  await browser.close();
}
