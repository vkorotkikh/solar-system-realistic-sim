import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { shell, strip } from './panels.mjs';
import { angle, bowBeacon, chine, keel, rake, shoulder } from './section.mjs';

const sides = [-1, 1];
const sill = { x: 21.2, y: 5.65 }, lintel = { x: 15.6, y: 15.1 };
const flankX = y => chine.x - (y - chine.y) * Math.tan(angle);

// A flat across the top and bottom lets each hatch sit just above the sill.
// The six apertures expose the dark seal behind the silver face.
function hatchFace() {
  const face = new Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4;
    const x = 2.54 * Math.cos(a), y = 2.54 * Math.sin(a);
    if (i === 0) face.moveTo(x, y);
    else face.lineTo(x, y);
  }
  face.closePath();
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const c = Math.cos(a), s = Math.sin(a);
    const slot = new Path();
    slot.moveTo(.56 * c, .56 * s);
    for (const [x, y] of [[.89, .31], [1.63, .59], [1.99, .32], [1.99, -.32], [1.63, -.59], [.89, -.31]]) {
      slot.lineTo(x * c - y * s, x * s + y * c);
    }
    slot.closePath();
    face.holes.push(slot);
  }
  return new ExtrudeGeometry(face, { depth: .18, bevelEnabled: false });
}

function launchers(ship) {
  const bank = new Group();
  bank.name = 'Recessed bow launchers';
  ship.add(bank);
  // Clockwise winding exposes the inside of the well. Each return runs
  // from the flat rear bulkhead to the same raked plane as the bow armor.
  const opening = [
    [-sill.x, sill.y], [-lintel.x, lintel.y], [lintel.x, lintel.y], [sill.x, sill.y],
  ];
  const back = opening.map(([x, y]) => [x, y, 180.9]);
  const lip = opening.map(([x, y]) => [x, y, rake(y) + .16]);
  // Run the bulkhead under the cheek and sill seams at all four corners.
  const bulkhead = back.map(([x, y, z]) => [
    x + Math.sign(x) * .32, y + (y === sill.y ? -.25 : .25), z,
  ]);
  strip(bank, 'black', ...bulkhead.reverse(), [0, 0, .9]);
  shell(bank, [back, lip], ['slate', 'black', 'slate', 'steel'], .36);

  for (const side of sides) {
    const { y, z } = bowBeacon;
    const x = side * bowBeacon.x;
    loft(bank, 'slate', [[z-3.6, x, y, 1.65, 1.26, .65], [z-.57, x, y, 1.31, .99, .52]]);
    drum(bank, 'black', x, y, z-.48, .88, .31, 10);
    drum(bank, 'edge', x, y, z-.28, .72, .21, 10, .64);
    drum(bank, 'lamp', x, y, z-.125, .52, .25, 10, .42);
  }

  const face = hatchFace();
  for (let i = -2; i <= 2; i++) {
    const x = i * 6.5, y = 8.9;
    loft(bank, 'steel', [
      [180.8, x, y, 2.96, 2.96, 1.73], [183.75, x, y, 2.96, 2.96, 1.73],
      [184.07, x, y, 2.72, 2.72, 1.59],
    ]);
    drum(bank, 'black', x, y, 184.06, 2.77, .22, 8).rotation.z = Math.PI / 8;
    const lid = new Mesh(face, material('edge'));
    lid.position.set(x, y, 184.15);
    bank.add(lid);
    drum(bank, 'steel', x, y, 184.36, .42, .14, 6);

    const u = i * 5.26, v = 13.48;
    loft(bank, 'plate', [[180.8, u, v, 1.32, 1.48, .38], [184.67, u, v, 1.12, 1.39, .3]]);
    block(bank, 'black', u, v, 184.7, 1.59, 2.39, .14);
    block(bank, 'steel', u, v, 184.8, 1.14, 2.04, .16);
    block(bank, 'edge', u, v+.14, 184.92, .43, 1.44, .1);
    block(bank, 'hot', u, v-.76, 184.92, .49, .18, .1);
  }
}

function shutter(ramp) {
  loft(ramp, 'slate', [[-.1, 0, -16.05, 10.2, 4.8, 1.58], [1.24, 0, -16.05, 9.52, 4.19, 1.21]]);
  loft(ramp, 'black', [[1.18, 0, -16.38, 8.4, 3.37, .69], [1.34, 0, -16.38, 8.4, 3.37, .69]]);
  for (let i = 0; i < 6; i++) {
    const y = -13.69 - i * 1.08;
    const w = i === 0 || i === 5 ? 14.8 : 15.9;
    block(ramp, 'steel', 0, y, 1.48, w, .86, .45).rotation.x = -.2;
  }
  for (const side of sides) {
    block(ramp, 'plate', side * 8.93, -16.34, 1.31, .63, 5.75, .54);
    for (const y of [-14.4, -18.3]) block(ramp, 'edge', side * 8.94, y, 1.63, .74, .4, .22);
  }
  block(ramp, 'black', 0, -11.98, 1.32, 3, 1.15, .64);
  drum(ramp, 'lamp', 0, -11.98, 1.75, .41, .27, 10);
}

