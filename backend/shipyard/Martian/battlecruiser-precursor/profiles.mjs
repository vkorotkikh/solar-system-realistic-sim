// node profiles.mjs — render the three battlecruisers at the same scale.
// node profiles.mjs kite scirocco — render any subset by asset ID.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const battlecruisers = ['arsia', 'pavonis', 'ascraeus'];
const files = {
  arsia: '../battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb',
  kite: '../battlecruiser-heavy-v3/models/kite-corvette.glb',
  scirocco: '../assault-carrier/scirocco.glb',
};
const selected = process.argv.length > 2 ? process.argv.slice(2) : battlecruisers;
const sources = {};
for (const id of selected) {
  // All three battlecruisers contribute to the same framing, even when
  // writing just one. Pavonis and Acheron are built in the browser.
  const key = battlecruisers.includes(id) ? 'arsia' : id;
  if (!Object.hasOwn(files, key)) throw Error('Unknown fleet asset ' + id);
  const model = new URL(files[key], import.meta.url);
  sources[key] ??= 'data:model/gltf-binary;base64,' + readFileSync(model, 'base64');
}

const bundle = buildSync({
  stdin: {
    resolveDir: import.meta.dirname,
    contents: `
      export * as T from 'three';
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
      export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
      export { makePavonis, makeAcheron } from './model.mjs';
      export { precursorTextures, surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
    `,
  },
  bundle: true, write: false, globalName: 'shipyard', format: 'iife',
}).outputFiles[0].text;

async function profiles({ sources, selected, battlecruisers }) {
  const { T, GLTFLoader, RoomEnvironment, makePavonis, makeAcheron, precursorTextures, surfaceTextures } = shipyard;
  const loader = new GLTFLoader();
  const ships = {};
  for (const [name, url] of Object.entries(sources)) {
    const { scene } = await loader.loadAsync(url);
    scene.rotation.x = Math.PI / 2; // Undo the bow-up glTF export.
    ships[name] = scene;
  }
  if (ships.arsia) Object.assign(ships, { pavonis: makePavonis(), ascraeus: makeAcheron() });
  // Pavonis and Acheron wear Hyperion's plating pattern.
  const plates = precursorTextures(), relief = surfaceTextures();

  // Look down from the port bow to separate the wings and keep the stepped
  // gun mounts above the silhouette. Frame each non-battlecruiser separately
  // so the 65 m Kite stays legible even in the small Switch ship button.
  const width = 480, height = 180, deg = Math.PI / 180;
  let sharedScale = Infinity;
  const models = Object.entries(ships).map(([name, ship]) => {
    // Hyperion embeds its maps and Kite uses vertex colours. The remaining
    // hulls carry UVs only on panels that take the shipyard's armour maps.
    const plated = name !== 'arsia' && name !== 'kite';
    ship.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (plated && mesh.geometry.hasAttribute('uv')) Object.assign(mesh.material, battlecruisers.includes(name) ? plates : relief);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    const frame = new T.Group();
    frame.add(ship);
    frame.rotation.set(28 * deg, -23 * deg, 5 * deg, 'ZYX');
    frame.rotateY(Math.PI / 2); // Bow to the right.
    const bounds = new T.Box3().setFromObject(frame, true);
    frame.position.sub(bounds.getCenter(new T.Vector3()));
    const { x, y } = bounds.getSize(new T.Vector3());
    const shared = battlecruisers.includes(name);
    const scale = Math.min((shared ? width - 8 : 350) / x, (height - 8) / y);
    if (shared) sharedScale = Math.min(sharedScale, scale);
    return { name, frame, shared, scale };
  });

  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(width * 4, height * 4);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.4;
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene();
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .56;
  const sun = new T.DirectionalLight(0xfff0da, 4.7);
  sun.position.set(-300, 680, 320);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.normalBias = .065;
  sun.shadow.bias = -.000035;
  Object.assign(sun.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, near: 300, far: 1300 });
  sun.shadow.camera.updateProjectionMatrix();
  const rim = new T.DirectionalLight(0xaccaff, 3.5);
  rim.position.set(1, -.8, -.5);
  const fill = new T.DirectionalLight(0xc7dfff, 1.6);
  fill.position.set(-.2, -.7, 1);
  scene.add(sun, rim, fill, new T.HemisphereLight(0xe3efff, 0x967b67, .6));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const images = {};
  for (const { name, frame, shared, scale } of models) {
    if (!selected.includes(name)) continue;
    const fit = shared ? sharedScale : scale;
    const halfW = width / (2 * fit), halfH = height / (2 * fit);
    const camera = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, 1, 1200);
    camera.position.z = 600;
    scene.add(frame);
    renderer.render(scene, camera);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    images[name] = canvas.toDataURL('image/webp', .97);
    scene.remove(frame);
  }
  return images;
}

const output = new URL('../../../../src/frontend/features/flight/', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true });
  await page.addScriptTag({ content: bundle });
  const shots = await page.evaluate(profiles, { sources, selected, battlecruisers });
  for (const [name, data] of Object.entries(shots)) {
    if (!data.startsWith('data:image/webp;base64,')) throw Error('WebP encoding failed');
    writeFileSync(new URL(name + '.webp', output), Buffer.from(data.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
