import { CircleGeometry, CylinderGeometry, RingGeometry } from 'three';
import { Section, type Point, sides, carbon, iron, slate, steel, silver, rust, red, blue, teal, glass, ice, warm } from './kiteSection';
import type { Instrument } from './kiteScreens';

// The screen and the desktop pitch in opposite directions. Keep glass, hard
// keys and lettering on the same plane, with positive relief towards the user.
function fascia(bank: Section, x: number, y: number, z: number, pitch: number, yaw = 0) {
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  const turn = Math.sin(yaw), along = Math.cos(yaw);
  function at(u: number, h: number, relief: number): Point {
    const front = sin * h + cos * relief;
    return [x + along * u + turn * front, y + turn * u - along * front, z + cos * h - sin * relief];
  }
  function pad(paint: number, u: number, h: number, relief: number, w: number, height: number, depth: number) {
    bank.panel(paint, (a, b, c) => at(u + w * (a - .5), h + height * (c - .5), relief + depth * (.5 - b)));
  }
  return { at, pad, pitch };
}

// The engineering tablet pivots off the outside of the +Y armrest. The
// first pin seats in the metal rail below the chair's three thumb switches.
function engineeringTablet(decks: Section, z: number) {
  const yaw = -1.12;
  const tablet = fascia(decks, 2.59, 1.66, z + 1.035, -.38, yaw);
  const pin: Point = [2.49, 1.64, z + .787];
  const elbow: Point = [2.618, 1.653, z + .875];
  decks.drum(steel, ...pin, .025, .055, true);
  decks.drum(iron, pin[0], 1.667, pin[2], .014, .009, true);
  decks.beam(silver, pin, elbow, .021);
  decks.drum(iron, ...elbow, .022, .037, true);
  decks.drum(silver, elbow[0], 1.673, elbow[2], .011, .007, true);
  decks.beam(silver, elbow, tablet.at(0, 0, -.043), .02);
  tablet.pad(slate, 0, 0, -.038, .071, .068, .039);
  tablet.pad(steel, 0, 0, -.018, .248, .164, .014);
  tablet.pad(carbon, 0, 0, -.007, .24, .156, .016);
  decks.display('helm', ...tablet.at(0, 0, .003), .221, .138, yaw, tablet.pitch);
}

function workstation(bank: Section, x: number, z: number, main: Instrument, aux: Instrument, label: string) {
  const screen = fascia(bank, x, 3.35, z + 1.53, .33);
  screen.pad(iron, 0, 0, -.06, 1.32, .819, .103);
  screen.pad(carbon, 0, 0, -.014, 1.285, .789, .028);
  screen.pad(glass, 0, 0, 0, 1.17, .733, .006);
  // Recessed work light and red equipment fascia below the visor.
  bank.box(rust, x, 3.172, z + 2.01, 1.76, .205, .123);
  bank.box(ice, x, 3.082, z + 2.134, 1.68, .158, .088);

  const desk = fascia(bank, x, 3.181, z + .961, -1.09);
  desk.pad(iron, 0, 0, -.078, 1.68, .555, .145);
  desk.pad(carbon, 0, 0, -.005, 1.61, .505, .027);
  bank.soft(carbon, x, 2.949, z + .82, 1.69, .138, .105, .026);
  if (!bank.near) {
    // At hull scale the atlas is absent. Preserve the spectrum, six mounts,
    // orbit and confinement ring as broad strokes on the glass.
    screen.pad(blue, 0, .286, .009, 1.105, .063, .011);
    if (main === 'comms') {
      for (const [i, h] of [.11, .24, .46, .19, .32, .14].entries()) {
        screen.pad(i === 2 ? warm : i === 4 ? ice : teal, (i - 2.5) * .168, -.25 + h / 2, .01, .119, h, .013);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const h = .137 - i * .18;
        screen.pad(i ? teal : warm, .33, h, .01, .31 + .061 * i, .067, .013);
        if (main === 'defence') {
          for (const s of sides) screen.pad(ice, -.205 + s * .142, h, .01, .081, .081, .014);
        }
      }
      if (main !== 'defence') {
        bank.add(main === 'nav' ? teal : ice, new RingGeometry(.177, .211, 16)
          .rotateX(Math.PI / 2 + screen.pitch).translate(...screen.at(-.21, -.042, .012)));
        bank.add(main === 'nav' ? red : warm, new CircleGeometry(.093, 12)
          .rotateX(Math.PI / 2 + screen.pitch).translate(...screen.at(-.21, -.042, .012)));
      }
    }
    desk.pad(blue, -.239, 0, .023, .623, .354, .031);
    desk.pad(teal, -.239, .066, .041, .518, .065, .012);
    desk.pad(slate, .392, 0, .021, .433, .298, .033);
    return;
  }

  bank.display(main, ...screen.at(0, 0, .005), 1.152, .72, 0, screen.pitch);
  bank.label(label, x, 3.066, z + 2.01, label.length * .038, .066);
  bank.box(carbon, x, 3.086, z + 2.078, 1.751, .224, .025);
  for (const side of sides) {
    screen.pad(slate, side * .613, 0, .003, .034, .692, .017);
    for (const edge of sides) {
      screen.pad(steel, side * .614, edge * .339, .009, .044, .054, .02);
    }
    screen.pad(side < 0 ? ice : red, side * .469, -.379, .004, .092, .011, .013);
    // Recessed drive bay under the work surface.
    bank.box(iron, x + side * .371, 3.381, z + .395, .716, .125, .548);
    bank.box(carbon, x + side * .371, 3.309, z + .317, .584, .029, .26);
    for (let i = 0; i < 4; i++) {
      bank.box(slate, x + side * .371, 3.292, z + .225 + i * .06, .533, .022, .029);
    }
    bank.box(steel, x + side * .371, 3.307, z + .554, .189, .041, .032);
  }

  // Flush lower display, key matrix and a guarded master switch.
  desk.pad(slate, -.19, .003, .016, .602, .407, .023);
  desk.pad(glass, -.19, .003, .026, .558, .353, .012);
  bank.display(aux, ...desk.at(-.19, .003, .034), .536, .335, 0, desk.pitch);
  desk.pad(iron, .332, 0, .018, .386, .391, .026);
  for (let i = 0; i < 4; i++) {
    for (let j = -1; j <= 1; j++) {
      const u = .201 + i * .087, h = j * .111;
      desk.pad(i === 0 ? steel : carbon, u, h, .041, .073, .091, .031);
      desk.pad(j === 1 && i === 2 ? ice : slate, u, h + .018, .058, .044, .012, .006);
    }
  }
  desk.pad(red, .646, -.096, .039, .096, .127, .071);
  for (const side of sides) desk.pad(steel, .646 + side * .066, -.096, .051, .017, .161, .093);
  for (const u of [-.642, .646]) {
    bank.add(slate, new CylinderGeometry(.063, .063, .039, 16)
      .rotateX(desk.pitch).translate(...desk.at(u, .105, .027)));
    bank.add(iron, new CylinderGeometry(.052, .045, .052, 12)
      .rotateX(desk.pitch).translate(...desk.at(u, .105, .066)));
    desk.pad(silver, u, .126, .093, .009, .043, .006);
  }
  for (let i = 0; i < 3; i++) desk.pad(i === 2 ? warm : teal, -.642, -.06 - i * .055, .016, .127, .027, .017);
}

