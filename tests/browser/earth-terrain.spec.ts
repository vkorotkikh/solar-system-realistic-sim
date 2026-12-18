import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';

// SwiftShader has neither EXT_texture_norm16 nor the 16K capability required
// by the loader. Mesa software rendering exercises those real WebGL APIs on CI.
if (process.platform === 'linux' && process.env.UI_HARDWARE_WEBGL !== '1') {
  // An inherited desktop display can route ANGLE to a window-system EGL
  // configuration. If that fails, Chromium silently falls back to SwiftShader.
  const mesa = { ...process.env };
  delete mesa.DISPLAY;
  delete mesa.WAYLAND_DISPLAY;
  test.use({ launchOptions: {
    args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless'],
    env: { ...mesa, GALLIUM_DRIVER: 'llvmpipe', LIBGL_ALWAYS_SOFTWARE: '1', EGL_PLATFORM: 'surfaceless' },
  } });
}
test.skip(({ browserName }) => browserName !== 'chromium' || process.platform !== 'linux', 'Mesa WebGL2 terrain gate');
test.describe.configure({ timeout: 180_000 });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });

const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

// A 1.5 km plateau on every face. Reduce the texture dimensions, retaining
// the full L9 support trees, every mip, all 96 layer entries and real digests.
function plateau() {
  const files = new Map<string, Buffer>();
  const layout = { interior: 28, border: 4, layer: 36, face: 64, quality: 32, boundsLevels: 10 };
  const nodes = 6 * (4 ** layout.boundsLevels - 1) / 3;
  const sample = Buffer.alloc(2);
  sample.writeUInt16LE(Math.round((1500 + 11000) * 32767 / 20000) << 1);
  const mipSamples = (size: number) => (4 * size ** 2 - 1) / 3;
  const faceData = Buffer.alloc(2 * mipSamples(layout.face), sample);
  const layerData = Buffer.alloc(2 * layout.layer ** 2, sample);
  for (let f = 0; f < 6; f++) {
    files.set(`faces/f${f}.u16`, faceData);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) files.set(`460/f${f}-${y}-${x}.u16`, layerData);
  }
  files.set('quality.u8', Buffer.alloc(6 * mipSamples(layout.quality), 1));
  const sampling = 'solid-water-proxy-v1';
  const identity = [...files.keys()].sort().map(name => [name, files.get(name)!.length, hash(files.get(name)!)]);
  const sourceIdentity = hash(JSON.stringify([sampling, Object.values(layout), identity]));
  const bounds = Buffer.alloc(4);
  bounds.writeInt16LE(1499);
  bounds.writeInt16LE(1501, 2);
  const ranges = Buffer.alloc(4 * nodes, bounds);
  files.set('bounds.i16', ranges);
  function support(name: string, suffix: string, body: Buffer) {
    const sha256 = hash(body);
    const file = `${name}-${sha256}.${suffix}`;
    files.set(file, body);
    return { file, bytes: body.length, sha256 };
  }
  const surfaceBounds = {
    contract: 'surface-support-v1', sampling, sourceIdentity,
    floatAllowanceMetres: 0.25, coordinateAllowanceTexels: 1 / 16, usableFaceSize: 2048,
    solid: support('bounds-solid', 'i16', ranges),
    proxy: support('bounds-proxy', 'i16', ranges),
    noPackedSeaSupport: support('coverage-no-packed-sea', 'u8', Buffer.alloc(nodes, 1)),
  };
  const outputs = Array.from(files, ([name, body]) => ({ name, bytes: body.length, sha256: hash(body) }));
  const manifest = Buffer.from(JSON.stringify({
    format: 2, layout, encoding: { offsetMetres: -11000, rangeMetres: 20000, steps: 32767 }, surfaceBounds, outputs,
  }));
  files.set('terrain-base.json', manifest);
  return { files, pack: hash(manifest) };
}

