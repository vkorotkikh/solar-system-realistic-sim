import * as T from 'three';

const forward = new T.Vector3(0, 0, 1);
const covers = new Set(['bearing-caps', 'rail-channel', 'coils-main', 'battery-vents']);

// arsia._battery batches the vertical pin ends and their trim with other solids
// by finish. Split in the empty gaps between solids, preserving UVs and normals.
function separatePins(mesh) {
  // The transverse axle ends at |y| = 7.03, below the pins at 8.78. Other
  // surfaces end at 9.90, below the cap hardware starting at 11.08.
  const gap = mesh.userData.key === 'trunnion' ? 8 : 10.5;
  const { position } = mesh.geometry.attributes;
  const pins = [], body = [];
  for (let i = 0; i < position.count; i += 3) {
    const part = Math.abs(position.getY(i)) > gap ? pins : body;
    part.push(i, i + 1, i + 2);
  }
  if (!pins.length) return;
  // makeHull shares its non-indexed mesh between the two sides.
  const source = mesh.geometry.clone();
  const caps = mesh.clone();
  caps.name += '-pins';
  caps.geometry = source.setIndex(pins).toNonIndexed();
  mesh.geometry = source.setIndex(body).toNonIndexed();
  return caps;
}

// The port copy is rotated 180° about Z. Both share the same outboard +X
// face in mesh space. Collapse that face to the centre to cap the section.
function section(receiver) {
  const geometry = receiver.geometry.clone();
  geometry.computeBoundingBox();
  const x = geometry.boundingBox.getCenter(new T.Vector3()).x;
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setX(i, Math.min(x, position.getX(i)));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Each ring in the generated tube has vertices on its vertical diameter.
// Keep only inboard faces in Feed, including the actual inner wall.
function halfTube(mesh) {
  const g = mesh.geometry;
  g.computeBoundingBox();
  const x = g.boundingBox.getCenter(new T.Vector3()).x;
  const p = g.attributes.position;
  const half = [];
  for (let i = 0; i < p.count; i += 3) {
    if (p.getX(i) + p.getX(i+1) + p.getX(i+2) < 3 * x) half.push(i, i+1, i+2);
  }
  return g.clone().setIndex(half).toNonIndexed();
}

/** Rig one side of makeHull in its unrotated, +Z-forward body frame. */
export function rigBattery(hull, side) {
  const battery = hull.children.find(group => group.userData.key === 'battery');
  battery.updateWorldMatrix(true, false);
  const parts = new Map();
  for (const mesh of battery.children) {
    if (!mesh.isMesh) continue;
    const box = new T.Box3().setFromObject(mesh);
    if (Math.sign(box.min.x) === side) parts.set(mesh.userData.key, mesh);
  }
  const rails = new T.Box3().setFromObject(parts.get('rails-main'));
  const pivot = new T.Box3().setFromObject(parts.get('trunnion')).getCenter(new T.Vector3());
  pivot.x = (rails.min.x + rails.max.x) / 2;
  const length = rails.max.z - pivot.z;

  const bearing = new T.Group(), carriage = new T.Group();
  bearing.position.copy(pivot);
  carriage.position.copy(pivot);
  battery.add(bearing, carriage);
  const panels = [];
  for (const [key, mesh] of parts) {
    const pins = separatePins(mesh);
    if (pins) bearing.attach(pins);
    if (key === 'trunnion') continue; // The transverse axle stays in its socket.
    carriage.attach(mesh);
    if (covers.has(key)) panels.push(mesh);
  }

  const receiver = parts.get('receiver');
  const shell = receiver.geometry, cut = section(receiver);
  const layers = ['battery-tube', 'battery-liner'].map(key => {
    const mesh = parts.get(key);
    return { mesh, full:mesh.geometry, open:halfTube(mesh) };
  });
  function set(direction, recoil, cutaway) {
    bearing.quaternion.setFromUnitVectors(forward, direction);
    carriage.quaternion.copy(bearing.quaternion);
    carriage.position.copy(pivot).addScaledVector(direction, -recoil);
    for (const layer of layers) layer.mesh.geometry = cutaway ? layer.open : layer.full;
    receiver.geometry = cutaway ? cut : shell;
    for (const panel of panels) panel.visible = !cutaway;
  }
  return { pivot, length, carriage, set };
}
