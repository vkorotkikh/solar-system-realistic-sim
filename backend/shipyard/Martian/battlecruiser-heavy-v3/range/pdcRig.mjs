import { Quaternion, Vector3 } from 'three';
import { headFrame } from '../pdcFinish.mjs';

const rigs = new WeakMap();

function prepare(mesh, spec) {
  const home = mesh.geometry;
  const aft = mesh.userData.key === 'pdc-pink';
  const frame = headFrame(spec, aft);
  const pivot = new Vector3().setFromMatrixPosition(frame);
  const axis = new Vector3(0, 0, 1).transformDirection(frame);
  // arsia._defence emits the foot and four brackets first. The first
  // receiver triangle rises above the pivot, unlike all the fixed parts.
  const { position } = home.attributes;
  let first = 0;
  while (first < position.count &&
    (aft ? -position.getZ(first) : position.getX(first)) < spec.pivotM) first++;
  const rig = { home, live: home.clone(), first: first - first % 3, pivot, axis };
  rigs.set(mesh, rig);
  return rig;
}

// The direction is in hull space. Keep the same mesh for picking and
// clearance, and leave the generated geometry shared by idle copies intact.
export function aimStation({ mesh }, direction, spec) {
  // damageModel replaces a struck casting with an indexed, reshaped mesh.
  if (mesh.geometry.index) return false;
  if (!direction && !rigs.has(mesh)) return true;
  const { home, live, first, pivot, axis } = rigs.get(mesh) ?? prepare(mesh, spec);
  if (!direction) {
    mesh.geometry = home;
    return true;
  }
  const local = direction.clone().applyQuaternion(mesh.quaternion.clone().invert());
  const turn = new Quaternion().setFromUnitVectors(axis, local);
  const { position, normal } = live.attributes;
  const v = new Vector3();
  for (let i = first; i < position.count; i++) {
    v.fromBufferAttribute(home.attributes.position, i).sub(pivot).applyQuaternion(turn).add(pivot);
    position.setXYZ(i, v.x, v.y, v.z);
    v.fromBufferAttribute(home.attributes.normal, i).applyQuaternion(turn);
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  position.needsUpdate = normal.needsUpdate = true;
  live.computeBoundingBox();
  live.computeBoundingSphere();
  mesh.geometry = live;
  return true;
}
