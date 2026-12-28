// Run node build.mjs after changing the model, layout or inspector.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import './extractPDC.mjs';
import './physics.mjs';

const file = name => new URL(name, import.meta.url);
const { makeScirocco } = await import('./model.mjs');
const hull = makeScirocco();
hull.rotation.x = -Math.PI/2;
// The Three.js binary writer expects a browser FileReader for Blob data.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const glb = await new GLTFExporter().parseAsync(hull, { binary:true });
writeFileSync(file('scirocco.glb'), Buffer.from(glb));

const license = readFileSync(new URL('../LICENSE', import.meta.resolve('three')), 'utf8');
const js = buildSync({
  entryPoints: [file('viewer.mjs').pathname], bundle:true, format:'iife',
  minify:true, write:false, legalComments:'inline',
}).outputFiles[0].text;
const page = readFileSync(file('viewer.html'), 'utf8');
const inline = js.replace(/<\/script/gi, '<\\/script');
writeFileSync(file('index.html'), page.replace('<!-- viewer -->',
  () => '<!-- ' + license + ' -->\n<script>' + inline + '</script>'));
