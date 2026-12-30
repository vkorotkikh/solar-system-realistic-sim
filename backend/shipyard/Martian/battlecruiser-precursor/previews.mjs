// Exercise the self-contained viewer and render the shipyard stills.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

// A ship argument limits the files written while still checking both viewers.
const only = process.argv[2];
if (only && !['ascraeus', 'pavonis'].includes(only)) throw Error('Unknown ship ' + only);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  const url = new URL('./index.html', import.meta.url);
  const button = name => page.locator('[data-view="' + name + '"]');
  async function selected(name) {
    await page.locator('[data-view="' + name + '"][aria-pressed=true]').waitFor();
  }
  const axis = name => page.locator('[data-axis="' + name + '"]');
  const slice = page.locator('#slice');
  const magazine = page.locator('[data-zone=magazine]');
  async function capture(still) {
    if (only && !(await page.locator('[data-ship="' + only + '"][aria-pressed=true]').count())) return;
    const path = fileURLToPath(new URL('./views/' + still + '.jpg', import.meta.url));
    await page.mouse.move(0, 0);
    await page.screenshot({ path, quality: 92 });
  }
  async function view(name, still, part) {
    await button(name).click();
    await selected(name);
    if (still) await capture(still);
    if (part) {
      await page.locator('canvas').click();
      assert.equal(await page.locator('output').textContent(), part);
    }
  }

  async function checkPorts(hash, tab, still) {
    await page.getByRole('button', { name: 'Gun close-up' }).click();
    await page.waitForURL('**#' + hash);
    await selected(tab);
    const ports = page.locator('#shutters');
    assert.equal(await ports.textContent(), 'Open gun ports');
    // Keep the changing button label outside the sample of the gun itself.
    const {x, y, width, height} = await page.locator('canvas').boundingBox();
    const sample = () => page.screenshot({clip: {x, y: y+80, width, height: height-80}});
    await page.mouse.move(0, 0);
    const closed = await sample();
    await ports.click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    assert.equal(await ports.textContent(), 'Close gun ports');
    assert.ok(!closed.equals(await sample()), 'The shutters should visibly move');
    if (still) await capture(still);
    await page.locator('#reset').click();
    assert.equal(await ports.textContent(), 'Open gun ports');
  }

  await page.goto(url.href);
  await view('quarter', 'quarter', 'Armored keel');
  await view('rails', 'rails');
  const aft = page.getByRole('button', { name: 'Aft clearance' });
  assert.equal(await aft.isVisible(), false);
  const pdcs = page.getByRole('button', { name: 'Deckhouse PDCs' });
  assert.equal(await pdcs.isVisible(), false);
  await checkPorts('ports', 'rails', 'ports');
  await view('bow');
  await page.getByRole('button', {name: 'Dorsal turret'}).click();
  await page.waitForURL('**#turret');
  await selected('bow');
  await capture('turret');
  await view('bow');
  await page.locator('#underbow-angle').click();
  await page.waitForURL('**#underbow');
  await capture('underbow');
  await view('stern', 'stern');
  await page.getByRole('button', {name: 'Aft hull'}).click();
  await page.waitForURL('**#plant');
  await capture('aft-hull');
  await view('profile');
  await page.goto(url.href + '#pods');
  await selected('wings');
  await view('wings', null, 'Port wing');
  await view('section', 'section', 'Pressure decks and twin lifts');
  assert.equal(new URL(page.url()).hash, '#section');
  assert.equal(await magazine.isVisible(), false);
  assert.equal(await axis('longitudinal').getAttribute('aria-pressed'), 'true');
  await slice.press('ArrowRight');
  assert.equal(await slice.inputValue(), '0.5');
  // Keep the same longitudinal close-up when comparing the two hulls.
  const scale = () => page.locator('#scale').evaluate(el => el.style.width);
  const initial = await scale();
  await page.locator('canvas').hover();
  await page.mouse.wheel(0, -240);
  await page.waitForFunction(w => document.querySelector('#scale').style.width !== w, initial);
  const zoomed = await scale();
  await page.locator('[data-ship=ascraeus]').click();
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  assert.equal(await scale(), zoomed);
  assert.equal(await slice.inputValue(), '0.5');
  await slice.press('End');
  assert.equal(await slice.inputValue(), '85');
  await page.locator('[data-ship=pavonis]').click();
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  assert.equal(await slice.inputValue(), '76');
  assert.equal(await scale(), zoomed);
  await page.locator('#reset').click();
  assert.equal(await slice.inputValue(), '0');
  await axis('transverse').click();
  await capture('transverse');
  // A cabin visible through the cut must win over the clipped bow and hull.
  const canvas = page.locator('canvas');
  const { width, height } = await canvas.boundingBox();
  await canvas.click({ position: { x: width / 2 - height * .135, y: height * .395 } });
  assert.match(await page.locator('output').textContent(), /Crew quarters/);
  assert.equal(await slice.inputValue(), '261.5');
  await slice.press('ArrowLeft');
  assert.equal(await slice.inputValue(), '261');
  for (const [zone, station] of [['plant','66'], ['tanks','82'], ['ops','293'], ['cargo','217'], ['crew','261.5']]) {
    await page.locator('[data-zone=' + zone + ']').click();
    assert.equal(await slice.inputValue(), station);
    if (zone === 'cargo') await capture('cargo');
  }
  await page.locator('[data-ship=ascraeus]').click();
  await page.waitForURL('**#acheron/section/crew');
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  assert.equal(await page.title(), 'Acheron · Martian Shipyard');
  assert.equal(await axis('transverse').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-zone=cargo]').isVisible(), false);
  // Bookmarks for the two transverse cuts through the buried cell.
  for (const [zone, station] of [['ops','293'], ['crew','261.5']]) {
    await page.goto(url.href + '#acheron/section/' + zone);
    await page.locator('[data-zone=' + zone + '][aria-pressed=true]').waitFor();
    assert.equal(await slice.inputValue(), station);
    if (zone === 'crew') await capture('acheron-crew');
  }
  await page.goto(url.href + '#acheron/section');
  await page.reload();
  await selected('section');
  assert.equal(await axis('longitudinal').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#section');
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  await view('compare');
  assert.equal(await slice.isVisible(), false);
  await page.locator('figure img').waitFor();
  assert.equal(await page.locator('figure img').evaluate(img => img.naturalWidth), 2000);
  await page.locator('#reset').click();
  await selected('quarter');

  // Historical bookmarks open the renamed ship. New links use #acheron.
  await page.goto(url.href + '#ascraeus');
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  assert.equal(await page.title(), 'Acheron · Martian Shipyard');
  assert.equal(await button('rails').isVisible(), false);
  await view('quarter', 'ascraeus');
  await view('profile');
  const camera = page.locator('#preset');
  for (const id of ['turret', 'doorsopen', 'nose']) {
    await camera.selectOption(id);
    await page.waitForURL('**#acheron/' + id);
    if (id !== 'turret') assert.equal(await page.locator('#doors input').inputValue(), id === 'nose' ? '0' : '100');
  }
  await view('wings', 'wings', 'Port wing');
  const angle = page.locator('#detail-angle');
  await angle.click();
  await page.waitForURL('**#acheron/span');
  await page.getByRole('button', {name: 'Port close-up'}).waitFor();
  await capture('ascraeus-plan');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#span');
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  await capture('wing-plan');
  await page.getByRole('button', {name: 'Cargo dock'}).click();
  await page.waitForURL('**#dock');
  await selected('wings');
  await capture('dock');
  await page.getByRole('button', {name: 'Stow the collar'}).click();
  await page.waitForURL('**#stowed');
  await page.getByRole('button', {name: 'Run the collar out'}).click();
  await page.waitForURL('**#dock');
  await page.getByRole('button', {name: 'Port close-up'}).click();
  await page.waitForURL('**#wings');
  await page.getByRole('button', {name: 'Launch bay'}).click();
  await page.waitForURL('**#launchers');
  await capture('launchers');
  await page.locator('[data-ship=ascraeus]').click();
  await page.waitForURL('**#acheron/edge');
  await page.locator('[data-ship=ascraeus][aria-pressed=true]').waitFor();
  await selected('wings');
  await capture('acheron-edge');
  await page.getByRole('button', {name: 'Port close-up'}).click();
  await page.waitForURL('**#acheron/wings');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#wings');
  await angle.click();
  await page.waitForURL('**#span');
  await page.locator('[data-ship=pavonis][aria-pressed=true]').waitFor();
  await angle.click();
  await page.waitForURL('**#wings');
  await page.goto(url.href + '#ascraeus/pods');
  await selected('wings');
  await view('bow', null, 'Missile bank');
  await page.getByRole('button', {name: 'Bow detail'}).click();
  await page.waitForURL('**#acheron/sensors');
  await selected('bow');
  const covers = page.getByRole('button', {name:'Open missile covers'});
  const stroke = page.getByRole('slider', {name:'Missile cover travel'});
  await capture('acheron-closed');
  await covers.click();
  await page.waitForFunction(() => document.querySelector('#doors input').value === '100');
  await capture('bow-detail');
  await stroke.fill('50');
  assert.equal(await stroke.getAttribute('aria-valuetext'), '50%, swing');
  await page.mouse.click(1, 1);
  await capture('acheron-opening');
  await page.getByRole('button', {name:'Swing arms'}).click();
  await page.waitForURL('**#acheron/arms');
  await page.waitForFunction(() => document.querySelector('#doors input').value === '100');
  assert.match(await page.locator('footer strong').textContent(), /^Swing arms/);
  await capture('acheron-arms');
  // Reverse in the page as soon as the closing stroke is visible, even on slow renderers.
  await page.getByRole('button', {name:'Close missile covers'}).click();
  const reversed = await page.waitForFunction(() => {
    const travel = document.querySelector('#doors input').valueAsNumber;
    if (travel === 100) return false;
    document.querySelector('#shutters').click();
    return {travel};
  });
  assert.ok((await reversed.jsonValue()).travel > 0, 'Reverse before the covers close');
  await page.waitForFunction(() => document.querySelector('#doors input').value === '100');
  assert.equal(await stroke.getAttribute('aria-valuetext'), '100%, open');
  await page.getByRole('button', {name:'Sensor array'}).click();
  await page.waitForURL('**#acheron/optics');
  assert.equal(await stroke.inputValue(), '100');
  await capture('acheron-optics');
  const optics = await canvas.boundingBox();
  const metresPerPixel = Math.max(71/optics.width, 27/optics.height);
  for (const [x,side] of [[-13.8,'Port'], [0,'Center'], [13.8,'Starboard']]) {
    await canvas.click({ position: { x: optics.width/2 + x/metresPerPixel, y: optics.height/2 } });
    assert.equal(await page.locator('output').textContent(), side + ' sensor bank');
  }
  await page.getByRole('button', {name:'Mandibles'}).click();
  await page.waitForURL('**#acheron/mandibles');
  await page.locator('#jaw-angle').waitFor({state:'hidden'});
  assert.equal(await stroke.inputValue(), '100');
  await capture('acheron-mandibles');
  await page.getByRole('button', {name:'Bow PDCs'}).click();
  await page.waitForURL('**#acheron/foredeck');
  await page.locator('#reset').click();
  assert.equal(await stroke.inputValue(), '0');
  await capture('acheron-foredeck');
  await page.getByRole('button', {name:'Bow detail'}).click();
  await page.waitForURL('**#acheron/sensors');
  await page.getByRole('button', {name: 'Head-on view'}).click();
  await page.waitForURL('**#acheron/bow');
  await page.locator('#underbow-angle').click();
  await page.waitForURL('**#acheron/underbow');
  await selected('bow');
  await capture('acheron-underbow');
  const chin = await canvas.boundingBox();
  const chinScale = Math.max(111/chin.width, 93/chin.height);
  for (const [row, x, up] of [['forward', 10.5, 19.3], ['outer', 16.7, -1.1], ['aft', 6.7, -21.5]]) {
    for (const side of [-1, 1]) {
      const position = { x: chin.width/2 + side*x/chinScale, y: chin.height/2 - up/chinScale };
      await canvas.click({ position });
      const label = (side < 0 ? 'Port ' : 'Starboard ') + row + ' underbow PDC';
      assert.equal(await page.locator('output').textContent(), label);
    }
  }
  await view('stern', 'acheron-stern');
  await page.getByRole('button', {name: 'Aft hull'}).click();
  await page.waitForURL('**#acheron/plant');
  await page.getByRole('button', {name: 'Thrusters'}).click();
  await page.waitForURL('**#acheron/thrusters');
  await selected('stern');
  await capture('acheron-thrusters');
  await page.getByRole('button', { name: 'Nacelle armor' }).click();
  await page.waitForURL('**#acheron/nacelles');
  await selected('stern');
  await capture('acheron-nacelles');
  await view('ventral', null, 'Ventral 1');
  await view('battery', 'battery', 'Superstructure');
  assert.equal(new URL(page.url()).hash, '#acheron/battery');
  await page.reload();
  await selected('battery');
  const back = page.getByRole('button', { name: 'Dorsal battery' });
  const turn = id => page.getByRole('slider', {name: 'Dorsal ' + id + ' traverse'});
  for (const [label,hash,next,still] of [
    ['Superstructure','house','Aft quarter','acheron-house'],
    ['Aft quarter','houseAft','Forward quarter','acheron-house-aft'],
    ['Forward quarter','houseFore','Port side','acheron-house-fore'],
  ]) {
    await page.getByRole('button', {name:label, exact:true}).click();
    await page.waitForURL('**#acheron/' + hash);
    await page.getByRole('button', {name:next, exact:true}).waitFor();
    await selected('battery');
    assert.ok(await turn(2).isVisible());
    assert.ok(!await turn(1).isVisible());
    await capture(still);
    const armor = page.locator('#armor-layer');
    assert.equal(await armor.textContent(), 'Show Kevlar');
    if (hash === 'house') {
      // Pick the same spot on the sloping face with the outer sheet on and off.
      const {width, height} = await canvas.boundingBox();
      const scale = Math.max(106/width, 70/height);
      const position = {x:width/2-9.6/scale, y:height/2+1.65/scale};
      await canvas.click({position});
      assert.equal(await page.locator('output').textContent(), 'Deckhouse outer plate');
      await turn(2).fill('-25');
      await armor.click();
      assert.equal(await armor.textContent(), 'Fit plate');
      assert.equal(await turn(2).inputValue(), '-25');
      assert.equal(await page.locator('output').textContent(), '');
      await capture('acheron-kevlar');
      await canvas.click({position});
      assert.equal(await page.locator('output').textContent(), 'Kevlar blankets');
      await armor.click();
      assert.equal(await turn(2).inputValue(), '-25');
      await canvas.click({position});
      assert.equal(await page.locator('output').textContent(), 'Deckhouse outer plate');
      await armor.click();
      await page.locator('#reset').click();
      assert.equal(await armor.textContent(), 'Show Kevlar');
      assert.equal(await turn(2).inputValue(), '0');
    } else if (hash === 'houseAft') {
      await armor.click(); // The next angle should restore the plate.
    }
  }
  await back.click();
  await turn(1).waitFor();
  await turn(2).fill('180');
  await turn(1).fill('-30');
  assert.equal(await turn(2).getAttribute('aria-valuetext'), '180 degrees');
  await page.locator('#reset').click();
  for (const id of [1,2]) assert.equal(await turn(id).inputValue(), '0');
  await page.locator('#cage-angle').click();
  await page.waitForURL('**#acheron/cage');
  await back.waitFor();
  await capture('acheron-cage');
  await back.click();
  await page.waitForURL('**#acheron/battery');
  await aft.click();
  await page.waitForURL('**#acheron/aft');
  await back.waitFor();
  await selected('battery');
  await capture('acheron-aft');
  const profile = await canvas.boundingBox();
  await canvas.click({ position: { x: profile.width * .89, y: profile.height * .18 } });
  assert.equal(await page.locator('output').textContent(), 'Dorsal 2');
  await page.getByRole('button', { name: 'Aft spine' }).click();
  await page.waitForURL('**#acheron/spine');
  await selected('battery');
  await capture('acheron-spine');
  await back.click();
  await page.waitForURL('**#acheron/battery');
  await pdcs.click();
  await page.waitForURL('**#acheron/pdcs');
  await back.waitFor();
  await selected('battery');
  await capture('acheron-pdcs');
  // Pick all four guns visible from this side of the deckhouse.
  const deck = await canvas.boundingBox();
  for (const [x, y, part] of [
    [.24, .391, 'Port aft PDC'], [.562, .439, 'Port forward PDC'],
    [.151, .773, 'Port lower aft PDC'], [.569, .837, 'Port lower forward PDC'],
  ]) {
    await canvas.click({ position: { x: deck.width * x, y: deck.height * y } });
    assert.equal(await page.locator('output').textContent(), part);
  }
  await back.click();
  await page.waitForURL('**#acheron/battery');
  await pdcs.waitFor();
  await page.getByRole('button', {name: 'Magazine cutaway'}).click();
  await page.waitForURL('**#acheron/section/magazine');
  await selected('section');
  assert.equal(await magazine.getAttribute('aria-pressed'), 'true');
  assert.equal(await axis('transverse').getAttribute('aria-pressed'), 'true');
  assert.equal(await slice.inputValue(), '262');
  await capture('acheron-magazine');
  await page.getByRole('button', {name:'Carousel plan'}).click();
  await page.waitForURL('**#acheron/section/carousel');
  assert.equal(await slice.inputValue(), '41.5');
  assert.equal(await turn(2).isVisible(), false);
  await capture('acheron-carousel');
  const carrier = page.getByRole('slider', {name:'Ammunition carousel'});
  await carrier.fill('45');
  await slice.fill('31.5');
  await page.locator('#reset').click();
  assert.equal(await slice.inputValue(), '41.5');
  assert.equal(await carrier.inputValue(), '0');
  await page.getByRole('button', {name:'Turret section'}).click();
  await turn(2).fill('70');
  await turn(2).fill('0');
  await slice.press('ArrowRight');
  await page.locator('#reset').click();
  assert.equal(await slice.inputValue(), '262');
  await page.locator('[data-zone=crew]').click();
  assert.equal(await magazine.getAttribute('aria-pressed'), 'false');
  assert.equal(await slice.inputValue(), '261.5');
  assert.equal(new URL(page.url()).hash, '#acheron/section/crew');
  await page.reload();
  await selected('section');
  assert.equal(await slice.inputValue(), '261.5');
  await magazine.click();
  assert.equal(new URL(page.url()).hash, '#acheron/section/magazine');
  await view('battery');
  // The cover controls belong to the missile banks, never the railguns.
  await page.getByRole('button', {name: 'Gun close-up'}).click();
  await page.waitForURL('**#acheron/ports');
  await selected('battery');
  assert.equal(await page.locator('#shutters').isVisible(), false);
  await capture('ascraeus-ports');
  await page.locator('[data-ship=pavonis]').click();
  await page.waitForURL('**#ports');
  await selected('rails');
  assert.equal(await page.locator('#shutters').textContent(), 'Open gun ports');
  await view('quarter');

  for (const [width, height] of [[375, 700], [320, 480], [568, 320], [740, 370]]) {
    await page.setViewportSize({ width, height });
    for (const id of ['pavonis', 'ascraeus']) {
      await page.locator('[data-ship=' + id + ']').click();
      await page.locator('[data-ship=' + id + '][aria-pressed=true]').waitFor();
      await selected('quarter');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await view('section');
      await axis('transverse').click();
      if (id === 'ascraeus') {
        await magazine.click();
        assert.equal(await slice.inputValue(), '262');
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await page.locator('canvas').evaluate(canvas => canvas.clientHeight) > 120);
      if (id === 'ascraeus') {
        await view('battery');
        await aft.click();
        await page.waitForURL('**#acheron/aft');
        await page.locator('#spine-angle').click();
        await page.waitForURL('**#acheron/spine');
        await selected('battery');
        await back.waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await back.click();
        await page.waitForURL('**#acheron/battery');
        await pdcs.click();
        await page.waitForURL('**#acheron/pdcs');
        await back.waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await page.getByRole('button', {name: 'Magazine cutaway'}).click();
        await page.waitForURL('**#acheron/section/magazine');
        await selected('section');
      }
      await view('bow');
      await page.locator('#underbow-angle').click();
      await page.waitForURL('**#' + (id === 'pavonis' ? '' : 'acheron/') + 'underbow');
      await view('stern');
      await view('quarter');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
