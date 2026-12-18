/// <reference types="node" />
import { expect, it } from 'vitest';

// EARTH_SHADER_WEBGL_TEST=1 UI_HARDWARE_WEBGL=1 flock /tmp/earth-gpu.lock npx vitest run satelliteSystem.earthDepth
it.skipIf(import.meta.env.EARTH_SHADER_WEBGL_TEST !== '1')('occludes far-side satellites and the ISS behind a displaced ridge', async () => {
  const { build } = await import('esbuild');
  const { chromium } = await import('playwright');
  const { outputFiles } = await build({
    entryPoints: ['src/frontend/features/planetary/satelliteSystem.earthDepth.testSupport.ts'],
    platform: 'browser', format: 'iife', globalName: 'satellites', write: false, bundle: true,
    // This offline probe disables the network and worker paths.
    define: { 'import.meta.url': '"about:blank"' },
  });
  const hardware = import.meta.env.UI_HARDWARE_WEBGL === '1';
  const env = { ...process.env };
  if (hardware) {
    delete env.DISPLAY;
    delete env.WAYLAND_DISPLAY;
    env.GALLIUM_DRIVER = 'd3d12';
  }
  const browser = await chromium.launch({
    channel: 'chromium', env,
    args: hardware ? ['--ignore-gpu-blocklist', '--use-angle=gl-egl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: outputFiles[0].text });
    const { gpu, results } = await page.evaluate(() => {
      const { satellites } = window as typeof window & { satellites: typeof import('./satelliteSystem.earthDepth.testSupport') };
      return satellites.probeSatellites();
    });
    if (hardware) expect(gpu).not.toMatch(/swiftshader|llvmpipe/i);
    expect(results).toHaveLength(18);
    for (const check of results) {
      const detail = JSON.stringify({ gpu, ...check });
      expect(check, detail).toMatchObject({ safe: true, error: 0, log: check.radii <= 2 });
      if (check.name.includes('behind')) expect(check.changed, detail).toBe(0);
      else expect(check.changed, detail).toBeGreaterThan(20);
    }
  } finally {
    await browser.close();
  }
}, 30_000);
