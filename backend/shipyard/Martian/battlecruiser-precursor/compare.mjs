// node compare.mjs — draw both port profiles from the local 3D models.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const bundle = buildSync({
  stdin: {
    resolveDir: import.meta.dirname,
    contents: `
      export * as T from 'three';
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
      export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
      export { makePavonis, panelled } from './model.mjs';
      export { precursorTextures } from '../battlecruiser-heavy-v3/armour.mjs';
    `,
  },
  bundle: true, write: false, globalName: 'shipyard', format: 'iife',
}).outputFiles[0].text;

async function comparison(arsiaURL) {
  const { T, GLTFLoader, RoomEnvironment, makePavonis, panelled, precursorTextures } = shipyard;
  const pavonis = makePavonis();
  const maps = precursorTextures('pavonis');
  pavonis.traverse(({ material }) => {
    if (panelled.includes(material?.name)) Object.assign(material, maps(material));
  });
  const { scene: arsia } = await new GLTFLoader().loadAsync(arsiaURL);
  arsia.rotation.x = Math.PI / 2; // Undo the bow-up glTF export.

  const page = document.createElement('canvas');
  const w = page.width = 2000, h = page.height = 1190;
  const ctx = page.getContext('2d');
  const oxide = '#f47f4f', parchment = '#eee8d6';
  function alignStern(model) {
    const { min, max } = new T.Box3().setFromObject(model, true);
    model.position.z -= min.z;
    return Math.round(max.z - min.z);
  }
  const short = alignStern(pavonis), long = alignStern(arsia);
  const stern = 100, scale = (w - stern * 2) / long;
  const x = m => stern + m * scale;
  const top = 254, bottom = 846, ruler = 490;

  ctx.fillStyle = '#091017';
  ctx.fillRect(0, 0, w, h);
  function line(x1, y1, x2, y2, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function text(label, x, y, color, font, spacing = 0) {
    ctx.font = font;
    ctx.letterSpacing = spacing + 'px';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y);
  }

  // A shared metre scale, behind the silhouettes.
  line(stern, ruler, x(long), ruler, '#748695', 1.5);
  for (let m = 0; m < long; m += 10) {
    const tick = m % 100 === 0 ? 13 : m % 50 === 0 ? 9 : 5;
    line(x(m), ruler - tick, x(m), ruler + tick, '#94a5b0', 1.5);
    if (m % 100 === 0) {
      text(m, x(m), ruler + 41, '#afbfcb', '22px monospace');
      line(x(m), m > short ? top : 54, x(m), ruler - tick, '#253542');
      line(x(m), ruler + 56, x(m), h - 54, '#253542');
    }
  }
  for (const m of [0, short, long]) {
    line(x(m), top - 140, x(m), ruler, '#f47f4f88', 1.5);
    line(x(m), m ? ruler : ruler + 56, x(m), bottom + 140, '#f47f4f88', 1.5);
    line(x(m), ruler - 14, x(m), ruler + 14, oxide, 3);
  }
  line(x(short), top, x(long), top, oxide, 2);
  for (const y of [top - 8, top + 8]) {
    line(x(short), top, x(short) + 16, y, oxide, 2);
    line(x(long), top, x(long) - 16, y, oxide, 2);
  }
  text('+' + (long - short) + ' m', x((short + long) / 2), top - 26, oxide, 'bold 35px monospace');

  // The same ortho camera sees +Z to the right and +Y up from the port side.
  const strip = 600;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(w * 2, strip * 2);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene();
  const halfW = w / (2 * scale), halfH = strip / (2 * scale);
  const camera = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, 1, 1000);
  camera.position.set(-500, 0, long / 2);
  camera.lookAt(0, 0, long / 2);
  const room = new RoomEnvironment();
  scene.environment = new T.PMREMGenerator(renderer).fromScene(room, .04).texture;
  scene.environmentIntensity = .56;
  const sun = new T.DirectionalLight(0xfff0da, 4.7);
  sun.target.position.set(0, 0, long / 2);
  sun.position.set(-410, 540, 600);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.normalBias = .065;
  sun.shadow.bias = -.000035;
  Object.assign(sun.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, near: 300, far: 1300 });
  const rim = new T.DirectionalLight(0xaccaff, 3.5);
  rim.position.set(1, -.8, -1);
  const fill = new T.DirectionalLight(0xc7dfff, 1.8);
  fill.position.set(-1, -.7, -.2);
  scene.add(sun, sun.target, rim, fill, new T.HemisphereLight(0xe3efff, 0x967b67, .6));

  ctx.imageSmoothingQuality = 'high';
  for (const [model, name, metres, y, labelY] of [
    [pavonis, 'PAVONIS', short, top, 90],
    [arsia, 'HYPERION', long, bottom, 611],
  ]) {
    model.traverse(node => {
      if (node.isMesh) node.castShadow = node.receiveShadow = true;
    });
    scene.add(model);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, y - strip / 2, w, strip);
    scene.remove(model);
    text(name, 902, labelY, parchment, 'bold 44px sans-serif', 6);
    text(metres + ' m', 1160, labelY, oxide, '37px monospace');
  }
  return page.toDataURL('image/jpeg', .96);
}

const model = new URL('../battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true });
  await page.addScriptTag({ content: bundle });
  const jpg = await page.evaluate(comparison, 'data:model/gltf-binary;base64,' + readFileSync(model, 'base64'));
  mkdirSync(new URL('./views/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./views/comparison.jpg', import.meta.url), Buffer.from(jpg.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
