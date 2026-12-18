import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const article = 'docs/articles/inside-the-sun';
const evidence = 'records/audits/2026-12-17-sun-model-cf6935d-evidence';
const views = ['moving', 'mature', 'zoom', 'wide', 'disc', 'close', 'arc'];

async function checkFrames(page: Page, key: string) {
  const images = page.locator('figure img');
  await expect(images).toHaveCount(2);
  await images.evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  const [width, height] = views.indexOf(key) < 3 ? [1088, 900] : [940, 740];
  expect(await images.evaluateAll(images => images.map(image => {
    const { naturalWidth, naturalHeight } = image as HTMLImageElement;
    return [naturalWidth, naturalHeight];
  }))).toEqual([[width, height], [width, height]]);
}

test('the article opens the comparison, and drag, keyboard and hash navigation change the view', async ({ page }) => {
  await page.goto('/' + article + '/index.html');
  await page.getByRole('link', { name: 'Compare views' }).click();
  await expect(page).toHaveURL(/inside-the-sun\/compare\.html#moving/);
  await checkFrames(page, 'moving');
  await page.getByRole('button', { name: 'Drag to compare' }).click();
  const slider = page.getByRole('slider');
  await expect(slider).toBeFocused();
  const box = (await slider.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 4, y, { steps: 5 });
  await page.mouse.up();
  const divider = (await page.locator('#divider').boundingBox())!;
  expect((divider.x - box.x) / box.width).toBeCloseTo(0.25, 1);
  await slider.press('Home');
  await expect(slider).toHaveValue('0');
  await slider.press('End');
  await expect(slider).toHaveValue('100');
  await page.evaluate(() => { location.hash = 'arc'; });
  await expect(page.getByRole('button', { name: 'Flare loops' })).toHaveAttribute('aria-pressed', 'true');
  await checkFrames(page, 'arc');
  await page.getByRole('button', { name: 'Side by side' }).click();
  await expect(slider).toBeHidden();
});

test('a downloaded viewer offers the pinned GitHub images when local PNGs are missing', async ({ page }, info) => {
  // A file directly under the test output directory would still resolve ../../../records.
  const file = info.outputPath('downloads', 'compare.html');
  mkdirSync(info.outputPath('downloads'));
  copyFileSync(join(article, 'compare.html'), file);
  await page.route('https://raw.githubusercontent.com/**', route => {
    const filename = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({ path: join(evidence, filename) });
  });
  await page.goto(pathToFileURL(file).href + '#close');
  await page.getByRole('button', { name: 'Load images from GitHub' }).click();
  await checkFrames(page, 'close');
  await expect(page.locator('figure img').first()).toHaveAttribute('src', /\/main-close\.png$/);
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the standalone comparison contains all seven original pairs offline', async ({ page }, info) => {
  const file = info.outputPath('standalone.html');
  execFileSync(process.execPath, [join(article, 'export-comparison.mjs'), file]);
  const exported = readFileSync(file, 'utf8');
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 375, height: 750 });
  await page.goto(pathToFileURL(file).href);
  const choices = page.getByRole('navigation').getByRole('button');
  await expect(choices).toHaveCount(views.length);
  for (const [i, key] of views.entries()) {
    await choices.nth(i).click();
    await checkFrames(page, key);
    await expect(page).toHaveURL(new RegExp('#' + key + '$'));
    for (const [n, prefix] of ['main', 'revised'].entries()) {
      const name = prefix + '-' + key + '.png';
      const link = page.locator('.links a').nth(n);
      await expect(link).toHaveAttribute('download', name);
      expect(exported.includes(readFileSync(join(evidence, name), 'base64'))).toBe(true);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
