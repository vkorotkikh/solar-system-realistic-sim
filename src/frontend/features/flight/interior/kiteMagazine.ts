import { CylinderGeometry, TorusGeometry } from 'three';
import { Section, sides, inlays, numerals, carbon, iron, slate, steel, silver, ivory, rust, red, ochre, teal, ice, warm } from './kiteSection';

// The webbing and spreader have a shallow rack of their own at the end of
// the side passage. Its forward edge stays behind the crew clearance line.
function slingRack(decks: Section, z: number) {
  const x = -1.2;
  decks.box(carbon, x, 1.94, z + 1.34, 1.37, .096, 1.91);
  decks.box(slate, x, 1.87, z + 2.14, 1.39, .084, .26);
  decks.label('LIFTING GEAR', x, 1.826, z + 2.14, .927, .132);
  // A folded lifting sling on each side of the rigid spreader.
  for (const side of sides) {
    const anchor = x + side * .394;
    decks.box(iron, anchor, 1.882, z + 1.308, .53, .062, 1.336);
    decks.box(steel, anchor, 1.842, z + 1.9, .322, .091, .078);
    decks.box(ochre, anchor, 1.835, z + 1.27, .246, .065, .877);
    decks.box(slate, anchor, 1.812, z + 1.21, .312, .053, .19);
    if (!decks.near) continue;
    decks.add(silver, new TorusGeometry(.098, .018, 5, 14)
      .rotateX(Math.PI / 2).translate(anchor, 1.823, z + 1.804));
    decks.box(ochre, anchor, 1.817, z + 1.697, .112, .044, .104);
    decks.box(carbon, anchor, 1.794, z + 1.21, .13, .03, .112);
    decks.box(steel, anchor, 1.784, z + 1.21, .084, .016, .051);
    for (const edge of sides) {
      decks.box(0xad4d1b, anchor + edge * .076, 1.801, z + 1.27, .012, .007, .87);
      decks.box(iron, anchor + edge * .278, 1.865, z + 1.298, .043, .062, 1.399);
      decks.box(silver, anchor, 1.795, z + 1.21 + edge * .304, .218, .015, .04);
    }
  }
  decks.box(steel, x, 1.855, z + .56, 1.204, .071, .107);
  for (const side of sides) decks.box(ochre, x + side * .49, 1.844, z + .56, .099, .126, .212);
  if (!decks.near) return;
  for (const side of sides) {
    decks.beam(steel, [x + side * .255, 1.852, z + .6], [x, 1.852, z + .837], .059);
  }
  decks.add(ochre, new TorusGeometry(.071, .018, 5, 12)
    .rotateX(Math.PI / 2).translate(x, 1.852, z + .881));
}

