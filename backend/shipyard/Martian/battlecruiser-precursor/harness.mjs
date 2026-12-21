import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';

const sides = [-1, 1];

// The shared instrument rack bolts to the flat forecastle of Pavonis.
// Ascraeus carries it farther forward on the rising face of the lower jaw.
export function addHarness(root) {
  const tray = instrumentRack();
  tray.position.set(0, -4, 414);
  root.add(tray);
}

export function addInclinedHarness(root) {
  const tray = instrumentRack();
  tray.position.set(0, -27.65, 419);
  tray.rotation.x = -Math.atan(5/29);
  root.add(tray);
  // A shallow wedge joins the inclined bed to the keel at the break in slope.
  loft(root, 'slate', [
    [418, 0, -25.9, 17.6, 1.29, .8], [420, 0, -26, 17.6, 1.68, .8],
    [428, 0, -25, 17.6, 1.24, .8], [454, 0, -20.58, 17.6, 1.24, .8],
  ]);
}

// A tapered accumulator with a pair of retaining straps and end unions.
// Local +Z is the cylinder axis, even on the transverse feeds.
function accumulator(tray, x, z, transverse = false) {
  const mount = new Group();
  mount.position.set(x, -2.26, z);
  if (transverse) mount.rotation.y = Math.PI/2;
  tray.add(mount);
  const profile = [[.38,-3], [.84,-2.71], [1.1,-2.17], [1.1,2.17], [.84,2.71], [.38,3]];
  const shell = new LatheGeometry(profile.map(([r, at]) => new Vector2(r, at)), 10);
  mount.add(new Mesh(shell.rotateX(Math.PI/2), material('oxide')));
  block(mount, 'slate', 0, .94, 0, 1.73, 1.38, 4.28);
  for (const s of sides) {
    drum(mount, 'steel', 0, 0, s*1.57, 1.22, .32, 10);
    drum(mount, 'edge', 0, 0, s*3.08, .43, .46, 10);
  }
}

// Pipes and wiring follow the frame at different depths. A short socket
// joins the straight sections at each right-angle change of direction.
function line(tray, finish, y, radius, points) {
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i-1], [x1, z1] = points[i];
    const length = Math.hypot(x1-x0, z1-z0);
    const run = drum(tray, finish, (x0+x1)/2, y, (z0+z1)/2, radius, length, 8);
    run.rotation.y = Math.atan2(x1-x0, z1-z0);
    if (i < points.length-1) {
      drum(tray, 'steel', x1, y, z1, radius*1.54, radius*2.62, 8).rotation.x = Math.PI/2;
    }
  }
}

function junction(tray, x, z) {
  block(tray, 'steel', x, -1.32, z, 4.46, 1.76, 3.85);
  block(tray, 'plate', x, -2.21, z, 3.96, .45, 3.55);
  block(tray, 'black', x, -2.45, z, 2.9, .22, 1.32);
  for (const s of sides) {
    block(tray, 'edge', x+s*1.51, -2.48, z+1.29, .41, .28, .52);
    block(tray, 'edge', x+s*1.51, -2.48, z-1.29, .41, .28, .52);
  }
  block(tray, 'hot', x-.6, -2.61, z, 1.07, .15, .27);
}

function instrumentRack() {
  const tray = new Group();
  block(tray, 'black', 0, -.26, 17.5, 35.9, 1.02, 35);
  for (const z of [1, 10, 16, 28.5, 34.4]) block(tray, 'slate', 0, -.98, z, 34.9, .61, .48);
  for (const s of sides) {
    // Raised rails protect the exposed fittings without enclosing the rack.
    block(tray, 'slate', s*17.54, -1.34, 17.5, 1.1, 2.95, 34.9);
    block(tray, 'oxide', s*18.08, -2.55, 17.5, .85, 1.36, 34.75);
    for (let i = 0; i < 10; i++) {
      block(tray, 'plate', s*16.81, -1.63, 2.18+i*3.41, 1.34, 1.83, .44);
    }
    accumulator(tray, s*13.5, 24.5);
    junction(tray, s*12.4, 6);
    line(tray, 'edge', -2.1, .21, [
      [s*12.4, 7], [s*12.4, 11.25], [s*8, 11.25], [s*8, 15.2], [s*13.5, 15.2], [s*13.5, 21.6],
    ]);
    line(tray, 'plate', -1.54, .16, [
      [s*12.4, 6], [s*15.5, 6], [s*15.5, 33.5], [s*13.5, 33.5],
    ]);
    block(tray, 'steel', s*13.5, -1.48, 32.1, 3.56, 1.63, 4.15);
    line(tray, 'edge', -2.26, .22, [[s*13.5, 27.5], [s*13.5, 30.4]]);
    for (let i = -3; i <= 3; i++) {
      block(tray, 'plate', s*13.5, -2.5, 32.2+i*.53, 3.07, 1, .22);
    }
  }

  // Three longitudinal cable runs terminate at the forward distribution box.
  for (const x of [-.62, 0, .62]) {
    drum(tray, x ? 'plate' : 'edge', x, -1.72, 13.4, .18, 25.5, 8);
  }
  for (const z of [1, 9, 17, 23]) block(tray, 'steel', 0, -1.43, z, 2.35, 1.41, .54);
  junction(tray, 0, 26);
  junction(tray, -8, 31.7);
  accumulator(tray, -3.8, 24.5);
  accumulator(tray, 6.25, 19, true);
  accumulator(tray, 6.25, 31.7, true);
  line(tray, 'edge', -2.26, .19, [[-3.8, 27.5], [-3.8, 31.7], [-6, 31.7]]);
  line(tray, 'plate', -2.26, .18, [[3.25, 19], [2.2, 19], [2.2, 12.8], [-3.8, 12.8], [-3.8, 21.6]]);
  line(tray, 'oxide', -2.26, .2, [[9.25, 19], [10.3, 19], [10.3, 31.7], [9.25, 31.7]]);
  line(tray, 'edge', -2.26, .23, [[3.25, 31.7], [0, 31.7], [0, 27.5]]);
  line(tray, 'steel', -1.53, .2, [[-9.6, 31.7], [-10.7, 31.7], [-10.7, 6], [-11.5, 6]]);

  // The service coupling sits between the transverse vessels. Its control
  // cable passes behind the return pipe on the way to the fin bank.
  for (const [finish, y, radius, length] of [
    ['steel', -1.52, 1.85, 1.69], ['black', -2.4, 1.49, .27], ['oxide', -2.61, 1.04, .32],
  ]) drum(tray, finish, 6.25, y, 25.4, radius, length, 12).rotation.x = Math.PI/2;
  line(tray, 'edge', -2, .24, [[2, 25.4], [6.25, 25.4]]);
  line(tray, 'plate', -1.57, .14, [[7.8, 25.4], [8.5, 25.4], [8.5, 29.1], [12.3, 29.1], [12.3, 31]]);
  for (const x of [-8.84, -8.15]) {
    line(tray, 'edge', -1.62, .14, [[x, 30], [x, 20], [x-2.95, 17], [x-2.95, 15.2]]);
  }
  block(tray, 'steel', -11.32, -1.46, 15.2, 2.12, 1.84, .89);
  for (const z of [20.5, 23, 25.5, 28]) block(tray, 'plate', -8.5, -1.28, z, 2.17, 1.43, .33);
  return tray;
}
