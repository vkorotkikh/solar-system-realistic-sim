import { CylinderGeometry, TorusGeometry } from 'three';
import { Section, sides, inlays, carbon, iron, slate, steel, silver, ivory, red, ochre, teal, glass, ice } from './kiteSection';

export function cargo(decks: Section, z: number) {
  // The 1.35 × .72 × 1.10 m cases pass lengthwise through the starboard
  // lock. The port rack takes two cases in depth behind each restraint.
  const depth = .72, back = 1.87;
  for (const side of sides) {
    const front = back - depth - (side < 0 ? depth + .06 : 0);
    const shelf = (front + back) / 2;
    decks.box(iron, side * 3.56, shelf, z + .105, 3.13, back - front + .07, .12);
    // Open top rails expose the upper tie-downs when viewed from above.
    for (const y of [front, back]) decks.box(iron, side * 3.56, y, z + 2.585, 3.13, .099, .12);
    function upperTie(x: number) {
      decks.box(carbon, x, shelf, z + 2.531, .103, back - front, .041);
      decks.box(steel, x, shelf, z + 2.563, .122, .151, .034);
      decks.box(ochre, x, shelf, z + 2.585, .065, .104, .017);
    }
    decks.box(iron, side > 0 ? 3.56 : -2.83, shelf, z + 1.35,
      side > 0 ? 3.13 : 1.585, back - front + .07, .126);
    for (const col of [2.055, 3.6, 5.065]) {
      decks.box(steel, side * col, front - .065, z + 1.31, .11, .14, 2.62);
      decks.box(iron, side * col, shelf, z + 2.584, .112, back - front + .064, .114);
      if (decks.near) {
        decks.box(iron, side * col, 1.922, z + 1.321, .115, .152, 2.638);
        // Sliding T-nuts for the magnetic locks run inside these channels.
        decks.box(iron, side * col, front - .135, z + 1.338, .061, .014, 2.31);
        for (const h of [.419, .94, 1.75, 2.255]) {
          decks.box(silver, side * col, front - .134, z + h, .089, .03, .046);
        }
      }
      for (const h of [.105, 2.585]) {
        decks.box(carbon, side * col, front - .116, z + h, .145, .09, .162);
        decks.box(ochre, side * col, front - .16, z + h, .084, .022, .046);
      }
    }

    // The retaining bar between rows keeps the rear load pinned during unloading.
    if (side < 0 && decks.near) for (const h of [.715, 1.963]) {
      decks.box(steel, -2.83, 1.12, z + h, 1.526, .055, .095);
      for (const col of [2.055, 3.6]) decks.box(iron, -col, 1.12, z + h, .087, .086, 1.128);
    }

    if (side > 0) {
      const x = 2.83;
      // Each transit case releases independently from its pair of posts.
      for (let i = 0; i < 4; i++) {
        const h = z + .44 + (i % 2) * .55 + Math.floor(i / 2) * 1.248;
        const paint = [0x33434c, 0x868c8a, 0x813b2c, 0xb9b5a8][i];
        if (decks.near) {
          decks.soft(paint, x, shelf, h, 1.35, depth, .55, .051);
          decks.box(carbon, x, front - .01, h + .189, .475, .032, .106);
          decks.label(['SEALS', 'FILTERS', 'MEDICAL', 'EVA KIT'][i], x, front - .03, h + .189, .353, .061);
        } else decks.box(paint, x, shelf, h, 1.35, depth, .55);
        decks.box(carbon, x, front - .013, h + .106, 1.361, .034, .036);
        decks.box(slate, x, front - .037, h - .042, .508, .091, .216);
        decks.box(iron, x, front - .091, h - .04, .455, .032, .167);
        decks.box(silver, x, front - .127, h - .016, .311, .051, .053);
        for (const end of sides) {
          const latch = x + end * .479;
          decks.box(iron, latch, front - .063, h, .136, .135, .55);
          decks.box(ochre, latch, front - .139, h + .095, .096, .044, .149);
          if (decks.near) {
            if (i === 3) upperTie(latch);
            // Over-centre draw latches with polished pins and folding grips.
            decks.box(carbon, latch, front - .163, h + .091, .066, .015, .117);
            decks.box(steel, latch, front - .173, h + .069, .045, .021, .108);
            decks.box(silver, latch, front - .17, h + .145, .116, .025, .024);
            decks.box(steel, x + end * .155, front - .11, h - .036, .048, .091, .091);
            decks.box(carbon, latch, front - .115, h - .224, .144, .063, .097);
            // A sliding dog pins the case to the channel below the lid catch.
            const post = end < 0 ? 2.055 : 3.6;
            decks.box(steel, (post + latch) / 2, front - .151, h - .107,
              Math.abs(post - latch), .059, .053);
            decks.box(iron, post, front - .15, h - .107, .118, .092, .133);
            decks.box(ochre, post, front - .201, h - .107, .056, .021, .062);
            for (const u of [.303, .365]) {
              decks.box(iron, x + end * u, front, h - .079, .025, .04, .249);
            }
          }
        }
      }
    }

    const x = side > 0 ? 4.33 : -2.83;
    for (const row of [0, 1]) {
      const h = z + .715 + row * 1.248;
      const net = side > 0 ? row === 1 : row === 0;
      const paint = net ? 0xbdb9ad : 0x704138;
      if (side < 0) decks.box(slate, x, back - depth / 2, h, 1.35, depth, 1.1);
      if (decks.near) decks.soft(paint, x, front + depth / 2, h, 1.35, depth, 1.1, .062);
      else decks.box(paint, x, front + depth / 2, h, 1.35, depth, 1.1);
      decks.box(iron, x, front - .012, h, .904, .048, .811);
      decks.box(paint, x, front - .045, h, .797, .037, .716);
      decks.box(carbon, x, front - .069, h + .198, .55, .048, .139);
      decks.box(silver, x, front - .097, h + .21, .384, .051, .047);
      const label = x + (row ? .166 : -.166);
      if (decks.near) {
        decks.box(carbon, label, front - .075, h - .154, .291, .04, .175);
        decks.label((side > 0 ? 'S' : 'P') + ' 0' + (row + 1), label, front - .099, h - .132, .201, .069);
        decks.box(steel, label, front - .096, h - .209, .226, .011, .013);
        if (net) {
          // Dark restraint net over the pale equipment trunks, under the braces.
          for (const i of [-1, 0, 1]) {
            decks.box(0x22272c, x + i * .345, front - .135, h, .036, .022, 1.128);
            decks.box(0x22272c, x, front - .122, h + i * .352, 1.15, .021, .041);
            for (const end of sides) {
              decks.box(iron, x + i * .345, front - .079, h + end * .553, .069, .146, .059);
              decks.box(steel, x + i * .345, front - .147, h + end * .527, .058, .024, .027);
            }
          }
        }
      } else {
        decks.box(ivory, label, front - .073, h - .143, .304, .025, .189);
        decks.box(slate, label + .025, front - .09, h - .129, .187, .017, .042);
      }
      for (const strap of sides) {
        const tie = x + strap * .538;
        decks.box(carbon, tie, front - .048, h, .105, .13, 1.161);
        decks.box(steel, tie, front - .123, h + .25, .135, .064, .187);
        decks.box(ochre, tie, front - .159, h + .25, .079, .023, .093);
        decks.box(iron, x, front - .012, h + strap * .475, .912, .056, .05);
        if (decks.near) {
          if (row === 1) upperTie(tie);
          // The ratchet webs wrap into captive slots above and below each case.
          for (const end of sides) {
            decks.box(ochre, tie, front - .035, h + end * .565, .119, .178, .032);
            decks.box(iron, tie, front - .132, h + end * .541, .137, .046, .054);
          }
          decks.box(iron, tie, front - .163, h + .302, .12, .025, .023);
          decks.box(silver, tie, front - .159, h + .185, .091, .025, .019);
          decks.box(steel, x + strap * .182, front - .09, h + .21, .049, .078, .079);
          for (const end of sides) {
            decks.box(iron, x + strap * .609, front, h + end * .483, .116, .129, .113);
            decks.box(steel, x + strap * .604, front - .061, h + end * .505, .093, .019, .022);
          }
        }
      }
    }
    // Paired diagonal restraints share a magnetic clamp on the middle shelf.
    decks.drum(steel, x - .694, front - .177, z + 1.35, .134, .112, true);
    decks.drum(ochre, x - .694, front - .236, z + 1.35, .076, .023, true);
    if (decks.near) {
      decks.box(iron, x - .694, front - .246, z + 1.35, .114, .014, .036, -.7);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        decks.box(carbon, x - .694 + .105 * Math.sin(a), front - .234,
          z + 1.35 + .105 * Math.cos(a), .021, .013, .021, a);
      }
      // Bare steel where the case feet scrape the painted shelf edge.
      const wear: number[][] = [];
      for (const h of [.165, 1.413]) {
        for (const end of sides) {
          const foot = x + end * .43;
          wear.push([foot, z + h - .009, .117, .011], [foot - end * .027, z + h - .02, .044, .009]);
        }
      }
      inlays(decks, steel, wear, 'xz', front - .037);
    }
    for (const end of sides) {
      const anchor = z + 1.34 + end * 1.23;
      decks.box(iron, x + .69, front - .161, anchor, .176, .16, .151);
      decks.beam(side > 0 && end > 0 ? slate : silver, [x - .681, front - .198, z + 1.35],
        [x + .682, front - .198, anchor], .061, end > 0 ? .072 : .064);
      if (decks.near) {
        decks.drum(steel, x + .682, front - .244, anchor, .061, .039, true);
        decks.box(ochre, x + .682, front - .268, anchor, .063, .023, .023, -.72 * end);
        // Clamped ends and a tensioning sleeve align with the diagonal.
        const a = Math.atan2(1.363, anchor - z - 1.35);
        decks.box(iron, x + .485, front - .198, anchor - .18 * end, .107, .093, .264, a);
        decks.box(steel, x + .485, front - .248, anchor - .18 * end, .06, .018, .16, a);
      }
    }
  }

  handlingRail(decks, z);
  dispatch(decks, z);
  coolant(decks, z);
}

