import { Mesh, RingGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1, 1];
const briefing = 130, gym = 126;

const padding = new RoundedBoxGeometry(1, 1, 1, 1, .11);
function pad(g, finish, x, y, z, width, depth, height) {
  const mesh = new Mesh(padding, material(finish));
  mesh.position.set(x, y, z);
  mesh.scale.set(width, depth, height);
  g.add(mesh);
  return mesh;
}

function ring(g, finish, x, y, z, r, width, vertical = false) {
  const mesh = new Mesh(new RingGeometry(r - width, r, 48), material(finish));
  mesh.position.set(x, y, z);
  if (vertical) mesh.rotation.x = -Math.PI / 2;
  g.add(mesh);
  return mesh;
}

// Two squad rooms face the ventral bulkhead. The large plot shows the
// approach tracks and the two side panels carry the squad status strips.
function tacticalDisplay(g, x) {
  const z = briefing + 1.93;
  block(g, 'steel', x, -14.21, z, 11.38, .62, 3.38);
  block(g, 'black', x, -13.85, z, 6.7, .12, 2.96);
  for (const s of sides) {
    block(g, 'oxide', x + 3.49*s, -13.81, z, .15, .33, 3.35);
    block(g, 'black', x + 4.54*s, -13.85, z, 1.76, .12, 2.96);
    block(g, 'hot', x + 4.54*s, -13.77, z + 1.16, 1.43, .05, .05);
    for (let i = 0; i < 6; i++) {
      const h = z + .83 - i*.37;
      block(g, 'ion', x + 5.13*s, -13.77, h, .13, .04, .13);
      block(g, 'plate', x + 4.34*s, -13.77, h, 1.1, .04, .14);
      const length = .35 + ((i*3 + s + 1) % 7)*.11;
      block(g, 'edge', x + (4.89 - length/2)*s, -13.74, h, length, .025, .06);
    }
    block(g, 'plate', x + 5.59*s, -14.01, briefing + 1.76, .3, .98, 3.52);
    block(g, 'oxide', x + 5.59*s, -13.49, z + .38, .29, .08, .58);
  }
  for (let i = -5; i <= 5; i++) block(g, 'slate', x + i*.55, -13.78, z, .016, .02, 2.68);
  for (let i = -2; i <= 2; i++) block(g, 'slate', x, -13.78, z + i*.55, 6.4, .02, .016);
  for (const r of [.31, .71, 1.19]) ring(g, 'ion', x - .55, -13.747, z, r, .019, true);
  for (const s of sides) {
    block(g, 'edge', x + .7, -13.73, z + s*.42, 3.4, .02, .025).rotation.y = -s*.32;
    for (let i = 0; i < 3; i++) {
      block(g, 'hot', x + 1.8 - i*.76, -13.7, z + s*(.78 - i*.25), .13, .036, .13).rotation.y = .785;
    }
  }
  block(g, 'lamp', x - .55, -13.69, z, .17, .04, .17).rotation.y = .785;

  // Waist-high plotting table, with a broad knee recess under the rim.
  const y = -10.88;
  loft(g, 'steel', [
    [0,0,0,1.8,.75,.28], [.17,0,0,1.8,.75,.28],
    [.35,0,0,1.37,.43,.16], [.83,0,0,1.37,.43,.16],
    [1,0,0,2.16,.92,.33],
  ]).position.set(x,y,briefing);
  loft(g, 'edge', [[1,0,0,2.16,.92,.33],[1.09,0,0,2.16,.92,.33]]).position.set(x,y,briefing);
  block(g, 'black', x, y, briefing + 1.1, 3.63, 1.58, .04);
  for (const r of [.23, .44, .68]) ring(g, 'ion', x, y, briefing + 1.125, r, .014);
  block(g, 'edge', x, y, briefing + 1.13, 3.28, .02, .01, -.31);
  for (const s of sides) {
    block(g, 'oxide', x + s*1.49, y + .92, briefing + 1.02, .57, .04, .13);
    for (let i = 0; i < 3; i++) {
      block(g, 'hot', x + s*(.48 + i*.42), y - s*(.16 + i*.13), briefing + 1.14, .084, .084, .02, .785);
    }
  }
}

