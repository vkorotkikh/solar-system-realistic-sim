import { CylinderGeometry } from 'three';
import {
  Section, sides, inlays,
  carbon, iron, slate, steel, silver, ivory, rust, red, ochre, ice, warm,
} from './kiteSection';
import { evaSuits } from './kiteSuits';

// The two rifle patterns stand muzzle-up in the narrower lockers. Each
// stock sits in a lined shoe, with a locking yoke around the fore-end.
function rifle(decks: Section, x: number, z: number, long: boolean) {
  decks.panel(carbon, (u, v, t) => [
    x - .041 * t + (.156 - .112 * u) * (1 - t), .946 + .092 * v, z - .491 + .286 * u,
  ]);
  decks.box(iron, x + .057, .992, z - .505, .229, .111, .051, -.065);
  decks.box(carbon, x, .992, z - .043, .151, .12, .416);
  decks.box(carbon, x + .132, .992, z - .189, .168, .076, .069, .327);
  decks.box(iron, x + .131, .992, z + .034, .168, .087, .1, -.181);
  decks.box(carbon, x - .014, .992, z + .322, .052, .051, long ? .539 : .415);
  decks.box(carbon, x - .014, .992, z + (long ? .556 : .51), .082, .084, .109);
  decks.panel(iron, (u, v, t) => [
    x + .066 - .13 * t, .928 + .128 * v, z + .112 + (long ? .242 : .294) * u + .044 * t,
  ]);
  decks.box(carbon, x - .09, .992, z - .065, .064, .079, .111);
  if (long && decks.near) {
    decks.add(iron, new CylinderGeometry(.035, .035, .248, 8)
      .rotateX(-Math.PI / 2).translate(x - .128, .992, z - .076));
    decks.add(carbon, new CylinderGeometry(.056, .031, .082, 8)
      .rotateX(Math.PI / 2).translate(x - .128, .992, z + .084));
  } else decks.box(iron, x - .128, .992, z - .059, .073, .078, long ? .319 : .128);

  decks.box(iron, x + .108, 1.051, z - .422, .048, .179, .08);
  decks.box(rust, x, .993, z + .188, .207, .3, .083);
  decks.box(ochre, x, .843, z + .188, .106, .033, .081);
  if (!decks.near) return;
  for (const end of sides) decks.drum(steel, x - end * .079, .843, z + .188, .017, .026, true);
  decks.box(carbon, x, .823, z + .188, .06, .018, .046);
  decks.box(ice, x, .808, z + .188, .012, .013, .027);
  decks.box(iron, x + .13, .939, z - .422, .046, .08, .087);
  decks.box(steel, x + .083, .904, z - .422, .126, .042, .071);
  decks.box(carbon, x + .061, .934, z - .422, .067, .022, .066);
  decks.drum(ochre, x + .115, .878, z - .422, .016, .017, true);
  decks.box(iron, x - .024, .944, z - .371, .067, .032, .214);
  decks.box(carbon, x - .024, .92, z - .372, .021, .017, .145);
  decks.box(iron, x, .934, z - .053, .104, .041, .302);
  decks.box(long ? ivory : 0xc97040, x - .02, .904, z - .053, .045, .025, .279);
  decks.box(steel, x + .025, .902, z - .137, .014, .034, .088);
  decks.box(steel, x - .08, .935, z - .034, .014, .035, .319);
  for (const dz of [-.128, -.1, -.072]) decks.box(iron, x - .021, .887, z + dz, .032, .016, .013, .28);
  decks.box(carbon, x + .207, .99, z + .05, .034, .093, .113, -.181);
  decks.box(slate, x + .157, .943, z + .04, .071, .021, .039, -.181);
  decks.beam(carbon, [x + .145, .992, z - .154], [x + .121, .992, z - .06], .017, .034);
  decks.box(carbon, x + .094, .992, z - .06, .072, .034, .017);
  for (let i = 0; i < 4; i++) {
    decks.box(carbon, x - .011, .925, z + .256 + i * .034, .069, .016, .018, .29);
  }
  decks.box(red, x - .014, .992, z + (long ? .517 : .474), .091, .089, .016);
}

