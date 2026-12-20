import { Group, Matrix4 } from 'three';
import { block, loft } from './forms.mjs';

const sides = [-1, 1];
const offset = 75;

// Turn a loft across the gap. Local +Z runs outboard and +X points aft.
// The flared ends bury into both the shoulder and the pod's inner wall.
function strut(pod, z, sweep) {
  const arm = new Group();
  arm.position.set(27 - offset, 0, z);
  arm.rotation.y = Math.PI / 2;
  pod.add(arm);
  const section = (r, w, h) => [r, r*sweep, 0, w, h, 2];
  loft(arm, 'slate', [
    section(0, 11, 8), section(5, 10, 7), section(11, 7, 4.5),
    section(24, 7, 4.5), section(36, 11, 7),
  ]);
  for (const r of [4, 29]) {
    loft(arm, 'steel', [section(r, 10.8, 7.5), section(r+2, 10.8, 7.5)]);
  }
  loft(arm, 'oxide', [section(10, 8.1, 5.5), section(13, 8.1, 5.5)]);
  for (const s of sides) {
    loft(arm, 'plate', [7, 27].map(r => [r, r*sweep, s*4.5, 4.7, .62, .5]));
    loft(arm, 'black', [13, 24].map(r => [r, r*sweep, s*5.1, 2.9, .23, .15]));
    loft(arm, 'edge', [13, 24].map(r => [r, r*sweep, s*5.3, .55, .16, .1]));
  }
}

// A dark pressure wall sits seven metres inside each open end. The side
// cheeks and the projecting deck lips enclose the approach to the doors.
function endBay(pod, end) {
  const tip = end < 0 ? 180 : 356;
  const at = depth => tip - end*depth;
  const stations = end < 0 ? [.3, 23] : [23, .3];
  for (const s of sides) {
    loft(pod, 'steel', stations.map(d =>
      [at(d), s*(9.7 + .19*d), 0, 2.4 + .055*d, 5.9 + .08*d, 1.7]));
    block(pod, 'oxide', s*8.6, 0, at(3.7), 2, 8, 7);
    block(pod, 'lamp', s*8.6, 0, at(.19), .48, 3.7, .3);
    block(pod, 'steel', 0, s*3.56, at(4.12), 16, .64, 8);
    block(pod, 'slate', 0, s*1.54, at(7), 15.1, 2.86, .42);
    for (const x of [-6, -3, 0, 3, 6]) {
      block(pod, 'hot', x, s*3.43, at(.14), 1.1, .27, .28);
    }
  }
}

function casing(pod) {
  loft(pod, 'black', [
    [187, 0, 0, 11, 6.8, 2], [203, 0, 0, 13.5, 9, 3],
    [333, 0, 0, 13.5, 9, 3], [349, 0, 0, 11, 6.8, 2],
  ]);
  for (const s of sides) {
    // Two armored decks leave the service bays in shadow along the waist.
    const deck = (z, w, h, c) => [z, 0, s*(3.6+h), w, h, c];
    loft(pod, 'slate', [
      deck(180.18, 12, 2.5, 2), deck(203, 18.5, 4, 3.6),
      deck(333, 18.5, 4, 3.6), deck(355.82, 12, 2.5, 2),
    ]);
    for (const t of sides) {
      const at = d => 268 + t*(88-d);
      const cap = d => [at(d), 0, s*(6.24 + d*.065), 12.5 + d*.28, 2.8 + d*.065, 2.2 + d*.06];
      const panel = (name, a, b) => loft(pod, name, t < 0 ? [cap(a), cap(b)] : [cap(b), cap(a)]);
      panel('plate', .3, 14);
      panel('oxide', 14.4, 19.6);
      panel('steel', 20, 23);
    }
    endBay(pod, s);
  }
}

function armor(pod) {
  // Rake each transverse frame and its covers by the same amount. The
  // shear keeps the long sides parallel and the gaps between plates even.
  const rake = new Matrix4().makeShear(0, -.18, 0, 0, 0, 0);
  function swept(finish, stations) {
    loft(pod, finish, stations).geometry.applyMatrix4(rake);
  }
  for (const z of [216, 242, 268, 294, 320]) {
    const rib = (d, rim) => [z+d, 0, 0, 19.2+rim, 12.6+rim, 5.7];
    swept('steel', [rib(-2, 0), rib(-1.4, .7), rib(1.4, .7), rib(2, 0)]);
    swept(z === 216 || z === 320 ? 'oxide' : 'plate', [rib(-.82, .95), rib(.82, .95)]);
  }
  for (const s of sides) {
    for (let i = 0; i < 10; i++) {
      const z = 209.5 + 13*i;
      const plate = d => [z+d, 0, s*8.3, 19, 4.05, 3.7];
      swept('plate', [plate(-6.24), plate(6.24)]);
      const stripe = d => [z+d, 8, s*12.32, 2.35, .24, .16];
      swept(i === 1 || i === 2 ? 'cream' : 'oxide', [stripe(-6), stripe(6)]);
      const cover = d => [z+d, -4.3, s*12.34, 7, .38, .29];
      swept(i % 3 ? 'steel' : 'slate', [cover(-5), cover(5)]);
      if (i === 0 || i === 9) {
        block(pod, 'black', -4, s*12.76, z+.72, 9.5, .25, 6.72);
        for (let j = -2; j <= 2; j++) {
          block(pod, 'plate', -4, s*12.93, z+.72+j*1.3, 8.97, .36, .63);
        }
      }
    }
  }
}

function serviceBays(pod) {
  // Cooling fins fill the shorter gaps where the side wall tapers in.
  for (const [start, count] of [[204, 4], [319, 7]]) {
    for (let i = 0; i < count; i++) {
      block(pod, 'plate', 15.24, 0, start+i*2, 4.2, 8.8, .78).rotation.y = -.27;
    }
  }
  for (const z of [225.7, 251.7, 277.7, 303.7]) {
    for (const s of sides) {
      block(pod, 'steel', 15.7, s*3.9, z, 5.4, .94, 23.5);
      block(pod, 'edge', 18.4, s*3.87, z, .4, .32, 21);
      block(pod, 'slate', 13.7, 0, z+s*5, .6, 6.4, 9.7);
      block(pod, 'oxide', 15, 0, z+s*10.6, 3.5, 7.2, .74);
      block(pod, 'lamp', 18.5, 3.92, z+s*7, .48, .36, 2.6);
      block(pod, 'cream', 16.74, 0, z+s*10.6, .34, 3.6, .58);
    }
    for (let i = -3; i <= 3; i++) {
      block(pod, 'steel', 14.12, 0, z+i*2.6, .52, 5.6, .65);
    }
  }
}

export function addPods(root) {
  const pod = new Group();
  pod.name = 'Starboard pod';
  pod.position.x = offset;
  strut(pod, 245, .3);
  strut(pod, 303, -.16);
  casing(pod);
  armor(pod);
  serviceBays(pod);
  const port = pod.clone();
  port.name = 'Port pod';
  port.position.x = -offset;
  port.rotation.z = Math.PI;
  root.add(port, pod);
}
