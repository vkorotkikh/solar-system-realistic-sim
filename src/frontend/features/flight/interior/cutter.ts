import { BufferGeometry, CylinderGeometry, Group, Line, LineBasicMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { KITE } from '../bayDynamics';
import { fitHull } from './kiteHull';
import {
  Section, halfWidth, AIRLOCK, airlockDeck, pitch, floorZ, sides,
  carbon, iron, slate, steel, silver, ivory, rust, red, ochre, blue, teal, glass, ice, warm,
} from './kiteSection';
export { pitch, floorZ } from './kiteSection';

const plum = 0x452867, violet = 0xa05bdc, lilac = 0xdaacff;
const bronze = 0x995126, brass = 0xffae43, copper = 0xca361f;
const moss = 0x48642e, lime = 0xa8d844;

// Directory indices run from the bow down. The lift terminates at the medbay.
export const liftTopIndex = 3;
export function liftLanding(index: number | null) {
  return Math.max(index ?? liftTopIndex, liftTopIndex);
}

const liftX = 1.1, ladderX = -1.1;

function liftCar() {
  const car = new Section(true);
  // Flush, ribbed tread over a shallow tray. Both flanks and the front stay open.
  car.box(violet, 0, 0, -.077, 1.2, 1.48, .086);
  car.box(lilac, 0, 0, -.027, 1.2, 1.48, .014);
  car.box(iron, 0, 0, -.014, 1.16, 1.44, .012);
  for (let i = -4; i <= 4; i++) car.box(slate, 0, i * .15, -.004, .93, .065, .008);
  for (const s of sides) {
    const x = s * .54;
    car.box(lilac, x, 0, -.004, .034, 1.4, .008);
    car.box(violet, x, .63, 1.12, .08, .11, 2.26);
    car.box(lilac, x, .57, 1.13, .032, .02, 2.24);
    for (const h of [.12, 2.14]) car.box(plum, x, .63, h, .12, .16, .19);
    car.box(silver, x, .54, 1, .048, .22, .05);
  }
  car.box(silver, 0, .44, 1, 1.12, .05, .05);
  // Rear console and cantilevered half canopy, all carried on the two uprights.
  car.box(plum, .4, .56, 1.38, .3, .11, .55);
  car.box(glass, .4, .495, 1.48, .23, .035, .19);
  car.box(lilac, .4, .47, 1.5, .15, .022, .052);
  for (const s of sides) car.drum(s > 0 ? ochre : silver, .4 + s * .06, .49, 1.26, .043, .045, true);
  car.box(violet, 0, .38, 2.3, 1.2, .72, .1);
  car.box(lilac, 0, .02, 2.3, 1.06, .03, .062);
  car.box(plum, 0, .37, 2.23, 1.04, .57, .04);
  car.box(lilac, 0, .2, 2.2, .77, .09, .035);
  return car.build('Compact lift car');
}

function liftGuides(decks: Section, top: number) {
  const bottom = floorZ(0) - .12, end = top + 2.54;
  for (const side of sides) {
    const x = liftX + side * .69;
    decks.box(plum, x, .67, (bottom + end) / 2, .092, .13, end - bottom);
    decks.box(lilac, x, .595, (bottom + end) / 2, .048, .03, end - bottom);
    decks.box(violet, x, .65, top + 2.48, .16, .22, .17);
    decks.box(silver, x, .62, top + 2.39, .13, .19, .06);
  }
  // Overhead brake and stops tuck under the intact airlock deck.
  decks.box(plum, liftX, .69, top + 2.72, 1.57, .45, .38);
  decks.box(violet, liftX, .44, top + 2.72, 1.51, .09, .22);
  decks.box(lilac, liftX, .38, top + 2.72, .86, .05, .074);
}

function accessLadder(decks: Section, bottom: number) {
  const end = floorZ(levels.length - 1) + 1.06;
  for (const side of sides) {
    const x = ladderX + side * .34;
    decks.box(steel, x, .35, (bottom + end) / 2, .074, .09, end - bottom);
    for (let i = 0; i <= liftTopIndex; i++) {
      const z = bottom + i * pitch;
      decks.box(ochre, x, .35, z + .69, .093, .11, .74);
      decks.box(iron, x + side * .08, .35, z - .1, .19, .14, .15);
    }
  }
  for (let i = 1; i <= liftTopIndex * 11; i++) {
    decks.box(i % 11 ? silver : brass, ladderX, .35, bottom + i * pitch / 11, .68, .105, .056);
  }
}

// Each slab has just one opening, with 8 cm of clearance around the moving tray.
// Above the medbay the whole starboard side is reclaimed for the passage.
function landing(decks: Section, deck: number, z: number) {
  const index = levels.length - 1 - deck;
  const served = index >= liftTopIndex;
  const left = served ? liftX - .68 : ladderX - .48;
  const right = served ? liftX + .68 : ladderX + .48;
  const front = served ? -.82 : -.2, back = served ? .82 : .9;
  const rear = deck === airlockDeck ? AIRLOCK.y : 2.145;
  function slab(x0: number, x1: number, y0: number, y1: number) {
    decks.box(slate, (x0 + x1) / 2, (y0 + y1) / 2, z - .11, x1 - x0, y1 - y0, .22);
  }
  slab(-1.88, left, -.97, rear);
  slab(right, 1.88, -.97, rear);
  slab(left, right, -.97, front);
  slab(left, right, back, rear);
  decks.box(iron, 0, -1, z - .11, 3.76, .06, .22);
  decks.box(served ? violet : ochre, (left + right) / 2, -1.04, z - .11, right - left, .04, .125);
  for (const side of sides) {
    const x = side < 0 ? left : right;
    decks.box(served ? lilac : brass, x + side * .035, (front + back) / 2, z, .062, back - front, .024);
  }
  if (served) {
    decks.box(iron, liftX - .88, .66, z + 1.22, .32, .13, .42);
    decks.box(violet, liftX - .88, .58, z + 1.22, .24, .06, .34);
    for (const h of [1.15, 1.29]) decks.box(lilac, liftX - .88, .54, z + h, .12, .035, .065);
  }
  if (deck !== airlockDeck) {
    decks.box(iron, 0, 2.08, z + 1.515, 3.7, .18, 3.03);
    decks.box(steel, 0, 1.94, z + 2.54, 3.7, .16, .14);
    decks.box(ice, -.14, 1.84, z + 2.54, .81, .065, .051);
  }
  // Shallow stowage and work panels stay against the rear bulkhead, clear of the aisle.
  if (index > liftTopIndex) {
    const accent = [lime, red, teal, blue, blue, ivory][deck];
    decks.box(slate, -.8, 1.8, z + .58, 1.76, .42, 1.16);
    decks.box(steel, -.8, 1.75, z + 1.16, 1.86, .56, .1);
    for (const x of [-1.22, -.38]) {
      decks.box(iron, x, 1.55, z + .58, .78, .11, .94);
      decks.box(accent, x, 1.48, z + .91, .67, .06, .11);
      decks.box(silver, x, 1.45, z + .71, .27, .07, .059);
    }
  } else if (deck > airlockDeck) {
    decks.box(steel, .73, 1.89, z + 1.55, 1.86, .21, 1.03);
    decks.box(glass, .73, 1.75, z + 1.55, 1.7, .09, .89);
    for (let i = 0; i < 4; i++) decks.box(i ? teal : ice, .38, 1.69, z + 1.82 - i * .14, .69, .05, .054);
    decks.ring(ice, 1.15, 1.69, z + 1.55, .25, .026, true);
  }
  deckSign(decks, index, z);
}

// The room number hangs from the forward edge of the ceiling on every deck.
function deckSign(decks: Section, index: number, z: number) {
  const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const segments = [
    [0, 1, 1, .18], [.51, .5, .18, .86], [.51, -.5, .18, .86], [0, -1, 1, .18],
    [-.51, -.5, .18, .86], [-.51, .5, .18, .86], [0, 0, 1, .18],
  ];
  const height = z + 2.64;
  decks.box(iron, 0, -.91, z + 2.96, 3.76, .18, .14);
  decks.box(carbon, 0, -.99, height, .76, .14, .58);
  const label = String(index + 1).padStart(2, '0');
  [...label].forEach((digit, col) => {
    const cx = (col - (label.length - 1) / 2) * .31;
    segments.forEach(([x, h, w, d], i) => {
      if (digits[Number(digit)].includes('abcdefg'[i])) decks.box(warm, cx + x * .21, -1.08, height + h * .2, w * .21, .06, d * .2);
    });
  });
}

// The pressure bulkheads stay inboard of the launch tubes at the shoulders.
const cabinLimit = 5.32;

function cabinWidth(z: number) {
  const r = halfWidth(z) - .14;
  // The inclined chine limits the rear corners, and the forward mounts
  // occupy the sides of the bridge as far inboard as 4.805 m.
  const rear = r - Math.max(0, 2.17 - .32 * r) * .59 / .545;
  return Math.min(z >= floorZ(9) ? 4.69 : cabinLimit, r - .18, rear);
}

function cabin(decks: Section, deck: number, z: number) {
  const floor = cabinWidth(z), ceiling = cabinWidth(z + pitch);
  const wall = deck === 0 ? moss : deck === 1 ? rust : bronze;
  const trim = deck === 0 ? lime : deck === 1 ? red : brass;
  for (const side of sides) {
    const center = side * (floor + 1.88) / 2;
    decks.box(wall, center, .885, z - .11, floor - 1.88, 2.52, .22);
    decks.box(trim, center, -.42, z - .13, floor - 1.88, .14, .23);
    decks.box(warm, center, -.51, z - .09, floor - 2.6, .035, .04);
    for (let x = 2; x < floor - .08; x += .19) {
      decks.box(trim, side * x, .45, z, .13, 1.69, .038);
    }
    const x = side * (ceiling + 1.86) / 2;
    decks.panel(wall, (u, v, t) => {
      const span = floor + t * (ceiling - floor) - 1.85;
      return [side * (1.85 + span / 2) + span * (u - .5), 1.99 + v * .18, z + t * 3.03];
    });
    decks.box(trim, x, 1.94, z + 2.54, ceiling - 1.95, .16, .14);
    // Keep the room thresholds open below the header.
    decks.box(trim, side * 1.89, 1.92, z + 1.515, .14, .25, 3.03);
    decks.box(trim, side * 1.89, .56, z + 2.81, .14, 2.97, .24);
    decks.box(trim, x, .72, z + 2.95, ceiling - 1.96, 1.92, .16);
    decks.box(warm, x, .01, z + 2.84, ceiling - 2.7, .31, .09);
    decks.beam(trim, [side * floor, .82, z], [side * ceiling, .82, z + pitch], .14, 2.2);
  }
  landing(decks, deck, z);
}

function engineRoom(decks: Section, z: number) {
  for (const side of sides) {
    for (const column of [2.76, 4.17]) {
      const x = side * column;
      decks.drum(silver, x, .89, z + 1.22, .52, 1.85);
      for (const h of [.28, .59, 1.89, 2.19]) decks.drum(iron, x, .89, z + h, .55, .13);
      decks.drum(red, x, .89, z + 1.37, .53, .23);
      decks.drum(ochre, x, .89, z + 2.33, .16, .45);
      decks.drum(steel, x, .89, z + .13, .3, .26);
    }
    decks.box(ochre, side * 3.48, .18, z + .56, 2.42, .12, .12);
    decks.ring(red, side * 3.48, .05, z + .56, .24, .047, true);
    decks.box(steel, side * 3.48, .06, z + .56, .07, .08, .45);
  }
}

function airlock(decks: Section, z: number) {
  // The centre aisle now runs straight to the dorsal pressure door.
  for (const side of sides) {
    decks.box(steel, side * 1.7, 3.42, z + 1.51, .18, 2.9, 3.02);
    decks.box(warm, side * 1.59, 1.98, z + 1.49, .064, .07, 1.7);
    decks.box(slate, side * .72, 4.81, z + 1.24, 1.4, .14, 2.48);
    decks.box(ochre, side * .09, 4.72, z + 1.24, .084, .07, 2.33);
    decks.box(ice, side * .75, 4.71, z + 2.15, .58, .07, .07);
  }
  const x = -3.5, h = z + 1.25;
  decks.box(iron, x, 1.7, h, 2.89, .32, 2.46);
  decks.drum(steel, x, 1.4, h, 1.13, .32, true);
  decks.ring(ochre, x, 1.17, h, 1.03, .074, true);
  decks.drum(carbon, x, 1.18, h, .88, .16, true);
  decks.drum(slate, x, 1.05, h, .79, .15, true);
  decks.drum(glass, x, .94, h + .31, .25, .1, true);
  decks.ring(silver, x, .86, h + .31, .25, .04, true);
  decks.box(red, x, .91, h - .23, .81, .12, .13);
  for (const side of sides) decks.box(warm, x + side * 1.28, 1.38, h, .087, .21, .61);
  // The secured equipment rack sits above the two transfer chests.
  decks.box(ochre, 3.58, 1.24, z + 1.85, 2.98, 1.29, 1.51);
  decks.box(iron, 3.58, .54, z + 1.85, 2.77, .16, 1.3);
  for (const x of [2.47, 3.02, 3.57, 4.12, 4.67]) {
    decks.box(carbon, x, .39, z + 1.73, .19, .22, .83);
    decks.box(steel, x, .39, z + 2.27, .091, .12, .36);
    decks.box(slate, x + .11, .39, z + 1.63, .18, .13, .23, -.28);
    decks.box(silver, x, .26, z + 1.99, .23, .08, .15);
  }
  decks.box(red, 3.58, .19, z + 1.55, 2.88, .08, .12);
  for (const x of [2.83, 4.36]) {
    decks.box(x < 4 ? red : ochre, x, .97, z + .55, 1.41, 1.44, 1.05);
    decks.box(iron, x, .22, z + .55, 1.27, .08, .66);
    decks.box(ivory, x, .15, z + .55, .34, .073, .16);
    for (const side of sides) decks.box(silver, x + side * .49, .13, z + .55, .105, .08, 1.08);
  }
}

function suits(decks: Section, z: number) {
  for (const side of sides) {
    for (const offset of [2.49, 3.53, 4.57]) {
      const x = side * offset;
      decks.box(steel, x, 1.32, z + 1.22, .98, 1.26, 2.37);
      decks.box(iron, x, .66, z + 1.22, .86, .12, 2.02);
      decks.box(ice, x, .57, z + 2.32, .44, .09, .056);
      decks.box(side > 0 ? rust : silver, x, .46, z + 1.28, .43, .42, .65);
      decks.box(ochre, x, .21, z + 1.44, .34, .09, .095);
      decks.add(ivory, new SphereGeometry(.24, 12, 8).translate(x, .44, z + 1.85));
      decks.drum(glass, x, .24, z + 1.86, .163, .11, true);
      decks.box(teal, x - .044, .175, z + 1.934, .12, .03, .035);
      decks.box(iron, x, .21, z + 1.13, .44, .13, .09);
      for (const limb of sides) {
        decks.box(ivory, x + limb * .31, .47, z + 1.27, .15, .24, .68, -.13 * limb);
        decks.box(slate, x + limb * .136, .46, z + .62, .18, .33, .71);
        decks.box(steel, x + limb * .136, .27, z + .68, .18, .08, .15);
        decks.box(carbon, x + limb * .136, .34, z + .31, .19, .47, .18);
      }
    }
  }
}

function medical(decks: Section, z: number) {
  // Fold-out treatment couch, vital signs monitor and sample storage.
  decks.box(ivory, -3.56, 1.74, z + 1.38, 2.9, .41, 2.16);
  for (const size of [.26, .92]) decks.box(red, -4.26, 1.49, z + 1.73, size, .08, 1.18 - size);
  decks.box(iron, -2.91, 1.41, z + 1.63, 1.14, .27, .92);
  decks.box(blue, -2.91, 1.24, z + 1.63, .97, .12, .73);
  const pulse = [1.62, 1.62, 1.72, 1.41, 1.86, 1.62, 1.62, 1.69, 1.62, 1.62];
  for (let i = 1; i < pulse.length; i++) {
    const x = -3.34 + i * .092;
    decks.beam(ice, [x - .092, 1.16, z + pulse[i - 1]], [x, 1.16, z + pulse[i]], .04);
  }
  decks.box(slate, -3.59, .81, z + .36, 1.15, .76, .72);
  decks.box(ivory, -3.59, .66, z + .81, 2.46, .99, .18);
  decks.box(teal, -4.44, .66, z + 1, .6, .86, .2, .21);
  for (const x of [2.54, 3.56, 4.58]) {
    decks.box(ivory, x, 1.35, z + 1.31, .97, 1.08, 2.62);
    for (let i = 0; i < 5; i++) {
      decks.box(teal, x, .76, z + .38 + i * .46, .87, .18, .4);
      decks.box(ice, x - .19, .61, z + .41 + i * .46, .24, .12, .07);
    }
  }
}

function galley(decks: Section, z: number) {
  decks.drum(steel, -3.6, .86, z + .53, .18, 1.06);
  decks.box(ivory, -3.6, .86, z + 1.05, 1.62, 1.55, .14);
  for (const x of [-4.7, -2.5]) {
    decks.box(iron, x, .93, z + .28, .5, 1.43, .56);
    decks.box(rust, x, .93, z + .6, .61, 1.49, .13);
  }
  for (const x of [2.54, 3.56, 4.58]) {
    decks.box(silver, x, 1.36, z + 1.06, .97, .98, 2.08);
    decks.box(x === 3.56 ? glass : iron, x, .83, z + 1.45, .81, .12, .75);
    decks.box(warm, x, .74, z + 1.66, .42, .08, .075);
    decks.box(steel, x, .81, z + .53, .78, .18, .83);
    decks.box(iron, x, .69, z + .78, .47, .07, .064);
    decks.box(teal, x, .74, z + 1.24, .24, .22, .24);
  }
  decks.box(ivory, 3.53, .82, z + .98, 3.09, .92, .12);
}

function quarters(decks: Section, z: number) {
  berths(decks, z, true);
}

function berths(decks: Section, z: number, officers = false) {
  for (const side of sides) {
    const x = side * 3.44;
    if (officers) {
      decks.box(steel, x, 1.74, z + 1.92, 2.7, .46, 1.08);
      decks.box(glass, x, 1.45, z + 1.92, 2.44, .23, .81);
      decks.box(ice, x, 1.31, z + 1.68, 1.7, .06, .04);
    }
    for (const h of officers ? [.15] : [.15, 1.32]) {
      decks.box(iron, x, .92, z + h, 2.71, 1.39, .24);
      decks.box(ivory, x, .89, z + h + .22, 2.42, 1.18, .18);
      decks.box(steel, x + side * 1.3, .92, z + h + .52, .08, 1.1, 1.1);
      decks.box(blue, x - side * .42, .89, z + h + .34, 1.58, 1.22, .14);
      decks.box(silver, x + side * .89, .89, z + h + .43, .54, .97, .22, -.17 * side);
      decks.box(warm, x + side * .89, 1.79, z + h + .87, .51, .14, .105);
      decks.box(steel, x - side * .51, .15, z + h + .48, 1.55, .068, .069);
      for (const d of [-.74, .74]) decks.box(steel, x - side * .51 + d, .15, z + h + .25, .07, .07, .47);
    }
  }
}

function navigation(decks: Section, z: number) {
  // Ephemeris display over the plotting table, opposite a stack of flight computers.
  decks.drum(iron, -3.18, 1, z + .45, .56, .9);
  decks.drum(silver, -3.18, 1, z + .93, .94, .17);
  decks.ring(ice, -3.18, 1, z + 1, .78, .045);
  decks.add(teal, new SphereGeometry(.44, 16, 10).translate(-3.18, 1, z + 1.72));
  decks.add(ice, new TorusGeometry(.71, .02, 5, 32).rotateX(.24).rotateY(-.41).translate(-3.18, 1, z + 1.72));
  for (const x of [2.73, 3.98]) {
    decks.box(steel, x, 1.17, z + 1.21, 1.2, 1.46, 2.38);
    for (let i = 0; i < 7; i++) {
      const h = z + .33 + i * .29;
      decks.box(carbon, x, .38, h, 1, .19, .24);
      decks.box(i % 3 ? ice : warm, x - .28, .25, h, .18, .08, .06);
      decks.box(slate, x + .14, .25, h, .49, .08, .08);
    }
  }
}

function cockpit(decks: Section, z: number) {
  for (const side of sides) {
    const x = side * 3.03;
    decks.box(iron, x, 1.61, z + 1.49, 1.84, .2, 1.48);
    decks.box(blue, x, 1.48, z + 1.7, 1.61, .11, .75);
    for (let i = 0; i < 4; i++) decks.box(ice, x - .38, 1.4, z + 1.51 + i * .13, .47, .05, .044);
    decks.ring(ice, x + .36, 1.35, z + 1.71, .26, .025, true);
    decks.drum(slate, x, .61, z + .33, .24, .65);
    decks.box(iron, x, .63, z + .68, .91, .88, .24);
    decks.box(red, x + side * .43, .62, z + 1.18, .21, .87, 1.21, side * .19);
    decks.box(carbon, x + side * .53, .62, z + 1.86, .28, .53, .36);
    decks.box(silver, x - side * .53, .56, z + .86, .28, .76, .83, -side * .25);
    decks.box(glass, x - side * .56, .56, z + 1.32, .39, .89, .38, side * .46);
    decks.box(warm, x - side * .56, .09, z + 1.3, .16, .09, .07);
  }
}

function cargo(decks: Section, z: number) {
  for (const s of sides) {
    for (const col of [2.8, 4.44]) {
      for (const row of [0, 1]) {
        const x = s * col, h = z + .72 + row * 1.5;
        decks.box(row ? 0x81bd39 : lime, x, .94, h, 1.56, 1.61, 1.42);
        decks.box(moss, x, .11, h, 1.26, .08, 1.02);
        decks.box(lime, x, .06, h, 1.1, .06, .87);
        for (const dx of [-.57, .57]) decks.box(iron, x + dx, .04, h, .13, .15, 1.46);
        decks.box(ivory, x, .01, h + .12, .51, .08, .23);
      }
    }
  }
}

// Keep the exposed edge on the actual armour stations, including the short
// change of angle just above the drive. All colour here belongs to the cut.
function cutEdge(decks: Section) {
  const { stations } = KITE;
  for (const side of sides) {
    for (let i = 1; i < stations.length; i++) {
      const [z0, a] = stations[i - 1], [z1, b] = stations[i];
      decks.panel(steel, (u, v, t) => [
        side * ((t ? b : a) - .28) + .32 * (u - .5), -.16 + .16 * v, t ? z1 : z0,
      ]);
      decks.panel(ice, (u, v, t) => [
        side * ((t ? b : a) - .22) + .16 * (u - .5), -.21 + .05 * v, t ? z1 : z0,
      ]);
    }
  }
  for (const [z, w] of [stations[0], stations[stations.length - 1]]) {
    decks.box(ice, 0, -.18, z - Math.sign(z) * .19, 2 * w - .39, .08, .16);
  }
}

function avionics(decks: Section) {
  const roof = floorZ(10);
  decks.box(copper, 0, -.09, roof + .09, 2 * halfWidth(roof) - .6, .24, .18);
  // Optical turret above two banks of flight computers.
  decks.drum(rust, 0, .47, 23.55, .64, 2.28);
  decks.drum(rust, 0, .18, 24.98, .61, .57);
  decks.drum(steel, 0, .25, 24.66, .76, .23);
  decks.drum(red, 0, .37, 23.51, 1.09, .88, true);
  decks.ring(iron, 0, -.16, 23.51, .83, .19, true);
  decks.drum(glass, 0, -.18, 23.51, .73, .19, true);
  decks.ring(ice, 0, -.31, 23.51, .44, .054, true);
  decks.drum(teal, 0, -.29, 23.51, .32, .1, true);
  for (const side of sides) {
    const x = side * .91;
    decks.box(copper, x, .76, 20.7, 1.79, 1.52, 3.57);
    for (let i = 0; i < 7; i++) {
      const z = 19.25 + i * .46;
      decks.box(iron, x, -.05, z, 1.49, .17, .35);
      decks.box(red, x + side * .23, -.16, z, .73, .075, .15);
      for (const dx of [.22, .46]) decks.box(i % 3 ? warm : ice, x - side * dx, -.16, z, .1, .08, .12);
    }
    // Paired propellant bottles and the feed around the outer thruster wells.
    decks.drum(red, side * 2.47, .54, 20.56, .52, 2.65);
    for (const z of [19.24, 21.88]) {
      decks.add(copper, new SphereGeometry(.51, 12, 8).translate(side * 2.47, .54, z));
      decks.drum(steel, side * 2.47, .54, z, .56, .18);
    }
    decks.beam(red, [side * 3.69, .2, 19.1], [side * 3.17, .2, 21.68], .31);
    decks.beam(copper, [side * 3.17, .2, 21.68], [side * .69, .2, 24.51], .24);
    decks.drum(steel, side * 1.76, .23, 22.98, .5, .69, true);
    decks.drum(carbon, side * 1.76, -.18, 22.98, .38, .14, true);
    decks.ring(red, side * 1.76, -.28, 22.98, .27, .08, true);
  }
}

// Each launch rack spans several decks outside the pressure bulkhead. Stagger
// the two tubes to follow the shoulder, leaving clearance around the pads.
function flankSystems(decks: Section) {
  for (const side of sides) {
    decks.box(rust, side * 5.72, .73, -4.36, .64, 1.62, 18.58);
    for (const z of [-12.41, -10.11, -7.81, -5.51]) {
      decks.box(copper, side * 5.71, -.12, z, .53, .23, 2.05);
      for (const dz of [-.67, .67]) decks.box(steel, side * 5.71, -.26, z + dz, .56, .12, .13);
    }
    for (const [offset, bottom, top] of [[6.08, -4.79, 6.94], [7.44, -2.92, 6.16]]) {
      const x = side * offset, h = top - bottom, mid = (top + bottom) / 2;
      decks.box(copper, x, .92, mid, 1.33, 1.73, h);
      decks.box(0x511d1d, x, .21, mid, 1.12, .76, h - .41);
      decks.drum(red, x, .07, mid - .43, .44, h - 1.48);
      decks.add(ochre, new CylinderGeometry(.13, .44, .84, 16)
        .rotateX(Math.PI / 2).translate(x, .07, top - .74));
      for (const z of [bottom + .59, mid - 1.72, mid + 1.14, top - 1.31]) {
        decks.drum(iron, x, .07, z, .49, .29);
        decks.drum(silver, x, .07, z, .5, .08);
      }
      decks.box(rust, x, -.34, mid, .27, .14, h - 3.27);
      decks.box(ivory, x, -.43, mid + .35, .18, .06, .54);
    }
  }
}

function reactor(decks: Section) {
  const z = -18.8;
  // Annular shield and radial suspension inside the drive bay.
  decks.drum(carbon, 0, 2, z, 4.52, .46, true);
  decks.ring(slate, 0, .41, z, 4.24, .41, true);
  decks.ring(silver, 0, .07, z, 4.22, .12, true);
  decks.ring(ice, 0, .02, z, 3.93, .071, true);
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8, c = Math.cos(angle), s = Math.sin(angle);
    decks.beam(i % 2 ? iron : steel, [c * 2.94, .35, z + s * 2.94], [c * 4.53, .35, z + s * 4.53], .37, .93);
    decks.drum(i % 2 ? silver : ochre, c * 4.22, -.14, z + s * 4.22, .15, .16, true);
  }
  for (const side of sides) {
    decks.beam(slate, [side * 2.31, .53, -14.02], [side * 5.88, .53, -17.96], .43);
    decks.beam(steel, [side * 5.78, .45, -19.72], [side * 2.46, .45, -23.53], .48);
    decks.beam(copper, [side * 4.56, .1, -16.09], [side * 1.16, .1, -14.08], .25);
    for (const x of [4.99, 5.63]) {
      decks.drum(x < 5 ? red : rust, side * x, 0, -18.52, .29, 9.06);
      for (const dz of [-2.88, -1.02, 1.02, 2.88]) decks.drum(silver, side * x, 0, z + dz, .33, .18);
    }
  }
  decks.drum(iron, 0, 0, -22.4, 1.04, 2.15);
  for (const h of [-22.02, -22.51, -23.1]) decks.drum(violet, 0, 0, h, 1.23, .28);
  // Meridian bands follow the sphere. The equatorial port faces the cut.
  decks.add(violet, new SphereGeometry(3.06, 32, 24).translate(0, 0, z));
  for (let i = 0; i < 5; i++) {
    decks.add(plum, new TorusGeometry(3.08, .104, 6, 40)
      .rotateX(Math.PI / 2).rotateZ(Math.PI * i / 5).translate(0, 0, z));
  }
  for (const dz of [-2.11, -1.27, -.49, .49, 1.27, 2.11]) {
    const radius = Math.sqrt(3.13 ** 2 - dz ** 2);
    decks.ring(plum, 0, 0, z + dz, radius, .126);
    decks.ring(lilac, 0, 0, z + dz, radius + .11, .052);
  }
  decks.drum(iron, 0, -3.09, z, .83, .43, true);
  decks.ring(lilac, 0, -3.32, z, .69, .093, true);
  decks.drum(plum, 0, -3.32, z, .6, .1, true);
  decks.ring(ice, 0, -3.39, z, .38, .054, true);
  decks.drum(violet, 0, -3.39, z, .28, .11, true);
}

