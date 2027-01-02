import { CylinderGeometry } from 'three';
import {
  Section, sides, inlays, carbon, iron, slate, steel, silver, ivory, rust, red, blue, teal, glass, ice, warm,
} from './kiteSection';

const enamel = 0xd4e2e2, pad = 0x72a7ae, marine = 0x265362;

// A continuous litter on a telescoping pedestal. The head end tilts around
// the same pin as the fold-down rails, leaving the feet clear for transfer.
function treatmentCouch(decks: Section, z: number) {
  const x = -2.72, y = .5, pin = x - .21, tilt = .36;
  decks.box(iron, x, y, z + .064, 1.14, .72, .128);
  decks.soft(steel, x, y, z + .167, .93, .65, .114, .052);
  decks.box(marine, x, y, z + .335, .5, .49, .245);
  decks.box(silver, x, y, z + .497, .397, .405, .24);
  decks.box(iron, x, y, z + .607, .72, .69, .117);
  decks.soft(enamel, x + .443, y, z + .688, 1.33, .8, .125, .049);
  decks.soft(pad, x + .456, y, z + .797, 1.27, .755, .121, .058);
  decks.soft(enamel, pin - .446, y, z + .854, .957, .8, .125, .049, tilt);
  decks.soft(pad, pin - .399, y, z + .953, .918, .755, .121, .058, tilt);
  decks.soft(ivory, pin - .622, y, z + 1.168, .339, .55, .142, .069, tilt);
  for (const side of sides) {
    const rail = y + side * .423;
    decks.box(steel, pin, rail, z + .705, .135, .075, .14);
    decks.box(steel, x + .493, rail, z + .705, .135, .075, .14);
    for (const dx of [-.21, .493]) {
      decks.beam(steel, [x + dx, rail, z + .716], [x + dx - .117, rail, z + .987], .042);
      if (decks.near) decks.drum(iron, x + dx, rail + side * .034, z + .705, .054, .035, true);
    }
    decks.soft(enamel, x + .02, rail, z + 1, .86, .071, .062, .029);
    if (decks.near) {
      decks.box(marine, x + .02, rail, z + .989, .43, .075, .053);
      decks.box(rust, x + .335, rail, z + .995, .062, .076, .062);
      decks.box(teal, x, y + side * .246, z + .391, .385, .017, .038);
      // Heel stop and lateral head bolsters.
      decks.soft(marine, pin - .621, y + side * .307, z + 1.15, .294, .094, .176, .045, tilt);
      decks.box(steel, x + 1.076, y + side * .283, z + .795, .045, .057, .221);
    }
  }
  if (decks.near) {
    decks.soft(enamel, x + 1.076, y, z + .93, .074, .71, .12, .036);
    decks.box(ice, x + .862, y - .404, z + .687, .28, .012, .014);
    decks.box(carbon, x, y - .328, z + .159, .524, .056, .071);
    for (const dx of [-.149, .149]) decks.box(steel, x + dx, y - .366, z + .144, .177, .117, .038, -.14);
  }
  // Restraint bands wrap around the litter and latch on its centreline.
  for (const dx of [.1, .78]) {
    decks.box(iron, x + dx, y, z + .858, .089, .746, .019);
    decks.box(red, x + dx, y, z + .879, .105, .104, .028);
    if (decks.near) {
      decks.box(silver, x + dx, y, z + .894, .06, .065, .012);
      for (const side of sides) decks.box(iron, x + dx, y + side * .372, z + .804, .089, .021, .114);
    }
  }
}

