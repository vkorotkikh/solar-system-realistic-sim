import { Mesh, Shape, ShapeGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1, 1];
const lounge = 146, mess = 142;

// One washable fabric and a warmer light for the evening watch.
const fabric = material('slate').clone();
fabric.name = 'Seat fabric';
fabric.color.setHex(0x337478);
fabric.metalness = 0;
fabric.roughness = .96;
const amber = material('hot').clone();
amber.name = 'Warm panel';
amber.emissiveIntensity = .55;

const cushion = new RoundedBoxGeometry(1, 1, 1, 1, .1);
function pad(g, x, y, z, w, d, h, finish = fabric) {
  const part = new Mesh(cushion, finish);
  part.position.set(x, y, z);
  part.scale.set(w, d, h);
  g.add(part);
  return part;
}

// All seats, including the single ones in the call booths, bolt to deck rails.
function settee(g, x, y, facing, seats) {
  const width = .78 * seats;
  const back = y - .34 * facing;
  block(g, 'black', x, y, lounge + .15, width, .63, .3);
  block(g, 'steel', x, back, lounge + .64, width, .18, 1.05);
  block(g, 'oxide', x, back, lounge + 1.08, width + .03, .2, .075);
  for (const sign of sides) {
    block(g, 'slate', x + sign * (width / 2 + .06), y, lounge + .38, .13, .85, .76);
    block(g, 'edge', x + sign * (width / 2 + .06), y, lounge + .76, .14, .81, .04);
  }
  for (let i = 0; i < seats; i++) {
    const u = x + (i - (seats - 1) / 2) * .78;
    pad(g, u, y + facing * .08, lounge + .4, .76, .7, .23);
    pad(g, u, y - facing * .19, lounge + .8, .75, .22, .63).rotation.x = facing * .12;
    pad(g, u, back + facing * .12, lounge + 1.15, .57, .22, .21, material('cream'));
  }
}

function table(g, x, y, w, h) {
  block(g, 'black', x, y, lounge + .07, w * .64, .66, .14);
  block(g, 'steel', x, y, lounge + h / 2, w * .45, .28, h);
  block(g, 'oxide', x, y, lounge + h - .1, w, .84, .08);
  block(g, 'cream', x, y, lounge + h - .04, w + .04, .88, .08);
}

// Panoramic screen on the ventral bulkhead. Layered cutouts draw a
// Martian sunset without a texture dependency in the batched deck model.
function cinema(g) {
  const x = 10, y = -14.18;
  block(g, 'black', x, y - .16, lounge + 1.96, 10.3, .3, 3.34);
  block(g, 'slate', x, y, lounge + 2, 10, .04, 2.96);
  drum(g, 'hot', x - 1.3, y + .04, lounge + 2.22, .92, .02, 48).rotation.x = Math.PI / 2;
  drum(g, 'cream', x + 2.6, y + .04, lounge + 2.85, .13, .02).rotation.x = Math.PI / 2;
  function ridge(finish, depth, points) {
    const shape = new Shape();
    shape.moveTo(-5, .52);
    for (const [u, v] of points) shape.lineTo(u, v);
    shape.lineTo(5, .52);
    const part = new Mesh(new ShapeGeometry(shape), finish);
    part.rotation.x = Math.PI / 2;
    part.position.set(x, y + depth, lounge);
    g.add(part);
  }
  ridge(amber, .06, [[-5,2], [-3,2.13], [-2.6,1.96], [.4,1.94], [1,2.17], [5,2.4]]);
  ridge(material('oxide'), .08, [[-5,2.64], [-4.4,2.63], [-4,2.2], [-3.5,2.16],
    [-2.9,1.8], [-.6,1.65], [.5,1.81], [1.4,1.79], [2,2.01], [2.8,2.13], [5,2.78]]);
  ridge(material('black'), .1, [[-5,1.66], [-3.4,1.41], [-2.8,1.14], [-.5,.97],
    [1.7,1.25], [2.6,1.64], [3,1.71], [3.2,2.33], [4.2,2.35], [5,2.11]]);
  for (const side of sides) {
    const u = x + side * 5.82;
    block(g, 'steel', u, y, lounge + 1.67, .97, .65, 3.34);
    for (const h of [.71, 1.68, 2.65]) {
      drum(g, 'black', u, y + .32, lounge + h, .4, .11, 16).rotation.x = Math.PI / 2;
      drum(g, 'plate', u, y + .38, lounge + h, .12, .07, 12).rotation.x = Math.PI / 2;
    }
  }
  block(g, 'slate', x, -7.95, lounge + .02, 14.4, 11.3, .04);
  for (const u of [5.4, 10, 14.6]) {
    for (const v of [-4, -7.42, -10.84]) {
      settee(g, u, v, -1, 3);
      table(g, u, v - 1.18, 1.8, .48);
    }
    block(g, 'steel', u, -8, lounge + 3.58, .34, 10.6, .32);
    block(g, 'hot', u, -8, lounge + 3.41, .055, 10.4, .03).material = amber;
  }
}

