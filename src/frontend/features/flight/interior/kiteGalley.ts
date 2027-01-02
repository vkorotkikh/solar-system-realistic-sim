import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { Section, sides, numerals, carbon, iron, slate, steel, silver, ivory, rust, ochre, teal, glass, ice, warm } from './kiteSection';

const enamel = 0xcad6d7, coffee = 0x992f2c;
const brewer = 1.25, hob = 2.16, prep = 3.14, sink = 4.01, fridge = 4.76;

function cup(decks: Section, x: number, y: number, floor: number) {
  if (decks.near) {
    // Double-wall coffee bulbs sit in a retaining shoe. The steel rim and
    // base stay exposed above and below the tapered, red insulation.
    const band = (paint: number, h: number, lo: number, hi: number, d: number) =>
      decks.add(paint, new CylinderGeometry(hi, lo, d, 12, 1, true)
        .rotateX(Math.PI / 2).translate(x, y, floor + h));
    band(silver, .014, .048, .048, .028);
    band(coffee, .057, .048, .059, .058);
    band(coffee, .11, .059, .056, .048);
    band(silver, .141, .056, .056, .014);
    decks.add(carbon, new CylinderGeometry(.046, .056, .009, 12)
      .rotateX(Math.PI / 2).translate(x, y, floor + .1525));
    decks.box(iron, x, y - .031, floor + .158, .029, .015, .007);
    decks.box(iron, x, y, floor + .006, .141, .069, .012);
    for (const s of sides) decks.box(steel, x + s * .057, y, floor + .019, .019, .046, .028);
    return;
  }
  decks.drum(silver, x, y, floor + .084, .062, .168);
  decks.add(carbon, new CylinderGeometry(.069, .069, .041, 10)
    .rotateX(Math.PI / 2).translate(x, y, floor + .154));
  decks.box(rust, x + .072, y, floor + .085, .048, .03, .082);
}

