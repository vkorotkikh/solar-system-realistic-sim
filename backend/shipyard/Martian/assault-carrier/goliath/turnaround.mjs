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
  page.setDefaultTimeout(90000);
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
  for (const part of ['helmet','wrist','thrusters']) {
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
  // Keep the occupied helmet and field poses in sync with the markup board.
  await page.setViewportSize({width:1600,height:900});
  for (const [part,start] of [['helmet',7],['pack',9.9],['vest',19],['rifle',21],['kneel',26],['reload',13.5]]) {
    await page.goto(new URL('../goliath.html#'+part,import.meta.url).href);
    await page.waitForFunction(t => Number(document.querySelector('#seek').value)===t
      && document.querySelector('#film').width===1600,start);
    save('goliath-'+(part==='helmet'?'wearer':part),await page.evaluate(name => {
      const slider = document.querySelector('#seek');
      if (name==='reload') slider.value = '15.2';
      slider.dispatchEvent(new Event('input'));
      return document.querySelector('#film').toDataURL('image/jpeg',.96);
    },part));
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
  // Both deployments run automatically before the player can move. Use separate
  // pages because the scenario picker reloads on a hash change.
  await page.setViewportSize({width:1600,height:960});
  await page.addInitScript(() => {
    let seed = 32;
    Math.random = () => ((seed = (1664525*seed + 1013904223) >>> 0)/4294967296);
  });
  for (const [scenario,name,count] of [['earth','goliath-range','8'],['ship','goliath-visor','7']]) {
    await page.goto('about:blank');
    await page.goto(new URL('../goliath-range.html#'+scenario,import.meta.url).href);
    assert.equal(await page.locator('#scenario').inputValue(),scenario);
    assert.equal(await page.locator('#hud-weapon').textContent(),'Rifle');
    assert.equal(await page.locator('#hud-ammo').textContent(),'50');
    assert.equal(await page.locator('#hud-spares').textContent(),'6 spare mags');
    assert.equal(await page.locator('#house-left').textContent(),count);
    assert.equal(await page.locator('#interact').isVisible(),false);
    await page.screenshot({path:fileURLToPath(new URL(name+'.jpg',output)),quality:94});
    assert.deepEqual(errors,[]);
  }
} finally {
  await browser.close();
}
