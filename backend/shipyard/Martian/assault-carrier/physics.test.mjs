// Run after node physics.mjs. Exercise the generated file with the network disabled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import layout from './layout.json' with { type: 'json' };

test('the standalone guide works offline from phone to desktop', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) errors.push(request.url());
  });
  await page.goto(new URL('./flight-physics.html', import.meta.url).href);
  const read = id => page.locator('#' + id).textContent();
  const number = async id => Number((await read(id)).replaceAll(',', ''));
  const trace = () => page.locator('#nozzle').getAttribute('points');
  const original = await trace();
  assert.ok(original);
  assert.equal(await number('dv'), 6778.36);
  for (const width of [1440, 940, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  assert.equal(await read('manifest'), '430 crew and 120 Marines (12 in Force Recon)');
  assert.equal(await number('personnel'), 55);
  const initial = await number('startMass');
  assert.equal(initial, 120027.4);
  assert.equal(await number('departureMass'), initial);
  assert.equal(await number('capacity'), 31972.4);
  assert.equal(await number('buffers'), 4567.5);
  assert.equal(await number('departureThrust'), 9.417);
  assert.equal(await number('used'), 2515.73);
  assert.equal(await number('force'), 9.219);
  assert.ok(await number('peak') < 1250);
  assert.equal(await read('ringStations'), '30.475 and 49.025');
  assert.equal(await number('ringRating'), 82.5);
  assert.equal(await number('plantRating'), 165);
  assert.equal(await read('ringOutput'), '77.635 PW');
  assert.equal(await number('com'), 105.16);

  // The 265 m hull occupies 600 drawing units. The boats stay 22 m long.
  assert.ok((await read('launch')).includes(`${layout.dropshipWidthM} m wide`));
  const section = await page.evaluate(() => {
    const transform = id => document.getElementById(id).transform.baseVal.getItem(0).matrix;
    const boat = document.getElementById('boat');
    const spare = document.getElementById('spare');
    const centre = new DOMPoint(0, boat.getBBox().height / 2).matrixTransform(spare.transform.baseVal.consolidate().matrix);
    return {
      station: (transform('datum').e - 20) * 265 / 600,
      boatLength: boat.getBBox().height * boat.transform.baseVal.getItem(1).matrix.d * 265 / 600,
      spareY: (130 - centre.y) * 265 / 600,
      spareZ: (centre.x - 20) * 265 / 600,
      rings: [...document.querySelectorAll('#rings circle')].map(c => c.cx.baseVal.value),
      floors: document.getElementById('serviceDecks').getAttribute('d').match(/M/g).length,
    };
  });
  assert.ok(Math.abs(section.station - await number('com')) < .006);
  assert.ok(Math.abs(section.boatLength - 22) < .001);
  assert.ok(Math.abs(section.spareY - layout.reserveChariotM[1]) < .001);
  assert.ok(Math.abs(section.spareZ - layout.reserveChariotM[2]) < .001);
  assert.deepEqual(section.rings, [89, 89, 131, 131]);
  assert.equal(section.floors, 5);
  assert.equal(await page.locator('[data-drop]').count(), 3);
  const seals = await page.locator('use[href="#dockSeal"]').evaluateAll(nodes => nodes.map(el => el.x.baseVal.value));
  assert.equal(seals.length, 3);
  for (let i = 1; i <= 3; i++) {
    const x = Number(await page.getAttribute('#lander' + i, 'x'));
    const station = layout.dropshipStations[i - 1] * layout.lengthM / layout.referenceLengthM;
    assert.ok(Math.abs((x - 20) * layout.lengthM / 600 - station) < .001);
    assert.ok(Math.abs(x - seals[i - 1]) < .001);
    assert.ok((await read('launch')).includes(station.toFixed(2)));
    await page.click('[data-drop="' + i + '"]');
    assert.equal(await number('startMass'), initial - 300 * i);
    assert.equal(await page.getAttribute('#lander' + i, 'opacity'), '.12');
  }
  assert.equal(await page.locator('#spare').evaluate(el => getComputedStyle(el).opacity), '1');
  await page.click('[data-g="0"]');
  assert.equal(await number('dv'), 0);
  assert.equal(await number('used'), 0);
  assert.equal(await read('ringOutput'), '5 MW');
  // The two banks drain toward distinct aft faces at the same fractional rate.
  const levels = page.locator('#tanks .level');
  assert.equal(await levels.count(), 8);
  for (const percent of [100, 50, 0]) {
    await page.fill('#fuel', String(percent));
    const bars = await levels.evaluateAll(nodes => nodes.map(r => [r.x.baseVal.value,r.y.baseVal.value,r.width.baseVal.value]));
    assert.equal(new Set(bars.map(([x,y]) => [x,y].join())).size, 8);
    bars.forEach(([x,y,width],i) => {
      const main = i < layout.tankAxes.length, scale = 600 / layout.referenceLengthM;
      if (main) {
        const top = layout.tankAxes[i][1] + (i % 2 ? 0 : layout.tankRadiusM);
        assert.ok(Math.abs(y - (130 - top * scale)) < .001);
      }
      assert.ok(Math.abs(x - 20 - scale * (main ? layout.tankAftM : layout.nacelleTank.aftM)) < .001);
      assert.ok(Math.abs(width - scale * (main ? layout.tankLengthM : layout.nacelleTank.lengthM) * percent / 100) < .001);
    });
  }
  await page.click('[data-g="8"]');
  await page.fill('#fuel', '0.1');
  assert.equal(await number('propellant'), 0);
  assert.match(await read('status'), /Tanks empty after/);
  assert.notEqual(await trace(), original);
  await page.fill('#fuel', '0');
  assert.equal(await number('dv'), 0);
  await page.click('#reset');
  assert.equal(await number('startMass'), initial);
  assert.equal(await trace(), original);

  // Scirocco applies 1 MN on each side of a 209.35 m arm for ten seconds.
  assert.equal(await number('pulseForce'), 2000);
  assert.equal(await number('pulseTorque'), 209.35);
  assert.equal(await number('pulseImpulse'), 20000);
  assert.equal(await number('pulseBaseline'), 62.5);
  assert.equal(await number('pulseFlow'), 6.25);
  assert.equal(await number('pulseUsed'), 62.5);
  assert.equal(await number('pulsePower'), 32);
  assert.equal(await number('pulseInput'), 33.684);
  assert.equal(await read('outlet'), '1.325 m');
  assert.equal(await read('sampleLight'), '56.1%');
  await page.fill('#sampleRange', '0');
  assert.equal(await read('sampleLight'), '100.0%');
  await page.fill('#sampleRange', '3');
  assert.equal(await read('sampleLight'), '22.8%');
  await page.fill('#sampleRange', '7.95');
  assert.equal(await read('sampleLight'), '5.2%');
  assert.equal(await read('sampleAt'), '7.95 m');
  assert.equal(await number('pulseEnergy'), 320);
  await page.selectOption('#pulseAxis', 'Roll');
  assert.equal(await number('pulseTorque'), 49.025);
  await page.fill('#pulseFraction', '50');
  await page.fill('#pulseSeconds', '20');
  assert.equal(await number('pulseTorque'), 24.513);
  assert.equal(await number('pulsePower'), 16);
  assert.equal(await number('pulseEnergy'), 320);
  assert.equal(await number('pulseUsed'), 62.5);
  for (const [name, arm] of [['Hyperion', 135], ['Pavonis', 106.15], ['Acheron', 106.15], ['Kite', 13]]) {
    await page.selectOption('#pulseShip', { label: name });
    assert.equal(await read('pulseArm'), arm + ' m');
    assert.match(await read('pulseSummary'), new RegExp(name));
  }
  await page.selectOption('#pulseAxis', 'Yaw');
  assert.equal(await read('pulseArm'), '45.96 m');
  await page.fill('#pulseFraction', '1');
  await page.fill('#pulseSeconds', '0.1');
  assert.ok(await number('pulseUsed') > 0);
  await page.fill('#pulseFraction', '0');
  assert.equal(await number('pulseUsed'), 0);
  assert.equal(await number('pulseEnergy'), 0);
  await page.click('#pulseReset');
  assert.equal(await number('pulseTorque'), 209.35);
  assert.equal(await number('pulseEnergy'), 320);
  assert.equal(await trace(), original);
  assert.deepEqual(errors, []);
});