function dining(decks: Section, z: number) {
  const { near } = decks;
  // Port dining nook. Four seats along each edge share a captive frame
  // with the table. Leave both ends of the banquette open for access.
  const table = -3.02, mid = .984, spacing = .832;
  const stoolY = mid - .614, footrestY = stoolY + .143;
  const hide = near ? 0x98523b : 0xae5334, linen = near ? steel : 0xe5cda6;
  decks.box(iron, table, mid, z + .11, 2.85, .29, .22);
  for (const s of sides) {
    decks.box(steel, table + spacing * s, mid, z + .44, .13, .32, .55, .26 * s);
    decks.box(silver, table, mid + .224 * s, z + .184, 2.79, .048, .048);
    for (const seat of [-1.5, -.5, .5, 1.5]) {
      const x = table + seat * spacing, y = s < 0 ? stoolY : mid + .578;
      if (near && s < 0) {
        decks.add(steel, new TorusGeometry(.224, .038, 5, 10, Math.PI)
          .rotateZ(Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(x, y + .224, z + .351));
        decks.box(steel, x, y + .448, z + .5, .078, .078, .31);
      } else {
        decks.box(slate, x, mid + .289 * s, z + .16, .095, .68, .098);
        decks.box(steel, x, y, z + .288, .087, .087, .26);
      }
      if (s < 0) {
        decks.add(hide, new CylinderGeometry(.206, .178, .097, near ? 16 : 12)
          .rotateX(Math.PI / 2).translate(x, y, z + .432));
        decks.box(carbon, x, y, z + .361, .267, .253, .062);
        if (near) {
          decks.add(steel, new CylinderGeometry(.186, .177, .022, 16)
            .rotateX(Math.PI / 2).translate(x, y, z + .385));
          decks.add(0xba6e4f, new CylinderGeometry(.19, .206, .016, 16)
            .rotateX(Math.PI / 2).translate(x, y, z + .488));
          decks.box(iron, x, footrestY, z + .146, .095, .094, .091);
        }
      } else {
        decks.soft(hide, x, y, z + .43, spacing - .011, .458, .116, .046);
        decks.add(hide, new BoxGeometry(spacing - .011, .147, .636)
          .rotateX(-.159).translate(x, 1.748, z + .791));
        decks.box(linen, x, 1.717, z + 1.023, spacing - .011, .138, .048);
        if (near) {
          decks.soft(iron, x, 1.756, z + 1.117, .782, .158, .104, .034);
          for (let i = 0; i < 4; i++) {
            decks.box(0x66372d, x, 1.637 + i * .018, z + .597 + i * .111, .774, .022, .012);
          }
        } else decks.box(rust, x, 1.756, z + 1.117, .782, .158, .104);
      }
    }
  }
  if (near) {
    // A footrest ties the four curved stool brackets together below the lip.
    decks.box(steel, table, footrestY, z + .146, 3 * spacing, .047, .042);
    // A recessed frame supports the thin, clipped edge of the frosted top.
    decks.panel(slate, (u, v, t) => [
      table + (u - .5) * (2.873 + .117 * t), mid + (v - .5) * (.63 + .133 * t), z + .646 + t * .088,
    ]);
    decks.box(0xbad5d7, table, mid, z + .762, 3, .774, .064);
    for (const s of sides) {
      decks.panel(0xbad5d7, (u, v, t) => {
        const end = s < 0 ? 1 - u : u;
        return [table + s * (1.5 + .22 * end), mid + (v - .5) * (.774 - .39 * end), z + .73 + .064 * t];
      });
      decks.box(enamel, table, mid + s * .382, z + .786, 3.006, .021, .02);
    }
    for (const line of [-1, 0, 1]) decks.box(ice, table + line * spacing, mid, z + .795, .026, .75, .003);
  } else {
    decks.panel(slate, (u, v, t) => [
      table + (u - .5) * (2.97 + t * .36), mid + (v - .5) * (.58 + t * .15), z + .646 + t * .095,
    ]);
    decks.box(linen, table, mid, z + .764, 3.404, .754, .06);
  }
  for (const s of sides) {
    // Recessed handholds and two clipped meal trays.
    decks.box(steel, table + s * 1.248, .607, z + .701, .44, .068, .072);
    decks.box(carbon, table + s * 1.248, .573, z + .701, .341, .034, .04);
    const x = table + s * spacing / 2, y = mid + s * .188;
    if (near) {
      // Shallow divider pans with a rectangular hot portion and a captive fork.
      decks.soft(steel, x, y, z + .807, .38, .263, .026, .012);
      decks.box(iron, x, y, z + .82, .351, .231, .006);
      decks.soft(ivory, x + .045 * s, y, z + .839, .218, .194, .037, .015);
      decks.box(0x9d3c20, x + .045 * s, y, z + .863, .178, .153, .023);
      for (let i = -2; i <= 2; i++) {
        decks.box(i % 2 ? 0xc57536 : 0xe89952, x + .045 * s + i * .033, y, z + .875, .03, .144, .01);
      }
      const fork = x - s * .113;
      decks.box(silver, fork, y - s * .019, z + .829, .014, .148, .007);
      decks.box(silver, fork, y + s * .051, z + .83, .031, .02, .009);
      for (let i = -1; i <= 1; i++) decks.box(silver, fork + i * .012, y + s * .075, z + .831, .006, .03, .006);
      decks.box(carbon, fork, y - s * .046, z + .831, .052, .015, .023);
      for (const side of sides) decks.box(rust, x + side * .189, y, z + .809, .026, .071, .032);
      continue;
    }
    decks.box(steel, x, y, z + .813, .362, .263, .04);
    decks.box(iron, x, y, z + .837, .286, .188, .021);
    decks.box(ivory, x, y, z + .851, .185, .134, .027);
  }
  for (const s of sides) cup(decks, table + s * .719, mid + s * .188, z + .794);

  diningWall(decks, table, z, linen);
}

function diningWall(decks: Section, table: number, z: number, linen: number) {
  const { near } = decks;
  // The grow wheel is recessed into the upholstered wall over the seats.
  // Its stems face the lamp, with leaves curling out of the pockets.
  const centre = z + 1.816;
  decks.box(carbon, table, 1.845, z + 1.825, 3.804, .086, 1.254);
  if (near) {
    decks.drum(slate, table, 1.744, centre, .491, .132, true);
    decks.drum(0xf9fffb, table, 1.665, centre, .438, .032, true);
    decks.add(iron, new TorusGeometry(.452, .039, 6, 32)
      .rotateX(Math.PI / 2).translate(table, 1.586, centre));
    decks.add(steel, new CylinderGeometry(.483, .467, .16, 32, 1, true)
      .translate(table, 1.68, centre));
    decks.drum(0xffffff, table, 1.637, centre, .156, .037, true);
    const leaves = [0x337945, 0x87b365, 0x609337];
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const end = .216 + .062 * Math.sin(i * 11);
      const stem = (t: number): [number, number, number] => {
        const r = .441 + t * (end - .441);
        return [table + r * Math.sin(a), 1.589 - t * (.055 + .036 * Math.cos(i)), centre + r * Math.cos(a)];
      };
      decks.beam(leaves[0], stem(0), stem(1), .012);
      for (let j = 0; j < 8; j++) {
        const b = a + (j % 2 ? 1 : -1) * (.918 + Math.cos(i + j) * .318);
        const size = .06 - .003 * j + .009 * Math.cos(17 * i + j);
        decks.add(leaves[(i + j) % 3], new SphereGeometry(1, 4, 2)
          .scale(size * .533, size, .012).translate(0, -.84 * size, 0)
          .rotateX(Math.PI / 2).rotateY(b).translate(...stem((j + 1) / 8)));
      }
    }
  } else {
    decks.drum(steel, table, 1.738, centre, .49, .153, true);
    decks.drum(0x5e933d, table, 1.643, centre, .424, .067, true);
    decks.drum(ivory, table, 1.597, centre, .18, .037, true);
  }
  for (const s of sides) {
    const x = table + s * 1.943;
    decks.box(iron, x, 1.764, z + 1.235, .156, .244, 2.47);
    decks.box(linen, x, 1.626, z + 1.58, .119, .083, 1.573);
    decks.beam(steel, [x, 1.638, z + 1.923], [x, 1.089, z + 2.457], .121, .117);
    decks.box(warm, x, 1.579, z + 1.712, .049, .034, .876);
    // Two enamel murals frame the garden. The horizon wraps around the
    // rim of the grow light and the foreground rises at each end.
    const panel = table + s * 1.208;
    decks.soft(iron, panel, 1.773, z + 1.796, 1.286, .11, 1.078, .043);
    decks.box(near ? 0xea9b69 : 0xb46b4b, panel, 1.716, z + 1.795, 1.195, .02, .98);
    if (near) {
      decks.box(steel, table + s * .555, 1.739, centre, .038, .164, 1.098);
      if (s === -1) decks.drum(0xffedbc, panel - .172, 1.7, z + 1.976, .152, .019, true);
      else for (const [dx, height, r] of [[.118, 2.043, .048], [.255, 2.119, .026]]) {
        decks.drum(ivory, panel + dx, 1.7, z + height, r, .019, true);
      }
      function ridge(paint: number, y: number, heights: number[]) {
        const step = 1.196 / (heights.length - 1);
        for (let i = 0; i < heights.length - 1; i++) {
          decks.panel(paint, (u, v, t) => [
            panel - .598 + step * (i + u), y + v * .012, z + 1.304 + t * heights[i + u],
          ]);
        }
      }
      ridge(0xc55736, 1.679, s < 0 ? [.48, .64, .55, .58, .44, .45, .35, .38] : [.32, .48, .44, .48, .57, .69, .51, .60]);
      ridge(0x8d3528, 1.667, s < 0 ? [.54, .4, .39, .29, .35, .38, .24] : [.21, .32, .33, .28, .42, .39, .47]);
      ridge(0x472831, 1.655, s < 0 ? [.31, .27, .16, .17, .11, .07] : [.09, .17, .14, .27, .23, .34]);
    }
  }
  decks.panel(steel, (u, v, t) => [
    table + (u - .5) * 4.072, 1.077 + (1 - t) * .118 + .64 * v, z + 2.36 + t * .167,
  ]);
  decks.box(iron, table, 1.192, z + 2.341, 3.828, .242, .093);
  decks.box(warm, table, 1.149, z + 2.289, 3.438, .179, .048);
}

