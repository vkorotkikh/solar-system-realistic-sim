// Rebuild the standalone guide after changing the carrier or the flight model.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const file = name => new URL(name, import.meta.url);
const license = readFileSync(new URL('../LICENSE', import.meta.resolve('three')), 'utf8');
const script = buildSync({
  entryPoints: [file('physicsUI.mjs').pathname], bundle: true, format: 'iife',
  // The balance calculation uses vectors and inertia matrices. Omit the renderer and shaders.
  alias: { three: 'three/src/Three.Core.js' },
  minify: true, write: false, legalComments: 'inline',
}).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const page = readFileSync(file('physics.html'), 'utf8');
writeFileSync(file('flight-physics.html'), page.replace('<!-- burn calculator -->',
  () => '<!-- ' + license + ' -->\n<script>' + script + '</script>'));