// Both racks carry the runway so that the crane remains supported in the
// open-top deck view. Park its transverse slide over the inbound tracks.
function handlingRail(decks: Section, z: number) {
  const left = -3.65, right = 5.12;
  const centre = (left + right) / 2, run = right - left;
  const rail = -.36, height = z + 2.535;
  for (const x of [-3.6, -2.055, 2.055, 5.065]) {
    const post = x < 0 ? .305 : 1.085;
    decks.box(iron, x, (post + rail) / 2, height + .116, .117, post - rail + .13, .107);
    decks.beam(slate, [x, post, height - .29], [x, rail + .17, height + .09], .089);
  }
  decks.box(iron, centre, rail, height, run, .067, .17);
  for (const side of sides) {
    decks.box(steel, centre, rail, height + side * .073, run, .156, .027);
    const stop = centre + side * (run / 2 - .087);
    decks.box(iron, stop, rail, height, .142, .246, .224);
    decks.box(ochre, stop, rail - .128, height, .082, .017, .15);
  }

  const x = .8;
  decks.box(iron, x, rail, height, .68, .437, .252);
  decks.box(ochre, x, rail - .225, height, .631, .042, .195);
  for (const end of sides) {
    if (decks.near) {
      const wheel = x + end * .387;
      decks.drum(carbon, wheel, rail - .091, height, .099, .089, true);
      decks.drum(steel, wheel, rail - .147, height, .057, .032, true);
      decks.box(ice, x + end * .239, rail - .25, height, .034, .012, .103);
    }
    decks.box(steel, x + end * .114, 0, height - .211, .024, .028, .217);
    decks.box(slate, x + end * .114, -.18, height - .108, .089, .645, .086);
  }
  decks.box(carbon, x, rail - .251, height, .358, .021, .153);
  decks.label('HOIST', x, rail - .266, height, .296, .087);
  decks.box(red, x, 0, height - .251, .323, .168, .122);
  decks.box(steel, x, -.087, height - .251, .108, .04, .063);
  decks.box(silver, x - .065, 0, height - .35, .028, .04, .118, .604);
  decks.add(ochre, new TorusGeometry(.091, .026, 5, 14, 1.56 * Math.PI)
    .rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(x, 0, height - .404));

  // The rails align with the hatch centre. At the flush transfer plate the
  // port run shifts 43 cm towards the aisle to clear the double-depth rack locks.
  const change = .93;
  for (const side of sides) {
    const y = side * .284;
    for (const [paint, width, top] of [[carbon, .116, .006], [silver, .052, .01]]) {
      decks.box(paint, (right + change) / 2, y, z + top / 2, right - change, width, top);
      decks.box(paint, (left - change) / 2, y - .43, z + top / 2, -change - left, width, top);
    }
    if (!decks.near) continue;
    const edge = side * .439;
    inlays(decks, ochre, [[3, edge, 4.15, .032], [-2.29, edge - .43, 2.72, .032]], 'xy', z + .006);
    for (const col of [-2.83, 2.83, 4.33]) {
      const row = edge + (col < 0 ? -.43 : 0);
      decks.box(iron, col, row, z + .007, .259, .099, .013);
      decks.box(ice, col, row, z + .014, .18, .039, .004);
    }
  }
  decks.box(carbon, 0, -.215, z + .004, 2 * change, 1.35, .008);
  if (decks.near) {
    inlays(decks, slate, Array.from({ length: 17 }, (_, i) => [(i - 8) * .106, -.215, .089, 1.24]), 'xy', z + .009);
    for (const edge of sides) {
      for (const y of [-.215, -.215 + edge * .533]) {
        decks.box(ochre, edge * .803, y, z + .011, .172, .045, .004);
      }
      decks.label(edge > 0 ? 'HATCH' : 'PORT', edge * 1.84, edge > 0 ? 0 : -.43, z + .017, .572, .151, 0, -Math.PI / 2);
    }
    for (let i = 0; i < 3; i++) for (const side of sides) {
      decks.panel(ochre, (u, v, t) => {
        const dy = side < 0 ? v - 1 : v;
        return [4.545 + i * .237 + .05 * u - .125 * Math.abs(dy), .154 * dy, z + .005 + .004 * t];
      });
    }
  }
}