export function galley(decks: Section, z: number) {
  dining(decks, z);

  // The watch menu mounts between the recessed aisle lamps.
  decks.box(iron, 0, 1.912, z + 1.605, .93, .052, .76);
  decks.box(0x193239, 0, 1.88, z + 1.605, .88, .024, .706);
  decks.box(ochre, 0, 1.863, z + 1.727, .784, .013, .018);
  decks.label('WATCH MENU', 0, 1.864, z + 1.841, .66, .119);
  decks.label('Spiced lentils', 0, 1.864, z + 1.605, .554, .107);
  decks.label('Flatbread  ·  Mint tea', 0, 1.864, z + 1.423, .788, .092);

  worktop(decks, z);
  refrigerator(decks, z);
  cooker(decks, z);
  prepAndWash(decks, z);
  coffeeService(decks, z);
}

function worktop(decks: Section, z: number) {
  const { near } = decks;
  // The crew can collect trays and coffee without passing the hot plate.
  // A continuous worktop runs from the serving end to the fridge jamb.
  const tile = 0x517776;
  decks.box(carbon, 2.995, 1.525, z + .073, 4.29, .718, .146);
  decks.box(iron, 2.995, 1.87, z + 1.23, 4.29, .064, 2.46);
  decks.box(slate, 2.995, 1.652, z + 2.14, 4.29, .46, .64);
  decks.box(slate, 3.518, 1.476, z + 2.128, 1.732, .185, .616);
  decks.box(iron, brewer, 1.317, z + 2.128, .789, .454, .616);
  decks.box(steel, 2.615, 1.608, z + 2.435, 3.53, .578, .058);
  decks.box(steel, fridge, 1.485, z + 2.435, .76, .824, .058);
  decks.box(steel, brewer, 1.194, z + 2.435, .8, .25, .058);
  decks.box(iron, 2.24, 1.47, z + .484, 2.78, .711, .748);
  decks.box(iron, sink, 1.47, z + .418, .76, .711, .616);
  decks.box(iron, sink, 1.101, z + .781, .755, .121, .147);
  decks.box(enamel, 2.28, 1.415, z + .905, 2.86, .846, .1);
  decks.box(enamel, 4.345, 1.415, z + .905, .07, .846, .1);
  decks.box(enamel, sink, 1.041, z + .905, .6, .098, .1);
  decks.box(enamel, sink, 1.699, z + .905, .6, .278, .1);
  decks.box(steel, 2.615, .997, z + .881, 3.53, .032, .04);
  decks.box(tile, 2.615, 1.819, z + 1.39, 3.53, .045, .87);
  if (near) {
    decks.box(steel, 2.615, 1.758, z + .992, 3.53, .08, .074);
    for (const h of [1.15, 1.37, 1.59]) decks.box(iron, 2.615, 1.795, z + h, 3.53, .006, .009);
    for (let i = 1; i < 8; i++) decks.box(iron, .85 + i * .44, 1.794, z + 1.39, .009, .007, .864);
  }
  // Lift-up doors over the prep and wash stations, drawers below. The
  // reduced depth of the overhead cabinets leaves the cutting area clear.
  for (const x of [prep, sink]) {
    const width = x === prep ? .902 : .735;
    decks.soft(0xc7c6b5, x, 1.417, z + 2.117, width, .223, .54, .032);
    decks.box(iron, x, 1.295, z + 1.938, .476, .049, .082);
    decks.box(silver, x, 1.255, z + 1.937, .397, .047, .037);
    decks.box(warm, x, 1.421, z + 1.813, width - .08, .09, .037);
    if (near) {
      decks.box(iron, x, 1.296, z + 2.198, .461, .031, .115);
      decks.label(x === prep ? 'DRY STORES' : 'DISHES', x, 1.277, z + 2.199, x === prep ? .367 : .245, .071);
    }
    const height = x === prep ? .342 : .282;
    for (const h of [.13 + height / 2, .15 + height * 1.5]) {
      decks.soft(tile, x, 1.098, z + h, width, .142, height, .021);
      decks.box(iron, x, 1.027, z + h + .054, .522, .051, .11);
      decks.box(silver, x, .983, z + h + .054, .376, .074, .04);
      if (near) decks.box(ochre, x + .23, .997, z + h + .054, .025, .015, .044);
    }
  }
}

