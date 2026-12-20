import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';

const sides = [-1, 1];

// Stack clipped deck outlines from bottom to top. Turning the loft upright
// puts its length along +Y and the forward edge along local -Y.
function deck(root, finish, sections) {
  loft(root, finish, sections.map(([y, aft, fore, width, cut]) =>
    [y, 0, -(fore + aft) / 2, width, (fore - aft) / 2, cut]
  )).rotation.x = -Math.PI / 2;
}

function tier(root, top, aft, fore, width, bays) {
  deck(root, 'slate', [
    [top-21, aft, fore, width, 5],
    [top-5, aft+6, fore-3, width, 5],
  ]);
  deck(root, 'black', [
    [top-5.3, aft+5, fore-3.4, width-.75, 4],
    [top-2.2, aft+6, fore-4, width-.75, 4],
  ]);
  deck(root, 'plate', [
    [top-2.7, aft+5, fore-3, width+.4, 4],
    [top-1.6, aft+5, fore-3, width+.4, 4],
    [top, aft+6, fore-4, width-.6, 4],
  ]);

  // Coolant manifolds and a split access door follow the rake of the aft wall.
  const wall = new Group();
  wall.position.set(0, top-13, aft+3);
  wall.rotation.x = Math.atan2(6, 16);
  root.add(wall);
  block(wall, 'black', 0, 0, 0, 25, 11, .65);
  block(wall, 'lamp', 0, 4.72, -.36, 6, .36, .19);

  // Split armor cassettes leave a recessed maintenance gallery under the lip.
  const step = (fore-aft-21) / bays;
  for (const s of sides) {
    block(wall, 'plate', s*2.31, -.43, -.4, 4.38, 9.1, .59);
    block(wall, 'oxide', s*4, -.43, -.69, .72, 9.1, .18);
    for (let j = -2; j <= 2; j++) block(wall, 'steel', s*8.55, j*1.98, -.5, 6.71, 1.13, .76);

    const side = (paint, offset, depth, z, w, h, l) =>
      block(root, paint, s*(width + offset), top-depth, z, w, h, l);
    for (let i = 0; i < bays; i++) {
      const z = aft + 12 + step*(i+.5);
      side('plate', .23, 11.5, z, .65, 12.4, step-.42);
      side('steel', .61, 11.5, z, .32, 10.9, step-1.27);
      side('black', -.64, 4, z, .45, 1.3, step-.45);
      side('lamp', -.4, 4, z+2, .12, .39, 2);
      if (i === 0 || i === bays-1) {
        side('black', .8, 11.5, z, .26, 8.9, step-2.5);
        for (let j = -2; j <= 2; j++) side('plate', 1, 11.5+j*1.6, z, .45, .76, step-3);
      } else {
        side('slate', .82, 11.5, z, .29, 8.9, step-2.6);
        side(i === 1 ? 'cream' : 'oxide', 1, 14.8, z, .21, 1.9, step-2.6);
        side('edge', 1, 8.5, z-2, .18, .43, 2.8);
      }
    }
    // Longitudinal ledges run clear of the circular turret foundations.
    block(root, 'steel', s*(width-1.4), top, (aft+fore)/2+1, .73, .54, fore-aft-21);
  }
}

function bridge(root) {
  deck(root, 'slate', [[69,262,284,14,4],[78,266,281,11,3]]);
  deck(root, 'plate', [[76,265,282,12,3],[80,263,284,18,4]]);
  deck(root, 'oxide', [[79.8,263,284,18,4],[81,263,284,18,4]]);
  deck(root, 'black', [[80.8,263.6,283.4,17.4,4],[84,263.6,283.4,17.4,4]]);
  deck(root, 'plate', [[83.5,262,285,18.6,4],[85.5,263,284,17,4]]);

  for (const s of sides) {
    // The command gallery has a shielded observation slit on all four faces.
    for (let i = -3; i <= 3; i++) {
      block(root, 'lamp', i*3.5, 82.33, 273.5+s*9.9, 2.94, .72, .19);
    }
    for (const z of [270,273.5,277]) block(root, 'lamp', s*17.4, 82.33, z, .19, .72, 2.94);
    block(root, 'steel', s*12, 73.5, 273, 3, 7.3, 11);
    block(root, 'black', s*13.5, 73.7, 273, .36, 4.6, 9.3);
    for (const z of [270,272,274,276]) block(root, 'plate', s*13.7, 73.7, z, .45, 4, .9);

    // Preserve the open reserve deck just forward of the bridge.
    for (const z of [287,301]) {
      block(root, 'cream', s*15.9, 70, z, 1.7, .11, .58);
      block(root, 'cream', s*16.46, 70, z+(z === 287 ? 1.8 : -1.8), .58, .11, 3);
    }
  }
}

function mast(root) {
  deck(root, 'steel', [[85.2,266,280,8.6,3],[88,267,278,6,2],[97,269,275,2,1]]);
  deck(root, 'oxide', [[94.3,268,276.5,3.5,1.2],[95.5,268.4,276.1,3,1.2]]);
  // Broad fore and aft arrays flank a tapered communications mast.
  for (const s of sides) {
    block(root, 'plate', 0, 91, 272.5+s*4.3, 19, 5.3, 1.9);
    block(root, 'black', 0, 91, 272.5+s*5.2, 17.7, 4.3, .45);
    for (let i = -3; i <= 3; i++) {
      block(root, 'steel', i*2.45, 91, 272.5+s*5.48, 2.25, 3.9, .25);
    }
    block(root, 'steel', s*9, 90.5, 272, 1.26, 1.12, 9);
    block(root, 'edge', s*9, 93.3, 272, .45, 5.9, .45);
    block(root, 'hot', s*9, 96.3, 272, .48, .6, .48);
  }
  drum(root, 'edge', 0, 98, 272, .5, 3, 8, .28).rotation.x = -Math.PI/2;
  block(root, 'lamp', 0, 99.7, 272, .57, .6, .57);
}

export function addSuperstructure(root) {
  const tower = new Group();
  tower.name = 'Superstructure';
  root.add(tower);

  // The foundation follows the change in deck height at the bow joint.
  loft(tower, 'steel', [
    [253,0,27,15,3.8,2],
    [260,0,28,20,4.8,2.5],
    [335,0,28,20,4.8,2.5],
    [348,0,31,20,2,1],
    [380,0,31,20,2,1],
    [387,0,31,14,2,1],
  ]);
  tier(tower, 50, 253, 387, 20.5, 9);
  tier(tower, 70, 259, 345, 18.8, 5);
  bridge(tower);
  mast(tower);
}