function games(g) {
  // Two regulation-size practice tables with net, edge lines and tether points.
  for (const y of [-5.2, -11.25]) {
    const x = -13.9;
    block(g, 'slate', x, y, lounge + .025, 8.3, 5.38, .05);
    for (const s of sides) {
      block(g, 'steel', x + s * .97, y, lounge + .36, .15, 1.23, .72);
      block(g, 'cream', x, y + s * .75, lounge + .756, 2.74, .025, .014);
      block(g, 'cream', x + s * 1.36, y, lounge + .756, .02, 1.5, .014);
      block(g, 'oxide', x, y + s * .81, lounge + .81, .04, .04, .24);
      drum(g, s > 0 ? 'oxide' : 'black', x + s * .98, y + s * .28, lounge + .77, .09, .02, 12);
      block(g, 'cream', x + s * 1.11, y + s * .28, lounge + .77, .14, .035, .018);
    }
    block(g, 'slate', x, y, lounge + .696, 2.78, 1.56, .08);
    block(g, 'plate', x, y, lounge + .74, 2.74, 1.525, .04).material = fabric;
    block(g, 'cream', x, y, lounge + .76, 2.74, .012, .005);
    block(g, 'black', x, y, lounge + .84, .012, 1.62, .16);
    block(g, 'cream', x, y, lounge + .92, .019, 1.62, .015);
  }
  // Magnetic chess sets. Captured men stow in the drawer under the board.
  for (const x of [-4.4, -7.55]) for (const y of [-5.1, -11.1]) {
    table(g, x, y, 1.45, .75);
    for (const side of sides) settee(g, x, y + side * 1.05, -side, 2);
    for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) {
      block(g, 'slate', x + (i - 3.5) * .08, y + (j - 3.5) * .08, lounge + .753, .08, .08, .006);
    }
    for (const side of sides) for (const i of [-3, -2, 0, 1, 3]) {
      const h = i === 0 ? .112 : .064;
      const v = i === 0 ? 3.5 : Math.abs(i) - .5;
      drum(g, side > 0 ? 'black' : 'oxide', x + side * (i + .5) * .08,
        y + side * v * .08, lounge + .755 + h / 2, .029, h, 8, .015);
    }
  }
}

function library(g) {
  // Bound manuals sit behind retaining bars between the uprights.
  const spines = ['edge', 'cream', 'plate', 'oxide', 'slate', 'cream', 'steel'];
  for (const x of [4, 6.4, 8.8, 11.2, 13.6]) {
    block(g, 'slate', x, 14.17, lounge + 1.34, 2.38, .62, 2.68);
    for (const side of sides) {
      block(g, 'plate', x + side * 1.14, 13.78, lounge + 1.5, .08, .35, 2);
    }
    for (const h of [.59, 1.06, 1.53, 2]) {
      block(g, 'steel', x, 13.82, lounge + h, 2.34, .37, .06);
      for (let i = 0; i < 19; i++) {
        const k = (i + Math.round(h * 10 + x)) % spines.length;
        const height = .32 + .022 * (k - 3);
        block(g, spines[k], x - 1 + i * .11, 13.79, lounge + h + .03 + height / 2, .1, .23, height);
      }
      block(g, 'edge', x, 13.64, lounge + h + .18, 2.36, .04, .034);
    }
    block(g, 'hot', x, 13.83, lounge + 2.53, 2.23, .07, .04).material = amber;
  }
  for (const x of [5.2, 10, 14.8]) for (const y of [5, 10.33]) {
    table(g, x, y, 2.63, .73);
    for (const side of sides) {
      settee(g, x, y + side * 1.12, -side, 3);
      block(g, 'black', x + side * .67, y + side * .21, lounge + .75, .36, .26, .04, .13);
      block(g, 'edge', x + side * .67, y + side * .21, lounge + .773, .32, .22, .012, .13);
    }
    block(g, 'slate', x, y, lounge + 1.08, .09, .1, .7);
    block(g, 'steel', x, y, lounge + 1.43, 1.91, .33, .09);
    block(g, 'hot', x, y, lounge + 1.38, 1.84, .31, .028).material = amber;
  }
}

