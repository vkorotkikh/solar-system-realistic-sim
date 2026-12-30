import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial,
} from 'three';

// Hyperion's paint on her plates, under the shorter names that both ships use.
const palette = {
  aramid: 0xb68744, stitch: 0xd8ba82,
  plate: 0x3d3e44, pale: 0x585c62, slate: 0x24262b, edge: 0x6a6e72, black: 0x0f1114, steel: 0x585c62,
  cream: 0xa9a597, weave: 0x24262b, oxide: 0x934421, lamp: 0xcdeaff, hot: 0xff9c43, ion: 0x91caff,
};
const surface = name => {
  if (name === 'aramid') return [0, .96];
  if (name === 'stitch') return [0, .91];
  if (name === 'edge') return [.64, .44];
  if (['steel', 'pale'].includes(name)) return [.66, .62];
  return ['black', 'lamp', 'hot', 'ion'].includes(name) ? [.29, .69] : [.39, .77];
};
const finishes = new Map();

export function material(name) {
  if (!Object.hasOwn(palette, name)) throw new Error('Unknown finish ' + name);
  if (!finishes.has(name)) {
    const color = palette[name], [metalness, roughness] = surface(name);
    const light = ['lamp', 'hot', 'ion'].includes(name);
    finishes.set(name, new MeshStandardMaterial({
      name, color, metalness, roughness,
      emissive: light ? color : 0, emissiveIntensity: !light ? 1 : name === 'ion' ? 1.25 : 2,
    }));
  }
  return finishes.get(name);
}

function part(parent, geometry, finish, x, y, z) {
  const mesh = new Mesh(geometry, material(finish));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

const cube = new BoxGeometry();
export function block(parent, finish, x, y, z, width, height, length, angleZ = 0) {
  const mesh = part(parent, cube, finish, x, y, z);
  mesh.scale.set(width, height, length);
  mesh.rotation.z = angleZ;
  return mesh;
}

// The forward end of every turned part faces +Z.
export function drum(parent, finish, x, y, z, radius, length, sides = 32, frontRadius = radius, open = false) {
  const profile = new CylinderGeometry(frontRadius, radius, length, sides, 1, open);
  return part(parent, profile.rotateX(Math.PI / 2), finish, x, y, z);
}

// Each section is a clipped rectangle, CCW when viewed from the bow.
// Separate triangles keep hard edges at the knuckles and at each change of taper.
export function loft(parent, finish, sections) {
  const rings = sections.map(([z, x, y, w, h, c]) => [
    [x-w+c,y-h,z], [x+w-c,y-h,z], [x+w,y-h+c,z], [x+w,y+h-c,z],
    [x+w-c,y+h,z], [x-w+c,y+h,z], [x-w,y+h-c,z], [x-w,y-h+c,z],
  ]);
  const vertices = [];
  const tri = (a, b, c) => vertices.push(...a, ...b, ...c);
  const aft = rings[0], bow = rings.at(-1);
  for (let i = 1; i < 7; i++) {
    tri(aft[0], aft[i+1], aft[i]);
    tri(bow[0], bow[i], bow[i+1]);
  }
  for (let k = 1; k < rings.length; k++) {
    const from = rings[k-1], to = rings[k];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      tri(from[i], from[j], to[j]);
      tri(from[i], to[j], to[i]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return part(parent, geometry, finish, 0, 0, 0);
}
