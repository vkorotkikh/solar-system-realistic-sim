import { expect, test } from '@playwright/test';
import { useMesaWebGl } from './mesa-webgl';
import { retireWebGlPage } from './webgl-cleanup';

useMesaWebGl();
test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'This test needs the real WebGL scene'));
test.afterEach(async ({ page }) => retireWebGlPage(page));

test('Mars gallery opens the pictured rover, cargo bay and unobstructed terrain', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const gallery = '/backend/shipyard/Martian/precursor/gallery.html';
  const open = async (name: string) => {
    await page.goto(gallery);
    await page.locator('article').filter({ hasText: name }).getByText('Open in 3D').click();
  };
  await open('R1-B');
  await expect(page.getByRole('button', { name: 'Inspect R1-A' })).toBeVisible();
  await page.getByRole('button', { name: 'Specifications' }).click();
  await expect(page.getByRole('dialog')).toContainText('Steerable X-band antenna');
  await page.keyboard.press('Escape');
  await page.goto(gallery.replace('gallery.html','index.html?state=1#lander'));
  await expect(page.getByRole('button', { name: 'Deploy hardware' })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/index\.html#orbiter$/);
  await open('U-01 · Cargo bay');
  await expect(page.getByRole('button', { name: 'Full ship' })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 673 });
  await open('Open plain');
  await expect(page.getByRole('button', { name: 'Terrain' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#download')).toBeHidden();
  await expect(page.locator('#photo')).toHaveAttribute('href', 'views/plain.jpg');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('#photo')).toHaveAttribute('href', 'views/scatter.jpg');
  await page.getByRole('link', { name: 'Screenshot gallery' }).click();
  await page.getByText('Jump to terrain').click();
  await expect(page.getByRole('heading', { name: 'Terrain' })).toBeInViewport();
  await page.getByRole('link', { name: 'Boulder field' }).click();
  await expect(page.locator('img')).toHaveJSProperty('naturalWidth', 2560);
  expect(errors).toEqual([]);
});