function calls(g) {
  // Sound baffles, camera, screen, keyboard and a message waiting light.
  for (let i = 0; i < 6; i++) {
    const x = -4 - i * 2.23;
    block(g, 'slate', x, 14.15, lounge + 1.38, 2.22, .56, 2.76);
    block(g, 'plate', x, 12.8, lounge + 2.7, 2.22, 2.66, .16);
    for (const side of sides) {
      const u = x + side * 1.07;
      block(g, 'steel', u, 12.72, lounge + 1.33, .085, 2.48, 2.66);
      block(g, 'oxide', u, 11.47, lounge + 1.84, .09, .04, .54);
    }
    block(g, 'black', x, 13.79, lounge + 1.49, 1.43, .17, .95);
    block(g, 'plate', x, 13.69, lounge + 1.49, 1.33, .06, .76).material = fabric;
    drum(g, 'black', x, 13.74, lounge + 2, .053, .13, 12).rotation.x = Math.PI / 2;
    for (let k = -4; k <= 4; k++) {
      block(g, 'cream', x + k * .072, 13.65, lounge + 1.49, .036, .02, .074 + .24 * Math.cos(k * 1.2) ** 2);
    }
    block(g, 'cream', x, 13.55, lounge + .76, 2.06, .85, .1);
    block(g, 'black', x, 13.37, lounge + .83, .61, .21, .04);
    block(g, i % 3 ? 'lamp' : 'hot', x, 11.46, lounge + 2.7, .52, .06, .045);
    settee(g, x, 12.55, 1, 1);
  }
  for (const x of [-5, -10, -15]) for (const y of [4.24, 8.91]) {
    table(g, x, y, 1.94, .65);
    for (const side of sides) settee(g, x, y + side * 1.04, -side, 2);
  }
}

function drinks(g, z, x, y) {
  block(g, 'slate', x, y, z + 1.17, 2.5, .87, 2.34);
  block(g, 'oxide', x, y + .44, z + 2, 2.5, .11, .3);
  block(g, 'edge', x, y + .48, z + .89, 2.54, .62, .1);
  for (const dx of [-.78, 0, .78]) {
    const u = x + dx;
    block(g, 'black', u, y + .44, z + 1.38, .7, .06, .87);
    block(g, 'steel', u, y + .61, z + 1.69, .69, .34, .23);
    block(g, dx === 0 ? 'hot' : 'lamp', u, y + .79, z + 1.69, .27, .03, .05);
    drum(g, 'edge', u, y + .65, z + 1.52, .07, .12, 10);
    drum(g, 'cream', u, y + .65, z + 1.05, .082, .22, 12, .1, true);
  }
}

