import { CylinderGeometry } from 'three';
import { Section, AIRLOCK, sides, inlays, carbon, iron, slate, steel, silver, red, ochre, blue, teal, glass, ice } from './kiteSection';
import { innerLeaf, outerLeaf, wash, jetRows, jetHeights } from './kiteHatches';
import { boardingGear } from './kiteBoardingGear';
export { createAirlockRig } from './kiteHatches';
export { engineRoom } from './kiteEngineRoom';
export { magazine } from './kiteMagazine';
export { cargo } from './kiteCargo';

export function airlock(decks: Section, z: number, covered = true, animated = false) {
  const { innerY: inner, outerY: door, halfWidth, taperY, terminalHalfWidth } = AIRLOCK;
  const liner = 1.56, jamb = 1.88;
  // The outer skin and roof narrow to the pressure casting. The flat liner
  // between the jambs keeps the same clear span beside the spray bars.
  function chamber(from: number, to: number, halfSpan: number, endHalfSpan = halfSpan) {
    if (covered) decks.panel(iron, (u, v, t) => [
      (2 * u - 1) * (v ? endHalfSpan : halfSpan), v ? to : from, z + 2.91 + .12 * t,
    ]);
    for (const side of sides) {
      decks.panel(iron, (u, v, t) => {
        const outer = v ? endHalfSpan : halfSpan;
        return [side * (outer + liner) / 2 + (u - .5) * (outer - liner), v ? to : from, z + t * 2.91];
      });
    }
  }
  chamber(inner + .09, taperY, halfWidth);
  chamber(taperY, door, halfWidth, terminalHalfWidth);
  chamber(door, door + .07, terminalHalfWidth);

  decks.box(iron, 0, inner + .045, z + 2.95, 2 * halfWidth, .09, .16);
  decks.box(iron, 0, inner, z + 2.665, 2 * halfWidth, .18, .41);
  decks.box(carbon, 0, inner - .17, z + 2.653, 2 * halfWidth, .16, .386);
  // Flank the foreground deck number and stay below the overhead trim
  // when the room camera pulls back to fit a portrait view.
  const legend = z + 2.55;
  decks.box(blue, 0, inner - .28, legend, 2.77, .06, .18);
  decks.label('DECON', -.897, inner - .313, legend, .714, .15);
  decks.label('AIRLOCK', .897, inner - .313, legend, .856, .15);
  decks.box(iron, 0, door - .07, z + 2.695, 2 * liner, .28, .43);
  decks.box(carbon, 0, door - .272, z + 2.651, 1.94, .124, .277);
  decks.label('OUTER HATCH', 0, door - .338, z + 2.651, 1.275, .142);

  if (!animated) decks.box(carbon, 0, door - .0775, z + 1.24, .044, .035, 2.48);

  // Recessed door tracks in the sill and slotted drains below the spray bars.
  inlays(decks, carbon, [[0, inner, 2.52, .209]], 'xy', z + .002);
  inlays(decks, steel, sides.map(s => [0, inner + s * .065, 2.49, .049]), 'xy', z + .003);
  inlays(decks, silver, sides.map(s => [s * 1.041, wash, .332, 2.07]), 'xy', z + .002);
  const drains: number[][] = [];
  for (const side of sides) {
    for (let i = -12; i <= 12; i++) drains.push([side * 1.041, wash + i * .08, .266, .048]);
  }
  inlays(decks, carbon, drains, 'xy', z + .003);
  if (decks.near) {
    // Flush nonslip surface between the drains. The four corner marks
    // centre a suited crew member between the two pairs of spray bars.
    inlays(decks, iron, [[0, wash, 1.642, 2.07]], 'xy', z + .002);
    const tread: number[][] = [], marks: number[][] = [];
    for (const s of sides) {
      for (let i = -10; i <= 10; i++) tread.push([s * .358, wash + i * .091, .628, .032]);
      for (const end of sides) {
        marks.push([s * .594, wash + end * .616, .348, .041],
          [s * .747, wash + end * .477, .042, .237]);
      }
    }
    inlays(decks, slate, tread, 'xy', z + .003);
    inlays(decks, ochre, marks, 'xy', z + .004);
  }

  for (const side of sides) {
    // Each leaf telescopes into its own jamb. Its rubber leading edge and
    // pull remain exposed, with the second panel stacked directly behind it.
    decks.box(iron, side * (halfWidth + jamb) / 2, inner, z + 1.23, halfWidth - jamb, .18, 2.46);
    if (!animated) {
      innerLeaf(decks, z, side);
      decks.box(slate, side * 1.57, inner + .045, z + 1.23, .62, .09, 2.46);
    } else {
      // Back of the cassette. The two moving panels nest in front of it.
      decks.box(iron, side * 1.56, inner + .103, z + 1.23, .64, .026, 2.46);
    }
    decks.box(iron, side * 1.772, inner - (animated ? .19 : .18), z + 1.23, .216, animated ? .124 : .144, 2.46);
    decks.box(ice, side * 1.772, inner - .265, z + 1.387, .047, .026, 1.392);
    decks.box(ice, side * 1.619, inner - .267, legend, .328, .034, .059);
    if (decks.near) {
      decks.box(carbon, side * 1.362, inner + .105, z + 1.241, .134, .03, .824);
      for (const h of [.94, 1.54]) decks.box(iron, side * 1.362, inner + .166, z + h, .096, .092, .072);
      decks.box(ochre, side * 1.362, inner + .208, z + 1.241, .048, .052, .677);
    }

    decks.box(slate, side * 1.527, wash, z + 1.38, .066, 2.272, 2.42);
    if (covered) {
      decks.box(steel, side * .893, wash, z + 2.845, .236, 2.272, .13);
      decks.box(ice, side * .893, wash, z + 2.768, .12, 2.112, .024);
    }
    // Two vertical manifolds direct jets across the chamber at boot,
    // torso and helmet height. Their nozzles sit behind the door clearance.
    for (const y of jetRows) {
      decks.box(carbon, side * 1.459, y, z + 1.294, .07, .298, 2.067);
      decks.box(teal, side * 1.397, y, z + 1.294, .054, .119, 1.978);
      for (const h of jetHeights) {
        if (decks.near) {
          decks.add(silver, new CylinderGeometry(.063, .102, .104, 10)
            .rotateZ(side * Math.PI / 2).translate(side * 1.332, y, z + h));
          decks.add(glass, new CylinderGeometry(.046, .046, .012, 10)
            .rotateZ(side * Math.PI / 2).translate(side * 1.274, y, z + h));
          decks.add(steel, new CylinderGeometry(.016, .029, .016, 8, 1, true)
            .rotateZ(side * Math.PI / 2).translate(side * 1.26, y, z + h));
        } else decks.box(silver, side * 1.331, y, z + h, .104, .151, .151);
      }
    }
    if (decks.near) {
      decks.box(steel, side * 1.446, wash, z + .165, .096, 2.272, .109);
      decks.box(iron, side * 1.454, wash, z + 2.64, .212, 2.28, .54);
      decks.box(carbon, side * 1.32, wash, z + 2.57, .056, 2.146, .198);
      decks.box(ice, side * 1.289, wash, z + 2.57, .008, 2.042, .056);
    }

    // The hatch's back face meets the exterior pressure casting at the sill.
    decks.box(steel, side * 1.49, door - .07, z + 1.24, .14, .28, 2.48);
    if (!animated) outerLeaf(decks, z, side);
    else decks.box(carbon, side * 1.385, door - .11, z + 1.24, .07, .08, 2.48);
    if (decks.near) {
      const latch = animated ? 1.46 : 1.386;
      for (const h of [.72, 1.24, 1.986]) {
        decks.box(slate, side * latch, door - .125, z + h, .152, .14, .273);
        decks.box(silver, side * (latch - .012), door - .205, z + h, .064, .046, .172);
      }
    }
  }
  if (decks.near) {
    decks.box(carbon, 0, inner + .12, z + 2.651, 1.942, .06, .277);
    decks.label('INNER HATCH', 0, inner + .154, z + 2.651, 1.275, .142, Math.PI);
    if (covered) {
      // A single return grille over the centre of the wash area.
      decks.box(steel, 0, wash, z + 2.857, 1.128, 1.764, .106);
      decks.box(carbon, 0, wash, z + 2.783, 1.016, 1.62, .042);
      for (let i = -8; i <= 8; i++) {
        decks.box(slate, 0, wash + .092 * i, z + 2.755, .981, .036, .037);
      }
    }
    // Pressure readout and gloved controls opposite the grab rail.
    decks.soft(slate, 1.435, wash, z + 1.47, .134, .627, .728, .033);
    decks.display('life', 1.365, wash, z + 1.546, .57, .422, -Math.PI / 2);
    for (const [dy, paint] of [[-.177, red], [0, steel], [.177, ochre]]) {
      decks.box(paint, 1.339, wash + dy, z + 1.227, .06, .109, .086);
    }
    for (const y of [wash - .322, wash + .322]) decks.box(iron, -1.414, y, z + 1.22, .16, .068, .1);
    decks.drum(ochre, -1.333, wash, z + 1.22, .032, .741, true);
  }

  boardingGear(decks, z);
}