function seats(g, x) {
  const z = briefing;
  block(g, 'slate', x, -8.27, z + .025, 13.6, 11.48, .05);
  for (const s of sides) {
    block(g, 'oxide', x + s*6.76, -8.27, z + .06, .08, 11.48, .02);
    block(g, 'cream', x + s*1.28, -5.95, z + .059, .06, 6.84, .018);
    // Recessed lamps on the outboard ceiling channels light the side aisles.
    block(g, 'steel', x + s*5.59, -8.06, z + 3.59, .45, 11.04, .32);
    for (const y of [-4.68, -8.06, -11.44]) {
      block(g, 'lamp', x + s*5.59, y, z + 3.42, .24, 2.68, .04);
    }
    const pair = x + 2.85*s;
    for (const y of [-4.1, -6.05, -8]) {
      block(g, 'steel', pair, y, z + .21, 2.32, .6, .32);
      block(g, 'edge', pair, y, z + .4, 2.52, .79, .11);
      block(g, 'ion', pair - s*1.17, y, z + .3, .048, .4, .055);
      for (const offset of [-.6, .6]) {
        const a = pair + offset;
        pad(g, 'black', a, y, z + .51, 1.1, .74, .13);
        block(g, 'oxide', a, y + .4, z + .87, 1.04, .19, .92).rotation.x = -.14;
        pad(g, 'slate', a, y + .29, z + .93, .85, .15, .69).rotation.x = -.14;
        pad(g, 'cream', a, y + .44, z + 1.31, .55, .24, .13).rotation.x = -.14;
      }
    }
  }
}

// Paired pilot and loadmaster trainers. Each pair shares the instrument
// cowling and floor isolation mount, with independent seats and controls.
function simulator(g, x, y) {
  const z = briefing;
  loft(g, 'steel', [[0,0,0,2.22,1.88,.34],[.16,0,0,2.1,1.76,.3]]).position.set(x,y,z);
  loft(g, 'plate', [
    [.16,0,1.41,2.04,.35,.13],[1,0,1.33,2.04,.43,.17],
    [1.24,0,1.21,2.04,.54,.16],[2.38,0,1.48,2.04,.26,.11],
  ]).position.set(x,y,z);
  block(g, 'black', x, y + 1.38, z + 2.41, 4.12, .91, .13);
  block(g, 'oxide', x, y + .91, z + 2.41, 4.12, .06, .14);
  for (const s of sides) {
    const a = x + s*.99;
    block(g, 'black', a, y + .9, z + 1.8, 1.86, .14, 1.03).rotation.x = -.23;
    block(g, 'ion', a, y + .895, z + 2.16, 1.61, .06, .035);
    ring(g, 'ion', a, y + .812, z + 1.79, .23, .022, true).rotation.x -= .23;
    for (const t of sides) {
      block(g, 'hot', a + t*.45, y + .79, z + 1.8, .35, .04, .032);
      block(g, 'steel', a + t*.48, y - .24, z + .72, .16, .99, .63);
      block(g, 'black', a + t*.48, y - .24, z + 1.04, .18, .99, .1);
      drum(g, 'edge', a + t*.48, y + .13, z + 1.2, .046, .26, 8).rotation.x = -.17;
      block(g, 'oxide', a + t*.48, y + .15, z + 1.34, .12, .12, .07);
    }
    drum(g, 'black', a, y - .56, z + .36, .46, .4, 12);
    pad(g, 'slate', a, y - .56, z + .64, .89, .98, .22);
    block(g, 'oxide', a, y - 1.1, z + 1.29, .95, .26, 1.59).rotation.x = .23;
    pad(g, 'black', a, y - .97, z + 1.32, .77, .17, 1.47).rotation.x = .23;
    pad(g, 'cream', a, y - 1.1, z + 1.98, .58, .29, .31).rotation.x = .23;
    for (const t of sides) {
      block(g, 'edge', a + t*.21, y - .84, z + 1.28, .084, .07, 1.13).rotation.x = .23;
    }
  }
}