// Face the exam chair down the aisle. Its separate lap and shoulder
// restraints leave room for the diagnostic head to swing across from the right.
function examChair(decks: Section, x: number, z: number) {
  const chair = new Section(false, decks.near);
  chair.box(iron, 0, 0, .06, .72, .72, .12);
  chair.box(steel, 0, 0, .183, .442, .526, .147);
  chair.box(silver, 0, 0, .399, .302, .351, .327);
  chair.soft(enamel, 0, 0, .592, .637, .723, .163, .057);
  chair.soft(pad, .015, 0, .713, .563, .66, .123, .058);
  chair.soft(enamel, -.399, 0, 1.084, 1.033, .745, .15, .071, 1.24);
  chair.soft(pad, -.257, 0, 1.09, .793, .656, .159, .074, 1.24);
  chair.soft(ivory, -.388, 0, 1.528, .286, .441, .172, .079, 1.24);
  chair.box(slate, .44, 0, .397, .656, .651, .156, .96);
  chair.box(iron, .656, 0, .143, .256, .663, .085, -.24);
  for (const side of sides) {
    const arm = side * .393;
    chair.box(steel, 0, arm, .771, .122, .104, .413, -.19);
    chair.soft(enamel, .023, arm, .976, .596, .151, .109, .049);
    chair.soft(marine, .023, arm, 1.048, .511, .125, .055, .025);
    chair.box(teal, .251, arm, .972, .061, .158, .093);
    chair.soft(pad, .534, .16 * side, .447, .554, .288, .121, .057, .96);
    chair.box(iron, .608, .16 * side, .457, .082, .295, .036, .96);
    chair.box(marine, -.176, side * .193, 1.12, .72, .075, .032, 1.24);
    if (decks.near) {
      chair.soft(marine, -.371, side * .271, 1.499, .293, .109, .223, .05, 1.24);
      chair.box(silver, -.196, side * .193, 1.221, .087, .094, .029, 1.24);
      chair.box(carbon, -.18, side * .193, 1.226, .049, .064, .013, 1.24);
      chair.box(iron, .022, arm, 1.063, .072, .131, .084);
      chair.box(silver, .022, arm, 1.113, .055, .075, .018);
      chair.box(steel, .749, side * .16, .221, .034, .286, .088, -.24);
    }
  }
  chair.box(marine, -.086, 0, .844, .101, .678, .044, 1.24);
  chair.box(red, -.054, 0, .855, .113, .117, .044, 1.24);
  decks.insert(chair, -Math.PI / 2, [x, .81, z]);
}