function refrigerator(decks: Section, z: number) {
  const { near } = decks;
  // Refrigerated cabinet with a separate freezer drawer in the same plinth.
  decks.box(iron, fridge, 1.48, z + 1.21, .76, .794, 2.42);
  decks.soft(enamel, fridge, 1.069, z + 1.505, .678, .107, 1.474, .036);
  decks.soft(enamel, fridge, 1.069, z + .43, .678, .107, .612, .036);
  decks.box(steel, fridge, 1.065, z + 2.333, .678, .109, .145);
  decks.box(carbon, fridge - .237, 1.008, z + 1.191, .08, .037, .678);
  decks.box(carbon, fridge, 1.008, z + .631, .412, .037, .08);
  if (near) {
    // Round pulls stand clear of the door seal and freezer drawer.
    decks.drum(silver, fridge - .237, .946, z + 1.191, .024, .584);
    decks.add(silver, new CylinderGeometry(.024, .024, .364, 12)
      .rotateZ(Math.PI / 2).translate(fridge, .946, z + .631));
    decks.box(carbon, fridge, 1.066, z + .752, .65, .084, .026);
    decks.box(slate, fridge, 1.094, z + .055, .623, .049, .091);
  } else {
    decks.box(steel, fridge - .237, .946, z + 1.191, .039, .05, .584);
    decks.box(steel, fridge, .946, z + .631, .364, .05, .039);
  }
  for (const s of sides) {
    decks.box(iron, fridge - .237, .977, z + 1.191 + s * .289, .053, .101, .049);
    decks.box(iron, fridge + s * .166, .977, z + .631, .049, .101, .053);
    if (near) {
      const hinge = z + 1.505 + s * .571;
      decks.box(steel, fridge + .302, 1.026, hinge, .081, .061, .127);
      decks.drum(iron, fridge + .326, 1.002, hinge, .021, .154);
      decks.box(carbon, fridge, 1.066, z + .054 + s * .019, .566, .014, .014);
    }
  }
  decks.box(glass, fridge, 1.007, z + 1.77, .363, .041, .167);
  if (near) {
    decks.label('FRIDGE', fridge - .058, .984, z + 1.772, .184, .057);
    numerals(decks, ice, '04', fridge + .09, .984, z + 1.77, .131);
    decks.label('°C', fridge + .148, .984, z + 1.787, .037, .031);
    for (let i = -5; i <= 5; i++) decks.box(iron, fridge + i * .051, 1.008, z + 2.333, .026, .015, .097);
  } else decks.box(ice, fridge, .981, z + 1.77, .231, .026, .055);
}

