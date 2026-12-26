import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { plateUV } from '../battlecruiser-heavy-v3/armour.mjs';

// Inline Three and the inspector code for opening the shipyard without a server.
const page = readFileSync('index.html', 'utf8').replace('</style>', `
@media (max-width: 660px) {
  aside { width: 100vw !important; padding: 12px; }
  #left { bottom: 69%; }
  #right { top: 69%; }
  #bare { bottom: 32%; }
  body.bare #bare { bottom: 12px; }
}
</style>`);
const moduleTag = /<script type="module">([\s\S]*?)<\/script>/;
const [, entry] = page.match(moduleTag);
// Leave room for the 480 m profile on portrait screens. The standard
// inspector's two tool panels can be summoned with the Panels button.
const fit = `
  if (innerWidth < 1200) togglePanels();
  function fitShip() {
    camera.zoom = Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
  }
  fitShip();
  addEventListener('resize', fitShip);
`;
const js = buildSync({
  stdin: { contents: entry + fit, resolveDir: process.cwd() },
  bundle: true, format: 'iife', minify: true, write: false, legalComments: 'inline',
}).outputFiles[0].text;
const license = readFileSync(new URL('../LICENSE', import.meta.resolve('three')), 'utf8');
writeFileSync('index.html', page.replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace(moduleTag, () => '<!-- ' + license + ' -->\n<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>'));

// Share each part's geometry between all copies and keep the shipyard's groups.
const data = JSON.parse(readFileSync(0, 'utf8'));
const ship = new Group();
ship.name = data.name;
ship.rotation.x = -Math.PI / 2;
const groups = new Map();
const finishes = new Map();
for (const [key, label] of data.groups) {
  const assembly = new Group();
  assembly.name = label;
  assembly.userData.key = key;
  groups.set(key, assembly);
  ship.add(assembly);
}

for (const part of data.parts) {
  if (!part.shown) continue;
  const raw = new BufferGeometry();
  raw.setAttribute('position', new Float32BufferAttribute(part.v, 3));
  raw.setIndex(part.f);
  const geometry = toCreasedNormals(raw, .6);
  const name = part.material;
  if (['hull plate', 'armour plate', 'band paint', 'gunmetal'].includes(name)) plateUV(geometry);
  if (!finishes.has(name)) {
    const color = data.materials[name].colour;
    const emissive = ['ion', 'lamp', 'beacon'].includes(name) ? color : 0;
    finishes.set(name, new MeshStandardMaterial({
      name, color, emissive, metalness: name === 'gunmetal' ? .55 : .31, roughness: .62,
    }));
  }
  part.places.forEach(([x, y, z, a], i) => {
    const mesh = new Mesh(geometry, finishes.get(name));
    mesh.name = part.key + '-' + (i + 1);
    mesh.userData = { key: part.key, group: part.group, label: part.label };
    mesh.position.set(x, y, z);
    mesh.rotation.z = a * Math.PI / 180;
    groups.get(part.group).add(mesh);
  });
}

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const glb = await new GLTFExporter().parseAsync(ship, { binary: true });
writeFileSync('tharsis.glb', Buffer.from(glb));