export function medical(decks: Section, z: number) {
  const exam = 2, near = decks.near, shell = near ? enamel : ivory;
  treatmentCouch(decks, z);
  examChair(decks, exam, z);

  function fitting(paint: number, x: number, y: number, z: number, radius: number, length: number, front = false) {
    decks.add(paint, new CylinderGeometry(radius, radius, length, 8)
      .rotateX(front ? 0 : Math.PI / 2).translate(x, y, z));
  }

  // The two articulated instruments ride on matching wall tracks. Each
  // elbow folds up to its own track, clear of the other station's display.
  for (const diagnostic of [false, true]) {
    const post = diagnostic ? 2.67 : -3.72, hinge = z + (diagnostic ? 2.21 : 2.366);
    const head = diagnostic ? 2.61 : -3.482, reach = diagnostic ? .57 : 1.012;
    const level = z + (diagnostic ? 1.616 : 1.969);
    decks.box(steel, post, 1.763, z + 1.192, .164, .244, 2.384);
    decks.box(carbon, post, 1.628, z + 1.23, .123, .058, 2.32);
    decks.box(ice, post, 1.593, z + 1.075, .037, .033, .498);
    decks.box(silver, post, 1.52, z + 1.48, .095, .55, .21);
    decks.box(iron, post, 1.28, z + 1.48, .154, .164, .144);
    for (const d of near ? [-.044, .044] : [0]) {
      decks.beam(steel, [post + d, 1.28, z + 1.48], [post + d, 1.11, hinge], near ? .038 : .07);
      decks.beam(shell, [post + d, 1.11, hinge], [head + d, reach, level], near ? .038 : .07);
    }
    if (near) {
      for (const [a, b, c] of [[post, 1.28, z + 1.48], [post, 1.11, hinge], [head, reach, level]]) {
        fitting(iron, a, b, c, .089, .095, true);
        fitting(silver, a, b - .051, c, .045, .018, true);
      }
    }
    if (diagnostic) {
      decks.soft(blue, head, .474, level, .415, .153, .275, .053);
      decks.soft(slate, head, .395, level, .37, .044, .236, .021);
      fitting(carbon, head, .355, level, .106, .04, true);
      fitting(ice, head, .334, level, .084, .017, true);
      if (near) {
        decks.drum(glass, head, .316, level, .072, .027, true);
        fitting(teal, head, .3, level, .047, .013, true);
        fitting(ice, head - .013, .293, level + .013, .012, .006, true);
        for (const side of sides) fitting(ice, head + side * .143, .366, level, .021, .017, true);
      }
    } else {
      // Canted operating lamp. The light clusters surround a central grip.
      const lamp = (paint: number, r: number, depth: number, offset: number, u = 0, v = 0) =>
        decks.add(paint, new CylinderGeometry(r, r, depth, r > .1 ? 16 : 8)
          .translate(u, -offset, v).rotateX(1.024).translate(head, reach - .07, level));
      lamp(shell, .269, .119, 0);
      lamp(near ? marine : ice, .237, .026, .068);
      if (near) {
        lamp(steel, .073, .046, .096);
        lamp(ivory, .03, .138, .175);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          lamp(ice, .052, .022, .084, .16 * Math.cos(a), .16 * Math.sin(a));
        }
      }
    }
  }

  // The lamp track separates the trauma locker from the vitals screen.
  const locker = -4.42, monitor = -2.31;
  decks.box(iron, -3.2, 1.826, z + 1.22, 3.67, .118, 2.44);
  decks.box(near ? rust : shell, -3.2, 1.662, z + 2.337, 3.67, .246, .19);
  decks.box(near ? rust : teal, -3.2, 1.53, z + 2.337, 3.38, .039, .161);
  decks.box(slate, -3.2, 1.621, z + .451, 3.59, .325, .758);
  decks.box(ivory, -3.2, 1.555, z + .866, 3.65, .445, .075);
  for (const [i, contents] of ['TRAUMA', 'SPLINTS', 'LINENS'].entries()) {
    const x = -4.38 + i * 1.18, label = x + [0, -.191, .191][i];
    decks.box(steel, x, 1.448, z + .476, 1.14, .089, .62);
    decks.box(carbon, label, 1.402, z + .297, .54, .042, .119);
    decks.box(silver, x, 1.418, z + .202, 1.047, .063, .031);
    decks.label(contents, label, 1.377, z + .297, .396, .09);
    if (near) {
      decks.box(slate, x, 1.396, z + .53, .366, .028, .113);
      decks.box(silver, x, 1.36, z + .552, .32, .046, .033);
      for (const side of sides) decks.box(iron, x + side * .153, 1.38, z + .548, .031, .061, .055);
      decks.box(iron, x - .452, 1.392, z + .48, .077, .027, .143);
      decks.box(i ? silver : rust, x - .452, 1.369, z + .507, .056, .032, .068);
    }
  }
  decks.soft(shell, locker, 1.71, z + 1.71, 1.05, .18, .965, .055);
  decks.box(rust, locker, 1.61, z + 1.71, .167, .04, .6);
  decks.box(rust, locker, 1.602, z + 1.71, .6, .04, .167);
  for (const s of sides) {
    decks.box(steel, locker + s * .464, 1.593, z + 1.71, .068, .069, .804);
    decks.box(iron, locker + s * .45, 1.556, z + 1.71, .078, .052, .247);
  }
  decks.box(steel, monitor, 1.73, z + 1.68, 1.74, .21, 1.05);
  decks.box(glass, monitor, 1.6, z + 1.68, 1.66, .06, .97);
  if (near) {
    decks.display('vitals', monitor, 1.566, z + 1.68, 1.628, .938);
    decks.label('TREATMENT', monitor, 1.506, z + 2.337, 1.106, .146);
    decks.box(steel, locker, 1.649, z + 1.176, .972, .269, .066);
    decks.box(ice, locker, 1.555, z + 1.127, .902, .069, .039);
    for (const side of sides) {
      const x = locker + side * .45;
      decks.box(carbon, x, 1.529, z + 1.71, .063, .027, .135);
      decks.box(silver, x, 1.505, z + 1.71, .048, .033, .064);
      decks.box(rust, x, 1.516, z + 1.598, .043, .042, .043);
    }
  } else {
    decks.box(teal, monitor, 1.55, z + 2.055, 1.6, .05, .13);
    for (const dx of [-.66, -.51, -.36]) decks.box(ivory, monitor + dx, 1.517, z + 2.055, .1, .026, .034);
    decks.box(red, monitor + .64, 1.517, z + 2.055, .183, .026, .071);
    const pulse = [1.68, 1.68, 1.75, 1.52, 1.93, 1.68, 1.68, 1.75, 1.68, 1.68];
    for (let i = 1; i < pulse.length; i++) {
      const x = monitor - .72 + i * .16;
      decks.beam(ice, [x - .16, 1.562, z + pulse[i - 1]], [x, 1.562, z + pulse[i]], .025);
    }
    for (const dx of [-.48, 0, .48]) decks.box(teal, monitor + dx, 1.55, z + 1.34, .39, .05, .082);
  }

  // An optical alignment target and the channel readouts distinguish
  // the scanner from the large pulse monitor at the treatment couch.
  decks.box(slate, exam - .056, 1.82, z + 1.209, 1.283, .134, 2.418);
  decks.box(shell, exam - .627, 1.684, z + 1.305, .107, .272, 2.138);
  decks.box(ice, exam - .627, 1.539, z + 1.315, .041, .038, 1.477);
  decks.box(iron, exam, 1.646, z + 2.112, 1.09, .244, .628);
  decks.box(glass, exam, 1.516, z + 2.111, 1.01, .066, .548);
  if (near) {
    const cx = exam - .236, cz = z + 2.111;
    decks.drum(teal, cx, 1.481, cz, .196, .008, true);
    decks.drum(marine, cx, 1.476, cz, .182, .008, true);
    fitting(blue, cx, 1.47, cz, .124, .009, true);
    decks.drum(ice, cx, 1.465, cz, .099, .007, true);
    decks.drum(glass, cx, 1.461, cz, .087, .007, true);
    const ticks: number[][] = [];
    for (const side of sides) {
      ticks.push([cx + side * .168, cz, .132, .008], [cx, cz + side * .168, .008, .132]);
    }
    inlays(decks, ice, ticks, 'xz', 1.455);
    decks.label('OPTICAL', exam + .229, 1.478, z + 2.273, .393, .092);
    for (const [i, channel] of ['IR', 'VIS', 'UV'].entries()) {
      const h = z + 2.15 - .085 * i;
      decks.label(channel, exam + .094, 1.478, h, .101, .062);
      decks.box(slate, exam + .308, 1.48, h, .252, .012, .033);
      const length = [.167, .218, .127][i];
      decks.box(i === 0 ? warm : ice, exam + .182 + length / 2, 1.473, h, length, .008, .023);
    }
  } else {
    fitting(teal, exam - .21, 1.473, z + 2.111, .183, .026, true);
    for (const [i, h] of [.21, .36, .24, .15].entries()) {
      decks.box(i === 1 ? ivory : teal, exam + .129 + i * .074, 1.469, z + 1.916 + h / 2, .052, .039, h);
    }
  }

  const bench = 3.98;
  decks.box(iron, bench, 1.5, z + 1.21, 2.36, .77, 2.42);
  decks.box(near ? marine : shell, 3.23, 1.501, z + 2.5, 3.85, .737, .18);
  decks.label('DIAGNOSTICS', bench, 1.127, z + 2.5, 1.284, .145);
  for (const side of sides) {
    const x = bench + side * .58, left = side < 0;
    decks.soft(near ? 0x9cabb1 : shell, x, 1.018, z + 2.09, 1.1, .225, .58, .052);
    if (near) {
      decks.box(0x142b39, x, .9, z + 2.165, .938, .028, .164);
      decks.box(teal, x, .895, z + 2.295, 1.064, .03, .051);
      for (const s of sides) {
        const edge = x + s * .524;
        decks.box(marine, edge, .896, z + 2.072, .012, .025, .408);
        decks.box(steel, edge, .878, z + 2.183, .034, .039, .097);
        decks.box(steel, x + s * .385, .885, z + 1.978, .054, .05, .095);
      }
      decks.label(left ? 'STERILE PACKS' : 'SUTURES', x, .883, z + 2.165, left ? .781 : .523, .106);
    }
    decks.box(teal, x, .896, z + 1.89, 1.016, .06, .063);
    decks.box(near ? steel : iron, x, .857, z + 1.914, .31, .065, .062);
    for (const h of [.34, .69]) {
      decks.box(steel, x, .953, z + h, 1.1, .339, .31);
      decks.box(carbon, x, .761, z + h + .04, .32, .05, .065);
      decks.box(ivory, x - .39, .765, z + h - .069, .141, .047, .057);
      if (near) {
        decks.box(steel, x, .73, z + h + .059, .249, .04, .025);
        decks.box(teal, x + .47, .767, z + h, .044, .057, .17);
        decks.box(marine, x, .781, z + h - .063, .603, .021, .111);
        decks.label(h < .5 ? (left ? 'GLOVES' : 'MASKS') : (left ? 'DRESSINGS' : 'TUBING'),
          x, .766, z + h - .063, h > .5 && left ? .48 : .319, .082);
      }
    }
  }
  decks.box(ivory, bench, 1.208, z + .91, 2.38, 1.12, .1);
  decks.box(near ? ice : warm, bench, 1.018, z + 1.779, 2.18, .15, .05);

  // Flat slide trays leave an open prep surface to the left of the scope.
  decks.box(slate, 4.01, .951, z + 1.03, .653, .21, .14);
  decks.box(steel, 4.01, .945, z + 1.112, .623, .205, .026);
  if (near) {
    // Mount the instrument connections above the clear side of the bench.
    decks.box(slate, 3.375, 1.084, z + 1.366, .669, .08, .196);
    decks.box(carbon, 3.375, 1.041, z + 1.366, .612, .023, .147);
    for (const [i, colour] of [teal, blue, silver].entries()) {
      const x = 3.192 + i * .183;
      fitting(colour, x, 1.021, z + 1.366, .054, .023, true);
      fitting(iron, x, 1.006, z + 1.366, .033, .014, true);
      decks.box(silver, x, .996, z + 1.366, .032, .01, .011);
    }
    for (let i = 0; i < 5; i++) {
      const x = 3.778 + i * .116;
      decks.box(glass, x, .945, z + 1.127, .102, .188, .01);
      decks.box(0xbad5d7, x, .944, z + 1.138, .077, .16, .014);
      decks.box(i < 2 ? teal : rust, x, .881, z + 1.147, .079, .039, .012);
    }
    // Sample reference cards clipped beneath the work light.
    for (const side of sides) {
      const x = 4.187 + side * .131;
      decks.box(silver, x, 1.11, z + 1.575, .236, .022, .277);
      decks.box(iron, x, 1.095, z + 1.678, .201, .015, .031);
      for (let i = 0; i < 4; i++) decks.box(i ? slate : rust, x - .036, 1.095, z + 1.616 - i * .036,
        .13 - i * .01, .018, .013);
      fitting(side > 0 ? teal : blue, x + .06, 1.095, z + 1.584, .033, .028, true);
    }
    decks.box(carbon, 4.01, .843, z + 1.031, .546, .02, .102);
    decks.label('SLIDES', 4.01, .83, z + 1.031, .235, .062);
  }

  // Binocular scope with its stage, focus wheel and inclined eyepieces.
  decks.box(steel, 4.745, .872, z + 1, .56, .383, .087);
  decks.box(shell, 4.89, .888, z + 1.248, .128, .146, .471, .29);
  decks.box(iron, 4.706, .877, z + 1.164, .42, .259, .05);
  decks.box(shell, 4.74, .888, z + 1.441, .294, .155, .128);
  decks.box(slate, 4.652, .888, z + 1.34, .078, .11, .139);
  decks.drum(carbon, 4.894, .804, z + 1.277, .063, .091, true);
  if (near) {
    decks.box(teal, 4.645, .844, z + 1.196, .144, .071, .014);
    fitting(silver, 4.652, .888, z + 1.258, .034, .056);
    fitting(steel, 4.894, .754, z + 1.277, .046, .031, true);
    decks.box(carbon, 4.745, .683, z + 1, .42, .035, .041);
  }
  for (const s of sides) {
    const y = .888 + s * .0325;
    if (near) {
      // Angle both rubber eyecups and their collars along the optical axes.
      const tube = (paint: number, radius: number, length: number, offset: number) =>
        decks.add(paint, new CylinderGeometry(radius, radius, length, 10).rotateX(Math.PI / 2)
          .translate(0, 0, offset).rotateY(-.754).translate(4.576, y, z + 1.541));
      tube(iron, .022, .213, 0);
      tube(steel, .026, .032, .086);
      tube(carbon, .03, .039, .121);
    } else decks.box(iron, 4.576, y, z + 1.541, .05, .05, .225, -.754);
  }
}
