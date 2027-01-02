import { CatmullRomCurve3, CylinderGeometry, Quaternion, TubeGeometry, Vector3 } from 'three';
import {
  type Point, type Section, sides, carbon, iron, slate, steel, silver, red, ochre, ice, warm,
} from './kiteSection';

const vinyl = 0x242d36, webbing = 0x814331;

// The keys on the plot mirror the four chairs in plan, including their
// console names and the colour of the row's identification light.
export function bridgeRole(side: number, y: number) {
  if (y < 0) return { name: side < 0 ? 'COMMS' : 'FCS', light: warm };
  return { name: side < 0 ? 'NAV' : 'ENG', light: ice };
}

export function bridgeSeats(decks: Section, z: number) {
  for (const side of sides) for (const row of sides) {
    restraint(decks, z, side, row * 1.18);
  }
}

function restraint(decks: Section, z: number, side: number, y: number) {
  // Local X runs from the aisle towards the console. Rotate the whole
  // frame for port so the panels keep their winding on both banks.
  const at = (x: number, u: number, h: number): Point => [side * (2.12 + x), y + side * u, z + h];
  function plate(paint: number, x: number, u: number, h: number, d: number, w: number, t: number, tilt = 0) {
    decks.box(paint, ...at(x, u, h), d, w, t, side * tilt);
  }
  function pad(paint: number, x: number, u: number, h: number, d: number, w: number, t: number, tilt: number) {
    decks.soft(paint, ...at(x, u, h), d, w, t, .043, side * tilt);
  }
  function pivot(paint: number, x: number, u: number, h: number, r: number, w: number) {
    decks.add(paint, new CylinderGeometry(r, r, w, decks.near ? 12 : 6).translate(...at(x, u, h)));
  }

  // The bucket flares at the shoulders, narrowing again behind the head pad.
  function shell(x: number, h: number, w: number, endX: number, endH: number, endW: number) {
    decks.panel(iron, (u, v, t) => at(x + (endX - x) * t + u * .09,
      (v - .5) * (w + (endW - w) * t), h + (endH - h) * t));
  }
  shell(-.224, .445, .554, -.46, 1.205, .67);
  shell(-.46, 1.205, .67, -.509, 1.557, .353);
  plate(iron, .051, 0, .462, .603, .626, .083, -.11);
  pad(vinyl, .079, 0, .54, .565, .49, .12, -.11);
  if (decks.near) {
    // Split thigh pads share the pan below the centre seam.
    for (const hand of sides) pad(vinyl, .083, hand * .111, .581, .524, .21, .061, -.11);
    for (let i = 0; i < 3; i++) {
      pad(i === 0 ? iron : vinyl, -.142 - .067 * i, 0, .699 + .216 * i, .145, .472, .232, -.301);
    }
  } else pad(carbon, -.209, 0, .915, .145, .472, .682, -.301);
  pad(carbon, -.38, 0, 1.413, .165, .374, .303, -.14);
  if (decks.near) {
    pad(iron, -.309, 0, 1.424, .079, .292, .202, -.14);
    // Aisle-facing damper housing with a recessed grille under the neck.
    pad(slate, -.424, 0, .978, .135, .328, .463, -.301);
    plate(carbon, -.489, 0, .97, .026, .26, .304, -.301);
    for (let i = -2; i <= 2; i++) {
      plate(iron, -.505 - .015 * i, 0, .971 + .048 * i, .024, .232, .022, -.301);
    }
    // The role plate faces the aisle on the reclined shell. Carry the
    // same station code on the face of the head pad.
    const role = bridgeRole(side, y);
    plate(steel, -.493, 0, 1.32, .059, .269, .132, -.14);
    plate(carbon, -.524, 0, 1.316, .015, .248, .113, -.14);
    plate(role.light, -.531, 0, 1.273, .009, .157, .009, -.14);
    decks.label(role.name, ...at(-.535, 0, 1.327), role.name.length * .035, .059, -side * Math.PI/2, .14);
    decks.label(role.name, ...at(-.274, 0, 1.469), role.name.length * .023, .037, side * Math.PI/2, -.14);
  }

  for (const hand of sides) {
    // Sliding carriage, scissor linkage and separate heel rests.
    const rail = .315 * hand, leg = .154 * hand, arm = .37 * hand;
    const piston = .285 * hand, link = .345 * hand;
    plate(steel, .08, rail, .026, 1.04, .082, .052);
    decks.beam(silver, at(-.35, piston, .054), at(.15, piston, .462), .052);
    decks.beam(slate, at(.276, link, .055), at(-.129, link, .471), .062);
    decks.beam(steel, at(.276, leg, .464), at(.555, leg, .191), .046);
    plate(steel, .569, leg, .23, .05, .164, .267, .508);
    plate(carbon, .495, leg, .126, .143, .168, .044, .508);
    if (decks.near) {
      plate(carbon, .08, rail, .052, 1.009, .041, .016);
      for (const x of [-.35, .276]) {
        plate(iron, x, rail, .081, .132, .119, .077);
        pivot(steel, x, rail, .085, .029, .144);
      }
      decks.beam(iron, at(-.35, piston, .056), at(-.132, piston, .233), .086);
      pivot(steel, 0, rail, .339, .057, .145);
      pivot(carbon, 0, rail, .339, .031, .157);
      pivot(iron, .559, leg, .193, .041, .184);
      for (let i = -3; i <= 3; i++) {
        plate(carbon, .546 + .016 * i, leg, .246 + .029 * i, .015, .135, .016, .508);
      }
    }

    // Bolsters follow the rising pan, reclining back and steeper headrest.
    pad(carbon, .055, hand * .266, .573, .593, .109, .181, -.11);
    pad(carbon, -.181, hand * .261, .937, .172, .114, .652, -.301);
    pad(vinyl, -.326, hand * .177, 1.416, .21, .084, .239, -.14);
    decks.beam(steel, at(-.435, hand * .284, 1.187), at(-.173, rail, .487), .039);
    if (decks.near) {
      pad(vinyl, -.204, hand * .262, 1.139, .142, .134, .216, -.301);
      plate(slate, -.268, rail, 1.036, .088, .031, .419, -.301);
      for (const v of sides) pivot(steel, -.268 - .05 * v, rail, 1.036 + .16 * v, .021, .049);
      // Handholds sweep out from the shell around the damper pack.
      const grip = new CatmullRomCurve3([
        new Vector3(...at(-.293, hand * .224, .705)),
        new Vector3(...at(-.399, hand * .233, .735)),
        new Vector3(...at(-.525, hand * .249, 1.103)),
        new Vector3(...at(-.541, hand * .236, 1.229)),
        new Vector3(...at(-.452, hand * .197, 1.351)),
      ]);
      decks.add(steel, new TubeGeometry(grip, 14, .019, 7));
      // Capped rubber sleeves cover the straight section between returns.
      const start = grip.getPointAt(.32), end = grip.getPointAt(.64);
      const sleeve = new CylinderGeometry(.025, .025, start.distanceTo(end), 10);
      const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), end.clone().sub(start).normalize());
      decks.add(ochre, sleeve.applyQuaternion(rotation).translate(...start.lerp(end, .5).toArray()));
      pivot(steel, -.361, hand * .223, 1.441, .044, .026);
      pivot(carbon, -.361, hand * .223, 1.441, .022, .033);
    }

    // Both webs feed the same rotary catch. Reverse the lap belt's span
    // on the other hip so the panel still faces the console.
    function strap(paint: number, offset: number, width: number, depth: number, start = 0, end = 1) {
      decks.panel(paint, (u, v, t) => {
        const along = start + (end - start) * t;
        return at(-.023 - along * .165 + u * .015 + depth,
          hand * (.042 + along * .118) + (v - .5) * width + offset, .701 + along * .53);
      });
    }
    strap(decks.near ? webbing : ochre, 0, .063, 0);
    function lap(paint: number, offset: number, width: number, depth: number) {
      decks.panel(paint, (u, v, t) => {
        const span = hand > 0 ? v : 1 - v;
        return at(-.023 + .109 * span + u * .021 + depth, hand * (.036 + .203 * span),
          .699 - .052 * span + (t - .5) * width + offset);
      });
    }
    lap(webbing, 0, .056, 0);
    if (decks.near) {
      // Each shoulder roller is pinned between cheeks on a bracket that
      // reaches back through the cushion to the rigid shell.
      plate(iron, -.309, hand * .16, 1.237, .186, .092, .056, -.301);
      plate(carbon, -.207, hand * .16, 1.221, .03, .089, .061, -.301);
      pivot(silver, -.187, hand * .16, 1.238, .015, .092);
      // Padded shoulder sleeves wrap the webbing above each adjuster.
      strap(carbon, 0, .084, .009, .67, .92);
      strap(slate, 0, .071, .012, .682, .908);
      for (const t of [.699, .872]) strap(webbing, 0, .084, .016, t, t + .02);
      for (const edge of sides) {
        strap(ochre, .026 * edge, .005, .003);
        lap(ochre, .022 * edge, .004, .003);
        plate(steel, -.207, hand * .16 + edge * .046, 1.228, .083, .013, .065, -.301);
        // Leave the adjuster open so the belt passes behind both bars.
        decks.beam(silver, at(-.105, .104 * hand + edge * .041, .97),
          at(-.125, .116 * hand + edge * .041, 1.034), .011);
        plate(steel, -.106 - edge * .008, hand * (.109 + edge * .006), 1.002 + edge * .026,
          .019, .089, .012, -.301);
      }
      // Hip clevis and pivot bolt, then the shoulder and lap tongues.
      plate(steel, .077, hand * .211, .645, .054, .021, .088);
      pivot(silver, .077, hand * .198, .649, .02, .013);
      pivot(carbon, .077, hand * .192, .649, .009, .009);
      plate(steel, -.023, hand * .051, .752, .034, .069, .045, -.301);
      plate(silver, -.013, hand * .054, .769, .026, .078, .013, -.301);
      plate(steel, .004, hand * .074, .688, .041, .043, .066);
      plate(silver, .025, hand * .094, .688, .014, .013, .074);
    } else plate(steel, -.213, hand * .16, 1.226, .098, .101, .062, -.301);

    // Hinged armrests with light metal caps visible from the aisle.
    decks.beam(steel, at(-.128, arm, .504), at(.022, arm, .792), .054);
    pivot(steel, -.128, hand * .344, .504, .076, .132);
    plate(iron, .181, arm, .773, .523, .139, .066, -.035);
    pad(vinyl, .113, arm, .814, .377, .132, .067, -.035);
    plate(silver, .373, arm, .823, .143, .134, .033, -.035);
    if (decks.near) {
      pivot(carbon, -.128, hand * .411, .504, .052, .023);
      pivot(silver, -.128, hand * .423, .504, .025, .011);
      plate(carbon, .376, arm, .84, .113, .106, .019, -.035);
      for (const edge of sides) plate(steel, .376, arm + edge * .057, .848, .114, .009, .022, -.035);
      for (let i = -1; i <= 1; i++) {
        const tilt = i === hand ? .12 : -.035;
        plate(i === hand ? ochre : slate, .376, arm + .03 * i, .853, .058, .02, .015, tilt);
        plate(i === hand ? warm : silver, .398, arm + .03 * i, .861 - .022 * Math.sin(tilt), .006, .012, .003, tilt);
      }
    }
  }
  function catchDisc(paint: number, x: number, r: number, depth: number) {
    decks.add(paint, new CylinderGeometry(r, r, depth, decks.near ? 16 : 8)
      .rotateZ(Math.PI / 2).translate(...at(x, 0, .698)));
  }
  catchDisc(silver, -.002, .075, .047);
  if (decks.near) {
    // Fifth strap runs down from the rotary catch into the split seat pan.
    plate(webbing, .009, 0, .611, .017, .065, .125, -.24);
    plate(steel, .003, 0, .628, .03, .082, .025, -.24);
    catchDisc(carbon, .025, .06, .017);
    catchDisc(red, .036, .044, .012);
    plate(red, .045, 0, .698, .022, .105, .026);
    catchDisc(silver, .054, .015, .012);
    for (const hand of sides) {
      for (let i = 0; i < 3; i++) plate(iron, .057, hand * (.026 + i * .009), .698, .004, .004, .02);
    }
  } else plate(red, .026, 0, .698, .02, .079, .046);
}
