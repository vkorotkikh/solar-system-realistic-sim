import { Group, Mesh, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plateUV } from '../battlecruiser-heavy-v3/armour.mjs';
import { addBow, shutterTravel as bowTravel } from './bow.mjs';
import { addDrives } from './drives.mjs';
import { addHull } from './hull.mjs';
import { addWings } from './wings.mjs';
import { addHeavyBow } from './heavyBow.mjs';
import { addSuperstructure } from './superstructure.mjs';
import { addBattery, shutterTravel as turretTravel } from './battery.mjs';
import { axialScale, lengthM } from './stations.mjs';

export { axialScale, lengthM };
export const panelled = ['plate', 'slate', 'steel', 'oxide', 'cream'];

// Keep the local origin of each selectable assembly. Bake the smaller
// fittings into one mesh per paint finish to limit draw calls and GLB size.
export function batch(group, width = 26, height = 32) {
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
    if (panelled.includes(material.name)) plateUV(geometry, width, height);
    const mesh = new Mesh(geometry, material);
    mesh.name = group.name + ' · ' + material.name;
    group.add(mesh);
  }
}

function makeHull(name) {
  const ship = new Group();
  ship.name = name;
  ship.userData = { lengthM, yearsBeforeHyperion: 20 };
  addHull(ship, name === 'Acheron');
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

// Keep the doors outside the static assemblies so they can slide without
// moving a barrel. Their travel is along the ship's local Y axis.
function shutters(ship, travel) {
  return [1, -1].map(sign => {
    const bank = new Group();
    bank.name = sign > 0 ? 'Upper shutters' : 'Lower shutters';
    bank.userData.travel = sign * travel;
    ship.add(bank);
    return bank;
  });
}

export function makePavonis() {
  const ship = makeHull('Pavonis');
  const bow = new Group();
  bow.name = 'Forecastle';
  addBow(bow, ...shutters(ship, bowTravel));
  ship.add(bow);
  for (const rail of ['Port rail', 'Starboard rail']) ship.add(bow.getObjectByName(rail));
  return finish(ship);
}

export function makeAcheron() {
  const ship = makeHull('Acheron');
  addHeavyBow(ship);
  addSuperstructure(ship);
  addBattery(ship, ...shutters(ship, turretTravel));
  return finish(ship);
}
