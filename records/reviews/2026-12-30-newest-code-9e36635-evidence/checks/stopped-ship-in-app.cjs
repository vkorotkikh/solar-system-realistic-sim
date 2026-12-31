// Item 1 of #200 in the running app: Autopilot to Low Mars orbit, Retrograde at 1 g, and Level off about two minutes of flight (two seconds at 60x) after the ship stands still.
// Usage: BASE=http://127.0.0.1:4173 node stopped-ship-in-app.cjs on|off     (Thrust assist on or off; needs Playwright and a served build)
const { chromium } = require('playwright');
const base = process.env.BASE ?? 'http://127.0.0.1:4173', assist = process.argv[2] !== 'off', late = 120;
const log = (...a) => console.log(`assist ${assist ? 'on ' : 'off'}`, ...a);
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 620 } })).newPage(); page.setDefaultTimeout(30000);
  await page.route(u => u.origin !== new URL(base).origin && u.protocol.startsWith('http'), r => r.abort());
  await page.goto(base + '/?flight=hyperion&view=pilot&renderScale=0.5&maxPixelRatio=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /\d/.test(document.getElementById('flight-elapsed')?.textContent ?? ''), null, { timeout: 40000 });
  // Only the app's own controls are used. They are pressed from inside the page, so a slow frame adds no delay.
  await page.evaluate(() => {
    window.text = id => document.getElementById(id)?.textContent.trim().replace(/\s+/g, ' ') ?? '';
    window.num = id => parseFloat(text(id).replace(/,/g, ''));
    window.secs = () => { const m = text('flight-elapsed').match(/(\d+):(\d+):(\d+)$/); return +m[1] * 3600 + +m[2] * 60 + +m[3]; };
    window.press = id => { const p = document.getElementById('control-panel'), was = p.inert; p.inert = false; document.getElementById(id).click(); p.inert = was; };
    window.pick = (id, v) => { const s = document.getElementById(id); s.value = v; for (const e of ['input', 'change']) s.dispatchEvent(new Event(e, { bubbles: true })); };
  });
  const read = () => page.evaluate(() => Object.fromEntries(['elapsed', 'speed', 'altitude', 'spin', 'live-g', 'state', 'nav-phase'].map(id => [id, text('flight-' + id)])));
  const until = async (test, ms) => { const w = Date.now(); let s; while (Date.now() - w < ms) { s = await read(); if (test(s)) break; await page.waitForTimeout(150); } return s; };
  await page.evaluate(() => { pick('flight-target', 'Mars'); pick('flight-orbit-choice', 'low'); pick('flight-rate', '600'); press('flight-autopilot'); });
  log('Low orbit:', JSON.stringify(await until(s => /established/i.test(s['nav-phase']), 25000)));
  await page.evaluate(([assist, late]) => {
    pick('flight-rate', '60'); if (!assist) press('pilot-mix'); pick('flight-heading', 'retrograde'); pick('flight-acceleration', '1');
    const n = window.notes = { burnFrom: secs(), slowest: Infinity };
    (function tick() {
      const v = num('flight-speed'); if (!n.stopped && v > n.slowest && n.slowest < .3) n.stopped = secs(); n.slowest = Math.min(n.slowest, v);
      if (!n.stopped || secs() < n.stopped + late) return requestAnimationFrame(tick);
      n.pressed = secs(); n.spin = text('flight-spin'); n.altitude = text('flight-altitude'); press('flight-level');
    })();
  }, [assist, late]);
  await page.waitForFunction(() => window.notes.pressed, null, { timeout: 30000 });
  const n = await page.evaluate(() => window.notes); log('Level off pressed:', JSON.stringify(n));
  let most = 0; const end = await until(s => { most = Math.max(most, parseFloat(s['live-g']) || 0); return /impact/i.test(s.state) || /complete/i.test(s['nav-phase']); }, 30000);
  log(`${((await page.evaluate(() => secs()) - n.pressed) / 60).toFixed(1)} minutes later, most thrust seen ${most} g:`, JSON.stringify(end));
  await browser.close();
})().catch(e => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
