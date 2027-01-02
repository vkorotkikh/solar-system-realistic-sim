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
function bundlePage(name,output) {
  const js = buildSync({
    entryPoints: [file(name+'.mjs').pathname], bundle:true, format:'iife',
    minify:true, write:false, legalComments:'inline',
  }).outputFiles[0].text;
  const page = readFileSync(file(name+'.html'), 'utf8')
    .replace('/* mission */', () => readFileSync(file('goliath/missionHud.css'),'utf8'))
    .replace('/* house */', () => readFileSync(file('goliath/houseHud.css'),'utf8'))
    .replace('/* visor */', () => ['instruments','visor'].map(sheet =>
      readFileSync(file('goliath/'+sheet+'.css'),'utf8')).join('\n'));
  const inline = js.replace(/<\/script/gi, '<\\/script');
  writeFileSync(file(output), page.replace('<!-- viewer -->',
    () => '<!-- ' + license + ' -->\n<script>' + inline + '</script>'));
}
bundlePage('viewer','index.html');
bundlePage('goliath/cinema','goliath.html');
bundlePage('goliath/range','goliath-range.html');
