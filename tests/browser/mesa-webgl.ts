import { test } from '@playwright/test';

/** Use the CI runner's software OpenGL driver for terrain and heavy flight scenes. */
export function useMesaWebGl() {
  if (process.platform !== 'linux' || process.env.UI_HARDWARE_WEBGL === '1') return;
  test.use({
    launchOptions: async ({ browserName, launchOptions }, use) => {
      if (browserName !== 'chromium') return use(launchOptions);
      // An inherited display can route ANGLE to a window-system EGL
      // configuration and cause Chromium to fall back to SwiftShader.
      const mesa = { ...process.env };
      delete mesa.DISPLAY;
      delete mesa.WAYLAND_DISPLAY;
      await use({
        ...launchOptions,
        args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless'],
        env: { ...mesa, GALLIUM_DRIVER: 'llvmpipe', LIBGL_ALWAYS_SOFTWARE: '1', EGL_PLATFORM: 'surfaceless' },
      });
    },
  });
}
