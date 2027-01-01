// Render the gallery pictures of the ships that have no artwork of their own,
// from the solids the shipyard viewer draws. Start the backend, then:
//   node scripts/render-ship-cards.mjs http://127.0.0.1:8042
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const backend = process.argv[2] ?? 'http://127.0.0.1:8042';
const three = new URL('../node_modules/three/', import.meta.url);
const cards = new URL('../src/frontend/features/starship/', import.meta.url);

// The direction from the ship to the eye, in ship axes: +z toward the nose,
// which ends up on the right. Up is the side at the top of the card, so
// Starship lies on its heat shield. Fill is the share of the width it spans.
const ships = [
  { id: 'starship', eye: [1, -.5, -.3], up: -1, fill: .8 },
  { id: 'drover', eye: [-1, .3, -.24], up: 1, fill: .8 },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
const scratch = mkdtempSync(join(tmpdir(), 'ship-cards-'));
try {
  for (const { id, eye, up, fill } of ships) {
    const page = await browser.newPage({ viewport: { width: 960, height: 360 } });
    // Serve the installed three.js in place of the CDN copy the page names.
    await page.route('https://cdn.jsdelivr.net/npm/three@*/**', route => route.fulfill({
      path: fileURLToPath(new URL(route.request().url().replace(/^.*?three@[^/]+\//, ''), three)),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }));
    await page.goto(`${backend}/shipyard/${id}`);
    await page.waitForFunction(() => window.shipViewer, undefined, { timeout: 120_000 });
    const png = await page.evaluate(({ eye, up, fill }) => {
      const { renderer, scene, camera, parts, applyCut, state } = window.shipViewer;
      renderer.setAnimationLoop(null);
      state.cut = 'none';
      applyCut();
      scene.background = null;
      renderer.setClearAlpha(0);
      renderer.setPixelRatio(1);
      renderer.setSize(1920, 720, false);
      // Seen from far away the hull keeps the parallel lines of the other cards.
      const root = scene.children.find(child => child.isGroup);
      const length = window.DATA.length;
      const target = root.localToWorld(camera.position.clone().set(0, 0, length / 2));
      const distance = 20 * length;
      camera.position.set(...eye).setLength(distance).applyQuaternion(root.quaternion).add(target);
      camera.up.set(0, up, 0);
      camera.lookAt(target);
      camera.aspect = 1920 / 720;
      const width = length * Math.hypot(eye[0], eye[1]) / Math.hypot(...eye) / fill;
      camera.fov = 2 * Math.atan(width / camera.aspect / 2 / distance) * 180 / Math.PI;
      camera.near = distance - 2 * length;
      camera.far = distance + 2 * length;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png').split(',')[1];
    }, { eye, up, fill });
    const still = join(scratch, id + '.png');
    writeFileSync(still, Buffer.from(png, 'base64'));
    const card = fileURLToPath(new URL(id + '.webp', cards));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', still, '-vf', 'scale=480:180:flags=lanczos', '-c:v', 'libwebp', '-quality', '82', card]);
    console.log(card, readFileSync(card).length, 'bytes');
    await page.close();
  }
} finally {
  await browser.close();
  rmSync(scratch, { recursive: true });
}
