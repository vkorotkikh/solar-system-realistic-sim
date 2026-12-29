// Run after build.mjs. Pass --write to update the gallery.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const publish = process.argv.includes('--write');
const output = new URL(publish ? '../views/' : '../../../../../artifacts/goliath-ii/', import.meta.url);
const script = buildSync({
  entryPoints:[fileURLToPath(new URL('./turntable.mjs', import.meta.url))],
  bundle:true, format:'iife', globalName:'studio', write:false,
}).outputFiles[0].text;
const browser = await chromium.launch({
  executablePath:process.env.CHROME_BINARY, args:['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline:true, reducedMotion:'reduce',
    viewport:{width:1440,height:1920} });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  await page.addScriptTag({ content:script });
  mkdirSync(output,{recursive:true});
  function save(name, image) {
    assert.deepEqual(errors, []);
    assert.ok(image.startsWith('data:image/jpeg;base64,'));
    const target = new URL(name+'.jpg',output);
    writeFileSync(target,Buffer.from(image.split(',')[1],'base64'));
    console.log('Wrote ' + fileURLToPath(target));
  }
  save(publish ? 'goliath-turnaround' : 'turnaround',
    await page.evaluate(() => studio.draw().toDataURL('image/jpeg', .955)));
  await page.goto(new URL('../goliath.html',import.meta.url).href);
  save('goliath-film',await page.evaluate(() => {
    const scrubber = document.querySelector('#seek');
    scrubber.value = '1.5';
    scrubber.dispatchEvent(new Event('input'));
    return document.querySelector('#film').toDataURL('image/jpeg', .96);
  }));
} finally {
  await browser.close();
}
