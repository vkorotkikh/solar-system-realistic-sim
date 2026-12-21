// Capture the local model and five point defence angles, with no external assets.
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const output = name => join(import.meta.dirname, 'views', name + '.png');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const ctx = await browser.newContext({viewport: {width: 1720, height: 1024}, offline: true});
  const p = await ctx.newPage();
  await p.goto(pathToFileURL(join(import.meta.dirname, 'index.html')).href);
  const afterPaint = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  for (const [view, name] of [['exterior','overview'], ['side','profile'], ['ventral','ventral'], ['bow','bow'], ['forecastle','forecastle'], ['underbow','underbow'], ['instruments','instruments'], ['shoulders','shoulders'], ['stack','stack'], ['drives','propulsion']]) {
    await p.locator('[data-view="' + view + '"]').click();
    if (view === 'drives') await p.locator('[data-g="1"]').click();
    await afterPaint();
    await p.screenshot({path: output(name)});
  }

  for (const name of ['ports-night', 'stern-coast', 'nacelle']) {
    await p.goto(pathToFileURL(join(import.meta.dirname, 'index.html')).href + '#' + name);
    await afterPaint();
    await p.screenshot({path: output(name)});
  }

  await p.locator('[data-view=exterior]').click();
  await p.locator('[data-view=shoulders]').click();
  await p.locator('#brakes').click();
  await p.waitForFunction(() => document.getElementById('gravity').textContent === '-3.00 g');
  await afterPaint();
  await p.screenshot({path: output('shoulder-brakes')});

  await p.locator('[data-g="0.38"]').click();
  await p.locator('[data-view=exterior]').click();
  await p.locator('[data-view=reactor]').click();
  await afterPaint();
  await p.screenshot({path: output('reactor')});
  await p.locator('#core').click();
  await afterPaint();
  await p.screenshot({path: output('reactor-core')});
  await p.locator('[data-view=hangar]').click();
  await afterPaint();
  await p.screenshot({path: output('rear-hangar')});
  await p.locator('#night').click();
  await afterPaint();
  await p.screenshot({path: output('hangar-night')});
  await p.locator('#night').click();
  await p.locator('#doors').click();
  await afterPaint();
  await p.screenshot({path: output('hangar-interior')});
  await p.locator('[data-view=pdc]').click();
  for(const [angle,name] of [['forward','pdc-forward'],['bow-pair','pdc-bow'],['shoulder','pdc-shoulder']]) {
    await p.locator('#angle').selectOption(angle);
    await afterPaint();
    await p.screenshot({path:output(name)});
  }
  await p.locator('[data-view=pdc-close]').click();
  await afterPaint();
  await p.screenshot({path:output('pdc-close')});
  await p.locator('#map-back').click();
  await p.setViewportSize({width: 1680, height: 1350});
  await p.addStyleTag({content: `
    header, footer, #viewport > *:not(canvas) {display:none !important}
    #viewport {position:fixed;top:0;left:0;width:835px;height:1200px;background:#080d13}
  `});
  const pics = [];
  const angles = ['ventral','quarter','starboard','aft','forward'];
  const labels = ['Ventral','Ventral–starboard','Starboard','Stern','Bow'];
  // The desktop camera reserves 275 pixels on the left for the legend.
  const gutter = 275;
  for (const [i, angle] of angles.entries()) {
    const width = i < 3 ? 560 : 820, height = i < 3 ? 1200 : 780;
    await p.locator('#viewport').evaluate((el, [w,h]) => {
      el.style.width = w + 'px';
      el.style.height = h + 'px';
    }, [width + gutter, height]);
    await p.locator('#angle').selectOption(angle, {force: true});
    await afterPaint();
    const buffer = await p.screenshot({clip: {x: gutter, y: 0, width, height}});
    pics.push(`<figure><img width="${width}" height="${height}" src="data:image/png;base64,${buffer.toString('base64')}"><figcaption>${labels[i]}</figcaption></figure>`);
  }
  const length = await p.evaluate(() => window.shipData.length);
  const count=await p.locator('#mount-count').textContent();
  const sheet=await ctx.newPage()
  await sheet.setViewportSize({width:1800,height:2470})
  await sheet.setContent(`<!doctype html><html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;padding:55px 60px;color:#e8eef3;background:#080d13;font:24px/1.5 system-ui,sans-serif}
  header,div,footer{display:flex;align-items:center;justify-content:space-between}
  header{border-bottom:1px solid #334251;padding-bottom:24px}
  h1{font-size:49px;font-weight:550;margin:4px 0}small{font:22px monospace;color:#fc955f;letter-spacing:3px}
  header b{font:38px monospace}figure{margin:0}img{display:block}figcaption{text-align:center;color:#c3d1da;margin-top:-10px}
  div{border-bottom:1px solid #34404b;padding-bottom:30px}
  footer{margin:44px 0 28px}span{display:flex;align-items:center;gap:16px}i{width:19px;height:19px;border-radius:50%}p{font-size:21px;color:#abbcc7}
  </style><header><section><small>HYPERION   /   MARTIAN BATTLECRUISER    •    HEAVY V3</small><h1>Point defence layout</h1></section><b>${count}</b></header>
  <div>${pics.slice(0,3).join('')}</div><div>${pics.slice(3).join('')}</div>
  <footer><span><i style="background:#0ff5f7"></i>44 four-sided</span><span><i style="background:#ff25d2"></i>12 aft</span><span><i style="background:#ff4235"></i>2 bilateral</span><span><i style="background:#ffed27"></i>1 ventral</span><span><i style="background:#73f696"></i>6 shoulder shields</span><span><i style="background:#ad8cff"></i>2 bow</span></footer>
  <p>The original layout omits the eight forward additions. Removing the yellow station as well leaves 58. All five projections show the same ${length} m model.</p></html>`)
  await sheet.screenshot({path:output("pdc-layout"),fullPage:true})
} finally {
  await browser.close();
}
