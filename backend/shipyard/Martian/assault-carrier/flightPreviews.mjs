// Capture live simulator views. Pass SIM_URL to select a dev or preview server.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const base = process.env.SIM_URL || 'http://127.0.0.1:5173';
const { DISPLAY, WAYLAND_DISPLAY, ...env } = process.env;
const browser = await chromium.launch({
  channel: 'chromium',
  ...(process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1' && {
    args: ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl-egl','--ozone-platform=headless'],
    env: { ...env, GALLIUM_DRIVER:'llvmpipe', LIBGL_ALWAYS_SOFTWARE:'1', EGL_PLATFORM:'surfaceless' },
  }),
});
try {
  const page = await browser.newPage({ viewport:{ width:1600, height:1000 }, reducedMotion:'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => {
    if (e.text().includes('[frame:') || e.text().includes('THREE.WebGLProgram')) errors.push(e.text());
  });
  const flight = id => page.locator('#flight-' + id);
  async function capture(name) {
    if (!process.argv.includes('--write')) return;
    await page.mouse.move(10,10);
    await page.waitForTimeout(700);
    const path = fileURLToPath(new URL('./views/' + name + '.jpg',import.meta.url));
    await page.screenshot({ path, quality:94 });
    console.log(name);
  }
  await page.goto(new URL('?flight=scirocco&renderScale=1&maxPixelRatio=1',base).href);
  await expect(flight('callsign')).toHaveText('SCIROCCO', { timeout:85000 });
  const guide = await flight('guide').evaluate(link => link.href);
  await page.locator('[data-burn="0.38"]').click();
  await expect(flight('live-g')).toHaveText('0.38 g', { timeout:12000 });
  await capture('flight');
  await flight('board').click();
  await page.locator('#aboard-canvas').waitFor({ state:'visible' });
  const onboard = name => page.locator('#aboard').getByRole('button', { name }).click();
  await onboard('Walk');
  await expect(page.locator('#aboard-contact')).toContainText('On deck', { timeout:20000 });
  await expect(page.locator('#aboard-deck')).toHaveValue('9');
  await capture('aboard');
  for (const [label, name] of [['Watch','gallery-watch'],['Operations','operations'],['Capsule','capsule'],
      ['Flight','pilot'],['Helm','helm'],['Navigator','navigator'],['Director','director']]) {
    const stop = page.locator('#aboard-stations').getByRole('button',{name:label,exact:true});
    await stop.click();
    await expect(stop).toHaveAttribute('aria-pressed','true');
    if (name === 'navigator') await page.click('#aboard-strap');
    await capture(name);
    if (name === 'navigator') await page.click('#aboard-strap');
  }
  await onboard('Deck stack');
  await page.selectOption('#aboard-deck','11');
  await capture('aboard-stack');
  await onboard('Walk');
  for (const [deck, name] of [[1,'avionics'],[2,'briefing'],[3,'quarters'],[5,'lounge'],[6,'chow'],[7,'medical'],
      [8,'life-support'],[10,'training'],[11,'aboard-troops'],[13,'armor'],[14,'watch'],[19,'stores'],[20,'engineering']]) {
    await page.selectOption('#aboard-deck',String(deck));
    await expect(page.locator('#aboard-title')).toContainText('D' + String(deck).padStart(2,'0'));
    await capture(name);
    for (const stop of await page.locator('#aboard-stations button').all()) {
      if (await stop.getAttribute('aria-pressed') === 'true') continue;
      const label = await stop.textContent();
      await stop.click();
      await expect(stop).toHaveAttribute('aria-pressed','true');
      if (deck === 8 && !['Water','Controls'].includes(label)) await capture('life-'+label.toLowerCase());
      else if (['Hall','Exercises','Chariot'].includes(label)) await capture(label.toLowerCase()+'-'+deck);
      else if (label !== 'Spine' || deck === 19) await capture(label.toLowerCase().replaceAll(' ','-'));
      if (deck === 13 && label === 'Goliath') {
        const equip = page.locator('#aboard-equip');
        await equip.click();
        // The chase camera follows the Marine's heading down the aisle.
        await expect(page.locator('#aboard-suit-status')).toContainText('Third person');
        await capture('goliath-worn');
        await equip.click();
        await expect(equip).toHaveText('Equip Goliath');
      }
    }
    if (deck === 20) {
      await page.click('#aboard-strap');
      await expect(page.locator('#aboard-subtitle')).toContainText('Fusion plant');
      await capture('console');
      await page.click('#aboard-strap');
    }
  }
  for (let deck = 21; deck <= 25; deck++) {
    await page.selectOption('#aboard-deck',String(deck));
    await expect(page.locator('#aboard-title')).toContainText('D' + deck);
    await capture('aboard-d'+deck);
  }
  for (const deck of [17,9]) {
    await page.selectOption('#aboard-deck',String(deck));
    for (const label of ['Hall','Exercises','Chariot']) {
      const stop = page.locator('#aboard-stations').getByRole('button',{name:label,exact:true});
      await stop.click();
      await expect(stop).toHaveAttribute('aria-pressed','true');
      await capture(label.toLowerCase()+'-'+deck);
    }
  }
  await page.selectOption('#aboard-deck','13');
  await page.locator('#aboard-stations').getByRole('button',{name:'Chariot',exact:true}).click();
  const canvas = page.locator('#aboard-canvas');
  await canvas.focus();
  await page.keyboard.down('w');
  await page.locator('#aboard-ladder').waitFor({timeout:25000});
  await page.keyboard.up('w');
  await canvas.press('f');
  await expect(page.locator('#aboard-group')).toContainText('Chariot 02 · Flight deck',{timeout:45000});
  await capture('chariot-flight-deck');
  await page.locator('#aboard-close').click();
  await flight('reset').click();
  await flight('rate').selectOption('1');
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) document.querySelector('[data-steer=w]').click();
  });
  await page.waitForFunction(() => {
    if (!document.querySelector('#flight-rcs-force').textContent.includes('MN')) return false;
    document.querySelector('#flight-pause').click();
    return true;
  });
  await flight('telemetry').click();
  await expect(flight('rcs-power')).toHaveText('32 TW');
  await expect(flight('rcs')).toHaveText('6.25 g/s');
  await flight('rcs-power').evaluate(el => el.scrollIntoView({block:'center'}));
  await page.mouse.move(1040,490);
  await page.mouse.wheel(0,-420);
  await capture('turn');
  await flight('telemetry').click();
  await flight('pause').click();
  await flight('reset').click();
  await flight('carrier-bay').click();
  await flight('drop-select').selectOption('2');
  await flight('drop-launch').click();
  async function pauseAtRange(metres) {
    await page.waitForFunction(limit => {
      const [value, unit] = document.querySelector('#flight-drop-range').innerText.split(' ');
      if (!(Number(value) * (unit === 'km' ? 1000 : 1) >= limit)) return false;
      document.querySelector('#flight-pause').click();
      return true;
    }, metres, { timeout: 60000 });
    await expect(flight('state')).toHaveText('Paused');
  }
  // Capture the stern-first coast just beyond the forks, then the deployed PDC.
  await pauseAtRange(65);
  await capture('bays');
  await flight('drop-follow').click();
  await flight('pause').click();
  await pauseAtRange(120);
  await capture('follow');
  await page.goto(guide);
  await expect(page.locator('#g')).toHaveAttribute('max','8');
  await capture('physics');
  await page.locator('a[href="#steering"]').click();
  await capture('pulse');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