export function magazine(decks: Section, z: number) {
  // Recess the magazines and handling gear into matching steel frames.
  for (const side of sides) {
    const x = side * 3.56;
    const backing = side < 0 ? .21 : .06;
    decks.box(carbon, x, 1.885 - backing / 2, z + 1.31, 3.12, backing, 2.57);
    decks.box(iron, x, 1.14, z + .11, 3.12, 1.44, .2);
    decks.box(slate, x, 1.18, z + 2.51, 3.12, 1.36, .17);
    if (decks.near) {
      decks.box(carbon, x, .477, z + 2.51, 1.084, .052, .156);
      decks.label(side < 0 ? 'HEAVY STORES' : 'PDC FEEDS', x, .448, z + 2.51, .923, .119);
    }
    for (const end of sides) {
      const edge = x + end * 1.49;
      decks.box(iron, edge, 1.15, z + 1.32, .14, 1.34, 2.26);
      decks.box(steel, edge, .478, z + 1.27, .075, .053, 2.05);
      decks.box(warm, x + end * .986, .484, z + 2.5, .784, .048, .053);
      if (decks.near) {
        decks.box(carbon, edge, .449, z + 1.27, .029, .014, 1.99);
        for (const h of [.36, 1.27, 2.18]) {
          decks.box(slate, edge, .449, z + h, .117, .061, .125);
          decks.box(silver, edge, .415, z + h, .047, .014, .047, Math.PI / 4);
        }
      }
    }
  }

  slingRack(decks, z);

  // The two full-size reserve drums lie across the rear wall in a recessed
  // extension of the feed bank. The centre aisle stays clear for transfers.
  const reserve = .8;
  decks.box(carbon, reserve, 1.868, z + 1.3, 2.4, .064, 2.59);
  decks.box(iron, reserve, 1.31, z + .105, 2.4, 1.09, .21);
  decks.box(iron, reserve, 1.31, z + 1.31, 2.4, 1.09, .08);
  decks.box(slate, reserve, 1.31, z + 2.51, 2.4, 1.09, .17);
  decks.box(carbon, reserve, .754, z + 2.51, .94, .042, .138);
  decks.label('PDC RESERVE', reserve, .73, z + 2.51, .829, .11);
  for (const side of sides) {
    decks.box(iron, reserve + side * 1.14, 1.31, z + 1.31, .12, 1.09, 2.24);
    decks.box(warm, reserve + side * .8, .754, z + 2.51, .51, .042, .053);
  }
  for (const row of sides) {
    const h = z + 1.31 + row * .555, shelf = z + (row < 0 ? .21 : 1.35);
    decks.add(rust, new CylinderGeometry(.45, .45, 2, 16).rotateZ(Math.PI / 2).translate(reserve, 1.35, h));
    // A continuous steel door wraps around a single recessed inspection
    // port. The retaining bands and both drum ends are behind the shield.
    for (const side of sides) {
      const band = reserve + side * .71, latch = reserve + side * .946;
      decks.add(iron, new CylinderGeometry(.469, .469, .112, 16).rotateZ(Math.PI / 2).translate(band, 1.35, h));
      decks.box(steel, band, 1.35, (shelf + h - .46) / 2, .16, .49, h - .46 - shelf);
      decks.box(slate, reserve, .814, h + side * .319, 2.14, .099, .38);
      decks.box(slate, reserve + side * .654, .814, h, .832, .099, .258);
      decks.box(iron, reserve + side * .226, .789, h, .061, .116, .346);
      decks.box(iron, reserve, .782, h + side * .129, .398, .115, .062);
      decks.box(iron, latch, .796, h, .256, .122, .613);
      decks.box(ochre, latch, .737, h, .124, .044, .244);
      if (decks.near) {
        decks.box(carbon, latch, .714, h, .067, .021, .127);
        decks.box(steel, latch, .703, h - .018, .101, .025, .048);
        decks.box(iron, reserve, .761, h + side * .452, 1.83, .022, .032);
        decks.box(steel, reserve, .726, h + side * .119, .43, .02, .025);
        decks.box(steel, reserve + side * .205, .726, h, .02, .023, .219);
        // Two pressed ribs tie each latch to the reinforced port.
        for (const end of sides) {
          decks.beam(iron, [reserve + side * .275, .763, h + end * .094],
            [reserve + side * .834, .763, h + end * .282], .065, .055);
          decks.box(silver, reserve + side * .766, .726, h + end * .259, .038, .02, .038, .785);
          decks.box(steel, latch, .733, h + end * .174, .194, .063, .034);
        }
        decks.box(iron, reserve + side * 1.034, .81, h, .1, .147, 1.017);
        decks.box(steel, reserve + side * 1.05, .734, h, .022, .018, .925);
        decks.box(carbon, reserve + side * .598, .759, h, .244, .046, .091);
        decks.box(0x68db9c, reserve + side * .532, .727, h, .043, .027, .046);
        decks.label('LOCK', reserve + side * .635, .733, h, .111, .043);
      }
    }
    decks.box(carbon, reserve, .762, h + .316, .849, .042, .163);
    decks.label(row > 0 ? 'RESERVE A' : 'RESERVE B', reserve, .738, h + .316, .69, .116);
    decks.box(iron, reserve, .764, h - .336, .617, .045, .119);
    decks.box(steel, reserve, .73, h - .316, .49, .063, .048);
  }
  // The covered transfer track crosses the two adjacent cabinet tops.
  // Both ends terminate inside the cabinets, below the ceiling returns.
  const track = 2.045;
  decks.box(iron, track, 1.238, z + 2.643, 2.927, .404, .133);
  if (decks.near) {
    decks.box(0xba571e, track, 1.04, z + 2.646, 2.856, .036, .066);
    decks.box(0xba571e, track, 1.238, z + 2.708, 2.864, .242, .022);
    decks.label('INTERNAL FEED', track, 1.238, z + 2.721, .849, .119, 0, -Math.PI / 2);
    for (const side of sides) {
      for (const position of [.646, 1.335]) {
        decks.box(steel, track + side * position, 1.238, z + 2.652, .083, .438, .158);
      }
    }
  }

  // Stagger the rear ammunition tray higher so its nose caps remain visible.
  decks.box(slate, -3.56, 1.39, z + .33, 2.84, .55, .26);
  for (const rear of [false, true]) {
    const y = rear ? 1.39 : .84;
    const h = z + (rear ? .46 : .21);
    for (let i = 0; i < (rear ? 4 : 5); i++) {
      const x = -3.56 + (i - (rear ? 1.5 : 2)) * .55;
      // Continuous profile from flanged case to tapered projectile.
      function band(paint: number, lo: number, hi: number, bottom: number, top = bottom) {
        decks.add(paint, new CylinderGeometry(top, bottom, hi - lo, 12, 1, true)
          .rotateX(Math.PI / 2).translate(x, y, h + (lo + hi) / 2));
      }
      band(steel, 0, .093, .23, .22);
      band(iron, .093, .15, .22, .215);
      band(rear ? slate : 0xa48a5f, .15, 1.15, .215);
      band(iron, 1.15, 1.28, .215, .176);
      band(0xb6752e, 1.28, 1.37, .176);
      band(rear ? iron : steel, 1.37, 1.6, .176, .158);
      band(rear ? 0x713122 : rust, 1.6, 1.83, .158, .058);
      band(iron, 1.83, 1.92, .058, 0);
      if (!rear && decks.near) {
        // Individual sockets rise from the sill. Their folded lips
        // capture the case feet behind the lower rail.
        decks.panel(slate, (u, v, t) => [
          x + (u - .5) * (.492 - .086 * t), .445 + .175 * v + .073 * t, h + .308 * t,
        ]);
        decks.box(steel, x, .548, h + .301, .427, .09, .042);
        decks.box(carbon, x, .477, h + .145, .208, .078, .136);
        decks.label('0' + (i + 1), x, .433, h + .145, .127, .11);
        for (const side of sides) {
          decks.box(iron, x + side * .243, .769, h + .182, .041, .486, .363);
        }
        // Crimp rings and spring shoes hold each case against the common rail.
        band(iron, .182, .204, .218);
        band(steel, 1.084, 1.107, .218);
        band(carbon, 1.416, 1.46, .175, .172);
        decks.box(carbon, x, .623, h + .88, .205, .049, .246);
        decks.label('LOT 0' + (i + 1), x, .596, h + .933, .174, .045);
        for (const dh of [.817, .856]) decks.box(steel, x, .596, h + dh, .141, .012, .014);
        decks.soft(iron, x, .594, h + .48, .238, .122, .225, .032);
        decks.box(carbon, x, .48, h + .48, .135, .063, .206);
        decks.box(steel, x, .438, h + .48, .08, .041, .123);
        decks.box(ochre, x, .417, h + .496, .056, .014, .035);
      } else if (!rear) {
        decks.box(iron, x, .623, h + .88, .148, .035, .32);
        decks.box(ivory, x, .6, h + .95, .1, .018, .084);
        for (const dh of [.8, .852]) decks.box(silver, x, .6, h + dh, .1, .018, .021);
      }
    }
    decks.box(steel, -3.56, y - .28, h + .48, 2.96, .12, .135);
    for (const side of sides) {
      const latch = -3.56 + side * 1.38;
      decks.box(rust, latch, y - .28, h + .48, .18, .26, .3);
      decks.box(silver, latch, y - .414, h + .48, .094, .035, .121);
    }
  }
  decks.box(iron, -3.56, .485, z + .69, 2.58, .051, .079);
  if (decks.near) {
    // Hinged crossbar secures the shoulders as well as the case feet.
    // Five rubber shoes bear on the collar below each tapered nose.
    decks.box(steel, -3.56, .552, z + 1.536, 2.89, .084, .075);
    for (let i = -2; i <= 2; i++) {
      const x = -3.56 + i * .55;
      decks.box(carbon, x, .622, z + 1.536, .173, .127, .106);
      decks.box(iron, x, .517, z + 1.536, .123, .074, .102);
    }
    for (const end of sides) {
      const x = -3.56 + end * 1.377;
      decks.box(iron, x, .582, z + 1.536, .169, .226, .239);
      decks.drum(steel, x, .456, z + 1.536, .068, .049, true);
      decks.box(ochre, x, .42, z + 1.536, .079, .033, .032, .64);
    }
  }
  for (let i = -6; i <= 6; i++) {
    const x = -3.56 + i * .204;
    if (decks.near) decks.panel(0xb8792d, (u, v, t) =>
      [x + .102 * (u - .5) - .09 * (t - .5), .415 + v * .006, z + .039 + .142 * t]);
    else decks.box(ochre, x, .414, z + .11, .103, .046, .138, -.48);
  }
  if (decks.near) {
    // Localised wear on the loading sill under the two outer skids of each box.
    const wear: number[][] = [];
    for (const x of [2.63, 3.56, 4.49]) {
      for (const end of sides) {
        const skid = x + end * .383;
        wear.push([skid, z + .203, .1, .01], [skid + end * .027, z + .19, .035, .009]);
      }
    }
    inlays(decks, steel, wear, 'xz', .418);
  }

  // The winch line passes over a pulley to a latched hook.
  const axle = 4.19, height = z + 1.86;
  decks.box(iron, 3.56, 1.44, z + 1.85, 2.84, .53, 1.15);
  for (const h of [1.37, 1.69, 2.01, 2.33]) {
    decks.box(slate, 3.56, 1.15, z + h, 2.84, .167, .085);
  }
  if (decks.near) {
    // Park the hook on a captive pin and the pendant on a bulkhead clip.
    decks.drum(steel, 2.62, .875, z + 1.461, .051, .642, true);
    decks.drum(iron, 2.62, .553, z + 1.461, .068, .036, true);
    decks.box(steel, 2.62, .529, z + 1.461, .067, .016, .017, -.35);
    decks.box(iron, 2.322, .93, z + 1.768, .217, .413, .472);
    decks.box(0xd58a30, 2.322, .729, z + 1.768, .193, .149, .499);
    decks.box(carbon, 2.322, .653, z + 1.768, .167, .029, .429);
    decks.label('HOIST', 2.322, .636, z + 1.918, .137, .053);
    for (const side of sides) {
      const h = z + 1.704 + side * .085;
      decks.box(slate, 2.322, .628, h, .114, .055, .121);
      decks.label(side > 0 ? 'UP' : 'DN', 2.322, .597, h, .073, .065);
    }
    decks.beam(carbon, [2.322, .739, z + 2.007], [2.322, .739, z + 2.189], .043);
    decks.beam(carbon, [2.322, .739, z + 2.181], [2.322, .943, z + 2.34], .043);
    decks.box(steel, 2.322, 1.023, z + 2.343, .109, .194, .092);

    // The recessed selector sits between the hook and the drum.
    decks.soft(slate, 3.29, .965, z + 1.72, .614, .338, .571, .036);
    decks.box(carbon, 3.29, .788, z + 1.74, .573, .042, .471);
    decks.display('defence', 3.29, .763, z + 1.79, .53, .302);
    for (const side of sides) {
      decks.box(steel, 3.29 + side * .223, .751, z + 1.558, .047, .071, .117);
      decks.box(side < 0 ? rust : slate, 3.29 + side * .101, .745, z + 1.558, .161, .058, .069);
      decks.label(side < 0 ? 'STOP' : 'RESET', 3.29 + side * .101, .712, z + 1.558, .124, .034);
    }
    decks.beam(carbon, [3.29, .948, z + 2], [3.41, .948, z + 2.2], .067);
    decks.box(steel, 3.41, 1.04, z + 2.201, .115, .283, .124);
    decks.box(iron, 3.29, .948, z + 2.008, .137, .124, .076);
  } else {
    decks.box(steel, 3.29, .986, z + 1.697, .473, .317, .579);
    decks.box(carbon, 3.29, .807, z + 1.697, .391, .076, .505);
    for (const h of [1.56, 1.65, 1.74]) decks.box(teal, 3.29, .76, z + h, .246, .043, .042);
    decks.box(ice, 3.29, .76, z + 1.83, .246, .043, .042);
  }
  decks.drum(slate, axle, 1.21, height, .54, .97, true);
  decks.drum(carbon, axle, .712, height, .48, .098, true);
  decks.drum(rust, axle, .67, height, .417, .069, true);
  decks.add(red, new TorusGeometry(.392, .037, 5, 20).rotateX(Math.PI / 2).translate(axle, .615, height));
  for (let i = 0; i < 6; i++) {
    const a = (i + .5) * Math.PI / 3;
    const dx = Math.sin(a), dz = Math.cos(a);
    decks.box(iron, axle + .223 * dx, .589, height + .223 * dz, .096, .12, .35, a);
    decks.box(silver, axle + .305 * dx, .524, height + .305 * dz, .062, .043, .062, a);
  }
  decks.drum(steel, axle, .592, height, .17, .19, true);
  decks.drum(iron, axle, .492, height, .097, .077, true);
  decks.drum(steel, 2.8, .914, z + 2.16, .18, .56, true);
  decks.drum(iron, 2.8, .627, z + 2.16, .111, .088, true);
  if (decks.near) {
    decks.add(steel, new CylinderGeometry(.051, .051, .055, 6).translate(axle, .442, height));
    decks.add(steel, new CylinderGeometry(.057, .057, .067, 6).translate(2.8, .567, z + 2.16));
    for (const side of sides) {
      decks.box(iron, 2.62 + side * .106, .554, z + 1.81, .047, .034, .308);
      decks.box(silver, 2.62 + side * .082, .532, z + 1.81 + side * .104, .034, .025, .034, .63);
      decks.box(steel, axle + side * .126, .487, height, .029, .034, .031, .78);
    }
  }
  decks.add(silver, new TorusGeometry(.18, .022, 4, 7, Math.PI / 2)
    .rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(2.8, .69, z + 2.16));
  decks.box(silver, 3.495, .69, z + 2.34, 1.39, .042, .044);
  decks.box(silver, 2.62, .69, z + 2.05, .044, .044, .22);
  decks.box(ochre, 2.62, .69, z + 1.81, .274, .262, .326);
  decks.box(iron, 2.62, .546, z + 1.81, .204, .062, .071, -.55);
  decks.box(steel, 2.713, .69, z + 1.589, .03, .046, .195, -.67);
  decks.add(ochre, new TorusGeometry(.154, .045, 6, 16, Math.PI * 1.5)
    .rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(2.62, .69, z + 1.515));

  // One removable cassette for each PDC. Each has .80 × 1.20 × .40 m
  // inside its runners and casing, with a strip of the belt visible at right.
  decks.box(steel, 3.56, 1.123, z + 1.269, 2.85, 1.29, .068);
  decks.box(slate, 3.56, 1.15, z + .71, 2.84, 1.34, .04);
  for (let i = 0; i < 6; i++) {
    const x = 2.63 + (i % 3) * .93, h = z + (i < 3 ? .965 : .445);
    if (decks.near) decks.soft(0x2b3239, x, 1.165, h, .88, 1.29, .47, .033);
    else decks.box(iron, x, 1.165, h, .88, 1.29, .47);
    for (const side of sides) {
      const rail = x + side * .383;
      decks.box(0xc44f2e, rail, .509, h, .064, .068, .433);
      if (decks.near) {
        decks.box(carbon, rail, .482, h, .069, .043, .105);
        decks.box(steel, rail, .46, h, .043, .027, .045, Math.PI / 4);
        for (const end of sides) {
          decks.box(slate, rail, .505, h + end * .197, .081, .095, .047);
          decks.box(steel, rail, .499, h + end * .218, .062, .084, .018);
        }
      }
    }
    if (decks.near) {
      // Graphite moulding, paired orange skids and a crimson inventory plate.
      const plate = x - .21;
      decks.box(carbon, plate, .505, h, .229, .054, .347);
      decks.box(0x85222a, plate, .47, h, .199, .024, .201);
      decks.label('FEED', plate, .454, h + .061, .126, .033);
      decks.label('0' + (i + 1), plate, .454, h - .024, .123, .099);
      for (const end of sides) {
        decks.box(slate, plate, .476, h + end * .137, .178, .031, .022);
        decks.box(steel, x + .21, .476, h + end * .154, .222, .043, .024);
      }
      decks.box(0x68db9c, x, .488, h - .181, .045, .068, .021);
    } else {
      decks.box(rust, x - .21, .505, h, .229, .054, .33);
      numerals(decks, ivory, String(i + 1), x - .21, .475, h, .58);
      decks.box(ice, x, .508, h - .187, .063, .042, .026);
    }
    decks.box(carbon, x, .518, h, .13, .044, .306);
    for (const side of sides) decks.box(steel, x, .473, h + side * .113, .045, .11, .038);
    decks.box(silver, x, .42, h, .045, .038, .264);
    if (decks.near) decks.box(iron, x, .42, h, .053, .044, .164);
    decks.box(carbon, x + .21, .505, h, .222, .063, .314);
    if (!decks.near) {
      // At ship scale the belt is a few pixels wide in the recessed window.
      const rows = [-2, -1, 0, 1, 2].map(j => h + j * .05);
      inlays(decks, 0xc79e63, rows.map(row => [x + .185, row, .1, .04]), 'xz', .47);
      inlays(decks, silver, rows.map(row => [x + .256, row, .042, .026]), 'xz', .47);
      continue;
    }
    for (let j = -2; j <= 2; j++) {
      const row = h + j * .05;
      decks.add(0xc79e63, new CylinderGeometry(.021, .021, .1, 6)
        .rotateZ(-Math.PI / 2).translate(x + .185, .472, row));
      decks.add(silver, new CylinderGeometry(0, .021, .05, 6, 1, true)
        .rotateZ(-Math.PI / 2).translate(x + .26, .472, row));
    }
  }
}