// The runners clip into a waist belt loaded down to the two side rails.
// The small overhead reels keep the harness at boarding height when empty.
function treadmill(g, x) {
  const z = gym, y = -6.22;
  block(g, 'steel', x, y, z + .13, 2.07, 3.64, .26);
  block(g, 'black', x, y, z + .28, 1.55, 3.52, .09);
  for (let i = -6; i <= 6; i++) {
    block(g, 'slate', x, y + i*.26, z + .33, 1.53, .027, .012);
  }
  for (const s of sides) {
    const a = x + s*.94;
    block(g, 'edge', a, y, z + .29, .28, 3.64, .1);
    block(g, 'oxide', a, y + 1.68, z + .35, .28, .28, .04);
    block(g, 'plate', a, y - 1.41, z + 1.61, .2, .35, 2.79).rotation.x = -.12;
    block(g, 'slate', a, y - .39, z + 2.98, .18, 1.74, .18);
    block(g, 'edge', a, y - .48, z + 1.41, .1, 1.78, .1);
    block(g, 'black', a, y - .16, z + 1.41, .13, .85, .13);
    block(g, 'steel', a, y + .3, z + .86, .11, .11, 1.16);
    // Elastic return straps angle in from deck anchors to the belt.
    block(g, 'oxide', x + s*.57, y, z + .85, .069, .096, 1.24).rotation.y = -s*.51;
    block(g, 'black', x + s*.28, y, z + 2.05, .04, .09, 1.42);
    drum(g, 'oxide', x + s*.28, y, z + 2.81, .16, .17, 12).rotation.y = Math.PI/2;
  }
  drum(g, 'black', x, y, z + 1.41, .32, .21, 16, .29, true);
  drum(g, 'oxide', x, y, z + 1.41, .317, .063, 16, .312, true);
  block(g, 'edge', x, y + .3, z + 1.41, .17, .07, .14);
  block(g, 'steel', x, y, z + 2.96, 1.99, .21, .18);
  block(g, 'black', x, y - 1.31, z + 1.69, 1.78, .25, .52).rotation.x = .35;
  block(g, 'plate', x, y - 1.18, z + 1.7, 1.23, .04, .33).rotation.x = .35;
  block(g, 'ion', x, y - 1.15, z + 1.76, 1.04, .035, .04);
  block(g, 'hot', x + .73, y - 1.17, z + 1.69, .1, .055, .09);
}

// Recumbent cable presses use braked flywheels instead of weight stacks.
function resistanceBench(g, x) {
  const y = -12.95, z = gym;
  block(g, 'slate', x, y, z + 1.49, 2.5, .72, 2.98);
  block(g, 'edge', x, y + .38, z + 2.91, 2.64, .26, .14);
  block(g, 'plate', x, y + .45, z + 1.37, .81, .23, 2.53);
  block(g, 'black', x, y + .59, z + 1.69, .64, .07, .44);
  block(g, 'ion', x, y + .63, z + 1.69, .47, .03, .053);
  for (const s of sides) {
    const a = x + .83*s;
    for (const [finish, r, depth] of [['black', .4, .26], ['oxide', .33, .32], ['steel', .24, .37]]) {
      drum(g, finish, a, y + .45, z + .61, r, depth, 16).rotation.x = Math.PI/2;
    }
    block(g, 'edge', a, y + .46, z + 1.89, .08, .08, 1.79);
    drum(g, 'oxide', a, y + .63, z + 2.58, .18, .49, 12).rotation.x = Math.PI/2;
    block(g, 'black', a, y + .83, z + 2.04, .04, .04, 1.11);
    for (const t of sides) {
      block(g, 'edge', a + .09*t, y + .83, z + 1.38, .036, .036, .32).rotation.y = -.62*t;
    }
    block(g, 'black', a, y + .83, z + 1.25, .44, .09, .09);
  }
  block(g, 'steel', x, y + 1.98, z + .26, .46, 2.54, .52);
  block(g, 'edge', x, y + 1.98, z + .53, .92, 2.71, .11);
  pad(g, 'black', x, y + 1.98, z + .66, .9, 2.66, .19);
  pad(g, 'cream', x, y + .96, z + .78, .66, .41, .12);
  for (const offset of [1.85, 2.88]) {
    block(g, 'oxide', x, y + offset, z + .73, .95, .14, .09);
    block(g, 'edge', x, y + offset, z + .79, .16, .17, .06);
  }
}

