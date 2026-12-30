import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { byId } from './catalogue.mjs';
import { cable, group } from './kit.mjs';

// Bake rigid detail once for rendering. Keep the original named hierarchy for GLB export.
export function batch(root) {
  const buckets = new Map();
  for (const child of root.children.slice()) {
    if (child.userData.dynamic) {
      batch(child);
      root.remove(child);
      buckets.set(child, null);
    }
  }
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse(part => {
    if (!part.isMesh) return;
    const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,part.matrixWorld));
    if (!buckets.has(part.material)) buckets.set(part.material, []);
    buckets.get(part.material).push(geo);
  });
  root.clear();
  for (const [key,list] of buckets) {
    if (list === null) { root.add(key); continue; }
    const mesh = new T.Mesh(mergeGeometries(list),key);
    mesh.name = key.name;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}

export function assemble(entry, alternate = false, optimize = true) {
  const system = group(null,entry.title);
  const phase = entry.phases?.[Number(alternate)];
  const placements = entry.layout ?? [[entry.id,0,0,0,0]];
  for (const [id,x,y,z,heading] of placements) {
    if (phase?.only && !phase.only.includes(id)) continue;
    const item = byId.get(id);
    const deployed = !!entry.phases && !alternate;
    const variant = entry.layout ? (id==='lander' && alternate===1) || (id==='hauler' && deployed) : alternate;
    const model = item.make(variant, deployed);
    if (optimize) batch(model);
    model.name = item.title;
    model.userData.id = id;
    model.position.set(x,y,z);
    model.rotation.y = heading;
    system.add(model);
  }
  if (entry.id === 'arcadia' && !alternate) {
    const cables = group(system,'Field power leads');
    for (const [x,z,side] of [[-9.65,2.25,-1],[9.9,4,1]]) {
      for (const offset of [-.75,.75]) {
        const lead = offset > 0 ? 'orange' : 'black';
        cable(cables,lead,[[x+offset,.19,z+.66],[x+offset,.035,z+.98],
          [x+side*.14+offset*.7,.025,z+1.41],[8.45*side,.025,z+1.28+offset*.26],
          [7.93*side,.22,z+.99]],.026);
      }
    }
    if (optimize) batch(cables);
  }
  return system;
}
