import { Group } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { angle as flankAngle, flankPoint, keel } from './section.mjs';
import { railgunSeat } from './shoulders.mjs';
import { crownHeight } from './spine.mjs';

const sides = [-1, 1];
// Rotate a mount's local +Y onto the outward normal of the upper armor.
const flankTilt = side => side * (flankAngle - Math.PI / 2);

function assembly(ship, name) {
  const part = new Group();
  part.name = name;
  ship.add(part);
  return part;
}

// All mounts use local +Y for the deck normal and +Z toward the bow.
function race(mount, finish, y, radius, height, top = radius) {
  drum(mount, finish, 0, y, 0, radius, height, 24, top).rotation.x = -Math.PI / 2;
}

function railgun(gun, side) {
  // A canted seat on the shoulder carries a single rail clear of the pod rack.
  const { x, y, z, angle } = railgunSeat;
  gun.position.set(x * side, y, z);
  gun.rotation.z = -side * angle;
  race(gun, 'steel', .12, 5.05, .76, 4.65);
  race(gun, 'oxide', .53, 4.63, .32);
  race(gun, 'black', .98, 4.07, .68);
  race(gun, 'plate', 1.49, 4.2, .55, 4.47);

  loft(gun, 'slate', [
    [-7, 0, 4.6, 3.55, 2, 1], [-5, 0, 5.1, 4.88, 3.6, 1.24],
    [2, 0, 5.1, 4.88, 3.6, 1.24], [7.1, 0, 5, 3.43, 2.6, .94],
  ]);
  loft(gun, 'plate', [
    [-5.8, 0, 7.43, 3.1, .65, .4], [-4.2, 0, 8.24, 4.13, 1.03, .89],
    [2, 0, 8.24, 4.13, 1.03, .89], [6.35, 0, 7.65, 2.98, .54, .43],
  ]);
  block(gun, 'black', 0, 9.27, -1.45, 4.7, .14, 4.75);
  for (let i = 0; i < 6; i++) {
    block(gun, 'steel', 0, 9.4, -3.27 + i * .73, 4.38, .19, .49).rotation.x = -.23;
  }
  for (const s of sides) {
    block(gun, 'oxide', s * 2.88, 9.28, -1.25, .61, .11, 5.58);
    block(gun, 'plate', s * 4.87, 5, -3.26, .43, 4.24, 3.11);
    block(gun, 'cream', s * 5.09, 5, -3.93, .06, 3.32, .42);
    for (let j = 0; j < 4; j++) block(gun, 'slate', s * 5.1, 3.91 + j * .73, -2.67, .08, .35, 1.21);
    for (const [finish, x, r] of [['black', 4.92, 2.21], ['steel', 5.18, 1.86], ['slate', 5.43, 1.24]]) {
      drum(gun, finish, s * x, 5.3, .86, r, .34, 12).rotation.y = Math.PI / 2;
    }
    block(gun, 'edge', s * 5.61, 5.3, .86, .13, .35, 1.88);
    for (let j = 0; j < 8; j++) {
      const a = Math.PI * j / 4;
      drum(gun, 'edge', s * 5.39, 5.3 + 1.52 * Math.cos(a), .86 + 1.52 * Math.sin(a), .12, .14, 6)
        .rotation.y = Math.PI / 2;
    }
    loft(gun, 'plate', [
      [3.4, s * 4.33, 5.41, .58, 1.74, .38], [6.7, s * 3.42, 5.23, .58, 1.36, .38],
      [7.35, s * 3.08, 5.18, .45, 1.14, .3],
    ]);
  }
  loft(gun, 'steel', [[.95, 0, 8.92, 1.24, .45, .28], [3, 0, 9.14, 1.44, .85, .34], [5.7, 0, 8.9, 1.44, .85, .34]]);
  block(gun, 'black', 0, 8.95, 5.74, 2.44, .92, .18);
  block(gun, 'lamp', -.37, 8.95, 5.86, 1.09, .22, .1);
  block(gun, 'hot', .69, 8.95, 5.86, .33, .22, .1);

  // Open the channel all the way back to the dark face of the mantlet.
  loft(gun, 'black', [[6.98, 0, 5.85, 2.16, 1.95, .6], [8.2, 0, 5.85, 1.8, 1.8, .6]]);
  for (const s of sides) {
    const blade = (z, w, h) => [z, 0, 5.85 + s * (.43 + h), w, h, .18];
    loft(gun, 'steel', [blade(8, 1.57, .65), blade(10.2, 1.18, .46), blade(20.3, 1.18, .46)]);
    loft(gun, 'oxide', [blade(18.2, 1.26, .52), blade(19.01, 1.26, .52)]);
    loft(gun, 'plate', [blade(20.2, 1.24, .49), blade(21, 1.12, .42)]);
    block(gun, 'edge', 0, 5.85 + s * .39, 14.54, 1.82, .11, 12.91);
    block(gun, 'slate', 0, 5.85 + s * 1.37, 14.1, 1.72, .15, 7.89);
    for (const x of [-.5, .5]) block(gun, 'plate', x, 5.85 + s * 1.46, 14.1, .23, .09, 7.81);
  }
}