function cooker(decks: Section, z: number) {
  const { near } = decks;
  // The extractor slopes back into the overhead rail above the cooker.
  decks.panel(steel, (u, v, t) => [
    hob + (u - .5) * 1.01, 1.817 - (1 - v) * (.793 - t * .376), z + 1.777 + t * .491,
  ]);
  decks.box(carbon, hob, 1.046, z + 1.797, 1.022, .093, .099);
  decks.box(warm, hob, 1.134, z + 1.757, .846, .112, .047);
  decks.box(steel, hob, 1.774, z + 1.379, 1.009, .041, .833);
  if (near) {
    for (let i = 0; i < 3; i++) decks.box(iron, hob, 1.415, z + 2.293 + i * .041, .728, .017, .019);
    for (let i = 0; i < 6; i++) decks.box(iron, hob, 1.244 + i * .079, z + 1.773, .808, .047, .02);
    for (const s of sides) decks.box(iron, hob + s * .477, 1.751, z + 1.364, .026, .042, .763);
    for (let i = 0; i < 4; i++) decks.drum(i ? steel : warm, hob + .213 + i * .073, .998, z + 1.797, .019, .018, true);
  }

  // A lidded pan locks onto the left induction ring above the oven.
  decks.soft(silver, hob, 1.127, z + .487, .951, .175, .718, .024);
  decks.box(glass, hob - .084, 1.039, z + .437, .682, .035, .442);
  decks.box(near ? 0x643b25 : 0xb06e39, hob - .084, 1.016, z + .437, .602, .021, .361);
  decks.box(warm, hob - .084, 1.004, z + .604, .594, .014, .019);
  for (const h of [.37, .489]) decks.box(iron, hob - .084, .996, z + h, .612, .02, .014);
  decks.box(iron, hob - .084, .974, z + .722, .599, .065, .052);
  for (const s of sides) decks.box(steel, hob - .084 + s * .282, 1.011, z + .722, .047, .093, .06);
  decks.box(iron, hob + .358, 1.034, z + .5, .161, .036, .416);
  if (near) {
    // Show one fitted pan on the lower oven rack through the tinted glass.
    decks.panel(0x9d6236, (u, v, t) => [
      hob - .084 + (u - .5) * (.423 + .076 * t), .994 + .016 * v, z + .377 + .068 * t,
    ]);
    decks.box(0xe7ac6d, hob - .084, .992, z + .445, .524, .017, .013);
    for (const s of sides) {
      decks.box(slate, hob - .084 + s * .299, 1.002, z + .419, .015, .025, .318);
      decks.drum(steel, hob + .358 + s * .032, 1.007, z + .343, .019, .023, true);
    }
    numerals(decks, warm, '180', hob + .358, 1.013, z + .604, .158);
    decks.drum(steel, hob + .358, .994, z + .451, .054, .058, true);
    decks.box(carbon, hob + .368, .964, z + .469, .009, .006, .036, .52);
  } else decks.box(ochre, hob + .358, 1.009, z + .584, .113, .039, .062);

  decks.box(carbon, hob, 1.383, z + .964, .974, .632, .022);
  const pan = hob - .222;
  if (near) {
    for (const x of [pan, hob + .233]) {
      decks.add(x === pan ? warm : silver, new TorusGeometry(.187, .009, 4, 24).translate(x, 1.397, z + .976));
    }
    decks.add(steel, new CylinderGeometry(.172, .143, .18, 16).rotateX(Math.PI / 2).translate(pan, 1.397, z + 1.065));
    decks.add(silver, new CylinderGeometry(.112, .178, .043, 16).rotateX(Math.PI / 2).translate(pan, 1.397, z + 1.177));
    decks.drum(iron, pan, 1.397, z + 1.212, .046, .044);
    for (const s of sides) {
      decks.box(iron, pan + s * .19, 1.397, z + 1.11, .083, .11, .05);
      decks.box(steel, pan + s * .17, 1.397, z + 1.151, .022, .076, .062);
    }
  } else {
    decks.drum(steel, pan, 1.397, z + 1.065, .171, .18);
    decks.box(iron, pan, 1.397, z + 1.11, .472, .105, .05);
    decks.box(iron, pan, 1.397, z + 1.18, .087, .081, .059);
  }
}

