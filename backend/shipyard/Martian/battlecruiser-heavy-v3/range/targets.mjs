import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const carbon = 0x24262b, iron = 0x585c62, steel = 0x798697;
const ceramic = 0xd2cbbb, copper = 0xb75a32, brass = 0xd99958;
const tau = 2 * Math.PI;

function box(x, y, z, width, height, depth) {
  return new T.BoxGeometry(width, height, depth).translate(x, y, z);
}

function drum(x, z, front, back, depth, sides = 8) {
  return new T.CylinderGeometry(front, back, depth, sides)
    .rotateX(-Math.PI / 2).translate(x, 0, z);
}

function plate(points, z, depth) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  return new T.ExtrudeGeometry(shape, {
    depth, bevelThickness: .06, bevelSize: .06, bevelSegments: 1,
  }).translate(0, 0, z);
}

// The observer sees the -Z face. Concentric stepped collars protect the beacon.
function hub(add) {
  add(drum(0, .6, 4, 3, 5.6, 12), iron);
  add(drum(0, 3.8, 2.6, 1.8, 1.8), carbon);
  add(drum(0, 4.65, 1.7, 1.5, .4), copper);
  add(drum(0, 4.9, 1.2, 1.1, .2));
  add(drum(0, -2.3, 3.8, 4.25, 1, 12), ceramic);
  add(drum(0, -2.95, 3.1, 3.5, .65, 12), carbon);
  add(drum(0, -3.38, 2.7, 2.95, .5, 12), copper);
  add(drum(0, -3.69, 2.2, 2.5, .4, 12));
  add(drum(0, -3.96, 1.4, 1.7, .3, 12), carbon);
  add(drum(0, -4.1, .75, .95, .35));
  for (let i = 0; i < 12; i++) {
    const angle = i * tau / 12;
    add(box(3.68, 0, 1.44, .84, 1.2, 1.25).rotateZ(angle), steel);
    add(drum(3.52, -2.87, .13, .17, .18, 6).rotateZ(angle), iron);
    if (i % 3 === 0) add(box(2.03, 0, -3.8, 1.65, .23, .38).rotateZ(angle), brass);
  }
}

function blade(add) {
  add(plate([[4, -1.5], [8.5, -4.4], [10.35, -2], [9, 1.6], [5, 2.45]], -1.25, 2.6), ceramic);
  add(plate([[5.1, -.6], [9.55, -2.6], [9, -.55], [5.7, .7]], -1.41, .17), carbon);
  add(plate([[5.65, -.47], [9.16, -2.04], [8.8, -1], [6.15, .2]], -1.53, .13));
  add(plate([[5, 1], [8, .35], [7.45, 1.7], [5.2, 2.1]], -1.58, .4), copper);
  for (let i = 0; i < 4; i++) {
    add(box(5.76 + i * .4, 1.46 - i * .08, -1.63, .17, .7, .16), carbon);
  }
  add(plate([[7.2, -3.28], [8.38, -3.95], [9, -3.17], [7.85, -2.62]], -1.43, .21), steel);
  add(box(6.9, .4, 1.65, 3.3, 1.25, .8), steel);
}

function pod(add) {
  add(drum(7.8, .45, 2.4, 1.8, 5.3), ceramic);
  add(drum(7.8, 1.4, 2.32, 2.22, .85), copper);
  add(drum(7.8, 3.5, 1.6, 1.22, 1.1), iron);
  add(drum(7.8, -2.43, 1.92, 2.1, .55), carbon);
  add(drum(7.8, -2.83, 1.48, 1.62, .35));
  add(drum(7.8, -3.04, .72, 1.02, .35), iron);
  add(drum(7.8, -3.22, .46, .53, .13), carbon);
  add(drum(7.8, -3.3, .24, .31, .16));
  for (const side of [-1, 1]) {
    add(box(7.6, side * 2.1, -.1, 1.7, .62, 3.75), steel);
    add(box(7.6, side * 2.1, -2, 1.18, .4, .2), brass);
  }
}

function sector(add) {
  add(plate([[6.6, -3.57], [9, -4.95], [10.5, -1], [10.5, 1], [9, 4.95], [6.6, 3.57]], -1, 2), steel);
  add(plate([[7.2, -1.5], [9.5, -2.9], [10.4, -.9], [10.4, .9], [9.5, 2.9], [7.2, 1.5]], -1.6, .65), ceramic);
  add(box(8.4, 0, -1.75, 1.2, 2.9, .4), copper);
  for (const side of [-1, 1]) {
    add(plate([[7.39, side * 3.64], [8.84, side * 4.43], [9.42, side * 2.78], [8.18, side * 2.14]], -1.26, .31));
    add(box(8.4, side * .91, -1.94, .83, .19, .19), carbon);
    add(box(9.5, side * .62, -1.66, .51, .85, .3), iron);
  }
}

// Batch the metalwork by moving assembly. Unpainted parts share a pulsing lamp.
function assembly(paint, lamp, build) {
  const solids = [], lights = [];
  build((geometry, color, angle = 0) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateZ(angle);
    if (color === undefined) {
      lights.push(g);
    } else {
      const tint = new T.Color(color);
      const values = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < values.length; i += 3) tint.toArray(values, i);
      g.setAttribute('color', new T.BufferAttribute(values, 3));
      solids.push(g);
    }
  });
  const group = new T.Group();
  group.add(new T.Mesh(mergeGeometries(solids), paint), new T.Mesh(mergeGeometries(lights), lamp));
  return group;
}

export function makeDrone(scene, index) {
  const { count, vane, speed, beacon } = [
    { count: 3, vane: blade, speed: .45, beacon: 0x38e4ff },
    { count: 4, vane: pod, speed: -.32, beacon: 0xffb33e },
    { count: 6, vane: sector, speed: .21, beacon: 0x4bffb0 },
  ][index];
  const color = new T.Color(beacon);
  const paint = new T.MeshStandardMaterial({ vertexColors: true, metalness: .35, roughness: .67 });
  const lamp = new T.MeshBasicMaterial({ toneMapped: false });
  const root = new T.Group();
  root.name = 'Practice drone ' + (index + 1);
  const body = assembly(paint, lamp, hub);
  const rotor = new T.Group();
  function wings(start, end) {
    return assembly(paint, lamp, add => {
      for (let i = start; i < end; i++) {
        const place = (g, tint) => add(g, tint, i * tau / count);
        place(box(5, 0, 0, 4.9, 1.9, 1.7), carbon);
        for (const side of [-1, 1]) place(box(5, side * .8, -.7, 4.2, .4, .5), brass);
        vane(place);
      }
    });
  }
  // One arm can buckle independently at its attachment when the target fails.
  const damaged = wings(0, 1);
  const hinge = new T.Group();
  hinge.position.x = 3.75;
  damaged.position.x = -hinge.position.x;
  hinge.add(damaged);
  rotor.add(hinge, wings(1, count));
  body.add(rotor);
  root.add(body);
  scene.add(root);

  function update(time, integrity) {
    const wear = 1 - integrity;
    if (integrity > 0) {
      body.rotation.x = Math.sin(.56 * time + index) * (.17 + wear * .23);
      body.rotation.y = Math.cos(.71 * time) * .18;
      rotor.rotation.z = Math.PI / count + time * speed;
    }
    hinge.rotation.y = wear ** 2 * .94;
    paint.color.setScalar(.19 + .81 * integrity);
    lamp.color.copy(color).multiplyScalar(integrity * (1.1 + .27 * Math.sin(time * 3 + index)));
  }

  const reset = () => update(0, 1);
  reset();
  return { root, radius: 11, update, reset };
}