export function pointDefense() {
  const gun = new Group();
  race(gun, 'steel', .03, 1.67, .52, 1.49);
  race(gun, 'black', .44, 1.23, .4);
  loft(gun, 'slate', [
    [-1.47, 0, 1.28, .82, .57, .25], [-.85, 0, 1.42, 1.25, .94, .31],
    [.48, 0, 1.42, 1.25, .94, .31], [1.14, 0, 1.46, .79, .69, .19],
  ]);
  for (const s of sides) {
    drum(gun, 'steel', s * 1.25, 1.42, -.16, .54, .4, 12).rotation.y = Math.PI / 2;
    drum(gun, 'black', s * 1.46, 1.42, -.16, .31, .08, 10).rotation.y = Math.PI / 2;
  }
  block(gun, 'black', 0, 2.43, .15, .92, .42, .91);
  block(gun, 'lamp', 0, 2.43, .61, .45, .1, .05);
  drum(gun, 'black', 0, 1.48, 1.26, .59, .67, 12);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    drum(gun, 'steel', .32 * Math.cos(a), 1.48 + .32 * Math.sin(a), 2.46, .117, 1.81, 8);
  }
  drum(gun, 'oxide', 0, 1.48, 1.72, .5, .17, 12);
  drum(gun, 'black', 0, 1.48, 3.05, .48, .28, 12);
  return gun;
}

function sensors(pod, side) {
  // The foot keys into the slope while the larger 1.23 m lens clears it.
  pod.position.set(...flankPoint(side, 19, 1.4), 177);
  pod.rotation.z = flankTilt(side);
  loft(pod, 'steel', [
    [-6, 0, -1.2, 2.82, 1.72, .69], [-3, 0, -.5, 3.22, 2.51, .85],
    [1.8, 0, -.5, 3.22, 2.51, .85], [2.84, 0, -.5, 2.65, 1.82, .58],
  ]);
  // Separate lens wells and a narrow antenna standing proud of the brow.
  for (const [offset, r] of [[-1.08, 1.23], [1.53, .79]]) {
    const x = side * offset;
    drum(pod, 'black', x, -.04, 3.04, r, .86, 16);
    drum(pod, 'edge', x, -.04, 3.5, r * .94, .17, 16);
    drum(pod, 'slate', x, -.04, 3.62, r * .8, .19, 16, r * .68);
    drum(pod, 'lamp', x, .25, 3.72, r * .14, .09, 12);
  }
  for (const s of sides) {
    block(pod, 'slate', s * 1.54, 2, -.84, 1.43, .24, 4);
    for (let i = 0; i < 4; i++) block(pod, 'edge', s * 1.54, 2.14, -2.47 + i * .86, 1.15, .09, .21);
    block(pod, 'slate', s * 3.17, -.49, -.63, .34, 2.57, 4.29);
    block(pod, 'oxide', s * 3.36, -.49, .39, .11, 2.19, .52);
  }
  drum(pod, 'slate', 0, 1.86, .4, .66, 5.8, 12);
  drum(pod, 'steel', 0, 1.86, 4.3, .35, 2.2, 12, .18);
  drum(pod, 'edge', 0, 1.86, 8.6, .12, 6.6, 8, .062);
}

function flankPair(side) {
  const foot = flankPoint(side, 4);
  return { angle: flankTilt(side), positions: [[...foot, 153], [...foot, 168]] };
}

// Keep the mount coordinates available to the inspector after batching.
export const pdcPairs = {
  Dorsal: {angle: 0, positions: [[0, crownHeight, 162], [0, crownHeight, 172]]},
  Ventral: {angle: Math.PI, positions: [[-15, keel.y, 164], [15, keel.y, 164]]},
  Port: flankPair(-1),
  Starboard: flankPair(1),
};

export function addBattery(ship) {
  const pd = pointDefense();
  function pair(name) {
    const {angle, positions} = pdcPairs[name];
    const bank = assembly(ship, name + ' PDCs');
    for (const position of positions) {
      const gun = pd.clone();
      gun.position.set(...position);
      gun.rotation.z = angle;
      bank.add(gun);
    }
  }
  pair('Dorsal');
  pair('Ventral');
  for (const s of sides) {
    const name = s < 0 ? 'Port' : 'Starboard';
    pair(name);
    railgun(assembly(ship, name + ' railgun'), s);
    sensors(assembly(ship, name + ' sensors'), s);
  }
}
