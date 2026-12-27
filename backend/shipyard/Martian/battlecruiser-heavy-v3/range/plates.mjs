import * as T from 'three';
import { plateUV } from '../armour.mjs';

// A jagged plug of armour split along shared edges, in units of breach radius.
// Keep this visual approximation independent of the hull's triangle budget.
const a = [.32, .16], b = [-.17, .35], c = [-.34, -.09], d = [.11, -.28];
const cuts = [
  [a, [.95, -.24], [1, .08], [.79, .33], [.64, .76], [.28, .94]],
  [a, [.28, .94], [-.11, .98], [-.5, .85], b],
  [b, [-.5, .85], [-.85, .55], [-.82, .39], [-1, .1], c],
  [c, [-1, .1], [-.92, -.34], [-.53, -.83], [-.38, -.73], d],
  [d, [-.38, -.73], [-.21, -.97], [.17, -.95], [.58, -.79]],
  [d, [.58, -.79], [.76, -.6], [.95, -.24], a],
  [a, b, c, d],
];
const limit = 8, lifetime = 8;
const forward = new T.Vector3(0, 0, 1);
const hot = new T.Color(1.8, .33, .045);

function fragment(vertices, index) {
  const shape = new T.Shape(vertices.map(([x, y]) => new T.Vector2(x, y)));
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: .08, bevelThickness: .009, bevelSize: .006, bevelSegments: 1,
  });
  // Project the shared hull maps across the intact plug before folding it.
  plateUV(geometry);
  // Normalized fragments share a five-metre reference radius for the UVs.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 5 * uv.getX(i), 5 * uv.getY(i));
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new T.Vector3());
  geometry.translate(-center.x, -center.y, -center.z);
  center.z = 0;
  const { position, normal } = geometry.attributes;
  const tint = new T.Float32BufferAttribute(position.count * 3, 3);
  for (let i = 0; i < position.count; i++) {
    const z = normal.getZ(i);
    // Painted face, blackened backing and bright torn edges.
    if (z > .99) tint.setXYZ(i, 1, 1, 1);
    else if (z < -.99) tint.setXYZ(i, .23, .25, .28);
    else tint.setXYZ(i, 3.4, 2.7, 2.3);
    const fold = position.getX(i) + (index % 2 ? 1 : -1) * position.getY(i);
    position.setZ(i, position.getZ(i) + .18 * Math.max(0, fold));
  }
  geometry.setAttribute('color', tint);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return { geometry, center };
}

export function detachedPlates(textures) {
  const material = new T.MeshStandardMaterial({
    ...textures, metalness: .57, roughness: .71, vertexColors: true,
  });
  const pieces = cuts.map(fragment);
  const meshes = pieces.map(({geometry}) => {
    const mesh = new T.InstancedMesh(geometry, material, limit);
    mesh.name = 'Detached armour';
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return mesh;
  });
  const active = [];
  function release(point, axis, blast, hit, drift) {
    const radius = hit.diameter / 2;
    const initial = new T.Quaternion().setFromUnitVectors(forward, axis)
      .multiply(new T.Quaternion().setFromAxisAngle(forward, Math.random() * 2 * Math.PI));
    const motion = pieces.map(({center}) => {
      const radial = center.clone().applyQuaternion(initial);
      const origin = point.clone().addScaledVector(radial, radius);
      const speed = (blast ? 4 : 2.3) * (.75 + Math.random());
      const velocity = radial.clone().setLength(speed).addScaledVector(axis, 2.5 + 4.5 * Math.random());
      if (drift) velocity.add(drift);
      const spin = new T.Vector3().crossVectors(axis, radial).normalize()
        .addScaledVector(axis, Math.random() - .5).normalize();
      const rate = (.8 + 2 * Math.random()) * (Math.random() < .5 ? -1 : 1);
      return {origin, velocity, spin, rate};
    });
    if (active.length === limit) active.shift();
    active.push({motion, initial, radius, paint: new T.Color(hit.color), age: 0});
  }

  const transform = new T.Object3D(), color = new T.Color();
  function step(dt) {
    // Free motion in world space. Neither a later recoil nor a camera change
    // can turn these pieces back towards the ship.
    for (const event of active) event.age += dt;
    while (active[0]?.age >= lifetime) active.shift();
    active.forEach(({motion, initial, radius, paint, age}, i) => {
      color.copy(paint).lerp(hot, Math.max(0, 1 - age / 1.65) ** 3);
      transform.scale.setScalar(radius);
      motion.forEach(({origin, velocity, spin, rate}, j) => {
        transform.position.copy(origin).addScaledVector(velocity, age);
        transform.quaternion.setFromAxisAngle(spin, rate * age).multiply(initial);
        transform.updateMatrix();
        meshes[j].setMatrixAt(i, transform.matrix);
        meshes[j].setColorAt(i, color);
      });
    });
    for (const mesh of meshes) {
      mesh.count = active.length;
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
  return { meshes, release, step, reset() { active.length = 0; } };
}
