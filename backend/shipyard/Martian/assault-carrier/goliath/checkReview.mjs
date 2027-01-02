// Run with node goliath/checkReview.mjs after publishing the stills.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({executablePath:process.env.CHROME_BINARY});
try {
  const page = await browser.newPage({offline:true,hasTouch:true,viewport:{width:1440,height:960}});
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  const url = 'https://review.test/goliath-review.html';
  await page.route('https://review.test/**',route => {
    const path = new URL(route.request().url()).pathname;
    if (path !== '/goliath-review.html' && !/^\/views\/goliath-(pack|thrusters|spine|wearer|helmet|wrist|vest|rifle|kneel|reload|turnaround)\.jpg$/.test(path)) {
      return route.abort();
    }
    return route.fulfill({path:fileURLToPath(new URL('..'+path,import.meta.url))});
  });

  const drawing = page.locator('#drawing'), ink = page.locator('#ink');
  async function ready(view,width,height) {
    await expect(drawing).toHaveValue(view);
    await expect(ink).toHaveJSProperty('width',width);
    await expect(ink).toHaveJSProperty('height',height);
    await expect(ink).toBeVisible();
  }
  async function stroke(color,row) {
    await page.getByRole('button',{name:color,exact:true}).click();
    const {x,y,width,height} = await ink.boundingBox();
    await page.mouse.move(x+width*.3,y+height*row);
    await page.mouse.down();
    await page.mouse.move(x+width*.7,y+height*row,{steps:10});
    await page.mouse.up();
  }
  async function checkPNG(width,height,colors,button = '#save') {
    const pending = page.waitForEvent('download');
    await page.locator(button).click();
    const file = await pending;
    assert.match(file.suggestedFilename(),/\.png$/i);
    const png = await readFile(await file.path());
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[width,height]);

    // Decode the actual download. Sample where each stroke crosses the midline.
    const observed = await page.evaluate(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      return [.375,.625].map(row => {
        ctx.drawImage(image,Math.floor(image.width/2),Math.floor(image.height*row)-8,1,16,0,0,1,16);
        const column = ctx.getImageData(0,0,1,16).data;
        // The 3.5 CSS pixel pen covers fewer than six image pixels on
        // the landscape pack. Check its solid core against the ink colors.
        let red = 0, blue = 0;
        for (let i = 0; i < column.length; i += 4) {
          if (column[i+3] !== 255) throw Error('Missing drawing behind strokes');
          const rgb = (column[i]<<16) | (column[i+1]<<8) | column[i+2];
          if (rgb===0xff3349) red++;
          if (rgb===0x3984ff) blue++;
        }
        return red >= 2 ? 'Red' : blue >= 2 ? 'Blue' : null;
      });
    },file.url());
    assert.deepEqual(observed,colors);
  }

  await page.goto(url+'#pack');
  await ready('pack',1600,900);
  await stroke('Red',.375);
  await stroke('Blue',.625);
  await drawing.selectOption('thrusters');
  await ready('thrusters',2048,1320);
  await expect(page.locator('#undo')).toBeDisabled();
  await stroke('Blue',.625);
  await checkPNG(2048,1320,[null,'Blue']);

  await drawing.selectOption('spine');
  await ready('spine',2048,1280);
  await stroke('Red',.375);
  await checkPNG(2048,1280,['Red',null]);

  await drawing.selectOption('pack');
  await ready('pack',1600,900);
  await page.reload();
  await ready('pack',1600,900);
  await page.locator('#undo').click();
  await checkPNG(1600,900,['Red',null]);
  await page.locator('#redo').click();
  await checkPNG(1600,900,['Red','Blue']);
  await checkPNG(1600,900,[null,null],'#original');
  await page.locator('#clear').click();
  await expect(page.locator('#clear')).toBeDisabled();

  for (const [view,width] of [['profiles',2570],['turnaround',3840]]) {
    await page.goto(url+'#'+view);
    await ready(view,width,2560);
    await stroke('Red',.375);
    await stroke('Blue',.625);
    await checkPNG(width,2560,['Red','Blue']);
  }

  // A quick finger stroke must not consume the next toolbar tap.
  await page.setViewportSize({width:390,height:844});
  await drawing.selectOption('helmet');
  await ready('helmet',2048,2048);
  await page.tap('[data-tool="ellipse"]');
  const touch = await page.context().newCDPSession(page);
  async function drag(x,y) {
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+60,y:y+40}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  const fit = await ink.boundingBox();
  await drag(120,fit.y+90);
  await expect(page.locator('#undo')).toBeEnabled();
  await page.tap('#in');
  const zoomed = await ink.boundingBox();
  assert.ok(zoomed.width > fit.width);
  await page.tap('[data-tool="pan"]');
  await drag(120,fit.y+90);
  assert.ok((await ink.boundingBox()).x > zoomed.x);
  await page.tap('#fit');
  assert.equal((await ink.boundingBox()).width,fit.width);
  await drawing.selectOption('wrist');
  await ready('wrist',2048,2048);
  await expect(page.locator('#undo')).toBeDisabled();
  await checkPNG(2048,2048,[null,null],'#original');
  assert.deepEqual(errors,[]);
  console.log('Goliath review drawings, undo history and PNG exports passed.');
} finally {
  await browser.close();
}
