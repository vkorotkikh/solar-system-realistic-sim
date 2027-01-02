// Run after build.mjs. Add --write to refresh the shipyard stills.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, expect as playwrightExpect } from '@playwright/test';

// A new section can compile its clipping shaders on a software WebGL renderer.
const expect = playwrightExpect.configure({timeout:20000});

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });

  const url = new URL('./index.html', import.meta.url);
  const canvas = page.locator('canvas');
  const deploy = page.locator('#deploy');
  const slice = page.locator('#slice');
  const axis = name => page.locator(`[data-axis="${name}"]`);
  async function view(name) {
    if (!(await page.locator(`[data-view="${name}"]`).isVisible())) await page.locator('#exterior').click();
    await page.locator(`[data-view="${name}"]`).click();
    await page.waitForURL(url.href + '#' + name);
    await expect(page.locator('[data-view][aria-pressed=true]')).toHaveAttribute('data-view', name, {timeout:15000});
    assert.equal(await deploy.isVisible(), name === 'bay');
    assert.equal(await slice.isVisible(), name === 'section');
  }
  async function capture(name) {
    if (!process.argv.includes('--write')) return;
    await page.mouse.move(0, 0);
    const path = fileURLToPath(new URL(`./views/${name}.jpg`, import.meta.url));
    await page.screenshot({ path, quality: 95 });
  }
  async function render(name) {
    if (!process.argv.includes('--write')) return;
    await page.mouse.move(0, 0);
    const path = fileURLToPath(new URL(`./views/${name}.jpg`, import.meta.url));
    await page.locator('main').screenshot({
      path, quality: 96, style: '.meta, #scale, output {visibility:hidden!important}',
    });
  }

  await page.goto(url.href);
  await expect(page.locator('[data-view=overview]')).toHaveAttribute('aria-pressed', 'true');
  await view('profile');
  await view('overview');
  await capture('overview');
  await render('carrier');
  const wireframe = page.locator('#wireframe');
  const shaded = await canvas.screenshot();
  await wireframe.click();
  await expect(wireframe).toHaveAttribute('aria-pressed','true');
  assert.ok(!(await canvas.screenshot()).equals(shaded));
  await capture('wireframe');
  await wireframe.click();
  assert.ok((await canvas.screenshot()).equals(shaded));
  for (const name of ['profile','dorsal','ventral','port','shoulders','railgun','pods','bow','forecastle',
    'underbow','sensors','cells','stern','reactor','night']) {
    await view(name);
    // Give end-on stills room for the full width and height of the ship.
    const endOn = name === 'bow' || name === 'stern';
    if (endOn) await page.setViewportSize({ width: 1600, height: 1740 });
    await render(name);
    if (endOn) await page.setViewportSize({ width: 1440, height: 900 });
  }
  await view('bay');
  await render('docked');
  await expect(deploy).toHaveText('Separate dropships');
  // Sample the model, excluding the changing label, scale and footer.
  const { x, y, width, height } = await canvas.boundingBox();
  const sample = () => page.screenshot({ clip: { x, y: y + 90, width, height: height - 160 } });
  const docked = await sample();
  await deploy.click();
  await expect(deploy).toHaveText('Return to bay');
  let previous = docked;
  await expect.poll(async () => {
    const frame = await sample();
    const settled = !frame.equals(docked) && frame.equals(previous);
    previous = frame;
    return settled;
  }, { timeout: 15000, message: 'Dropships should move clear and stop' }).toBe(true);
  await capture('bay');
  await deploy.click();
  await expect(deploy).toHaveText('Separate dropships');
  await expect.poll(async () => docked.equals(await sample()), { timeout: 15000 }).toBe(true);

  await view('airframe');
  await render('airframe');
  const lift = page.locator('#skiff-pdc');
  await expect(lift).toHaveText('Stow PDC');
  await view('skiff-mount');
  await render('skiff-mount');
  await view('skiff-plan');
  await expect(lift).toHaveText('Deploy PDC');
  const sealed = await sample();
  await lift.click();
  await expect(lift).toHaveAttribute('aria-busy','false',{timeout:10000});
  assert.ok(!sealed.equals(await sample()), 'raised PDC must change the roof silhouette');
  await lift.click();
  await expect(lift).toHaveAttribute('aria-busy','false',{timeout:10000});
  assert.ok(sealed.equals(await sample()), 'stowing must close both doors');
  await lift.click();
  await lift.click();
  await expect(lift).toHaveText('Deploy PDC');
  await view('boat');
  await expect(page.locator('#annotations :is(button,a)')).toHaveCount(8);
  await capture('boat');
  await view('cabin');
  await expect(lift).toBeHidden();
  await expect(page.locator('#scale')).toBeHidden();
  await render('cabin');
  await view('landing');
  await expect(page.locator('#scale')).toBeHidden();
  await render('landing');
  await page.emulateMedia({reducedMotion:'reduce'});
  await lift.click();
  await expect(lift).toHaveAttribute('aria-busy','false');
  await expect(lift).toHaveText('Deploy PDC');
  await page.locator('#bay-return').click();
  await expect(deploy).toBeVisible();
  await view('section');
  await expect(page.locator('#annotations a:visible')).toHaveCount(18);
  await expect(page.locator('#annotations a[href="#trainer/hull"]')).toBeVisible();
  await expect(page.locator('#annotations a[href="#section/ammo"]')).toBeVisible();
  await expect(page.locator('#annotations a[href="#boat"]')).toBeVisible();
  await expect(page.locator('#annotations a[href="#plan/D09"]')).toHaveText('Bridge / CIC');
  await expect(page.locator('#annotations a[href="#section/filters"]')).toBeVisible();
  await expect(page.locator('#annotations a[href="#section/prep"]')).toBeVisible();
  await expect(axis('longitudinal')).toHaveAttribute('aria-pressed', 'true');
  await capture('section');
  await page.selectOption('#layer','systems');
  await expect(page.locator('#annotations a[href="#section/ready3"]')).toBeVisible();
  await page.selectOption('#layer','decks');
  await expect(page.locator('#annotations a:visible')).toHaveCount(25);
  await page.selectOption('#layer','section');
  await page.locator('#annotations a[href="#section/water"]').click();
  await page.waitForURL(url.href+'#section/water');
  await page.mouse.move(0,0);
  await expect(page.locator('#waterButton')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#note')).toContainText('528,000 L');
  await expect(slice).toBeHidden();
  await capture('freshwater');
  for (const [i,station] of [117,144,161,183].entries()) {
    await page.locator('#annotations a[href="#section/water'+(i+1)+'"]').click();
    await page.waitForURL(url.href+'#section/water'+(i+1));
    await expect(slice).toHaveValue(String(station));
    await expect(page.locator('#annotations button:visible')).toHaveCount(8);
    if (!i) await capture('water-bank');
    await page.click('#waterButton');
    await page.waitForURL(url.href+'#section/water');
  }
  await axis('longitudinal').click();
  await expect(slice).toBeVisible();
  await slice.press('ArrowRight');
  await expect(slice).toHaveValue('0.5');
  await expect(page.locator('#annotations a')).toHaveCount(0);
  await page.locator('#reset').click();
  await expect(slice).toHaveValue('0');
  await axis('transverse').click();
  await expect(axis('transverse')).toHaveAttribute('aria-pressed', 'true');
  const zones = [
    ['tanks', 92.5, 'tankage'], ['crew', 188.5], ['bridge', 162.5],
    ['flight', 163.5, 'flight-control'], ['filters', 168.5, 'filters'], ['prep', 145, 'prep-plan'],
    ['recon', 145.5], ['troops', 153.5, 'troops'],
  ];
  for (const [zone, metres, photo] of zones) {
    const button = page.locator(`[data-zone="${zone}"]`);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(slice).toHaveValue(String(metres));
    if (photo) await capture(photo);
    if (zone === 'bridge') await expect(page.locator('#location')).toHaveText('D09 · Bridge / CIC');
    if (zone === 'prep') await expect(page.locator('#location')).toHaveText('D13 · Marine prep');
  }
  await slice.press('ArrowLeft');
  await expect(slice).toHaveValue('153');
  await axis('longitudinal').click();
  await expect(slice).toHaveValue('0');

  await page.selectOption('#inspect','section/power');
  await page.waitForURL(url.href+'#section/power');
  await expect(slice).toBeHidden();
  await capture('power-feeds');
  await axis('longitudinal').click();
  await expect(slice).toBeVisible();

  const inspectors = [
    ['cables',136,'dorsal-stores'], ['spare',185.5,'reserve-chariot'], ['reserve',117.5,'battery-backup'],
    ['buffers',32,'nacelle-buffers'], ['cooling',93,'keel-cooling'],
    ['board1',127,'route-01'], ['board2',143,'route-02'], ['board3',159,'route-03'],
    ['ready1',127.5,'hall-aft'], ['ready',143.5,'ready-rooms'], ['ready3',159.5,'hall-forward'], ['flanks',147,'service-galleries'],
    ['air',154.5,'ducts'], ['spine',188,'spine-magazine'],
    ['repairs',197.5,'repair-depot'], ['stores',210.5,'forward-stores'],
    ['ammo',215,'magazines'], ['tubes',236.5,'bow-tubes'],
  ];
  for (const [zone, metres, photo] of inspectors) {
    await page.selectOption('#inspect','section/'+zone);
    await page.waitForURL(url.href+'#section/'+zone);
    await expect(slice).toHaveValue(String(metres));
    await capture(photo);
  }
  await page.selectOption('#inspect','trainer/hull');
  await expect(page.locator('#location')).toContainText('165–181 m');
  await capture('trainer-hull');
  await page.click('#trainer-compare');
  await expect(page.locator('#trainer-compare')).toHaveText('Show in hull');
  await capture('boarding-trainer');
  await view('section');
  await page.selectOption('#inspect','plan/D01');
  await expect(page.locator('#location')).toHaveText('D01 · Avionics');

  await view('stack');
  await expect(page.locator('#schedule option')).toHaveCount(25);
  await page.selectOption('#schedule','D11');
  await capture('stack');
  await view('plan');
  await capture('plan');
  await page.selectOption('#schedule','D01');
  await expect(page.locator('#location')).toHaveText('D01 · Avionics');
  await expect(page.locator('#level')).toContainText('193 m from stern');
  await capture('flight-plan');
  await page.selectOption('#schedule','D07');
  await expect(page.locator('#location')).toHaveText('D07 · Infirmary');
  await capture('medical-plan');
  await page.selectOption('#schedule','D08');
  await expect(page.locator('#location')).toHaveText('D08 · Life support');
  await capture('life-plan');
  await page.selectOption('#schedule','D13');
  await expect(page.locator('#level')).toContainText('142 m from stern');
  await capture('recon-plan');
  await page.selectOption('#schedule','D19');
  await page.click('#seals');
  await expect(page.locator('#seal-key')).toBeVisible();
  await capture('stores-plan');
  await page.selectOption('#schedule','D23');
  await expect(page.locator('#location')).toHaveText('D23 · Power switching');
  await capture('power-plan');
  await page.click('#seals');
  await expect(page.locator('#seal-key')).toBeHidden();
  await page.selectOption('#schedule','D20');
  await expect(page.locator('#floor')).toHaveValue('20');
  await capture('engineering-plan');
  await page.selectOption('#schedule','D02');
  await expect(page.locator('#location')).toHaveText('D02 · Briefing');
  await page.selectOption('#schedule','D09');
  await expect(page.locator('#floor')).toHaveValue('9');
  await expect(page.locator('#level')).toContainText('158 m from stern · 7 m deck spacing');
  await capture('bridge');
  await view('stack');
  await expect(page.locator('#schedule')).toHaveValue('D09');
  await view('propulsion');
  await page.locator('[data-g="8"]').click();
  await expect(page.locator('#burn-g')).toHaveValue('8');
  await capture('propulsion');
  await page.locator('[data-g="0"]').click();
  await expect(page.locator('#burn-g')).toHaveValue('0');
  await view('pdc');
  await expect(page.locator('#pdc-marks button')).toHaveCount(12);
  await capture('pdc');
  for (let i=1;i<=12;i++) await page.selectOption('#pdc-station',String(i));
  await page.click('#pdc-all');
  await view('night');
  await page.click('#exterior');
  await expect(page.locator('[data-view=overview]')).toHaveAttribute('aria-pressed', 'true');
  await page.goto(url.href + '#section');
  await page.locator('#annotations a[href="#plan/D09"]').click();
  await expect(page.locator('#floor')).toHaveValue('9');
  for (const [zone, metres] of zones) {
    await page.goto(url.href + '#section/' + zone);
    await expect(slice).toHaveValue(String(metres));
  }
  await page.goto(url.href + '#propulsion/8');
  await expect(page.locator('#burn-g')).toHaveValue('8');
  await page.goto(url.href + '#bay/separated');
  await expect(deploy).toHaveText('Return to bay');
  await page.goto(url.href + '#overview/wireframe');
  await expect(wireframe).toHaveAttribute('aria-pressed', 'true');
  await wireframe.click();
  await page.click('#exterior');

  for (const [width, height] of [[375, 700], [390, 800], [320, 480], [740, 370]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['overview', 'railgun', 'bay', 'airframe', 'skiff-plan', 'skiff-mount', 'boat', 'cabin', 'landing', 'section', 'plan', 'propulsion', 'pdc']) {
      await view(name);
      if (name === 'section') await axis('transverse').click();
      const size = await page.locator('html').evaluate(el => [el.scrollWidth, el.scrollHeight]);
      assert.deepEqual(size, [width, height], `${name} overflows at ${width}×${height}`);
      assert.ok((await canvas.boundingBox()).height > 120, `${name} canvas at ${width}×${height}`);
    }
  }
  await page.goto(new URL('./gallery.html', import.meta.url).href);
  const tiles = page.locator('.tile');
  await expect(tiles).toHaveCount(175);
  await tiles.locator('img').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = 'eager';
    return image.decode();
  })));
  for (const [width, height] of [[320,480],[1440,900]]) {
    await page.setViewportSize({width,height});
    await tiles.first().click();
    await expect(page.locator('#inspect')).toHaveAttribute('href','index.html#overview');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#caption')).toContainText('175 / 175');
    await page.click('#next');
    await expect(page.locator('#download')).toHaveAttribute('href','views/carrier.jpg');
    assert.equal(await page.locator('html').evaluate(el => el.scrollWidth),width);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog')).toBeHidden();
    await tiles.filter({has:page.locator('img[src="views/skiff-turnaround.jpg"]')}).click();
    await expect(page.locator('#inspect')).toHaveAttribute('href','index.html#airframe');
    await expect(page.locator('#download')).toHaveAttribute('href','views/skiff-turnaround.jpg');
    await expect(page.locator('#full')).toHaveAttribute('src','views/skiff-turnaround.jpg');
    await page.keyboard.press('Escape');
  }
  for (const [file, route] of [
    ['skiff-overlay','index.html#boat'],
    ['goliath-turnaround','goliath.html'], ['goliath-film','goliath.html'],
    ['goliath-wearer','goliath.html#helmet'],
    ['goliath-helmet','goliath.html#helmet'], ['goliath-pack','goliath.html#pack'],
    ['goliath-thrusters','goliath-review.html#thrusters'],
    ['goliath-spine','goliath.html#spine'],
    ['goliath-wrist','goliath.html#wrist'],
    ['goliath-vest','goliath.html#vest'],
    ['goliath-rifle','goliath.html#rifle'],
    ['goliath-kneel','goliath.html#kneel'],
    ['goliath-reload','goliath.html#reload'],
    ...['directorate','dispatch'].map(file => [file,'goliath-range.html#earth']),
    ...['mosquito-seats','unn-crossway','unn-support','unn-medical','unn-command'].map(file => [file,'goliath-range.html#ship']),
    ['goliath-range','goliath-range.html#earth'], ['goliath-visor','goliath-range.html#ship'],
    ['goliath-worn','&deck=13&station=goliath'],
    ['skiff-marine-cabin','index.html#cabin'], ['skiff-profile','index.html#airframe/stowed'], ['skiff-beam','index.html#skiff-plan'], ['skiff-flight-deck','index.html#boat'],
    ['airframe','index.html#airframe'], ['cabin','index.html#cabin'], ['railgun','index.html#railgun'],
    ['spine','&deck=19&station=spine'], ['switchyard','&deck=20&station=switchyard'],
    ['life-plan','index.html#plan/D08'], ['life-support','&deck=8&station=air'],
    ...['crossing','service','samples','supplies','filters','reserve'].map(station => ['life-'+station,'&deck=8&station='+station]),
    ['medical-plan','index.html#plan/D07'], ['icu','&deck=7&station=icu'],
    ['waiting','&deck=7&station=waiting'], ['triage','&deck=7&station=triage'],
    ['sterile-supply','&deck=7&station=sterile%20supply'], ['crossing','&deck=7&station=crossing'], ['service','&deck=20&station=service'],
    ['recovery','&deck=7&station=recovery'], ['aid-station','&deck=19&station=aid%20station'],
    ...[21,22,23,24,25].map(deck => ['aboard-d'+deck, '&aboard=walk&deck='+deck]),
    ['power-feeds','index.html#section/power'], ['stores-plan','index.html#plan/D19'], ['power-plan','index.html#plan/D23'],
    ...inspectors.map(([zone,,photo]) => [photo,'index.html#section/'+zone]),
    ['freshwater','index.html#section/water'],['water-bank','index.html#section/water1'],
    ['trainer-hull','index.html#trainer/hull'], ['boarding-trainer','index.html#trainer'],
    ['tracking','&deck=1&station=tracking'], ['diagnostics','&deck=1&station=diagnostics'],
    ['filters','index.html#section/filters'], ['prep-plan','index.html#section/prep'],
    ['flight-control','index.html#section/flight'], ['flight-plan','index.html#plan/D01'],
    ['avionics','&aboard=walk&deck=1'], ['briefing','&aboard=walk&deck=2'],
    ['bridge','index.html#plan/D09'], ['aboard','&aboard=walk&deck=9'],
    ...[17,13,9].flatMap(deck => ['hall','exercises','chariot'].map(station => [station+'-'+deck, '&deck='+deck+'&station='+station])),
    ['test-bench','&deck=13&station=test%20bench'], ['prep','&deck=13&station=prep'], ['boarding','&deck=13&station=boarding'],
    ['chariot-flight-deck','&deck=13&station=chariot'],
    ...['watch','operations','capsule','flight','helm','navigator','director'].map(station =>
      [station === 'watch' ? 'gallery-watch' : station === 'flight' ? 'pilot' : station, '&deck=9&station='+station]),
  ]) {
    await tiles.filter({has:page.locator(`img[src="views/${file}.jpg"]`)}).click();
    assert.ok((await page.locator('#inspect').getAttribute('href')).endsWith(route), file);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
