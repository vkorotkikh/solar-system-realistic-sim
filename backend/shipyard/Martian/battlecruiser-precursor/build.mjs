import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { makePavonis, makeAcheron } from './model.mjs';

const page = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8');
const license = readFileSync(new URL('../LICENSE', import.meta.resolve('three')), 'utf8');
const moduleTag = /<script type="module">([\s\S]*?)<\/script>/;
const [, entry] = page.match(moduleTag);
const js = buildSync({
  stdin: { contents: entry, resolveDir: import.meta.dirname },
  bundle: true, format: 'iife', minify: true, write: false, legalComments: 'inline',
}).outputFiles[0].text;
const comparison = readFileSync(new URL('./views/comparison.jpg', import.meta.url));
const offline = page
  .replace('src="views/comparison.jpg"', 'src="data:image/jpeg;base64,' + comparison.toString('base64') + '"')
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace(moduleTag, () =>
    '<!-- ' + license + ' -->\n<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');

// GLTFExporter uses the browser FileReader API to assemble binary blobs.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

// Preserve asset paths used by installed clients and older bookmarks.
for (const [id, make] of [['pavonis', makePavonis], ['ascraeus', makeAcheron]]) {
  const ship = make();
  ship.rotation.x = -Math.PI / 2; // Stand the bow along glTF's positive Y axis.
  const glb = await new GLTFExporter().parseAsync(ship, { binary: true });
  writeFileSync(new URL('./' + id + '.glb', import.meta.url), Buffer.from(glb));
}
writeFileSync(new URL('./index.html', import.meta.url), offline);
