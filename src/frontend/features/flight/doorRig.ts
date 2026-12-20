import type { Mesh } from 'three';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';

export function isDoorPart(mesh: Mesh) {
  return ['hangar-doors', 'door-insets', 'door-braces', 'door-numbers', 'door-lights', 'door-lamp-seats'].includes(mesh.userData.key);
}

// The exporter combines both leaves by finish. Mesh-local +Y is ship +X.
export function rigDoors(mesh: Mesh) {
  const original = mesh.geometry;
  if (original.index) {
    mesh.geometry = original.toNonIndexed();
    original.dispose();
  }
  const position = mesh.geometry.getAttribute('position');
  const normal = mesh.geometry.getAttribute('normal');
  const rest = new Float32Array(position.count);
  const travel = new Float32Array(position.count / 3);
  const halfWidth = ship.hangar.openingWidthM / 2;
  // The centre locking bars in arsia.py span ±2.8 yard units at 1.125 m/unit.
  const barHalfWidth = 2.8 * 1.125;
  for (let i = 0; i < position.count; i++) rest[i] = position.getY(i);
  for (let i = 0; i < position.count; i += 3) {
    // The two faces lying exactly on the seam have opposite outward normals.
    const side = Math.sign(rest[i] + rest[i + 1] + rest[i + 2] || -normal.getY(i));
    const bar = mesh.userData.key === 'door-braces' && Math.abs(Math.abs(rest[i]) - barHalfWidth) < .001;
    // Withdraw each complete bar onto the starboard leaf so its tip clears the jamb.
    travel[i / 3] = bar ? halfWidth + barHalfWidth : side * halfWidth;
  }
  return (fraction: number) => {
    for (let i = 0; i < position.count; i++) position.setY(i, rest[i] + travel[Math.floor(i / 3)] * fraction);
    position.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  };
}
