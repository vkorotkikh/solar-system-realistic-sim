import { Group } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { flankTilt, flankPoint, keel } from './section.mjs';
import { placeBearing } from './shoulders.mjs';
import { crownHeight } from './spine.mjs';

const sides = [-1, 1];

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
  placeBearing(gun, side);
  // A low race and a faceted cap sit on the end of the armor wedge.
  race(gun, 'steel', .08, 4.9, .46, 4.74);
  race(gun, 'oxide', .34, 4.72, .18);
  race(gun, 'black', .57, 4.56, .34);
  race(gun, 'steel', .81, 4.39, .22, 4.57);
  loft(gun, 'slate', [
    [-6.9,0,1.92,3.27,.88,.57], [-5,0,2.03,4.78,1.16,.68],
    [2.6,0,2.03,4.78,1.16,.68], [6.85,0,1.99,3.46,.96,.61],
  ]);
  loft(gun, 'plate', [
    [-6.2,0,2.78,2.21,.27,.23], [-4.4,0,3.1,3.85,.5,.46],
    [2,0,3.1,3.85,.5,.46], [6.36,0,2.84,2.62,.23,.21],
  ]);
  block(gun, 'black', 0, 3.6, -1.42, 4.68, .11, 4.85);
  for (let i = 0; i < 6; i++) {
    block(gun, 'steel', 0, 3.68, -3.25 + i*.73, 4.26, .14, .43).rotation.x = -.23;
  }
  for (const s of sides) {
    block(gun, 'oxide', s*2.87, 3.6, -1.17, .44, .08, 5.68);
    block(gun, 'steel', s*4.75, 2, -2.82, .23, .96, 3.28);
    block(gun, 'cream', s*4.88, 2, -3.63, .06, .81, .4);
    for (const [finish, x, r] of [['black',4.8,.93], ['steel',4.94,.76], ['slate',5.07,.47]]) {
      drum(gun, finish, s*x, 2.04, .86, r, .18, 16).rotation.y = Math.PI/2;
    }
    block(gun, 'edge', s*5.17, 2.04, .86, .08, .16, .73);
    loft(gun, 'plate', [
      [3.2,s*3.97,2.14,.76,.74,.31], [6.4,s*2.89,2.14,.82,.71,.25],
      [7.32,s*2.58,2.14,.53,.52,.17],
    ]);
  }
  loft(gun, 'steel', [[1,0,3.43,1.22,.36,.26],[4,0,3.48,1.36,.5,.3],[5.7,0,3.27,1.32,.42,.23]]);
  block(gun, 'black', 0, 3.27, 5.74, 2.41, .64, .16);
  block(gun, 'lamp', -.37, 3.27, 5.86, 1.09, .18, .1);
  block(gun, 'hot', .69, 3.27, 5.86, .33, .18, .1);

  // Keep both rails parallel to +Z, with the lower blade clear of the seat.
  const bore = 2.14;
  loft(gun, 'black', [[6.74,0,bore,2.22,1.03,.55],[8.2,0,bore,1.72,.93,.46]]);
  for (const s of sides) {
    const blade = (z, w, h) => [z, 0, bore + s * (.32 + h), w, h, .12];
    loft(gun, 'steel', [blade(8,1.48,.36),blade(10.2,1.18,.31),blade(20.3,1.18,.31)]);
    loft(gun, 'oxide', [blade(18.2,1.26,.36),blade(19.01,1.26,.36)]);
    loft(gun, 'plate', [blade(20.2,1.24,.34),blade(21,1.12,.31)]);
    block(gun, 'edge', 0, bore + s*.3, 14.54, 1.82, .07, 12.91);
    block(gun, 'slate', 0, bore + s*.96, 14.1, 1.72, .1, 7.89);
    for (const x of [-.5,.5]) block(gun, 'plate', x, bore + s*1.03, 14.1, .23, .08, 7.81);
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