function dispatch(decks: Section, z: number) {
  // The manifest faces the transfer bay. The terminal leaves the latches
  // on the caged load accessible without swinging into the aisle.
  const terminal = -1.39;
  decks.box(steel, terminal, 1.947, z + 1.442, .327, .107, .502);
  decks.soft(iron, terminal, 1.835, z + 1.442, 1.038, .142, .739, .038);
  decks.box(glass, terminal, 1.748, z + 1.468, .959, .042, .612);
  if (decks.near) {
    decks.display('cargo', terminal, 1.724, z + 1.468, .921, .576);
    for (const side of sides) decks.box(steel, terminal + side * .367, 1.751, z + 1.124, .118, .033, .027);
  } else {
    for (let i = 0; i < 3; i++) {
      decks.box(i ? steel : ochre, terminal - .099, 1.72, z + 1.614 - i * .144, .489, .039, .057);
      decks.box(i ? teal : ice, terminal + .29, 1.72, z + 1.614 - i * .144, .128, .039, .057);
    }
  }

  // The loading bed folds against the wall. Its hinge and catches stay
  // behind the walkable floor, including the approach to the manifest.
  decks.box(carbon, 0, 1.94, z + 1.277, 1.676, .102, 1.937);
  decks.box(slate, 0, 1.883, z + 1.28, 1.486, .023, 1.382);
  for (const side of sides) {
    const x = side * .753;
    decks.box(ochre, x, 1.896, z + 1.277, .088, .084, 1.55);
    if (decks.near) for (const h of [.53, 2.02]) {
      decks.box(iron, x, 1.892, z + h, .158, .072, .197);
      decks.drum(steel, x, 1.853, z + h, .053, .012, true);
      decks.box(ochre, x, 1.844, z + h, .063, .006, .022, side * .72);
    }
  }
  const rollers = Array.from({ length: 9 }, (_, i) => [0, z + .681 + i * .15, 1.421, .089]);
  if (decks.near) {
    for (const [, h] of rollers) {
      decks.add(steel, new CylinderGeometry(.047, .047, 1.431, 8, 1, true).rotateZ(Math.PI / 2).translate(0, 1.892, h));
      for (const side of sides) decks.box(iron, side * .621, 1.886, h, .065, .082, .106);
    }
  } else inlays(decks, steel, rollers, 'xz', 1.845);
  decks.label('TRANSFER BED', 0, 1.884, z + 2.086, 1.073, .139);

  // Crane controls and twist locks for the lifting yoke sit opposite the manifest.
  const pendant = 1.387;
  decks.box(slate, pendant, 1.911, z + 1.29, .792, .126, 1.798);
  decks.box(carbon, pendant, 1.827, z + 1.293, .701, .056, 1.634);
  decks.box(ochre, pendant, 1.761, z + 1.41, .329, .128, .73);
  decks.box(iron, pendant, 1.69, z + 1.41, .265, .044, .583);
  if (!decks.near) return;
  decks.label('CRANE', pendant, 1.788, z + 1.986, .421, .103);
  decks.drum(red, pendant, 1.634, z + 1.578, .079, .079, true);
  for (const side of sides) {
    const x = pendant + .258 * side;
    decks.box(steel, x, 1.712, z + 1.416, .039, .044, .463);
    for (const h of [1.189, 1.643]) decks.box(steel, x, 1.768, z + h, .05, .144, .054);
    for (const h of [1.243, 1.376]) decks.drum(side > 0 ? ice : silver, pendant + side * .062, 1.661, z + h, .042, .023, true);
    decks.box(slate, pendant + side * .134, 1.762, z + .719, .174, .114, .283);
    decks.drum(steel, pendant + side * .134, 1.692, z + .721, .061, .043, true);
    decks.box(ochre, pendant + side * .134, 1.66, z + .721, .041, .042, .181, side * .77);
  }
  decks.box(carbon, terminal, 1.829, z + .883, .967, .134, .282);
  decks.label('LOAD PLAN', terminal, 1.754, z + .891, .667, .122);
}

