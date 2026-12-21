import { forwardZ, raisedY, raisedZ, ventralZ } from './stations.mjs';
import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';

const sides = [-1, 1];

const gunHeight = 5.2;
const gunSpacing = 9;
const muzzleZ = 26;
export const shutterTravel = 1.55;

function railgun(gun) {
  // Armored mantlet, sliding breech and the insulating block at the root
  // of the blades. The open channel starts at the face of this block.
  loft(gun, 'black', [
    [6, 0, 0, 3.8, 3.8, 1.1], [9, 0, 0, 3.67, 3.6, 1],
    [10, 0, 0, 3.3, 3.2, .9],
  ]);
  loft(gun, 'steel', [
    [9.6, 0, 0, 3.12, 3, .93], [11.6, 0, 0, 3.12, 3, .93],
    [14.8, 0, 0, 2.17, 2.34, .68],
  ]);
  loft(gun, 'black', [[14.6, 0, 0, 2.13, 2.3, .64], [15.6, 0, 0, 2, 2.17, .55]]);
  for (const s of sides) {
    block(gun, 'oxide', s * 3.09, 0, 10.77, .18, 3.9, 1.52);

    // The upper and lower shoes are mirror images. Each has a bright
    // contact surface, a separate power bus and a replaceable nose cap.
    block(gun, 'edge', 0, s * .84, 27, 2.12, .38, 23.6);
    loft(gun, 'slate', [
      [15.2, 0, s * 1.47, 1.69, .6, .24], [18, 0, s * 1.44, 1.69, .57, .24],
      [21, 0, s * 1.35, 1.4, .48, .2], [38.6, 0, s * 1.35, 1.4, .48, .2],
    ]);
    block(gun, 'cream', 0, s * 2.03, 16.8, 2.8, .22, .75);
    block(gun, 'steel', 0, s * 1.84, 27.65, 1.84, .25, 13.5);
    for (const side of sides) {
      block(gun, 'edge', side * 1.39, s * 1.34, 27.65, .14, .19, 13.5);
    }
    loft(gun, 'oxide', [
      [34, 0, s * 1.4, 1.36, .46, .16], [34.6, 0, s * 1.4, 1.6, .61, .2],
      [36.1, 0, s * 1.4, 1.6, .61, .2],
    ]);
    loft(gun, 'steel', [
      [36.04, 0, s * 1.39, 1.54, .57, .18], [38.4, 0, s * 1.31, 1.51, .54, .18],
    ]);
    loft(gun, 'edge', [
      [38.35, 0, s * 1.27, 1.47, .62, .21], [39, 0, s * 1.21, 1.28, .56, .18],
    ]);
  }
}

// A shallow keel and a longer, pitched roof shield the conductors. The
// side openings keep the split between the upper and lower rails visible.
function shroud(gun) {
  loft(gun, 'plate', [
    [5, 0, 2.6, 2.55, .72, .48], [7.4, 0, 2.52, 2.55, .68, .48],
    [12.8, 0, 1.91, 2.08, .58, .37], [23.7, 0, 1.62, 1.56, .35, .25],
    [26.2, 0, 1.7, 1.56, .26, .2],
  ]);
  loft(gun, 'slate', [
    [5.9, 0, -2.18, 2.24, .67, .43], [11.8, 0, -1.62, 1.83, .44, .31],
    [26.2, 0, -1.7, 1.52, .26, .19],
  ]);
  // Dorsal spine and a band of thermal cladding over the feed lines.
  loft(gun, 'steel', [
    [7.2, 0, 3.1, 1.34, .23, .13], [12.8, 0, 2.45, 1.26, .24, .14],
    [23.6, 0, 1.93, .77, .19, .11],
  ]);
  loft(gun, 'oxide', [
    [11.4, 0, 2.16, 2.21, .63, .4], [12.8, 0, 2.06, 2.16, .66, .41],
    [13.98, 0, 1.97, 2.09, .65, .41],
  ]);
  for (const side of sides) {
    loft(gun, 'steel', [
      [6.2, side * 2.12, 1.2, .37, 1.53, .28],
      [9.8, side * 2.05, 1.28, .31, 1.19, .24],
      [13.86, side * 1.78, 1.45, .28, .58, .18],
    ]);
    block(gun, 'cream', side * 2.37, 1.23, 8.47, .13, 1.71, .54);
  }
}

// The back of the guide forms a 2.56 × 2.84 m rectangular port. A pair
// of raked braces support the portions of the track above and below it.
function guides(gun) {
  for (const s of sides) {
    block(gun, 'black', 0, s * 1.65, 26.04, 3.23, .46, .8);
    block(gun, 'steel', s * 1.57, 0, 26.11, .58, 6.16, .66);
    block(gun, 'slate', s * 1.7, 0, 26.71, .32, 6.16, .73);
    block(gun, 'edge', s * 1.6, 0, 27.04, .43, 6.16, .21);
    for (const end of sides) {
      loft(gun, 'plate', [
        [22.3, s * 1.35, end * 1.36, .24, .49, .15],
        [25.95, s * 1.52, end * 2.28, .3, .84, .19],
      ]);
      block(gun, 'oxide', s * 1.64, end * 3.1, 26.51, .54, .27, 1.38);
    }
  }
}