function drillCourt(g, side) {
  const z = gym, x = 10.4*side, y = 8;
  block(g, 'black', x, y, z + .04, 10.5, 10.5, .08);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const edge = Math.max(Math.abs(i), Math.abs(j)) === 2;
    block(g, edge ? 'slate' : 'plate', x + i*2.08, y + j*2.08, z + .11, 2.06, 2.06, .08);
  }
  ring(g, 'oxide', x, y, z + .154, 4.39, .16);
  ring(g, 'cream', x, y, z + .154, 3.13, .061);
  ring(g, 'edge', x, y, z + .154, 1.12, .044);
  for (const s of sides) {
    block(g, s > 0 ? 'cream' : 'oxide', x + s*.63, y, z + .156, .08, .78, .012);
    block(g, 'cream', x + s*4.69, y, z + .156, .32, .09, .012);
    block(g, 'cream', x, y + s*4.69, z + .156, .09, .32, .012);
  }
  // Impact pads on the bulkhead. Each bag is captive at both ends so it
  // stays on station through a coast or a change of thrust.
  for (let i = -3; i <= 3; i++) {
    const a = x + i*1.57;
    block(g, 'slate', a, 14.25, z + 1.44, 1.54, .59, 2.88);
    pad(g, 'plate', a, 13.91, z + 1.41, 1.43, .23, 2.6);
    block(g, 'oxide', a, 13.78, z + 2.31, 1.43, .05, .12);
  }
  const a = 3.97*side;
  block(g, 'steel', a, y, z + 3.59, .33, 10.8, .33);
  for (const b of [4.6, 8, 11.4]) {
    drum(g, 'edge', a, b, z + .06, .26, .12, 12);
    drum(g, 'black', a, b, z + .31, .04, .41, 8);
    drum(g, 'oxide', a, b, z + .59, .18, .2, 12, .41);
    drum(g, 'black', a, b, z + 1.47, .41, 1.56, 16);
    drum(g, 'oxide', a, b, z + 2.35, .41, .2, 12, .18);
    drum(g, 'cream', a, b, z + 1.69, .418, .14, 16, .418, true);
    drum(g, 'edge', a, b, z + 2.92, .036, .96, 8);
    block(g, 'oxide', a, b, z + 3.4, .46, .36, .17);
  }
}

export function training(g) {
  for (const side of sides) {
    const x = 10.7*side;
    seats(g, x);
    tacticalDisplay(g, x);
    for (const a of [6.2, 12.6]) for (const y of [5.28, 11.38]) simulator(g, a*side, y);

    drillCourt(g, side);
    for (const a of [6, 10.5, 15]) {
      block(g, 'slate', a*side, -8.57, gym + .027, 3.7, 11.32, .054);
      block(g, 'oxide', a*side, -2.95, gym + .06, 3.7, .08, .012);
      treadmill(g, a*side);
      resistanceBench(g, a*side);
    }
  }
}