function tray(decks: Section, x: number, z: number, rescue: boolean) {
  decks.soft(rescue ? 0x783329 : slate, x, .659, z + .391, .868, .144, .622, .034);
  decks.box(carbon, x, .573, z + .462, .394, .047, .166);
  decks.box(silver, x, .497, z + .488, .316, .046, .047);
  for (const end of sides) {
    const latch = x + end * .334;
    decks.box(steel, x + end * .143, .542, z + .478, .049, .091, .077);
    decks.box(iron, latch, .575, z + .395, .135, .063, .586);
    decks.box(ochre, latch, .518, z + .468, .087, .063, .136);
    if (!decks.near) continue;
    decks.box(steel, latch, .498, z + .543, .114, .054, .036);
    decks.box(carbon, latch, .482, z + .472, .051, .012, .087);
    decks.box(steel, latch, .468, z + .465, .03, .021, .078);
    decks.box(iron, x + end * .232, .588, z + .385, .034, .041, .416);
  }
  if (decks.near) {
    decks.box(carbon, x, .581, z + .267, .412, .031, .101);
    decks.label(rescue ? 'RESCUE KIT' : 'TOOLS', x, .561, z + .267, rescue ? .356 : .206, .07);
  }
}

function armoury(decks: Section, z: number) {
  decks.box(carbon, 0, 1.365, z + 1.29, 1.88, .37, 2.58);
  decks.box(iron, 0, .93, z + .379, 1.88, .5, .758);
  decks.box(slate, 0, .885, z + 2.47, 1.88, .59, .22);
  decks.box(iron, 0, .568, z + 2.47, 1.84, .06, .17);
  decks.box(rust, 0, .522, z + 2.47, .98, .05, .179);
  decks.label('ARMOURY', 0, .493, z + 2.47, .794, .131);
  decks.box(steel, 0, .845, z + .787, 1.88, .67, .058);
  for (const edge of [-.916, 0, .916]) {
    decks.box(slate, edge, 1.042, z + 1.588, .048, .276, 1.544);
    decks.box(steel, edge, .884, z + 1.58, .032, .053, 1.52);
    if (decks.near) for (const h of [.903, 2.26]) {
      decks.box(iron, edge, .863, z + h, .048, .061, .122);
      decks.box(silver, edge, .829, z + h, .032, .023, .032, .785);
    }
  }
  for (const side of sides) {
    const x = side * .47;
    decks.box(warm, side * .695, .525, z + 2.47, .32, .03, .036);
    decks.box(decks.near ? 0x9eafba : silver, x, 1.161, z + 1.585, .844, .052, 1.53);
    tray(decks, x, z, side < 0);
    const slots: number[][] = [];
    for (const center of [x - .225, x + .197]) {
      rifle(decks, center, z + 1.543, side < 0);
      if (!decks.near) continue;
      // The stock shoe and fore-end yoke share a slotted mounting strip.
      decks.box(steel, center + .047, 1.132, z + 1.586, .174, .023, 1.496);
      for (let i = 0; i < 18; i++) slots.push([center + .047, z + .883 + i * .0827, .039, .021]);
    }
    if (!decks.near) continue;
    inlays(decks, slate, slots, 'xz', 1.119);
    decks.box(ice, x, .806, z + 2.352, .739, .072, .031);
    // A raised lip and ribbed rubber catch mat retain loose parts.
    decks.box(iron, x, .788, z + .821, .823, .492, .01);
    decks.box(slate, x, .531, z + .828, .865, .044, .024);
    inlays(decks, carbon, Array.from({ length: 11 }, (_, i) =>
      [x + (i - 5) * .072, .788, .034, .391]), 'xy', z + .827);
  }
}

export function boardingGear(decks: Section, z: number) {
  // Build both banks facing local −Y, then turn them inwards. Their
  // 1.10 m deep cases occupy |X| 1.45–2.55 and Y −1.07 to +.81.
  const port = new Section(true, decks.near);
  armoury(port, z);
  decks.insert(port, Math.PI / 2, [-1, -.13, 0]);
  const starboard = new Section(true, decks.near);
  evaSuits(starboard, z);
  decks.insert(starboard, -Math.PI / 2, [1, -.13, 0]);
}
