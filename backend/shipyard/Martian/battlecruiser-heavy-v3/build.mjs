import fs from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { buildSync } from 'esbuild';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { makeHull } from './model.mjs';
import { plateMaps, plated } from './armour.mjs';
import { railMaps, fluted } from './railSurface.mjs';
import { pdcAtlas } from './pdcFinish.mjs';

const data = JSON.parse(fs.readFileSync(0, 'utf8'));
const license = fs.readFileSync('../../../../node_modules/three/LICENSE', 'utf8');
const read = file => fs.readFileSync(file, 'utf8');

function offline(page, file, after = '') {
  const [, code] = page.match(/<script type="module">([\s\S]*?)<\/script>/);
  const js = buildSync({
    stdin: { contents: code + '\n' + after, resolveDir: process.cwd() }, bundle: true,
    format: 'iife', minify: true, write: false, legalComments: 'inline',
  }).outputFiles[0].text;
  // Keep each keyed mesh on its own line in both the inspector and the flight model.
  // This keeps offline model diffs readable and the HTML within line-based tool limits.
  const output = page.replace(/}, ?(?=\{"key":)/g, '},\n')
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
    .replace(/<script type="module">[\s\S]*?<\/script>/, () =>
      '<!-- ' + license + ' -->\n<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
  fs.writeFileSync(file, output);
}

offline(read('views/shipyard.html'), 'views/shipyard.html',
  "import { finishInspector } from './model.mjs'; finishInspector(window.shipViewer.parts);");
if (fs.existsSync('viewer.html')) {
  offline(read('viewer.html')
    .replace('/*STYLE*/', () => read('../../../../src/frontend/features/flight/interior/kiteMarkup.css'))
    .replace('/*SHIP*/', () => JSON.stringify(data)), 'index.html');
}

offline(read('range/study.html'), 'arsia-2126.html');

offline(read('range/scene.html')
  .replace('/*STYLE*/', () => read('range/scene.css'))
  .replace('/*SHIP*/', () => JSON.stringify(data)), 'range.html');

// GLTFExporter reads binary blobs via the browser FileReader API.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
// Encode the procedural maps directly, keeping the shipyard build independent of
// a display server or canvas package. No alpha, palette or interlacing.
function png(rgba, size, gray) {
  function chunk(type, bytes) {
    const block = Buffer.alloc(12 + bytes.length);
    block.writeUInt32BE(bytes.length);
    block.write(type, 4);
    bytes.copy(block, 8);
    block.writeUInt32BE(crc32(block.subarray(4, -4)), 8 + bytes.length);
    return block;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = gray ? 0 : 2;
  const rows = Buffer.alloc(size * (1 + size * (gray ? 1 : 3)));
  let offset = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (i % (size * 4) === 0) offset++; // filter 0
    rows[offset++] = rgba[i];
    if (gray) continue;
    rows[offset++] = rgba[i+1];
    rows[offset++] = rgba[i+2];
  }
  return new Blob([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const exporter = new GLTFExporter();
exporter.register(writer => {
  const {json} = writer;
  const cache = new Map();
  async function embed(name, pixels, size) {
    const bufferView = await writer.processBufferViewImage(png(pixels, size, name.endsWith('Albedo')));
    const source = (json.images ??= []).push({name, bufferView, mimeType:'image/png'}) - 1;
    return {index: (json.textures ??= []).push({source}) - 1};
  }
  return {
    async writeMaterialAsync(material, definition) {
      if (material.name === 'gunmetal') {
        const {colour, size} = pdcAtlas(data.pdc);
        definition.pbrMetallicRoughness.baseColorTexture = await embed('PDC grilles', colour, size);
        return;
      }
      const rail = fluted(material.name);
      if (!rail && !plated(material.name)) return;
      const prefix = rail ? 'Rail ' : '';
      if (!cache.has(prefix)) {
        const {colour, normal, finish, size} = rail ? railMaps() : plateMaps();
        cache.set(prefix, {
          base: await embed(prefix + 'Albedo', colour, size),
          relief: await embed(prefix + 'Normal', normal, size),
          surface: await embed(prefix + 'Roughness and metalness', finish, size),
        });
      }
      const maps = cache.get(prefix);
      definition.pbrMetallicRoughness.baseColorTexture = maps.base;
      definition.pbrMetallicRoughness.metallicRoughnessTexture = maps.surface;
      definition.normalTexture = maps.relief;
    },
  };
});
const glb = await exporter.parseAsync(makeHull(data), { binary: true });
fs.writeFileSync('models/battlecruiser-heavy-v3.glb', Buffer.from(glb));

// Ship the same one-metre, Z-up geometry used for boarding and exterior flight.
// Keep the pressure decks inside the GLB so hiding the ventral group reveals them.
const bundle = buildSync({
  entryPoints: ['../../../../src/frontend/features/flight/interior/cutter.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
}).outputFiles[0];
const { createCutter } = await import('data:text/javascript;base64,' + Buffer.from(bundle.contents).toString('base64'));
const { root: kite } = createCutter();
kite.getObjectByName('Selected compartment').removeFromParent();
kite.getObjectByName('Ten pressure decks').visible = true;
kite.rotation.x = -Math.PI / 2;
const corvette = await new GLTFExporter().parseAsync(kite, {binary: true});
fs.writeFileSync('models/kite-corvette.glb', Buffer.from(corvette));