function coolant(decks: Section, z: number) {
  // Permanent coolant receiver. The cage bears on both shelves, with a
  // fill and return through the service panel on the port bulkhead.
  const x = -4.33, y = 1.08, h = z + 1.328;
  decks.box(iron, x, 1.94, h, 1.429, .126, 2.317);
  decks.box(steel, x, y, z + 2.565, 1.467, .192, .115);
  decks.drum(0x3d7585, x, y, h, .61, 2.026);
  for (const end of sides) {
    const pipe = x + end * .668;
    decks.add(steel, new CylinderGeometry(.18, .61, .15, 16)
      .rotateX(end * Math.PI / 2).translate(x, y, h + end * 1.088));
    decks.drum(iron, x, y, h + end * .897, .637, .18);
    decks.drum(steel, x, y, h + end * .736, .623, .047);
    decks.box(iron, x, y, h + end * 1.161, .263, .186, .063);
    decks.beam(iron, [x - .73 * end, .215, z + .15], [x + .73 * end, .215, z + 2.543], .091, .082);
    decks.box(iron, x, .344, h + end * .897, 1.46, .205, .093);
    if (!decks.near) continue;
    decks.drum(steel, pipe, y, h, .045, 1.613);
    const tap = h + end * .789;
    decks.drum(steel, pipe, 1.505, tap, .045, .911, true);
    decks.drum(iron, pipe, 1.849, tap, .084, .113, true);
    decks.box(slate, pipe, y, tap, .119, .119, .131);
    decks.drum(ochre, pipe, y, tap - end * .138, .055, .052);
    decks.box(steel, pipe, y, h - end * .466, .153, .103, .114);
    decks.box(carbon, x + end * .358, .199, h - .897, .166, .108, .146);
    decks.box(silver, x + end * .358, .14, h - .897, .088, .04, .068);
  }
  decks.box(steel, x, .189, h, .517, .139, .518);
  decks.box(carbon, x, .113, h, .462, .048, .455);
  decks.box(ochre, x, .085, h, .205, .037, .205, Math.PI / 4);
  decks.box(carbon, x, .068, h + .034, .041, .032, .097);
  decks.box(carbon, x, .068, h - .062, .041, .032, .036);
  if (!decks.near) return;
  decks.box(carbon, x, .433, h - .601, .445, .129, .186);
  decks.label('COOLANT', x, .364, h - .567, .353, .073);
  decks.label('PRESSURISED', x, .364, h - .635, .352, .047);
  decks.box(iron, x, .437, h + .594, .439, .123, .237);
  for (const end of sides) {
    const valve = x + end * .112;
    decks.drum(carbon, valve, .364, h + .594, .092, .052, true);
    decks.drum(end < 0 ? ochre : teal, valve, .332, h + .594, .064, .034, true);
    decks.box(silver, valve, .306, h + .594, .128, .031, .023, end * .712);
  }
}