test('a pack change below 400 km lifts the eye, then a fresh upload permits ground and Free flight', async ({ page, baseURL }) => {
  const { files, pack } = plateau();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/THREE\.WebGLProgram|Shader Error|GL_INVALID_OPERATION/.test(message.text())) errors.push(message.text());
  });
  await page.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort());
  let invalidate!: () => void;
  const waiting = new Promise<void>(resolve => { invalidate = resolve; });
  let attempts = 0;
  const layers = new Set<string>();
  await page.route(url => url.pathname.startsWith('/terrain/'), async route => {
    const request = route.request();
    const name = new URL(request.url()).pathname.slice('/terrain/base/'.length);
    const data = files.get(name);
    if (!data) return route.fulfill({ status: request.method() === 'HEAD' ? 204 : 404 });
    if (request.method() === 'HEAD') attempts++;
    if (name.startsWith('460/')) {
      if (attempts === 1) {
        await waiting;
        return route.fulfill({ status: 409 });
      }
      layers.add(name);
    }
    await route.fulfill({
      status: 200, contentType: name.endsWith('.json') ? 'application/json' : 'application/octet-stream',
      headers: { 'X-Terrain-Pack': pack, 'Content-Length': String(data.length) },
      body: request.method() === 'HEAD' ? undefined : data,
    });
  });
  await page.goto('/?earthWorkspace=off&earthLighting=off&earthTiles=off&uiWidth=600&uiHeight=700&renderScale=0.5');
  const canvas = page.locator('#space-canvas');
  const clearance = () => canvas.evaluate(node => Number(node.dataset.earthClearanceKm));
  await expect(canvas).toHaveAttribute('data-earth-model', 'wgs84', { timeout: 60_000 });
  // Diagnose a runner without the required driver immediately, before
  // waiting for texture uploads that the application correctly refuses.
  const device = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl2')!;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      renderer: gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      size: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      layers: gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS),
      norm16: Boolean(gl.getExtension('EXT_texture_norm16')),
    };
  });
  const description = JSON.stringify(device);
  expect(device.size, description).toBeGreaterThanOrEqual(16384);
  expect(device.layers, description).toBeGreaterThanOrEqual(7);
  expect(device.norm16, description).toBe(true);
  await page.getByRole('button', { name: 'Pause simulation' }).click();
  await page.locator('#body-list').selectOption('earth');
  await page.locator('#follow-body').click();
  await expect(canvas).toHaveAttribute('data-terrain', 'faces', { timeout: 60_000 });
  await canvas.hover();
  await page.mouse.wheel(0, -12000);
  await expect.poll(clearance).toBeCloseTo(65 * 0.92, 2);
  await expect(canvas).toHaveAttribute('data-earth-camera', 'ground');
  invalidate();
  await expect(canvas).toHaveAttribute('data-terrain', 'error');
  await expect(canvas).toHaveAttribute('data-terrain-attached', 'false');
  await expect.poll(clearance).toBeGreaterThanOrEqual(399.99);

  await page.locator('summary[aria-controls="display-controls"]').click();
  await page.getByRole('button', { name: 'Retry Earth terrain' }).click();
  await expect(canvas).toHaveAttribute('data-terrain', 'sharp', { timeout: 60_000 });
  await expect(canvas).toHaveAttribute('data-terrain-quality', 'ready');
  await expect(canvas).toHaveAttribute('data-heights', 'missing');
  await expect(page.locator('#earth-terrain-status')).toContainText(/approximate/i);
  expect(attempts).toBe(2);
  expect(layers.size).toBe(96);
  await canvas.hover();
  await page.mouse.wheel(0, -5000);
  await expect.poll(clearance).toBeCloseTo(65 * 0.46, 2);
  expect(Number(await canvas.getAttribute('data-earth-height-km'))).toBeCloseTo(1.501 + 65 * 0.46, 2);
  await expect(canvas).toHaveAttribute('data-earth-depth', 'log');
  await page.locator('#camera-tools summary').click();
  await page.getByRole('button', { name: 'Free flight', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-earth-camera', 'free');
  await page.locator('#camera-tools summary').click();
  await canvas.hover();
  await page.mouse.wheel(0, -600);
  await expect.poll(clearance).toBeCloseTo(0.1, 3);
  expect(Number(await canvas.getAttribute('data-earth-height-km'))).toBeCloseTo(1.601, 3);
  await expect(page.locator('#status-focus')).toHaveText('Following · Earth');
  await expect(page.locator('#earth-tab')).toHaveCount(0);
  expect(errors).toEqual([]);
});
