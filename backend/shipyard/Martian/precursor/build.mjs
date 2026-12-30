// Keep this page usable via file:// without a web server or CDN.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { fileURLToPath } from 'node:url';

const file = name => new URL(name,import.meta.url);
const js = buildSync({
  entryPoints:[fileURLToPath(file('viewer.mjs'))], bundle:true, format:'iife',
  minify:true, write:false, legalComments:'inline',
}).outputFiles[0].text;
const license = readFileSync(new URL('../LICENSE',import.meta.resolve('three')),'utf8');
const page = readFileSync(file('viewer.html'),'utf8')
  .replace('/* CSS */',()=>readFileSync(file('viewer.css'),'utf8'))
  .replace('<!-- viewer -->',()=>'<!-- '+license+' -->\n<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
// Three's bundled shader chunks mix tabs and spaces. Normalize their indentation.
writeFileSync(file('index.html'),page.replace(/[ \t]+$|^ +(?=\t)/gm,''));
