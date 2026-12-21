import { Group, Mesh, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plateUV } from '../battlecruiser-heavy-v3/armour.mjs';
import { addBow } from './bow.mjs';
import { addDrives } from './drives.mjs';
import { addHull } from './hull.mjs';
import { addWings } from './wings.mjs';
import { addHeavyBow } from './heavyBow.mjs';
import { addSuperstructure } from './superstructure.mjs';
import { addBattery } from './battery.mjs';

export const lengthM = 455;
// Stations use the original 463-unit loft. Shorten only the longitudinal
// axis so tank offsets, drive radii and the z=0 nozzle plane stay fixed.
export const axialScale = lengthM / 463;
export const panelled = ['plate', 'slate', 'steel', 'oxide', 'cream'];

// Keep the local origin of each selectable assembly. Bake the smaller
// fittings into one mesh per paint finish to limit draw calls and GLB size.
function batch(group) {
  group.updateWorldMatrix(true, true);
  const local = group.matrixWorld.clone().invert();
  const transform = new Matrix4();
  const byMaterial = new Map();
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const source = mesh.geometry;
    const geo = source.index ? source.toNonIndexed() : source.clone();
    geo.applyMatrix4(transform.multiplyMatrices(local, mesh.matrixWorld));
    geo.deleteAttribute('uv');
    if (!byMaterial.has(mesh.material)) byMaterial.set(mesh.material, []);
    byMaterial.get(mesh.material).push(geo);
  });
  group.clear();
  for (const [material, pieces] of byMaterial) {
    const geometry = mergeGeometries(pieces);
    if (panelled.includes(material.name)) plateUV(geometry, 26, 32);
    const mesh = new Mesh(geometry, material);
    mesh.name = group.name + ' · ' + material.name;
    group.add(mesh);
  }
}

function makeHull(name) {
  const ship = new Group();
  ship.name = name;
  ship.userData = { lengthM, yearsBeforeArsia: 20 };
  addHull(ship, name === 'Ascraeus');
  addDrives(ship);
  addWings(ship);
  return ship;
}

// Repeated assemblies keep independent placement and selection, but share
// their local mesh buffers in both the inspector and the exported GLB.
function finish(ship) {
  const templates = new Map();
  for (const group of ship.children) {
    const family = group.name.startsWith('Drive ') ? 'drive'
      : group.name.endsWith(' wing') ? 'wing'
      : /^(Dorsal|Ventral) /.test(group.name) ? 'turret' : null;
    const original = templates.get(family);
    if (!original) {
      batch(group);
      if (family) templates.set(family, group);
      continue;
    }
    group.clear();
    for (const mesh of original.children) {
      const copy = mesh.clone();
      copy.name = group.name + ' · ' + mesh.material.name;
      group.add(copy);
    }
  }
  ship.scale.z = axialScale;
  return ship;
}

export function makePavonis() {
  const ship = makeHull('Pavonis');
  const bow = new Group();
  bow.name = 'Forecastle';
  addBow(bow);
  ship.add(bow);
  for (const rail of ['Port rail', 'Starboard rail']) ship.add(bow.getObjectByName(rail));
  return finish(ship);
}

export function makeAscraeus() {
  const ship = makeHull('Ascraeus');
  addHeavyBow(ship);
  addSuperstructure(ship);
  addBattery(ship);
  return finish(ship);
}