export const levels = [
  ['Bridge', cockpit], ['Navigation and servers', navigation], ['Airlock and stores', airlock],
  ['Medbay and lab', medical], ['Galley and mess', galley], ['Officer quarters', quarters],
  ['Crew bunks', berths], ['EVA suit lockers', suits], ['Engineering and shop', engineRoom], ['Cargo hold', cargo],
] as const;

export function createCutter() {
  const frame = new Section(), cover = new Section(), decks = new Section(true);
  fitHull(frame, cover);
  cutEdge(decks);
  avionics(decks);
  flankSystems(decks);
  reactor(decks);
  const medbay = floorZ(levels.length - 1 - liftLanding(null));
  liftGuides(decks, medbay);
  accessLadder(decks, medbay);
  levels.forEach(([, furnish], index) => {
    const deck = levels.length - 1 - index;
    const floor = floorZ(deck);
    cabin(decks, deck, floor);
    furnish(decks, floor);
  });
  const root = new Group();
  root.name = 'Kite';
  const ventral = cover.build('Ventral armour');
  const interior = decks.build('Ten pressure decks');
  const car = liftCar();
  car.position.set(liftX, 0, medbay);
  interior.add(car);
  root.add(frame.build('Airframe and drive'), ventral, interior);
  // Trace the selected compartment along the actual seam of the open armour.
  const trace = new Line(new BufferGeometry(), new LineBasicMaterial({
    color: 0xffac5f, depthTest: false, toneMapped: false,
  }));
  trace.name = 'Selected compartment';
  trace.renderOrder = 3;
  trace.visible = false;
  interior.add(trace);
  interior.visible = false;
  return {
    root,
    select(index: number | null) {
      car.position.z = floorZ(levels.length - 1 - liftLanding(index));
      trace.visible = index !== null;
      if (index === null) return;
      const deck = levels.length - 1 - index;
      const z = floorZ(deck), upper = z + pitch;
      const w = halfWidth(z), shoulder = halfWidth(upper);
      trace.geometry.setFromPoints([
        new Vector3(-w, -.59, z), new Vector3(w, -.59, z),
        new Vector3(shoulder, -.59, upper), new Vector3(-shoulder, -.59, upper), new Vector3(-w, -.59, z),
      ]);
      trace.geometry.computeBoundingSphere();
    },
    setCutaway(on: boolean) {
      ventral.visible = !on;
      interior.visible = on;
    },
  };
}
