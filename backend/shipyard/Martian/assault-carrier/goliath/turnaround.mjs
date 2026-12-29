// Run after build.mjs. Pass --write to update the gallery.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const publish = process.argv.includes('--write');
const output = new URL(publish ? '../views/' : '../../../../../artifacts/goliath-ii/', import.meta.url);
const script = buildSync({
  stdin:{
    contents:"export { draw } from './turntable.mjs'; export { drawDetail } from './detailViews.mjs';",
    resolveDir:fileURLToPath(new URL('.',import.meta.url)),
  },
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
  for (const part of ['helmet','pack','wrist','thrusters']) {
    save('goliath-'+part,await page.evaluate(kind => studio.drawDetail(kind).toDataURL('image/jpeg',.96),part));
  }
  await page.goto(new URL('../goliath.html',import.meta.url).href);
  save('goliath-film',await page.evaluate(() => {
    const scrubber = document.querySelector('#seek');
    scrubber.value = '1.5';
    scrubber.dispatchEvent(new Event('input'));
    return document.querySelector('#film').toDataURL('image/jpeg', .96);
  }));

  for (const [part,title] of [['helmet','Visor'],['pack','Missile pack'],['wrist','Wrist gun']]) {
    await page.goto(new URL('../goliath.html#'+part,import.meta.url).href);
    await page.waitForFunction(name => document.querySelector('#shot').textContent===name,title);
    assert.equal(await page.locator('#play').textContent(),'Play');
  }
  // The same landing frame is available for markup in the motion viewer.
  await page.setViewportSize({width:2048,height:1280});
  await page.goto(new URL('../goliath.html#spine',import.meta.url).href);
  // Hash navigation can finish before the renderer processes its resize.
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#film');
    return canvas.width===2048 && canvas.height===1280;
  });
  save('goliath-spine',await page.evaluate(() => {
    const slider = document.querySelector('#seek');
    slider.value = '20.16';
    slider.dispatchEvent(new Event('input'));
    return document.querySelector('#film').toDataURL('image/jpeg', .96);
  }));
  // Drive the offline range through its controls and advance the browser
  // clock to the same frame of the exercise on every capture.
  await page.setViewportSize({width:1600,height:960});
  await page.addInitScript(() => {
    let seed = 32;
    Math.random = () => ((seed = (1664525*seed + 1013904223) >>> 0)/4294967296);
  });
  const now = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:now});
  await page.clock.pauseAt(new Date(now.getTime()+1000));
  await page.goto(new URL('../goliath-range.html',import.meta.url).href);
  const still = async name => {
    assert.deepEqual(errors,[]);
    await page.screenshot({path:fileURLToPath(new URL(name+'.jpg',output)),quality:94});
  };
  await page.clock.runFor(32);
  await page.keyboard.press('3');
  await page.clock.runFor(352);
  assert.equal(await page.locator('#hud-lock').textContent(),'Locked 01');
  await page.keyboard.press('f');
  await page.clock.runFor(736);
  assert.equal(await page.locator('#hud-kills').textContent(),'01');
  await still('goliath-range');
  await page.reload();
  await page.clock.runFor(32);
  assert.equal(await page.locator('#hud-weapon').textContent(),'Rifle');
  assert.equal(await page.locator('#hud-ammo').textContent(),'50');
  assert.equal(await page.locator('#hud-spares').textContent(),'6 spare mags');
  assert.equal(await page.locator('#house-left').textContent(),'5');
  await still('goliath-visor');
} finally {
  await browser.close();
}