function prepAndWash(decks: Section, z: number) {
  const { near } = decks;
  // The prep board slides into a pair of stops. A steel rail keeps the
  // spice tins against the splashback, off the cutting surface.
  decks.soft(0xc69563, prep, 1.365, z + .982, .8, .57, .054, .024);
  for (const s of sides) {
    decks.box(steel, prep + s * .403, 1.17, z + .982, .036, .073, .056);
    if (near) decks.box(0x6c452f, prep + s * .317, 1.365, z + 1.01, .023, .538, .003);
  }
  if (near) {
    decks.box(iron, prep, 1.704, z + 1.347, .817, .207, .043);
    const spices = [0xbe6639, 0xe3b154, 0x8b9d55, 0x9e4435, 0xead8ad];
    for (const [i, paint] of spices.entries()) {
      const x = prep + (i - 2) * .151;
      decks.drum(paint, x, 1.694, z + 1.45, .061, .165);
      decks.drum(silver, x, 1.694, z + 1.55, .066, .043);
      decks.box(ivory, x, 1.636, z + 1.467, .078, .018, .051);
    }
    decks.box(steel, prep, 1.614, z + 1.411, .803, .025, .036);
    for (const s of sides) decks.box(steel, prep + s * .391, 1.672, z + 1.399, .029, .153, .064);
  }

  // Recessed wash basin with the neck centred over the drain.
  decks.box(carbon, sink, 1.325, z + .746, .6, .47, .042);
  for (const s of sides) {
    decks.box(slate, sink + s * .291, 1.325, z + .866, .028, .48, .213);
    decks.box(slate, sink, 1.325 + s * .226, z + .866, .558, .028, .213);
  }

  if (near) {
    decks.drum(steel, sink, 1.325, z + .768, .058, .017);
    decks.drum(silver, sink + .188, 1.625, z + 1.187, .025, .459);
    decks.add(silver, new TorusGeometry(.177, .025, 6, 16, Math.PI)
      .rotateX(Math.PI / 2).rotateZ(1.011).translate(sink + .094, 1.475, z + 1.416));
    decks.drum(steel, sink, 1.325, z + 1.375, .034, .091);
    decks.drum(steel, sink + .188, 1.625, z + 1.009, .052, .108);
  } else {
    decks.box(steel, sink + .188, 1.625, z + 1.224, .064, .059, .549);
    decks.beam(silver, [sink + .188, 1.625, z + 1.483], [sink + .094, 1.475, z + 1.594], .058);
    decks.beam(silver, [sink + .094, 1.475, z + 1.594], [sink, 1.325, z + 1.483], .058);
    decks.box(steel, sink, 1.325, z + 1.423, .069, .067, .155);
  }
  decks.box(silver, sink + .24, 1.625, z + 1.057, .18, .045, .04, -.34);
  if (near) {
    for (let i = 0; i < 4; i++) decks.box(steel, sink - .335 - i * .034, 1.325, z + .959, .016, .452, .008);
    decks.box(teal, sink - .219, 1.665, z + 1.103, .127, .136, .295);
    decks.box(steel, sink - .189, 1.665, z + 1.269, .12, .045, .036);
    decks.box(silver, sink - .219, 1.587, z + 1.021, .166, .038, .099);
  }
}

