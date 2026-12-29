// node profiles.mjs — render the flight selector from the shipyard models.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const bundle = buildSync({
  stdin: {
    resolveDir: import.meta.dirname,
    contents: `
      export * as T from 'three';
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
      export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
      export { makePavonis, makeAcheron, panelled } from './model.mjs';
      export { precursorTextures, surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
    `,
  },
  bundle: true, write: false, globalName: 'shipyard', format: 'iife',
}).outputFiles[0].text;

async function profiles(arsiaURL) {
  const { T, GLTFLoader, RoomEnvironment, makePavonis, makeAcheron, panelled, precursorTextures, surfaceTextures } = shipyard;
  const { scene: arsia } = await new GLTFLoader().loadAsync(arsiaURL);
  arsia.rotation.x = Math.PI / 2; // Undo the bow-up glTF export.
  const ships = { arsia, pavonis: makePavonis(), ascraeus: makeAcheron() };
  const maps = { pavonis: surfaceTextures(), ascraeus: precursorTextures() };

  // Look down from the port bow to separate the wings and keep the stepped
  // gun mounts above the silhouette. Fit all three hulls at one metre scale.
  const width = 480, height = 180, deg = Math.PI / 180;
  const models = Object.entries(ships).map(([name, ship]) => {
    ship.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (ship !== arsia && panelled.includes(mesh.material.name)) Object.assign(mesh.material, maps[name]);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    const frame = new T.Group();
    frame.add(ship);
    frame.rotation.set(28 * deg, -23 * deg, 5 * deg, 'ZYX');
    frame.rotateY(Math.PI / 2); // Bow to the right.
    const bounds = new T.Box3().setFromObject(frame, true);
    frame.position.sub(bounds.getCenter(new T.Vector3()));
    const { x, y } = bounds.getSize(new T.Vector3());
    return { name, frame, scale: Math.min((width - 8) / x, (height - 8) / y) };
  });
  const scale = Math.min(...models.map(model => model.scale));
  const halfW = width / (2 * scale), halfH = height / (2 * scale);
  const camera = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, 1, 1200);
  camera.position.z = 600;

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
  for (const { name, frame } of models) {
    scene.add(frame);
    renderer.render(scene, camera);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    images[name] = canvas.toDataURL('image/webp', .97);
    scene.remove(frame);
  }
  return images;
}

const model = new URL('../battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb', import.meta.url);
const output = new URL('../../../../src/frontend/features/flight/', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ offline: true });
  await page.addScriptTag({ content: bundle });
  const shots = await page.evaluate(profiles, 'data:model/gltf-binary;base64,' + readFileSync(model, 'base64'));
  for (const [name, data] of Object.entries(shots)) {
    if (!data.startsWith('data:image/webp;base64,')) throw Error('WebP encoding failed');
    writeFileSync(new URL(name + '.webp', output), Buffer.from(data.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
