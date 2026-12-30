import { Group, Mesh, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plateUV } from '../battlecruiser-heavy-v3/armour.mjs';
// Pavonis keeps her current hull in pavonis/ until her own revision lands.
import { addBow, shutterTravel as bowTravel } from './pavonis/bow.mjs';
import { addDrives as addPavonisDrives } from './pavonis/drives.mjs';
import { addHull as addPavonisHull } from './pavonis/hull.mjs';
import { addWings as addPavonisWings } from './pavonis/wings.mjs';
import { addDrives } from './drives.mjs';
import { addHull } from './hull.mjs';
import { addWings } from './wings.mjs';
import { addBowCovers } from './bowCovers.mjs';
import { addHeavyBow } from './heavyBow.mjs';
import { addSuperstructure } from './superstructure.mjs';
import { addBattery } from './battery.mjs';
import { axialScale, lengthM } from './stations.mjs';

export { axialScale, lengthM };
export const panelled = ['plate', 'pale', 'slate', 'steel', 'oxide', 'cream'];

// Keep the local origin of each selectable assembly. Bake the smaller
// fittings into one mesh per paint finish to limit draw calls and GLB size.
export function batch(group, width = 26, height = 32, materials, casing = false) {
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
    // Keep casing materials separate through GLB export. A second set
    // of panel seams would cut across the full-width removable covers.
    const sheet = casing && panelled.includes(material.name);
    const key = sheet ? 'casing ' + material.name : material.name;
    if (materials && !materials.has(key)) {
      const copy = material.clone();
      if (sheet) copy.userData.casing = true;
      materials.set(key, copy);
    }
    const mesh = new Mesh(geometry, materials ? materials.get(key) : material);
    mesh.name = group.name + ' · ' + material.name;
    group.add(mesh);
  }
}

function makeHull(name) {
  const ship = new Group();
  ship.name = name;
  ship.userData = { lengthM, yearsBeforeHyperion: 20 };
  if (name === 'Acheron') {
    addHull(ship, true);
    addDrives(ship, true);
    addWings(ship);
  } else {
    addPavonisHull(ship);
    addPavonisDrives(ship);
    addPavonisWings(ship);
  }
  return ship;
}

// Repeated assemblies keep independent placement and selection, but share
// their local mesh buffers in both the inspector and the exported GLB.
function finish(ship) {
  // Reuse each finish within this ship only. The viewer attaches its maps in place.
  const materials = new Map();
  const templates = new Map();
  for (const group of ship.children) {
    // Acheron's steering jets make each corner drive the mirror of its neighbors.
    const family = group.name.startsWith('Drive ') ? 'drive' + (ship.name === 'Acheron' ? group.name.at(-1) % 2 : '')
      : group.name.startsWith('Radiator wing ') ? 'radiator wing'
      : group.name.endsWith(' wing') ? 'wing'
      : group.name.endsWith(' bow PDC') ? (group.name.includes('inboard') ? 'inner bow PDC' : 'outer bow PDC')
      : group.name.endsWith(' PDC') ? 'deckhouse PDC'
      : group.name.startsWith('Dorsal ') && ship.name === 'Acheron' ? 'caged turret'
      : /^(Dorsal|Ventral) /.test(group.name) ? 'turret' : null;
    const original = templates.get(family);
    if (!original) {
      if (ship.name === 'Acheron') {
        const casing = /^(Drive|Outer drive) /.test(group.name);
        batch(group, 32, 40 / axialScale, materials, casing);
      } else batch(group);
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
  addBowCovers(ship);
  addSuperstructure(ship);
  addBattery(ship);
  return finish(ship);
}