export function bridgeBanks(decks: Section, z: number) {
  // Work along the operator's right (+X) and away from the aisle (+Y).
  // Rotate complete stations, including all stencils, onto the two side walls.
  for (const side of sides) {
    const bank = new Section(false, decks.near);
    bank.box(carbon, 0, 3.558, z + .55, 4.23, .324, 1.1);
    bank.panel(carbon, (u, v, t) =>
      [4.23 * (u - .5), v ? 3.72 : 3.607 - .392 * t, z + 1.089 + t * 1.106]);
    bank.box(iron, 0, 3.34, z + 2.205, 4.246, .76, .07);

    // Folded webs run from the kick plate through the desk to the light box.
    // A narrow ventilation duct separates the inner pair.
    const corners = [[3.183, 0], [2.967, .78], [3.294, 1.092], [2.928, 1.866], [2.928, 2.238]];
    for (const x of [-2.08, -.213, .213, 2.08]) {
      for (let i = 1; i < corners.length; i++) {
        bank.panel(slate, (u, v, t) => {
          const [y, h] = corners[i - 1 + t];
          return [x + .16 * (u - .5), v ? 3.717 : y, z + h];
        });
        if (decks.near) {
          bank.panel(iron, (u, v, t) => {
            const [y, h] = corners[i - 1 + t];
            return [x + .13 * (u - .5), y - .023 + v * .026, z + h];
          });
        }
      }
    }
    if (decks.near) {
      bank.box(iron, 0, 3.337, z + 1.458, .275, .334, 1.421);
      bank.box(carbon, 0, 3.152, z + 1.693, .241, .065, .807);
      for (let i = 0; i < 11; i++) bank.box(slate, 0, 3.111, z + 1.35 + i * .069, .206, .031, .026);
    }
    if (side < 0) {
      workstation(bank, -1.18, z, 'comms', 'defence', 'COMMUNICATIONS');
      workstation(bank, 1.18, z, 'nav', 'helm', 'NAVIGATION');
    } else {
      workstation(bank, -1.18, z, 'reactor', 'life', 'ENGINEERING');
      workstation(bank, 1.18, z, 'defence', 'nav', 'FIRE CONTROL');
    }
    decks.insert(bank, -side * Math.PI / 2);
  }
  if (decks.near) engineeringTablet(decks, z);
}