function coffeeService(decks: Section, z: number) {
  const { near } = decks;
  // Service end. The stack of eight trays feeds out beneath the coffee
  // machine, with packets and hanging mugs on a retained shelf above.
  decks.box(slate, brewer, 1.107, z + .487, .773, .131, .718);
  decks.box(carbon, brewer, 1.54, z + 1.333, .756, .486, .756);
  decks.soft(near ? coffee : rust, brewer, 1.307, z + 1.569, .775, .508, .303, .047);
  decks.box(iron, brewer, 1.266, z + 1, .744, .412, .09);
  decks.box(glass, brewer, 1.05, z + 1.584, .358, .042, .146);
  decks.box(silver, brewer, 1.187, z + 1.377, .145, .102, .092);
  for (const s of sides) {
    decks.box(slate, brewer + s * .332, 1.301, z + 1.242, .084, .265, .473);
    decks.box(steel, brewer + s * .252, 1.052, z + 1.574, .083, .05, .136);
  }
  cup(decks, brewer, 1.185, z + 1.045);
  if (near) {
    decks.label('MARINER', brewer, 1.023, z + 1.59, .296, .074);
    decks.box(warm, brewer, 1.026, z + 1.536, .18, .01, .009);
    decks.drum(silver, brewer, 1.187, z + 1.287, .03, .098);
    for (const s of sides) {
      for (let i = 1; i <= 3; i++) decks.box(steel, brewer + s * i * .065, 1.184, z + 1.045, .026, .221, .011);
    }
    for (let i = 0; i < 8; i++) {
      decks.box(enamel, brewer, 1.034, z + .191 + i * .084, .561, .083, .052);
      decks.box(silver, brewer, .987, z + .214 + i * .084, .587, .028, .017);
    }
    decks.box(carbon, brewer, 1.089, z + 2.108, .751, .091, .53);
    decks.box(steel, brewer, 1.032, z + 1.871, .773, .219, .047);
    decks.box(steel, brewer, 1.011, z + 2.324, .774, .085, .044);
    for (let i = 0; i < 3; i++) {
      const x = brewer - .29 + i * .159;
      decks.drum(i === 1 ? coffee : enamel, x, 1.009, z + 2.154, .062, .188);
      decks.add(steel, new TorusGeometry(.043, .01, 5, 12)
        .rotateX(Math.PI / 2).translate(x, 1.009, z + 2.263));
      decks.drum(silver, x, 1.009, z + 2.06, .065, .019);
    }
    decks.box(coffee, brewer + .232, 1.013, z + 2.079, .197, .125, .371);
    decks.label('COFFEE', brewer + .232, .946, z + 2.104, .149, .051);
    decks.box(ochre, brewer + .232, .942, z + 2.052, .126, .014, .016);
    decks.box(steel, brewer + .232, .934, z + 1.951, .22, .034, .037);
    for (const s of sides) decks.box(steel, brewer + .232 + s * .105, .952, z + 1.915, .023, .057, .091);
  } else {
    for (let i = 0; i < 4; i++) decks.box(enamel, brewer, 1.035, z + .219 + i * .165, .562, .088, .112);
    decks.box(ice, brewer, 1.026, z + 1.587, .24, .016, .033);
  }
}
