import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';

const sides = [-1, 1];

function barrel(turret, x) {
  const tube = new Group();
  tube.position.set(x, 9, 0);
  turret.add(tube);

  // A dark, rounded mantlet fills the slot in the sloping face.
  loft(tube, 'black', [[10.5,0,0,3.47,4.48,.95], [13.75,0,0,3.28,3.74,.8]]);
  drum(tube, 'steel', 0, 0, 12, 3.48, 5.86, 16).rotation.y = Math.PI/2;
  drum(tube, 'black', 0, 0, 15.1, 2.82, 3.12, 12, 2.28);
  loft(tube, 'plate', [
    [16,0,0,2.28,2.28,1.34], [16.6,0,0,2.44,2.44,1.43],
    [21,0,0,2.44,2.44,1.43], [23.3,0,0,1.77,1.77,1.04],
  ]);
  for (const s of sides) {
    block(tube, 'oxide', 0, s*2.44, 18.8, 1.97, .16, 4.32);
    block(tube, 'black', s*2.44, 0, 18.8, .16, 1.68, 4.32);
  }

  // Turn the rim back down the bore, leaving a deep opening between the
  // long metal rails. The last surface runs aft so its normals face inward.
  function turn(finish, ...profile) {
    const points = profile.map(([r,z]) => new Vector2(r, z));
    const part = new LatheGeometry(points, 12).rotateX(Math.PI/2);
    tube.add(new Mesh(part, material(finish)));
  }
  turn('steel', [1.55,23.25], [1.55,43]);
  for (const s of sides) {
    block(tube, 'slate', s*1.5, 0, 33.1, .4, 1.66, 20);
    block(tube, 'edge', s*1.7, 0, 33.1, .18, .77, 20);
  }
  turn('black', [1.39,23.31], [1.92,23.42], [1.92,25], [1.5,25.3]);
  turn('cream', [1.92,23.77], [1.96,23.82], [1.96,24.6], [1.92,24.65]);
  turn('oxide', [1.5,42.23], [1.94,42.62], [1.94,43.85], [1.82,44]);
  turn('slate', [1.82,44], [1.82,46.6]);
  turn('edge', [1.82,46.6], [1.62,47], [.95,47]);
  turn('black', [.95,47], [.95,23.5]);
  drum(tube, 'black', 0, 0, 23.32, 1, .36, 12);
}

function housing(turret) {
  // The mounting flange sinks 15 cm into each deck. A recessed bearing
  // separates the circular barbette from the overhanging angular armor.
  function ring(finish, y, radius, depth, top = radius) {
    drum(turret, finish, 0, y, 0, radius, depth, 24, top).rotation.x = -Math.PI/2;
  }
  ring('steel', .64, 13.9, 1.58, 13.2);
  ring('oxide', 1.52, 13.2, .48);
  ring('black', 2.18, 12.42, 1.08);
  ring('steel', 3.07, 13, .96, 13.46);

  loft(turret, 'plate', [
    [-14.3,0,8.66,9.9,4.72,1.7], [-10.8,0,9,13.15,5.85,2.2],
    [5,0,9,13.15,5.85,2.2], [13.4,0,8.8,11.8,3.85,1.6],
  ]);
  // A red armored brow follows the angle of the forward glacis.
  loft(turret, 'oxide', [
    [5,0,13.62,11.31,1.19,.65], [5.45,0,13.7,11.36,1.42,.68],
    [9.82,0,12.72,10.83,1.26,.64], [10.17,0,12.4,10.68,1,.55],
  ]);
  for (const s of sides) {
    // Armored rooftop covers, offset viewfinders and side inspection plates.
    block(turret, 'slate', s*5.34, 14.86, -2.98, 10.38, .32, 15.56);
    block(turret, 'steel', s*5.34, 15.08, -2.98, 9.7, .29, 14.88);
    for (const z of [-8.6, -6.65]) block(turret, 'cream', s*4.4, 15.24, z, 6.3, .17, .87);
    loft(turret, 'plate', [
      [-11.6,s*11.4,12.8,2.1,1.65,.85], [-9,s*11.4,13.4,3.35,2.74,1.04],
      [-5,s*11.4,13.4,3.35,2.74,1.04], [-3.5,s*11.4,13.4,2.83,1.93,.77],
    ]);
    block(turret, 'black', s*11.67, 14.12, -3.49, 4.33, 1.46, .38);
    block(turret, 'lamp', s*11.67, 14.24, -3.29, 2.8, .32, .17);
    block(turret, 'black', s*13.15, 8.76, -3, .46, 6.13, 14.97);
    for (let i = 0; i < 4; i++) {
      block(turret, 'steel', s*13.44, 8.65, -9.59+i*1.22, .52, 5.14, .74);
    }
    block(turret, 'slate', s*13.43, 8.76, -.65, .56, 5.65, 9.65);
    block(turret, 'oxide', s*13.76, 8.76, 2.5, .22, 5.49, 2.06);
  }
  block(turret, 'black', 0, 8.8, -14.28, 15.8, 5.81, .46);
  for (let i = 0; i < 4; i++) block(turret, 'steel', 0, 6.8+i*1.31, -14.5, 15.3, .6, .69);
}

export function addBattery(root) {
  const mount = new Group();
  housing(mount);
  for (const x of [-7.6, 0, 7.6]) barrel(mount, x);

  const stations = [['Dorsal 1',30,410], ['Dorsal 2',50,367], ['Dorsal 3',70,324], ['Ventral 1',-26,401]];
  for (const [name, y, z] of stations) {
    const turret = mount.clone();
    turret.name = name;
    turret.position.set(0, y, z);
    if (y < 0) turret.rotation.z = Math.PI;
    root.add(turret);
  }
}
