import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import {
  type Section, type Point, sides,
  carbon, iron, slate, steel, silver, ivory, rust, red, ochre, blue, teal, ice, warm,
} from './kiteSection';

// An open brow bridges two fixed crash rails. The inner carriage and control
// arms can travel together without loading the overhead or the ladder rails.
function canopy(decks: Section, z: number) {
  const front = 2.57, rear = 3.27;
  const box = (color: number, x: number, y: number, h: number, w: number, d: number, t: number) =>
    decks.box(color, x, y, z + h, w, d, t);
  box(iron, 0, front, 1.825, .79, .128, .082);
  box(slate, 0, rear, 1.808, .836, .108, .107);
  for (const side of sides) {
    const outer = side * .466, inner = side * .392;
    // Wrap the back corners of the chair, leaving its top open in plan.
    box(iron, side * .422, rear, .039, .226, .239, .078);
    box(iron, outer, rear, .746, .094, .15, 1.457);
    decks.beam(slate, [outer, rear, z + 1.459], [inner, rear, z + 1.813], .095, .149);
    box(slate, inner, 2.92, 1.819, .112, .786, .098);
    decks.beam(iron, [outer, rear, z + 1.447], [inner, front, z + 1.812], .064);
    if (!decks.near) continue;

    // Tapered feet, recessed channels and handles for getting into the seat.
    decks.panel(slate, (u, v, t) => [
      outer + (u - .5) * (.153 - t * .05), rear + (v - .5) * (.209 - t * .056), z + .072 + t * .111,
    ]);
    box(carbon, outer, 3.191, .818, .059, .017, 1.251);
    box(steel, outer, 3.178, .825, .019, .014, 1.205);
    for (const h of [.663, 1.255]) {
      box(steel, outer, 3.148, h, .08, .105, .072);
      box(slate, outer, 3.059, h, .052, .109, .042);
    }
    decks.drum(silver, outer, 3.022, z + .959, .018, .621);
    decks.drum(carbon, outer, 3.022, z + .959, .023, .421);
    for (const edge of sides) decks.drum(ochre, outer, 3.022, z + .959 + edge * .218, .024, .021);

    // Shielded downward lamps, cooling slots and a rotating brow hinge.
    box(iron, inner, 2.902, 1.87, .085, .56, .016);
    box(carbon, inner, 2.912, 1.767, .09, .493, .028);
    box(warm, inner, 2.912, 1.749, .042, .418, .013);
    box(steel, inner, front, 1.823, .121, .157, .097);
    decks.drum(iron, inner, 2.487, z + 1.823, .036, .02, true);
    decks.drum(silver, inner, 2.474, z + 1.823, .015, .011, true);
    box(carbon, side * .223, 2.503, 1.826, .185, .016, .064);
    box(ice, side * .223, 2.492, 1.836, .152, .009, .011);
    for (let j = 0; j < 6; j++) {
      box(slate, side * (.16 + j * .025), 2.491, 1.811, .016, .012, .012);
    }
  }
  if (decks.near) {
    box(slate, 0, 2.49, 1.822, .213, .045, .095);
    box(carbon, 0, 2.46, 1.822, .178, .021, .076);
    box(ochre, 0, 2.439, 1.822, .142, .028, .035);
    box(carbon, 0, 2.423, 1.822, .107, .007, .034);
    decks.label('PULL', 0, 2.418, z + 1.822, .083, .026);
  }
}

