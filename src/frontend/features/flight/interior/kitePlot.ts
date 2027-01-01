import { BoxGeometry, CylinderGeometry, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { type Section, sides, inlays, carbon, iron, slate, steel, silver, glass, teal, ice, warm } from './kiteSection';
import { bridgeRole } from './kiteSeats';

export function bridgePlot(decks: Section, z: number) {
  const y = 2.25;

  // A single pedestal leaves knee space on both sides of the chart.
  decks.soft(iron, 0, y, z+.021, .494, .408, .042, .015);
  decks.soft(carbon, 0, y, z+.069, .354, .308, .063, .014);
  decks.soft(iron, 0, y, z+.483, .31, .268, .786, .019);
  decks.panel(carbon, (u, v, t) => [(u-.5)*(.324+.197*t), y+(v-.5)*(.282+.115*t), z+.848+.08*t]);
  decks.soft(iron, 0, y, z+.928, 1.208, .524, .046, .019);
  if (decks.near) {
    for (const side of sides) {
      // Recessed side cover with a vent at its foot.
      decks.box(carbon, side*.155, y, z+.46, .007, .194, .64);
      decks.box(slate, side*.159, y, z+.515, .005, .18, .509);
      for (let i=0; i<5; i++) decks.box(iron, side*.16, y, z+.156+i*.021, .009, .148, .011);
      for (const end of sides) {
        decks.add(steel, new CylinderGeometry(.016, .016, .011, 6)
          .rotateX(Math.PI/2).translate(side*.204, y+end*.157, z+.047));
        decks.box(slate, side*.122, y+end*.134, z+.475, .013, .006, .749);
      }
    }
  }

  // Keep the broad corner radius through all three thin layers of the rim.
  function rim(paint: number, inset: number, bottom: number, top: number) {
    const w = 1.46 - 2*inset, d = .74 - 2*inset, h = top - bottom, center = z + (top+bottom)/2;
    if (!decks.near) return decks.box(paint, 0, y, center, w, d, h);
    const layer = new RoundedBoxGeometry(w, d, .21, 2, .076-inset);
    layer.setIndex(Array.from({ length: layer.attributes.position.count }, (_, i) => i));
    decks.add(paint, layer.scale(1, 1, h/.21).translate(0, y, center));
  }
  rim(silver, .003, .942, .963);
  rim(carbon, .012, .958, 1.008);
  rim(iron, 0, .986, 1.055);
  decks.box(glass, 0, y, z+1.055, 1.09, .571, .008);

  // The chart reads from the end of the aisle, looking back towards the ladder.
  if (decks.near) {
    decks.display('nav', 0, y, z+1.062, .864, .54, Math.PI, -Math.PI/2);
    for (const side of sides) {
      // Suspended handrails stay within the rim. The two grips leave
      // the centre free for the tactical legend and a power indicator.
      const rail = y + side * .345;
      decks.add(steel, new CylinderGeometry(.015, .015, 1.08, 10)
        .rotateZ(Math.PI/2).translate(0, rail, z+.842));
      for (const hand of sides) {
        decks.beam(steel, [hand*.538, rail, z+.842], [hand*.538, y+side*.276, z+.947], .032);
        decks.add(carbon, new CylinderGeometry(.021, .021, .29, 10)
          .rotateZ(Math.PI/2).translate(hand*.308, rail, z+.842));
        for (const end of sides) {
          decks.add(silver, new CylinderGeometry(.022, .022, .012, 10)
            .rotateZ(Math.PI/2).translate(hand*.308 + end*.145, rail, z+.842));
        }
      }
      decks.box(ice, 0, y+side*.356, z+.976, .167, .009, .007);
      // A captive glass lip and low rubber palm rests keep the full chart
      // visible from either side, including the two columns of station keys.
      decks.box(slate, 0, y+side*.287, z+1.058, 1.104, .008, .009);
      decks.box(slate, side*.548, y, z+1.058, .008, .567, .009);
      for (const hand of sides) {
        decks.soft(carbon, hand*.308, y+side*.321, z+1.055, .412, .044, .018, .009);
      }
      const edge = side*.487;
      for (const row of sides) {
        const role = bridgeRole(side, row), at = y + row*.136;
        decks.box(carbon, edge, at, z+1.06, .095, .26, .005);
        decks.box(slate, edge, at-.078, z+1.065, .082, .091, .009);
        decks.box(role.light, edge, at-.112, z+1.07, .059, .007, .003);
        decks.label(role.name, edge, at-.073, z+1.071, role.name.length*.014, .024, Math.PI, -Math.PI/2);
        // Graduations flank a segmented meter on each channel.
        const strips = Array.from({ length: 12 }, (_, i) => [edge, at-.017+i*.012, .04, .007]);
        const count = 7 + 2*row + side;
        inlays(decks, teal, strips.slice(0, count), 'xy', z+1.064);
        inlays(decks, iron, strips.slice(count), 'xy', z+1.064);
        inlays(decks, steel, strips.map(([, p], i) => [edge+side*.033, p, i%3 ? .006 : .014, .003]), 'xy', z+1.064);
      }
      decks.label('TACTICAL', 0, y+side*.32, z+1.057, .17, .033, side > 0 ? Math.PI : 0, -Math.PI/2);
    }
    // Gloved controls along the short edge opposite the handset.
    decks.soft(carbon, .63, y, z+1.055, .093, .341, .018, .008);
    for (let i=0; i<4; i++) {
      const at = y-.119+i*.055;
      decks.box(slate, .63, at, z+1.067, .059, .04, .011);
      decks.box(i === 1 ? ice : steel, .63, at, z+1.073, .029, .005, .002);
    }
    // Knurled encoder with a fixed index on the plate and a rotating witness line.
    decks.drum(steel, .63, y+.114, z+1.072, .03, .023);
    for (let i=0; i<16; i++) {
      const a = i * Math.PI / 8;
      decks.add(iron, new BoxGeometry(.004, .006, .017).translate(0, .029, 0)
        .rotateZ(a).translate(.63, y+.114, z+1.075));
    }
    decks.box(teal, .63, y+.154, z+1.065, .005, .011, .003);
    decks.drum(carbon, .63, y+.114, z+1.085, .026, .006);
    decks.box(silver, .63, y+.132, z+1.089, .004, .014, .003);
  } else {
    decks.add(ice, new TorusGeometry(.187, .008, 3, 22).translate(.143, y, z+1.064));
    for (let i=0; i<5; i++) decks.box(i === 2 ? warm : teal, -.296, y-.172+i*.086, z+1.063, .251, .025, .008);
  }

  // A removable handset stands in a dock, turned towards the operator.
  decks.soft(slate, -.626, y, z+1.065, .15, .219, .041, .014);
  function handset(paint: number, height: number, face: number, w: number, d: number, h: number, u = 0) {
    decks.add(paint, new BoxGeometry(w, d, h).translate(u, -face, height)
      .rotateX(-.15).rotateZ(2.21).translate(-.617, y, z+1.079));
  }
  handset(carbon, .098, 0, .1, .034, .204);
  handset(warm, .122, .018, .086, .004, .125);
  if (decks.near) {
    handset(iron, .01, 0, .122, .072, .036);
    for (const side of sides) {
      handset(steel, .033, 0, .012, .051, .037, side*.054);
      handset(carbon, .036, .024, .014, .009, .022, side*.054);
    }
    handset(silver, .19, .017, .046, .004, .005);
    handset(glass, .122, .02, .082, .003, .105);
    const signal = [9, 22, 14, 29, 42, 24, 17, 32, 26, 10, 7];
    signal.forEach((mm, i) => handset(warm, .131, .022, .004, .002, mm/1000, (i-5)*.006));
    handset(teal, .099, .022, .067, .002, .005);
    handset(silver, .087, .022, .041, .002, .005);
    for (let i=0; i<3; i++) handset(steel, .035+i*.008, .017, .065, .004, .003);
  }
}
