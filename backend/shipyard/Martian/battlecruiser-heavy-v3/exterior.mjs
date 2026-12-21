import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { broadsideLights } from './broadsideLights.mjs';
import { bowLights } from './bowLights.mjs';
import { driveLights } from './driveLights.mjs';
import { shoulderLights } from './shoulderLights.mjs';

// Faceplates and lenses sit on the existing pressure hull. They share a single
// coordinate frame so a whole finish costs one draw call, even in the GLB.
const metal = {shadow: 0x111620, graphite: 0x303946, steel: 0x626c77, copper: 0x995535};
const lamps = {
  ice:  [0xd7edff, 4.2, 'Exterior floodlights'],
  port: [0xbcdfff, 1.9, 'Armoured viewport lights'],
  warm: [0xffdbac, 1.7, 'Service lights'],
  red:  [0xff2412, 2.3, 'Obstruction beacons'],
};

export function addExterior(hull) {
  const batches = new Map();
  function fit(key, center, size, rotation = 0, tint) {
    const part = new T.BoxGeometry(...size);
    part.deleteAttribute('uv');
    if (typeof rotation === 'number') part.rotateZ(T.MathUtils.degToRad(rotation));
    else if (rotation.isQuaternion) part.applyQuaternion(rotation);
    else part.applyMatrix4(new T.Matrix4().makeBasis(...rotation.map(axis => new T.Vector3(...axis))));
    part.translate(...center);
    if (tint !== undefined) {
      const color = new T.Color(tint);
      const rgb = new T.BufferAttribute(new Uint8Array(part.attributes.position.count * 3), 3, true);
      for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, color.r, color.g, color.b);
      part.setAttribute('color', rgb);
    }
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(part);
  }
  const fittings = {
    box: (finish, center, size, rotation) => fit('armour', center, size, rotation, metal[finish]),
    lamp: fit,
  };
  for (const install of [broadsideLights, bowLights, driveLights, shoulderLights]) install(fittings);

  for (const [finish, parts] of batches) {
    const key = 'running-' + finish;
    const [color, intensity, label] = lamps[finish] ?? [0xffffff, 0, 'Recessed lamp housings'];
    const material = new T.MeshStandardMaterial({
      name: key, color,
      ...(intensity ? { emissive: color, emissiveIntensity: intensity, roughness: .42 }
        : { vertexColors: true, metalness: .6, roughness: .56 }),
    });
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    mesh.userData = {key, label};
    mesh.name = key;
    hull.add(mesh);
  }
}