// The pilot faces down the inclined ladder. The compact cradle uses the
// original couch proportions, with the stirrups drawn in under the knees.
export function cockpit(decks: Section, z: number) {
  canopy(decks, z);
  const scale = .8;
  const shell = 0x151c23, hide = 0x273039, webbing = 0x75412e;
  function at(u: number, v: number, h: number): Point {
    return [scale * u, 2.9 + scale * v, z + scale * h];
  }
  function pad(paint: number, u: number, v: number, h: number, width: number, depth: number, height: number, tilt = 0) {
    decks.add(paint, new BoxGeometry(scale * width, scale * depth, scale * height)
      .rotateX(-tilt).translate(...at(u, v, h)));
  }

  function cushion(paint: number, u: number, v: number, h: number, w: number, d: number, height: number, tilt: number) {
    const form = new SphereGeometry(1, decks.near ? 16 : 10, decks.near ? 10 : 6);
    if (decks.near) {
      // A rounded superellipsoid gives the upholstery broad bearing surfaces
      // without hard corners. Transform the normals by the inverse derivative.
      const { position, normal } = form.attributes;
      // Preserve the sphere's shared meridian through the fractional power.
      const power = (n: number, e: number) => Math.abs(n) < 1e-7 ? 0 : Math.sign(n) * Math.abs(n) ** e;
      for (let i = 0; i < position.count; i++) {
        const a = position.getX(i), b = position.getY(i), c = position.getZ(i);
        position.setXYZ(i, power(a, .52), power(b, .52), power(c, .52));
        normal.setXYZ(i, power(a, 1.48), power(b, 1.48), power(c, 1.48));
      }
    }
    decks.add(paint, form.scale(scale * w / 2, scale * d / 2, scale * height / 2)
      .rotateX(-tilt).translate(...at(u, v, h)));
  }

  function hub(paint: number, u: number, v: number, h: number, radius: number, width: number) {
    decks.add(paint, new CylinderGeometry(scale * radius, scale * radius, scale * width, 12)
      .rotateZ(Math.PI / 2).translate(...at(u, v, h)));
  }

  function strut(paint: number, u: number, v: number, h: number, endV: number, endH: number, radius: number) {
    const dy = endV - v, dz = endH - h;
    decks.add(paint, new CylinderGeometry(scale * radius, scale * radius, scale * Math.hypot(dy, dz), 10)
      .rotateX(Math.atan2(dz, dy)).translate(...at(u, v + dy / 2, h + dz / 2)));
  }

  function cable(points: Point[]) {
    const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
    decks.add(carbon, new TubeGeometry(curve, 12, .008, 6));
  }

  // Suspended cradle, split seat pan and raised thigh support.
  pad(iron, 0, .05, .05, .92, .93, .1);
  for (const hand of sides) {
    pad(silver, hand * .384, .05, .048, .049, .999, .056);
    pad(ochre, hand * .384, -.457, .048, .047, .019, .051);
  }
  pad(steel, 0, .05, .116, .85, .86, .042);
  decks.drum(carbon, ...at(0, .07, .18), .285, .074);
  decks.drum(slate, ...at(0, .07, .25), .212, .091);
  pad(iron, 0, .06, .42, .39, .27, .32, .26);
  if (decks.near) {
    cushion(iron, 0, -.18, .58, .746, .746, .153, .14);
    pad(shell, 0, -.543, .645, .412, .031, .062, .14);
    decks.label('D01  /  PILOT', ...at(0, -.563, .645), .226, .032, 0, -.14);
  } else pad(iron, 0, -.18, .58, .73, .73, .124, .14);
  pad(carbon, 0, -.184, .665, .61, .63, .092, .14);
  for (const hand of sides) cushion(decks.near ? hide : slate, hand * .144, -.232, .729, .31, .607, .108, .14);

  // A flared shell cradles the shoulders, then narrows at the headrest.
  const frame = decks.near ? slate : steel;
  decks.panel(frame, (u, v, t) => at((u - .5) * (.66 + t * .16), .11 + .15 * v + .275 * t, .61 + .874 * t));
  decks.panel(frame, (u, v, t) => at((u - .5) * (.82 - t * .38), .385 + .15 * v + .06 * t, 1.484 + .38 * t));
  pad(carbon, 0, .14, 1.117, .598, .194, .83, .305);
  for (let i = 0; i < 4; i++) {
    const v = -.033 + i * .054, h = .854 + i * .171;
    if (decks.near) cushion(hide, 0, v, h, .53, i === 1 ? .149 : .12, .17, .305);
    else pad(iron, 0, v, h, .498, .086, .149, .305);
  }
  pad(carbon, 0, .326, 1.66, .416, .205, .359, .15);
  cushion(decks.near ? iron : slate, 0, .222, 1.661, .383, .151, .261, .15);
  pad(ochre, 0, .212, 1.795, .204, .046, .03, .15);
  pad(rust, 0, .49, 1.18, .55, .177, .511, .305);

  for (const hand of sides) {
    const arm = hand * .4, leg = hand * .182;
    // Compression struts, separate stirrups and rubber pedal treads.
    if (decks.near) {
      strut(silver, hand * .31, .372, .13, .033, .61, .03);
      strut(iron, hand * .31, .372, .13, .213, .35, .054);
      strut(steel, hand * .31, .214, .35, .2, .374, .059);
      strut(silver, leg, -.31, .135, -.466, .58, .024);
      strut(slate, leg, -.31, .135, -.379, .333, .05);
      strut(steel, leg, -.471, .56, -.659, .184, .029);
      hub(slate, leg, -.31, .146, .055, .119);
      pad(steel, leg, -.669, .264, .202, .07, .295, .47);
      // Slotted pedal faces hinge above the heel cups. The damper shaft
      // retracts into a boot below the knee as the cradle swings back.
      for (let i = -3; i <= 3; i++) {
        const offset = i * .034;
        for (const side of sides) pad(shell, leg + side * .062,
          -.703 + Math.sin(.47) * offset, .281 + Math.cos(.47) * offset, .055, .011, .016, .47);
      }
      pad(carbon, leg, -.793, .165, .185, .129, .024, .47);
      hub(steel, leg, -.494, .55, .062, .139);
      hub(shell, leg, -.494, .55, .034, .15);
      strut(iron, leg, -.49, .538, -.600, .328, .054);
      strut(silver, leg, -.601, .329, -.608, .314, .061);
      pad(shell, hand * .385, .036, .104, .033, .849, .022);
      for (let i = 0; i < 10; i++) pad(steel, hand * .385, -.342 + i * .084, .117, .057, .013, .007);
    } else {
      decks.beam(steel, at(hand * .31, .372, .13), at(hand * .31, .033, .61), .059);
      decks.beam(iron, at(hand * .31, .372, .13), at(hand * .31, .213, .35), .096);
      decks.beam(silver, at(leg, -.31, .135), at(leg, -.466, .58), .05);
      decks.beam(iron, at(leg, -.471, .56), at(leg, -.659, .184), .061);
      pad(steel, leg, -.669, .264, .202, .07, .295, .47);
      for (let i = 0; i < 3; i++) pad(carbon, leg, -.741 + .033 * i, .218 + .065 * i, .151, .032, .035, .47);
    }
    pad(iron, leg, -.774, .136, .204, .169, .054, .47);
    // Hip and shoulder bolsters with a cutaway for the upper belt.
    if (decks.near) {
      // Overlapping hip, rib and shoulder pads follow the changing recline;
      // the chevron of the outer shell remains visible beyond the piping.
      cushion(shell, hand * .318, -.192, .721, .117, .715, .234, .14);
      cushion(iron, hand * .288, -.265, .8, .105, .542, .142, .16);
      cushion(shell, hand * .301, .082, 1.123, .141, .259, .763, .305);
      cushion(hide, hand * .269, -.081, 1.016, .112, .185, .393, .33);
      cushion(hide, hand * .279, .033, 1.332, .154, .218, .319, .259);
      cushion(shell, hand * .202, .175, 1.657, .092, .205, .261, .167);
      pad(slate, hand * .361, .084, 1.209, .034, .103, .504, .305);
      for (const h of [1.023, 1.392]) hub(steel, hand * .374, .076 + (h - 1.2) * .32, h, .028, .023);
      // Seat-back inertia reels feed the shoulder guides through the shell.
      const reel = hand * .181;
      hub(iron, reel, .557, 1.338, .102, .132);
      for (const side of sides) hub(steel, reel + side * .069, .557, 1.338, .108, .012);
      pad(webbing, reel, .47, 1.44, .076, .192, .016, .07);
      pad(slate, reel, .608, 1.122, .158, .077, .213, .305);
    } else {
      pad(iron, hand * .324, -.184, .72, .087, .7, .226, .14);
      pad(carbon, hand * .302, .089, 1.123, .123, .248, .76, .305);
      pad(ivory, hand * .358, .04, 1.208, .044, .13, .53, .305);
    }
    decks.beam(steel, at(hand * .266, .514, 1.348), at(arm, .514, 1.348), .067);
    decks.beam(blue, at(arm, .514, 1.348), at(arm, .256, .793), .043);
    decks.beam(blue, at(arm, .256, .793), at(arm, .089, .668), .043);
    pad(iron, hand * .216, .309, 1.608, .086, .295, .227, .15);
    pad(steel, hand * .227, .28, 1.638, .099, .273, .105, .15);
    pad(silver, hand * .176, .116, 1.449, .136, .159, .088, .305);
    if (decks.near) {
      // Two layers of tension webbing pass over the guide into the take-up
      // slot. Edge binding follows the belt through each change of angle.
      function belt(a: Point, b: Point) {
        function layer(paint: number, edge: number, width: number, depth: number, offset: number) {
          decks.panel(paint, (u, v, t) => at(
            hand * (a[0] + (b[0] - a[0]) * t) + edge + (u - .5) * width,
            a[1] + (b[1] - a[1]) * t + depth * v + offset, a[2] + (b[2] - a[2]) * t));
        }
        layer(webbing, 0, .076, .017, 0);
        for (const side of sides) layer(ochre, side * .031, .007, .004, -.003);
      }
      const tongue: Point = [.056, -.231, .873], guide: Point = [.154, -.058, 1.337], loop: Point = [.179, .039, 1.469];
      belt(tongue, guide);
      belt(guide, loop);
      pad(shell, hand * .179, .049, 1.456, .109, .049, .064, .305);
      hub(silver, hand * .179, .028, 1.476, .018, .107);
      for (const edge of sides) pad(steel, hand * .179 + edge * .054, .04, 1.465, .014, .081, .078, .305);

      // Mirror the panel winding at the opposite hip. The lap web wraps
      // over a pinned anchor and slides through a flat tongue at the catch.
      function lap(paint: number, offset: number, width: number, depth: number) {
        decks.panel(paint, (u, v, t) => {
          const span = hand > 0 ? u : 1 - u;
          return at(hand * (.052 + span * .2), -.24 - .065 * span + v * .016 - depth,
            .856 - .017 * span + (t - .5) * width + offset);
        });
      }
      lap(webbing, 0, .061, 0);
      for (const edge of sides) lap(ochre, edge * .026, .006, .003);
      pad(steel, hand * .254, -.297, .833, .04, .054, .094);
      strut(iron, hand * .254, -.32, .84, -.334, .84, .015);
      pad(steel, hand * .099, -.243, .852, .045, .032, .066);
      pad(silver, hand * .119, -.256, .852, .012, .027, .071);
      for (const edge of sides) pad(silver, hand * .154 + edge * .043, -.053, 1.332, .011, .029, .081, .367);
      for (const end of sides) pad(steel, hand * .154, -.064 + end * .012, 1.332 + end * .03, .09, .021, .014, .367);
      pad(silver, hand * .074, -.219, .955, .086, .029, .056, .36);
      pad(shell, hand * .074, -.23, .955, .059, .021, .018, .36);
    } else {
      decks.panel(ochre, (u, v, t) => at(hand * (.06 + .116 * t) + (u - .5) * .083,
        -.21 + .229 * t + .029 * v, .864 + .601 * t));
      decks.beam(ochre, at(hand * .295, -.14, .822), at(hand * .052, -.196, .851), .053, .047);
      pad(silver, hand * .15, -.027, 1.323, .117, .057, .079, .367);
      pad(iron, hand * .15, -.052, 1.323, .093, .037, .037, .367);
    }
    // Cantilevered control arms pivot at the hip.
    decks.beam(steel, at(arm, .078, .669), at(arm, -.088, .989), .075);
    hub(silver, arm, .078, .67, .108, .12);
    pad(iron, arm, -.298, .972, .168, .54, .091, .087);
    pad(decks.near ? shell : ivory, arm, -.571, .994, .142, .022, .049, .087);
    if (decks.near) {
      hub(shell, hand * .458, .078, .67, .078, .026);
      hub(steel, hand * .474, .078, .67, .042, .016);
      cushion(hide, arm, -.214, 1.035, .153, .322, .074, .087);
      for (let i = 0; i < 3; i++) pad(i === 1 ? warm : slate, arm + (i - 1) * .037, -.586, .993, .024, .012, .018);
    } else pad(slate, arm, -.214, 1.028, .158, .311, .042, .087);
    pad(decks.near ? slate : silver, arm, -.483, 1.056, .149, .168, .052, .087);
  }
  decks.add(silver, new CylinderGeometry(.082, .082, .061, decks.near ? 20 : 8)
    .translate(...at(0, -.223, .863)));

  if (decks.near) {
    // Recessed rotary catch. The release bar overlaps both lap-belt tabs.
    strut(shell, 0, -.244, .863, -.271, .863, .088);
    strut(rust, 0, -.268, .863, -.286, .863, .063);
    strut(silver, 0, -.281, .863, -.304, .863, .026);
    pad(red, 0, -.29, .863, .147, .018, .032);
    decks.label('RELEASE', ...at(0, -.294, .9), .076, .017);
    for (const hand of sides) for (let i = 0; i < 3; i++) {
      pad(shell, hand * (.034 + i * .011), -.3, .863, .005, .005, .023);
    }
    // The anti-submarine web returns through the split in the seat pan.
    pad(webbing, 0, -.323, .808, .066, .162, .015, -.105);
    for (const hand of sides) pad(ochre, hand * .026, -.323, .816, .006, .157, .004, -.105);
    pad(steel, 0, -.407, .809, .091, .03, .026, .14);
    pad(shell, 0, -.406, .822, .068, .012, .006, .14);

    // Thumb switch and trigger guard on the stick, twin levers on the throttle.
    for (let i = 0; i < 3; i++) {
      decks.drum(carbon, ...at(-.4, -.497 + i * .004, 1.089 + .018 * i), .052 - i * .006, .015);
    }
    cushion(shell, -.4, -.48, 1.17, .072, .084, .207, .22);
    cushion(iron, -.4, -.45, 1.279, .112, .106, .093, .22);
    strut(red, -.4, -.485, 1.279, -.518, 1.279, .022);
    strut(steel, -.4, -.534, 1.297, -.551, 1.213, .009);
    strut(steel, -.4, -.534, 1.297, -.487, 1.305, .009);
    strut(steel, -.4, -.551, 1.213, -.491, 1.202, .009);
    hub(carbon, .4, -.494, 1.197, .043, .185);
    for (const hand of sides) {
      pad(carbon, .4 + hand * .043, -.482, 1.085, .044, .14, .012, .087);
      strut(steel, .4 + hand * .043, -.462, 1.077, -.494, 1.199, .018);
      hub(ochre, .4 + hand * .084, -.494, 1.197, .049, .02);
      hub(steel, .4 + hand * .097, -.494, 1.197, .023, .009);
    }
    for (let i = 0; i < 4; i++) {
      pad(ochre, .4, -.53 + .03 * i, 1.091 - .0026 * i, .027, .009, .008, .087);
      pad(iron, -.4, -.526 + .008 * i, 1.115 + .036 * i, .044, .022, .012, .22);
      hub(iron, .4 + (i - 1.5) * .036, -.494, 1.197, .046, .01);
    }
    pad(steel, -.4, -.467, 1.322, .049, .05, .015, .22);
    pad(ice, -.4, -.467, 1.332, .027, .03, .009, .22);
  } else {
    pad(red, 0, -.268, .863, .095, .032, .094);
    pad(iron, 0, -.288, .863, .053, .018, .016);
    pad(carbon, -.4, -.48, 1.17, .066, .074, .207, .22);
    pad(iron, -.4, -.45, 1.279, .108, .106, .081, .22);
    pad(red, -.4, -.499, 1.277, .062, .03, .044);
    pad(iron, .4, -.472, 1.127, .097, .097, .122, -.22);
    pad(ochre, .4, -.494, 1.197, .182, .092, .061, -.22);
  }

  // The throttle tablet faces the pilot. Its cast hinges and openwork
  // backplate are visible on the approach from the ladder.
  const joint = at(.605, -.605, 1.407);
  decks.beam(steel, at(.449, -.32, .986), at(.611, -.417, 1.12), .041);
  decks.beam(silver, at(.611, -.417, 1.12), joint, .03);
  hub(slate, .611, -.417, 1.12, .044, .083);
  hub(silver, .605, -.605, 1.407, .043, .069);
  const angle = .58, tilt = .205;
  function mount(u: number, v: number, h: number): Point {
    const y = Math.cos(tilt) * v - Math.sin(tilt) * h;
    return [joint[0] + Math.cos(angle) * u - Math.sin(angle) * y,
      joint[1] + Math.sin(angle) * u + Math.cos(angle) * y,
      joint[2] + Math.sin(tilt) * v + Math.cos(tilt) * h];
  }
  function plate(paint: number, u: number, h: number, offset: number, w: number, d: number, height: number) {
    decks.add(paint, new BoxGeometry(w, d, height).rotateX(tilt).rotateZ(angle).translate(...mount(u, offset, h)));
  }
  plate(silver, 0, 0, .041, .338, .025, .229);
  plate(shell, 0, 0, .027, .316, .007, .207);
  plate(steel, 0, 0, .018, .095, .028, .074);
  if (decks.near) {
    cable([at(.445, -.378, .979), at(.549, -.537, .94), at(.59, -.641, 1.05), joint]);
    hub(iron, .605, -.605, 1.407, .025, .075);
    hub(silver, .605, -.605, 1.407, .011, .08);
    for (const a of sides) {
      plate(silver, a * .104, 0, .022, .009, .011, .207);
      plate(silver, 0, a * .049, .022, .316, .011, .009);
      for (const b of sides) {
        decks.beam(silver, mount(a * .035, .022, b * .024), mount(a * .16, .022, b * .104), .009);
        decks.add(shell, new CylinderGeometry(.005, .005, .008, 6).rotateX(tilt).rotateZ(angle)
          .translate(...mount(a * .158, .018, b * .103)));
      }
    }
    // A sealed rear connector and cooling fins sit inside the tablet cage.
    plate(iron, 0, 0, .011, .155, .028, .11);
    for (const edge of sides) for (let i = -2; i <= 2; i++) {
      plate(slate, edge * .056, .016 * i, -.006, .034, .012, .007);
      plate(i === 0 ? ochre : steel, edge * .161, .034 * i, .062, .009, .009, .019);
    }
    plate(carbon, 0, 0, .054, .328, .011, .218);
    decks.display('helm', ...mount(0, .061, 0), .306, .191, angle + Math.PI, -tilt);
  }

  // A folding optical sight on the stick arm leaves the centreline clear.
  // The engraved reticle is legible from both sides of the open frame.
  const pivot = at(-.634, -.56, 1.418);
  function sight(u: number, h: number): Point {
    return [pivot[0] + Math.cos(angle) * u, pivot[1] - Math.sin(angle) * u, pivot[2] + h];
  }
  decks.beam(steel, at(-.45, -.319, .99), at(-.602, -.377, 1.168), .041);
  decks.beam(silver, at(-.602, -.377, 1.168), pivot, .029);
  hub(slate, -.602, -.377, 1.168, .044, .082);
  decks.beam(iron, sight(-.169, 0), sight(.169, 0), .026, .044);
  decks.beam(silver, sight(-.155, .021), sight(.155, .021), .014);
  if (decks.near) {
    cable([at(-.444, -.358, 1.014), at(-.576, -.489, .937), at(-.66, -.602, 1.071), pivot]);
    const projector = (paint: number, width: number, depth: number, height: number, h: number) =>
      decks.add(paint, new BoxGeometry(width, depth, height).rotateZ(-angle).translate(...sight(0, h)));
    projector(slate, .19, .071, .047, -.014);
    projector(carbon, .134, .057, .017, .013);
    projector(teal, .106, .03, .008, .025);
    decks.beam(steel, sight(-.147, .22), sight(.147, .22), .006);
  }
  for (const edge of sides) {
    decks.beam(steel, sight(edge * .147, .021), sight(edge * .147, .084), .014);
    decks.beam(teal, sight(edge * .147, .084), sight(edge * .147, .22), .006);
    decks.beam(ice, sight(edge * .038, .123), sight(edge * .119, .123), .006);
    decks.beam(warm, sight(0, .116), sight(edge * .021, .13), .005);
    if (!decks.near) continue;
    for (let i = 1; i <= 3; i++) {
      const h = .123 + edge * .024 * i;
      const w = i % 2 ? .023 : .044;
      decks.beam(teal, sight(-w, h), sight(w, h), .003);
    }
    decks.add(ice, new TorusGeometry(.069, .002, 4, 16, 1.93).rotateZ(edge * Math.PI / 2 - .965)
      .rotateX(Math.PI / 2).rotateZ(-angle).translate(...sight(0, .123)));
  }
}
