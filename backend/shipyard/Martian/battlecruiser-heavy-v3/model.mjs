import * as T from 'three';
import { addExterior } from './exterior.mjs';
import { finishMount, pdcTexture } from './pdcFinish.mjs';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { plated, plateUV, surfaceTextures, hyperionTextures } from './armour.mjs';
import { fluted, fluteUV, railMaps } from './railSurface.mjs';

// Share one map set per finish across both batteries. During GLB export
// the exporter embeds the same maps directly, so only the UVs are needed.
function surfaceFinishes(plates) {
  let shrouds;
  return (part, geometry, color) => {
    const {key} = part;
    if (fluted(key)) {
      fluteUV(geometry);
      if (plates.map) shrouds ??= surfaceTextures(railMaps());
      if (key !== 'battery-vents') color.set(key === 'rail-shields' ? 0x525865 : 0x424756);
      return {finish: key, machined: true, maps: shrouds};
    }
    if (key === 'rail-channel') {
      // The raised faces of the split teeth catch the arc above a dark bed.
      color.set(0x34333e);
      return {finish: key, machined: true};
    }
    const finish = part.material.split(' ')[1];
    if (!plated(finish)) return {finish};
    plateUV(geometry);
    return {finish, maps: plates};
  };
}

export function finishInspector(parts) {
  const prepare = surfaceFinishes(hyperionTextures());
  for (const part of parts) {
    // Preserve the inspector's clipping, selection and evidence colours.
    const {maps, machined} = prepare(part, part.copies[0].mesh.geometry, part.colour);
    if (machined) {
      part.paint.color.copy(part.colour);
      part.paint.metalness = .66;
    }
    Object.assign(part.paint, maps);
  }
}

// Both the GLB and the interactive viewer use the actual solids and share repeated meshes.
export function makeHull(data, textures = {}) {
  const root = new T.Group();
  root.name = 'Hyperion · Battlecruiser Heavy V3';
  const groups = new Map();
  const materials = new Map();
  const prepare = surfaceFinishes(textures);
  for (const [key, label] of data.groups) {
    const group = new T.Group();
    group.name = label;
    group.userData.key = key;
    root.add(group);
    groups.set(key, group);
  }
  for (const p of data.parts) {
    // The visual model replaces the coarse docking lights with individual lenses.
    if (p.key === 'hull-lights') continue;
    const raw = new T.BufferGeometry();
    raw.setAttribute('position', new T.Float32BufferAttribute(p.v, 3));
    raw.setIndex(p.f);
    const geo = toCreasedNormals(raw, 0.46);
    const color = new T.Color(data.materials[p.material].colour);
    const {finish, maps, machined} = prepare(p, geo, color);
    const mount = finish === 'gunmetal';
    if (mount) finishMount(geo, data.pdc, p.key === 'pdc-pink');
    if (!materials.has(finish)) {
      const light = ['plasma', 'lamp', 'beacon', 'signal'].includes(finish);
      const metal = machined || ['iron', 'steel', 'titanium', 'coil', 'brass', 'gunmetal'].includes(finish);
      if (mount) color.set(0xffffff);
      const mat = new T.MeshStandardMaterial({
        name: finish, color, vertexColors:mount, metalness: metal ? .66 : .39, roughness: metal ? .62 : .77,
        ...maps,
        ...(mount && textures.map ? {map: pdcTexture(data.pdc)} : {}),
        emissive: light ? color : 0, emissiveIntensity: light ? 2 : 0,
      });
      materials.set(finish, mat);
    }
    p.places.forEach(([x,y,z,a], i) => {
      const mesh = new T.Mesh(geo, materials.get(finish));
      mesh.position.set(x, y, z);
      mesh.rotation.z = a * Math.PI / 180;
      mesh.name = p.key + '-' + (i+1);
      mesh.userData = {key: p.key, group: p.group, label: p.label};
      groups.get(p.group).add(mesh);
    });
  }
  // Some inspections build only a subset of the ship (e.g. the PDC mounts).
  if (data.parts.some(p => p.key === 'tower')) addExterior(root);
  // glTF is y-up. Keep the local body coordinates in metres while standing the ship on its engines.
  root.rotation.x = -Math.PI / 2;
  return root;
}