function messTable(g, x, y) {
  // Cross frames secure both bench rails and the table to the same two feet.
  for (const side of sides) {
    const u = x + side * 1.04, v = y + side * .77;
    block(g, 'slate', u, y, mess + .09, .24, 1.91, .18);
    block(g, 'steel', u, y, mess + .39, .2, .45, .68);
    for (const sign of sides) block(g, 'steel', u, y + sign * .77, mess + .27, .19, .25, .22);
    block(g, 'steel', x, v, mess + .38, 3.03, .41, .09);
    block(g, 'slate', x, v + side * .23, mess + .64, 3.03, .084, .59);
    block(g, 'oxide', x, v + side * .23, mess + .94, 3.05, .1, .064);
    for (const offset of [-1.125, -.375, .375, 1.125]) {
      block(g, 'plate', x + offset, v, mess + .465, .72, .44, .095);
      block(g, 'black', x + offset, y + side * .38, mess + .81, .36, .04, .022);
    }
  }
  block(g, 'edge', x, y, mess + .74, 3.18, 1, .1);
  block(g, 'cream', x, y, mess + .79, 3.12, .95, .036);
  // A divided tray in the magnetic catch, plus a capped flask.
  const u = x - .375, v = y + .21;
  block(g, 'steel', u, v, mess + .834, .45, .32, .034);
  block(g, 'plate', u - .08, v, mess + .854, .24, .28, .012);
  for (const s of sides) block(g, 'edge', u + .131, v + s * .073, mess + .854, .13, .13, .012);
  drum(g, 'oxide', u + .31, v, mess + .927, .063, .24, 10);
  drum(g, 'black', u + .31, v, mess + 1.067, .052, .04, 10);
}

function galley(g, side) {
  const x = side * 9.4, y = -10.76;
  // The cooks have a clear lane between the ovens and the serving hatch.
  block(g, 'black', x, y, mess + .44, 11.9, 1.16, .88);
  block(g, 'edge', x, y, mess + .93, 12, 1.32, .1);
  block(g, 'steel', x, y + .77, mess + .83, 12, .51, .07);
  block(g, 'oxide', x, y + 1, mess + .87, 12, .06, .09);
  block(g, 'steel', x, y, mess + 2.66, 12, 1.42, .55);
  block(g, 'oxide', x, y + .71, mess + 2.68, 12, .06, .29);
  for (const dx of [-5.84, -2, 2, 5.84]) {
    block(g, 'edge', x + dx, y, mess + 1.97, .15, .59, 3.54);
  }
  for (let i = 0; i < 6; i++) {
    const u = x - 5 + i * 2;
    block(g, 'plate', u, y + .55, mess + .49, 1.92, .12, .62);
    block(g, 'lamp', u, y + .45, mess + 2.37, 1.74, .09, .05);
    block(g, 'slate', u, -13.89, mess + 1.58, 1.98, 1.2, 3.16);
    for (const h of [.79, 2.16]) {
      block(g, 'plate', u, -13.28, mess + h, 1.81, .12, 1.25);
      block(g, 'black', u, -13.2, mess + h, 1.34, .05, .78);
      block(g, 'edge', u, -13.12, mess + h + .46, 1.48, .17, .08);
      block(g, 'hot', u + .78, -13.2, mess + h, .08, .08, .19);
    }
    if (i === 0 || i === 5) {
      for (let j = 0; j < 8; j++) block(g, 'edge', u, y, mess + 1 + .046 * j, .82, .64, .04);
    } else {
      block(g, 'slate', u, y, mess + 1.58, 1.91, .77, .11);
      block(g, 'hot', u, y, mess + 1.52, 1.77, .56, .03).material = amber;
      for (const sign of sides) {
        const v = u + sign * .46;
        block(g, 'steel', v, y, mess + 1.01, .84, .84, .09);
        block(g, 'edge', v, y, mess + 1.07, .75, .75, .06);
        block(g, 'black', v, y, mess + 1.13, .27, .08, .07);
        block(g, 'edge', u + sign * .89, y, mess + 1.26, .046, .06, .57);
      }
    }
  }
  drinks(g, mess, side * 17.78, -13.96);
}

export function commons(g) {
  cinema(g);
  games(g);
  library(g);
  calls(g);
  drinks(g, lounge, -17.95, 3);
  // Fifteen tables per side, eight places per table. Two sittings feed 480.
  for (const side of sides) {
    galley(g, side);
    for (const x of [4.6, 9.45, 14.3]) {
      for (const y of [3.7, 7.7, 11.7]) messTable(g, side * x, y);
    }
    for (const x of [4.8, 10, 15.2]) {
      for (const y of [-3.45, -6.58]) messTable(g, side * x, y);
    }
  }
}