function shutter(group, x, y, z, s) {
  // A pair of lugs runs between the back plate and the bright front
  // keeper on each side. The two leaves meet at the axis of the bore.
  const leaf = new Group();
  leaf.position.set(x, y + s * .75, z + muzzleZ);
  group.add(leaf);
  block(leaf, 'black', 0, 0, .7, 2.7, 1.5, .38);
  for (const side of sides) block(leaf, 'steel', side * 1.38, 0, .7, .26, 1.18, .28);
  loft(leaf, 'plate', [
    [.85, 0, 0, 1.34, .7, .14], [.97, 0, 0, 1.21, .61, .14],
  ]);
  block(leaf, 'oxide', 0, s * .33, .97, 2.34, .38, .06);
  block(leaf, 'steel', 0, -s * .29, .97, 1.72, .22, .06);
}

function barbette(turret) {
  // The lower flange beds into the deck. A dark race leaves a shadow
  // line under the rotating armor even when the sun is low.
  function ring(finish, y, radius, height, top = radius) {
    drum(turret, finish, 0, y, 0, radius, height, 24, top).rotation.x = -Math.PI / 2;
  }
  ring('steel', .37, 10, 1.06, 9.56);
  ring('oxide', .94, 9.6, .36, 9.48);
  ring('black', 1.5, 8.88, .98);
  ring('plate', 2.19, 9.33, .64, 9.82);
}

function housing(turret) {
  loft(turret, 'plate', [
    [-11, 0, 6.2, 7.5, 3.1, 1.5], [-8, 0, 6.5, 10, 4.25, 1.9],
    [2, 0, 6.5, 10, 4.25, 1.9], [8.2, 0, 6.5, 8.3, 3.15, 1],
  ]);
  // Both recoil packs sit under separate plated lids. The forward ends
  // slope down over the mantlets, leaving the center seam exposed.
  for (const s of sides) {
    loft(turret, 'oxide', [
      [1, s * 4.38, 10.4, 3.7, .6, .34], [2, s * 4.38, 10.4, 3.72, .85, .39],
      [7.6, s * 5.5, 10.04, 3.35, .73, .39], [8.8, s * 5.5, 9.96, 3.15, .45, .25],
    ]);
    block(turret, 'slate', s * 4.4, 10.75, -3.29, 7.35, .42, 9.13);
    block(turret, 'steel', s * 4.4, 10.99, -3.29, 6.83, .29, 8.62);
    for (const z of [-6.45, -5.32]) block(turret, 'cream', s * 5.6, 11.15, z, 3.45, .12, .49);

    // A cooling grille aft of each trunnion, with an armored end cap
    // centered on the transverse elevation axis.
    block(turret, 'black', s * 10, 6.5, -4.78, .65, 4.65, 6.18);
    for (let i = 0; i < 5; i++) {
      block(turret, 'steel', s * 10.35, 6.5, -7.14 + i * 1.16, .63, 4.2, .63);
    }
    for (const [finish, x, r] of [['slate', 10, 2.72], ['oxide', 10.52, 2.16], ['steel', 10.84, 1.57]]) {
      drum(turret, finish, s * x, 6.5, 1.77, r, .72, 12).rotation.y = s * Math.PI / 2;
    }
    block(turret, 'edge', s * 11.2, 6.5, 1.77, .18, .39, 2.4);
  }
  block(turret, 'black', 0, 6.24, -11, 11.74, 5.2, .44);
  for (let i = 0; i < 4; i++) {
    block(turret, 'steel', 0, 4.44 + i * 1.19, -11.31, 11.18, .61, .68);
  }

  // Offset sight with a shielded lens and a smaller ranging aperture.
  loft(turret, 'plate', [
    [-4.6, -4, 11.1, 1.6, .27, .18], [-2.2, -4, 11.72, 1.86, 1.05, .49],
    [1.68, -4, 11.72, 1.86, 1.05, .49],
  ]);
  block(turret, 'black', -4, 11.9, 1.67, 2.68, 1.27, .33);
  block(turret, 'lamp', -4.46, 11.9, 1.86, 1.3, .44, .14);
  block(turret, 'hot', -3.13, 11.9, 1.86, .4, .44, .14);
}

export function addBattery(root, upper, lower) {
  const mount = new Group();
  const body = new Group();
  body.scale.setScalar(.8);
  mount.add(body);
  barbette(body);
  housing(body);

  // Reduce the carriage and blades independently so the two firing axes
  // retain their separation. The shrouds and tracks use ship coordinates.
  const axes = [-gunSpacing / 2, gunSpacing / 2];
  for (const x of axes) {
    const gun = new Group();
    gun.position.set(x, gunHeight, 0);
    mount.add(gun);
    const blades = new Group();
    blades.scale.setScalar(muzzleZ / 39);
    gun.add(blades);
    railgun(blades);
    shroud(gun);
    guides(gun);
  }

  const stations = [['Dorsal 1', 30, forwardZ], ['Dorsal 2', raisedY, raisedZ], ['Ventral 1', -27, ventralZ]];
  for (const [name, y, z] of stations) {
    const turret = mount.clone();
    turret.name = name;
    turret.position.set(0, y, z);
    if (y < 0) turret.rotation.z = Math.PI;
    root.add(turret);

    // Both shutter groups move along ship Y, even on the inverted mount.
    const axisY = y + Math.sign(y) * gunHeight;
    for (const x of axes) {
      shutter(upper, x, axisY, z, 1);
      shutter(lower, x, axisY, z, -1);
    }
  }
}
