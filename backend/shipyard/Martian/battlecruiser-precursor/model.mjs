import { Group, Mesh, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plateUV } from '../battlecruiser-heavy-v3/armour.mjs';
import { addBow } from './bow.mjs';
import { addDrives } from './drives.mjs';
import { addHull } from './hull.mjs';

export const lengthM = 463;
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

export function makePavonis() {
  const ship = new Group();
  ship.name = 'Pavonis';
  ship.userData = { lengthM, yearsBeforeArsia: 20 };
  addHull(ship);
  const bow = new Group();
  bow.name = 'Forecastle';
  addBow(bow);
  ship.add(bow);
  for (const rail of ['Port rail', 'Starboard rail']) ship.add(bow.getObjectByName(rail));
  addDrives(ship);
  const drive = ship.getObjectByName('Drive 1');
  batch(drive);
  for (const group of ship.children) {
    if (group === drive) continue;
    if (group.name.startsWith('Drive ')) {
      group.clear();
      for (const mesh of drive.children) {
        const copy = mesh.clone();
        copy.name = group.name + ' · ' + mesh.material.name;
        group.add(copy);
      }
    } else {
      batch(group);
    }
  }
  return ship;
}