function aerials(nose) {
  // The two pin aerials and the longer starboard probe aim along the keel.
  const x = 14, y = -9;
  drum(nose, 'steel', x, y, 181.48, 1.74, 2.32, 6, 1.32);
  drum(nose, 'black', x, y, 182.84, 1.05, .54, 6);
  drum(nose, 'edge', x, y, 183.2, .76, .31, 6, .6);
  drum(nose, 'black', x, y, 191.6, .31, 16.8, 8, .1);
  for (const [z, r] of [[183.83, .42], [184.35, .42], [189.3, .33], [196.3, .21], [199.7, .16]]) {
    drum(nose, 'edge', x, y, z, r, .27, 8);
  }
  for (const [u, length] of [[-15, 7], [-13, 5.5]]) {
    drum(nose, 'slate', u, y, 181.59, .85, 1.48, 6, .61);
    drum(nose, 'edge', u, y, 182.45, .5, .39, 6);
    drum(nose, 'black', u, y, 182.5 + length / 2, .18, length, 6, .08);
  }
}

export function addBow(ship) {
  const nose = new Group();
  nose.name = 'Bow armor';
  ship.add(nose);
  const ramp = new Group();
  ramp.position.z = rake(0);
  ramp.rotation.x = Math.atan(rake(1) - rake(0));
  nose.add(ramp);

  // Leave a tenth of a metre under the raised rim for the well lining.
  const bottom = sill.y - .1, top = lintel.y + .1;
  const lowX = sill.x + .1, highX = lintel.x + .1;
  const point = (x, y) => [x, y, rake(y)];
  strip(nose, 'slate', point(-keel.x, keel.y), point(keel.x, keel.y),
    point(lowX, bottom), point(-lowX, bottom), [0, -.05, 1]);
  strip(nose, 'black', point(-flankX(top), top), point(flankX(top), top),
    point(shoulder.x, shoulder.y), point(-shoulder.x, shoulder.y), [0, .05, 1]);
  for (const side of sides) {
    const wing = (finish, offset, depth, ...points) => {
      const corners = points.map(([x, y]) => [x * side, y, rake(y) + offset]);
      if (side < 0) corners.reverse();
      strip(nose, finish, ...corners, [side * .03 * depth, 0, depth]);
    };
    wing('slate', 0, 1, [keel.x, keel.y], [chine.x, chine.y], [flankX(bottom), bottom], [lowX, bottom]);
    wing('steel', 0, 1, [lowX, bottom], [flankX(bottom), bottom], [flankX(top), top], [highX, top]);

    // Miter both stripes continuously from the shutter notch, around
    // the two bevels at the chine and up to the beacons.
    const slope = (chine.x - keel.x) / (chine.y - keel.y);
    const border = inset => {
      const dx = inset * Math.hypot(1, slope);
      return [
        [9.12 + inset * .86, keel.y + inset],
        [keel.x + inset * slope - dx, keel.y + inset],
        [chine.x - dx, chine.y], [flankX(top) - dx, top],
      ];
    };
    for (const [paint, start, end] of [['edge', .1, .25], ['oxide', .32, 1.45]]) {
      const outer = border(start), inner = border(end);
      for (let i = 1; i < outer.length; i++) {
        wing(paint, .14, .22, outer[i-1], outer[i], inner[i], inner[i-1]);
      }
    }
    wing('plate', .21, .45, [lowX+.35, bottom], [lowX+1.24, bottom], [highX+.29, top], [highX+.1, top]);

    // The access panel joints turn inward to meet the shutter frame.
    block(ramp, 'black', side * 10.8, -2.13, .025, .16, 11.1, .09);
    block(ramp, 'black', side * 9.66, -8.8, .025, .16, 3.3, .09, -side * Math.PI / 4);
    block(ramp, 'black', side * 8.5, -10.74, .025, .16, 1.65, .09);
    for (const y of [-6.55, 1.9]) {
      block(ramp, 'black', side * 10.08, y, .06, 1.2, .69, .18);
      drum(ramp, 'steel', side * 10.08, y, .21, .32, .19, 6, .24);
      block(ramp, 'edge', side * 10.08, y, .32, .25, .078, .06);
    }
    loft(ramp, 'steel', [[-.1, side * 13.91, -15.69, 3.51, 3.29, 1.08],
      [.67, side * 13.91, -15.69, 3.19, 2.97, .91]]);
    for (const x of [12.51, 15.31]) {
      drum(ramp, 'black', side * x, -15.69, .83, 1.27, .57, 8);
      drum(ramp, 'edge', side * x, -15.69, 1.17, .93, .21, 8);
      drum(ramp, 'black', side * x, -15.69, 1.29, .76, .15, 8);
    }
  }
  shutter(ramp);
  aerials(nose);
  launchers(ship);
}
