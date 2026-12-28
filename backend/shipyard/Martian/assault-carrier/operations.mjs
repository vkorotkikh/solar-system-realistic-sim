import { Group, Mesh, RingGeometry, Vector3 } from 'three';
import { block, drum, loft as clipped, material } from '../battlecruiser-precursor/forms.mjs';

const bridge = 158, flightDeck = 165;
const signs = [-1, 1];
const up = new Vector3(0, 0, 1);

// Specify the overall dimensions here, as on the neighboring cabinets.
function loft(g, finish, sections) {
  return clipped(g, finish, sections.map(([z, x, y, w, d, cut]) => [z, x, y, w/2, d/2, cut]));
}

// Dark-adapted watch lighting below, white task lighting on the upper gallery.
const red = material('hot').clone();
red.name = 'CIC night lighting';
red.color.setHex(0xb22414);
red.emissive.setHex(0xff2d16);
red.emissiveIntensity = 1.25;
const lining = material('slate').clone();
lining.name = 'Couch upholstery';
lining.color.setHex(0x253344);
lining.roughness = .94;
lining.metalness = 0;

// A station is assembled once in local coordinates, with the watchkeeper
// facing +Y. Flatten the copies so individual collision bounds survive.
function place(g, parts, x, y, z, sign) {
  for (const part of parts.children) {
    const copy = part.clone();
    if (sign < 0) copy.rotateOnWorldAxis(up, Math.PI);
    copy.position.set(x + sign * part.position.x, y + sign * part.position.y, z + part.position.z);
    g.add(copy);
  }
}

function seat(g, x, y, command = false) {
  // Foot rails, stroke cartridges and the armored pivot under the shell.
  block(g, 'black', x, y, .045, .97, 1.07, .09);
  drum(g, 'steel', x, y, .16, .39, .16, 12, .29);
  drum(g, 'edge', x, y, .28, .2, .16, 10);
  for (const side of signs) {
    const u = x + side * .32;
    drum(g, 'black', u, y, .24, .067, .36, 8);
    block(g, 'edge', u, y + .58, .14, .23, .32, .045).rotation.x = .29;
    block(g, 'steel', u, y + .46, .1, .07, .21, .11);
  }
  // A bolstered, reclined seat with independent head wings and a lap release.
  loft(g, command ? 'oxide' : 'steel', [
    [.34, x, y, .82, .81, .14],
    [.46, x, y, .96, .91, .12],
    [.57, x, y - .05, .94, .84, .13],
  ]);
  loft(g, 'slate', [
    [.55, x, y + .055, .69, .68, .08],
    [.625, x, y + .04, .68, .71, .08],
    [.67, x, y + .04, .61, .66, .09],
  ]).material = lining;
  loft(g, 'black', [
    [.52, x, y - .29, .91, .36, .12],
    [1.2, x, y - .45, .95, .33, .1],
    [1.43, x, y - .51, .74, .31, .09],
    [1.79, x, y - .55, .66, .28, .08],
    [1.85, x, y - .55, .51, .25, .08],
  ]);
  loft(g, 'slate', [
    [.64, x, y - .15, .56, .21, .055],
    [1.14, x, y - .27, .65, .22, .045],
    [1.37, x, y - .32, .58, .21, .08],
  ]).material = lining;
  block(g, 'slate', x, y - .387, 1.586, .45, .18, .35).rotation.x = .15;
  for (const side of signs) {
    const u = x + side * .415;
    block(g, 'steel', u, y - .083, .72, .098, .65, .36);
    block(g, 'black', u, y + .04, .91, .145, .83, .09);
    block(g, 'ion', u, y + .33, .957, .085, .129, .008);
    block(g, 'plate', x + side * .28, y - .34, 1.57, .12, .32, .39).rotation.x = .19;
    const strap = block(g, 'oxide', x + side * .134, y - .122, 1.057, .078, .041, .79);
    strap.rotation.set(.224, side * .205, 0);
    block(g, 'edge', x + side * .19, y - .174, 1.28, .108, .058, .061);
  }
  block(g, 'edge', x, y - .016, .716, .17, .078, .112);
  block(g, 'oxide', x, y + .026, .716, .095, .014, .067);
  // Exposed damper rails and the release catch behind the head restraint.
  for (const side of signs) {
    block(g, 'steel', x + side * .296, y - .56, .922, .068, .087, .816).rotation.x = .216;
  }
  block(g, 'slate', x, y - .6, 1.064, .419, .079, .58).rotation.x = .216;
  block(g, 'oxide', x, y - .657, 1.123, .089, .023, .332).rotation.x = .216;
  block(g, 'slate', x, y - .692, 1.624, .407, .065, .203).rotation.x = .08;
  block(g, command ? 'hot' : 'edge', x, y - .729, 1.62, .289, .022, .032);
}

function consoleBank() {
  const g = new Group();
  seat(g, 0, -1.19);
  block(g, 'slate', 0, -.53, .043, 3.66, 3.04, .086);
  // Cable trough and two equipment bays leave knee room in the middle.
  block(g, 'black', 0, .45, .55, 3.26, .34, .98);
  for (const side of signs) {
    const u = side * 1.175;
    loft(g, 'steel', [
      [.08, u, .02, .89, .92, .12], [.22, u, .02, .96, .97, .12],
      [.87, u, -.065, .96, 1.13, .14],
    ]);
    block(g, 'black', u, -.59, .54, .62, .108, .47).rotation.x = .13;
    for (let i = 0; i < 5; i++) {
      block(g, 'plate', u, -.626 - i * .009, .379 + i * .073, .52, .073, .03);
    }
    block(g, 'oxide', u, -.486, .163, .58, .06, .054);
  }
  loft(g, 'plate', [
    [.86, 0, -.07, 3.29, 1.2, .18], [.95, 0, -.07, 3.54, 1.32, .2],
    [.998, 0, -.07, 3.45, 1.28, .17],
  ]);
  block(g, 'black', 0, -.205, 1.013, 1.57, .615, .04);
  block(g, 'ion', 0, -.205, 1.036, 1.47, .49, .012);
  for (const side of signs) {
    const u = 1.16 * side;
    block(g, 'black', u, -.238, 1.044, .64, .55, .086).rotation.x = .11;
    for (let i = 0; i < 4; i++) {
      const a = u + (i - 1.5) * .135;
      block(g, i === 0 ? 'hot' : 'edge', a, -.372, 1.091, .088, .093, .037);
      drum(g, 'steel', a, -.138, 1.122, .049, .09, 8);
    }
    block(g, 'oxide', side * 1.63, -.205, 1.016, .066, .6, .04);
    block(g, 'slate', side * 1.681, .37, 1.555, .172, .4, 1.174);
    block(g, 'edge', side * 1.681, .16, 1.54, .086, .038, .675);
  }
  block(g, 'black', 0, .49, 1.61, 3.32, .295, 1.087);
  block(g, 'plate', 0, .321, 1.61, 3.201, .066, .964);
  // The flight renderer places its live 3.13 × .88 m readout on this glass.
  block(g, 'lamp', 0, .245, 1.61, 3.1, .11, .86);
  block(g, 'slate', 0, .366, 2.16, 3.56, .62, .107);
  block(g, 'hot', 0, .053, 2.15, .264, .017, .031);
  return g;
}

function plot(g) {
  // Inset polar chart. A raised perimeter keeps the handholds off the glass.
  drum(g, 'steel', 0, 7.75, .073, 2.18, .146, 16, 2.04);
  drum(g, 'slate', 0, 7.75, .156, 1.862, .035, 16);
  drum(g, 'black', 0, 7.75, .43, 1.58, .64, 16, 1.245);
  drum(g, 'plate', 0, 7.75, .83, 1.24, .34, 16, 2.06);
  drum(g, 'edge', 0, 7.75, .994, 2.065, .09, 16);
  drum(g, 'black', 0, 7.75, 1.099, 2.1, .13, 16);
  drum(g, 'steel', 0, 7.75, 1.163, 2.09, .052, 16);
  drum(g, 'black', 0, 7.75, 1.187, 1.73, .006, 48);
  for (const r of [.54, 1.08, 1.628]) {
    const ring = new Mesh(new RingGeometry(r - .011, r, 64), material('ion'));
    ring.position.set(0, 7.75, 1.191);
    g.add(ring);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, dx = Math.sin(a), dy = Math.cos(a);
    block(g, 'steel', dx * 1.428, 7.75 + dy * 1.428, .453, .377, .244, .746, -a).rotateX(.46);
    block(g, 'plate', dx * 1.582, 7.75 + dy * 1.582, .523, .184, .074, .626, -a).rotateX(.46);
    block(g, 'oxide', dx * 1.605, 7.75 + dy * 1.605, .566, .051, .024, .44, -a).rotateX(.46);
    block(g, 'oxide', dx * 1.856, 7.75 + dy * 1.856, 1.196, .615, .145, .016, -a);
    block(g, i % 4 ? 'edge' : 'lamp', dx * 1.85, 7.75 + dy * 1.85, 1.207, .31, .02, .01, -a);
  }
  // Flag officer's central couch and the two maneuvering hand controls.
  seat(g, 0, 4.042, true);
  for (const side of signs) {
    block(g, 'plate', side * .656, 4.44, .56, .21, .34, .94);
    block(g, 'black', side * .656, 4.465, 1.061, .31, .559, .11).rotation.x = .29;
    block(g, 'ion', side * .656, 4.478, 1.129, .23, .343, .022).rotation.x = .29;
    for (let i = -1; i <= 1; i++) {
      block(g, i ? 'edge' : 'oxide', side * .656 + i * .086, 4.248, 1.069, .058, .061, .035).rotation.x = .29;
    }
  }
}

function gallery(g) {
  // Split watch floor inspired by Lee Fitzgerald's Scirocco command study.
  // The main chart stays visible beneath the mezzanine's trussed deck.
  block(g, 'slate', 0, 12.646, 3.19, 7.73, 3.764, .276);
  block(g, 'edge', 0, 10.759, 3.26, 7.68, .043, .108);
  block(g, 'black', 0, 10.798, 3.067, 7.729, .213, .155);
  block(g, 'hot', 0, 10.685, 3.065, 3.39, .041, .044).material = red;
  for (const side of signs) {
    // Diagonal knees carrying the gallery into the ring frame.
    for (const y of [11.18, 12.963]) {
      block(g, 'steel', side * 3.312, y, 2.562, .218, .209, 1.488).rotation.y = -side * .831;
      block(g, 'black', side * 3.182, y, 2.421, .137, .236, 1.118).rotation.y = -side * .831;
      const light = block(g, 'hot', side * 3.1, y, 2.334, .064, .126, .804);
      light.rotation.y = -side * .831;
      light.material = red;
    }
    block(g, 'plate', side * 1.998, 12.471, 2.974, .354, 3.326, .157);
    block(g, 'black', side * 1.998, 12.471, 2.88, .157, 3.284, .077);
    block(g, 'hot', side * 1.998, 12.471, 2.837, .095, 2.728, .023).material = red;
  }
  for (const height of [1.87, 5.22]) {
    const upper = height > 3;
    block(g, 'black', 0, 14.19, height, 7.41, .59, 2.89);
    block(g, 'plate', 0, 13.88, height, 4.83, .08, 1.77);
    block(g, 'black', 0, 13.85, height, 4.6, .031, 1.54);
    block(g, 'steel', 0, 13.44, height - 1.04, 6.84, .96, .264);
    for (const side of signs) {
      const x = 2.938 * side;
      block(g, 'slate', x, 13.712, height, .88, .57, 2.02);
      block(g, 'black', x, 13.378, height, .725, .123, 1.844);
      for (let i = 0; i < 10; i++) {
        const h = height - .754 + i * .164;
        block(g, 'plate', x, 13.3, h, .626, .098, .103);
        const led = block(g, 'lamp', x + .18, 13.24, h, .11, .035, .039);
        if (!upper) led.material = red;
      }
      const strip = block(g, 'lamp', side * 1.63, 13.8, height + 1.108, 2.97, .223, .086);
      if (!upper) strip.material = red;
      const chair = new Group();
      seat(chair, side * 1.193, 12.439);
      place(g, chair, 0, 0, upper ? 3.328 : 0, 1);
    }
  }
  // Rail returns leave a gap for the illuminated ladder and handgrips.
  for (const x of [-3.72, -1.74, .34, 2.34, 3.62]) {
    drum(g, 'steel', x, 10.838, 3.93, .052, 1.225, 8);
    drum(g, 'edge', x, 10.838, 3.443, .092, .249, 8);
  }
  for (const z of [3.938, 4.548]) {
    block(g, 'edge', -.69, 10.838, z, 6.18, .067, .073);
    block(g, 'edge', 3.72, 10.838, z, .285, .067, .073);
  }
  for (const x of [2.49, 3.45]) {
    block(g, 'steel', x, 10.206, 1.662, .109, .161, 3.392).rotation.x = -.269;
    block(g, 'oxide', x, 10.716, 3.65, .084, .11, .896);
  }
  for (let i = 0; i < 11; i++) {
    const z = .27 + i * .294, y = 9.756 + z * .276;
    block(g, 'edge', 2.97, y, z, .945, .17, .047);
    if (i % 3 === 0) block(g, 'lamp', 2.97, y - .087, z, .47, .023, .025);
  }
}

function ribs(g) {
  for (const y of [6.41, 10.62, 14.22]) {
    // Chamfered ring frames, recessed lights and overhead cable trays.
    block(g, 'steel', 0, y, 6.381, 5.49, .474, .412);
    for (const side of signs) {
      const x = 3.822 * side;
      block(g, 'black', x, y, 2.657, .305, .526, 5.314);
      block(g, 'plate', x, y - .011, 2.73, .385, .382, 5.373);
      block(g, 'oxide', x, y - .211, 2.871, .184, .045, .552);
      block(g, 'steel', 3.29 * side, y, 5.849, .405, .471, 1.781).rotation.y = -side * .76;
      const bar = block(g, 'lamp', 3.132 * side, y - .266, 5.772, .101, .083, 1.026);
      bar.rotation.y = -side * .76;
      block(g, 'black', side * 2.208, y - .25, 6.352, .627, .088, .225);
      block(g, 'edge', x - side * .174, y, 1.826, .118, .279, 1.635);
      block(g, 'hot', x - side * .237, y, 1.826, .041, .153, 1.462).material = red;
    }
  }
  for (const side of signs) {
    for (const x of [1.18, 1.49, 1.8]) {
      const line = drum(g, 'slate', side * x, 8.597, 6.486, .12, 11.498, 10);
      line.rotation.x = Math.PI / 2;
    }
    for (const x of [5.8, 10.2, 14.18]) {
      block(g, 'black', side * x, 8.508, 5.336, .561, 11.802, .349);
      for (const y of [4.52, 8.61, 12.68]) {
        block(g, 'lamp', side * x, y, 5.133, .27, 2.576, .08);
        block(g, 'steel', side * x, y, 6.056, .172, .222, 1.392);
      }
    }
  }
}

function vault(g) {
  // Accessible cards below the cooling manifolds, with a clear service aisle.
  drum(g, 'black', 0, 0, .138, 2.338, .276, 12);
  drum(g, 'slate', 0, 0, 3.413, 2.037, 6.231, 12);
  for (const h of [.274, 2.82, 5.633, 6.511]) {
    drum(g, 'steel', 0, 0, h, 2.195, .239, 12);
    drum(g, 'oxide', 0, 0, h + .083, 2.216, .049, 12);
  }
  // A clamped inspection hatch sits just below the forward pressure cap.
  drum(g, 'black', 0, 0, 6.642, 1.873, .036, 12);
  drum(g, 'plate', 0, 0, 6.673, 1.435, .034, 12);
  drum(g, 'oxide', 0, 0, 6.696, .779, .029, 12);
  drum(g, 'slate', 0, 0, 6.713, .609, .021, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) * Math.PI / 6, dx = Math.sin(a), dy = Math.cos(a);
    block(g, 'edge', dx * 1.619, dy * 1.619, 6.683, .196, .637, .065, -a);
    block(g, 'black', dx * 1.019, dy * 1.019, 6.697, .249, .344, .027, -a);
    // Pair each bay of electronics with a sealed, full-height return plenum.
    if (i % 2) {
      block(g, 'plate', dx * 2, dy * 2, 2.996, .73, .152, 5.13, -a);
      continue;
    }
    block(g, 'black', dx * 2, dy * 2, 1.536, .917, .176, 2.173, -a);
    for (let j = 0; j < 6; j++) {
      const z = .654 + .342 * j;
      block(g, 'plate', dx * 2.094, dy * 2.094, z, .826, .077, .27, -a);
      block(g, 'ion', dx * 2.138 + dy * .273, dy * 2.138 - dx * .273, z, .148, .028, .038, -a);
    }
    block(g, 'steel', dx * 2, dy * 2, 4.201, .699, .192, 2.417, -a);
    block(g, 'edge', dx * 2.12, dy * 2.12, 4.201, .088, .079, 2.382, -a);
  }
}

// D01 places the pilot and navigator ahead of the director. Each bank wraps
// around the couch so the stick and split throttle stay within reach under thrust.
function flightStation(director = false) {
  const g = new Group();
  seat(g, 0, 0, director);
  loft(g, 'slate', [
    [0, 0, .51, 3.82, 2.95, .48], [.084, 0, .51, 3.7, 2.83, .46],
  ]);
  block(g, 'black', 0, 1.56, .52, 3.3, .37, .94);
  for (const s of signs) {
    const x = s * 1.21;
    loft(g, 'steel', [
      [.08, x, 1.19, .91, 1.24, .16], [.32, x, 1.19, .79, 1.09, .13],
      [.91, x, .99, .98, 1.51, .16],
    ]);
    block(g, 'black', x, .435, .547, .66, .098, .5).rotation.x = .595;
    for (let i = 0; i < 4; i++) {
      block(g, 'edge', x, .463 - i * .064, .407 + i * .095, .52, .083, .025);
    }
    block(g, 'oxide', s * .75, .004, .09, .073, 1.47, .014);
    block(g, 'hot', s * .75, -.665, .099, .054, .105, .008);
  }

  // Match the CIC's live glass and secondary horizontal telemetry panel.
  loft(g, 'plate', [
    [.86, 0, 1.158, 3.23, 1.15, .19], [.952, 0, 1.133, 3.58, 1.31, .19],
    [.998, 0, 1.133, 3.49, 1.25, .19],
  ]);
  block(g, 'black', 0, .985, 1.013, 1.57, .615, .04);
  block(g, 'ion', 0, .985, 1.036, 1.47, .49, .012);
  block(g, 'black', 0, 1.62, 1.568, 3.38, .298, 1.161);
  block(g, 'edge', 0, 1.51, 1.61, 3.202, .096, .945);
  block(g, 'lamp', 0, 1.435, 1.61, 3.1, .11, .86);
  // Glare hood with a recessed strip for the station name.
  block(g, 'slate', 0, 1.517, 2.237, 3.58, .589, .328);
  block(g, 'black', 0, 1.244, 2.275, 2.26, .046, .25);
  for (const s of signs) {
    const x = s * 1.206;
    block(g, 'oxide', s * 1.694, 1.471, 1.548, .167, .428, 1.157);
    block(g, 'black', s * 1.694, 1.245, 1.516, .09, .056, .746);
    block(g, 'hot', s * 1.438, 1.217, 2.267, .422, .028, .051).material = red;
    // Rows of guarded switches with a rotary encoder above each pair.
    block(g, 'black', x, .942, 1.022, .709, .708, .093).rotation.x = .112;
    for (let i = 0; i < 4; i++) {
      const u = x + (i - 1.5) * .156;
      drum(g, 'edge', u, 1.167, 1.119, .055, .096, 12);
      block(g, i % 2 ? 'ion' : 'hot', u, 1.167, 1.169, .017, .069, .008, s * i * .33);
      for (const j of [0, 1]) {
        block(g, i === 0 ? 'oxide' : 'plate', u, .722 + j * .17, 1.061 + j * .019, .115, .118, .054);
        block(g, i === 0 ? 'hot' : 'edge', u, .715 + j * .17, 1.091 + j * .019, .07, .018, .009);
      }
    }
    block(g, 'steel', s * .606, .091, .703, .28, .577, .277);
    block(g, 'black', s * .606, .133, .855, .33, .63, .077);
  }
  // Starboard side stick with a thumb switch, port throttle detents.
  drum(g, 'steel', .606, .291, .936, .12, .093, 12, .065);
  block(g, 'black', .606, .267, 1.066, .086, .103, .221).rotation.x = .264;
  block(g, 'plate', .606, .23, 1.174, .138, .118, .083);
  block(g, 'hot', .578, .166, 1.182, .048, .022, .039);
  for (const x of [-.676, -.536]) {
    block(g, 'plate', x, .124, .9, .057, .526, .02);
    block(g, 'edge', x, .225, .97, .032, .056, .151).rotation.x = -.43;
    block(g, 'oxide', x, .26, 1.058, .131, .114, .079);
  }
  return g;
}

// Route the paired coolant headers high enough to cross the lift lobby's
// transverse aisle. Each inboard branch terminates on a flight deck frame.
function avionics(g) {
  const rack = new Group();
  vault(rack);
  for (const s of signs) {
    for (const x of [4.526, 10.34, 16.126]) place(g, rack, x * s, -7.226, 0, -1);
    place(g, rack, 13.4 * s, 7.226, 0, 1);
    for (const line of signs) {
      const finish = line > 0 ? 'oxide' : 'edge';
      const z = 4.02 + line * .219;
      drum(g, finish, s * 10.34, -7.226, z, .141, 11.6, 12).rotation.y = Math.PI / 2;
      drum(g, finish, s * 13.4, -.6, z, .141, 13.252, 12).rotation.x = Math.PI / 2;
      drum(g, finish, s * 9.72, 7.568, z, .141, 7.36, 12).rotation.y = Math.PI / 2;
    }
    for (const y of [-7.226, -3.255, 0, 3.255]) {
      block(g, 'slate', s * 13.4, y, 4.02, .492, .396, .901);
      block(g, 'steel', s * 13.4, y, 5.541, .161, .177, 2.402);
      block(g, 'plate', s * 13.4, y, 6.66, .786, .601, .2);
    }
  }
}

function flightRoom(g) {
  const helm = flightStation();
  for (const s of signs) place(g, helm, s * 2.48, 9, 0, 1);
  place(g, flightStation(true), 0, 5.25, 0, 1);

  // A common navigation display inside the pressure hull. The board and
  // header faces sit just behind the live overlays at y = 13.25 m.
  block(g, 'slate', 0, 13.928, 2.913, 8.11, 1.204, 5.826);
  block(g, 'steel', 0, 13.305, 3.65, 7.792, .064, 2.812);
  block(g, 'black', 0, 13.289, 3.65, 7.52, .065, 2.52);
  block(g, 'black', 0, 13.294, 5.36, 4.29, .076, .474);
  for (const s of signs) {
    block(g, 'hot', s * 2.989, 13.299, 5.36, 1.415, .088, .077).material = red;
    for (const u of [.971, 2.895]) {
      block(g, 'black', s * u, 13.285, 1.171, 1.842, .109, 1.802);
      block(g, 'plate', s * u, 13.219, 1.171, 1.717, .077, 1.697);
      block(g, 'oxide', s * u, 13.161, 1.761, 1.689, .058, .112);
      for (const h of [.58, 1.47]) block(g, 'edge', s * u, 13.109, h, .45, .116, .065);
    }

    // Suspended cable trays follow the two sides of the flight compartment.
    for (const x of [4.95, 5.32]) {
      drum(g, 'black', s * x, 8.478, 5.841, .165, 11.865, 12).rotation.x = Math.PI / 2;
    }
    block(g, 'steel', s * 5.136, 8.478, 5.609, .868, 11.865, .204);
    block(g, 'oxide', s * 4.887, 8.478, .04, .119, 11.865, .071);
    for (const y of [5.019, 10.423]) {
      block(g, 'lamp', s * 5.136, y, 5.465, .28, 3.67, .095);
      block(g, 'hot', s * 4.887, y, .08, .068, 1.31, .022);
    }
  }

  // Leave the center open between frames, including in the plan view.
  for (const y of [2.859, 7.568, 13.478]) {
    block(g, 'steel', 0, y, 6.44, 8.02, .418, .57);
    block(g, 'black', 0, y, 6.134, 7.76, .448, .119);
    for (const s of signs) {
      block(g, 'black', s * 6.04, y, 2.244, .524, .601, 4.488);
      block(g, 'plate', s * 6.04, y, 2.211, .571, .467, 4.422);
      block(g, 'oxide', s * 6.04, y - .318, 2.46, .381, .054, 1.942);
      block(g, 'edge', s * 5.706, y, 1.491, .138, .33, 1.915);
      block(g, 'hot', s * 5.628, y, 1.491, .041, .186, 1.772).material = red;
      block(g, 'steel', s * 4.943, y, 5.279, .643, .477, 3.19).rotation.y = -s * .784;
      const accent = block(g, 'hot', s * 4.943, y - .253, 5.279, .144, .06, 2.68);
      accent.rotation.y = -s * .784;
      accent.material = red;
      block(g, 'lamp', s * 2.463, y, 6.051, 2.026, .268, .065);
    }
  }
}

export function operations(g) {
  const watch = new Group(), console = consoleBank();
  plot(watch);
  gallery(watch);
  ribs(watch);
  for (const sign of signs) {
    place(g, watch, 0, 0, bridge, sign);
    for (const side of signs) {
      for (const x of (sign > 0 ? [5.98, 10.13, 14.24] : [5.98, 10.94, 15.93])) {
        for (const row of [5.04, 9, 12.94]) place(g, console, x * side, row * sign, bridge, sign);
      }
    }
  }

  const flight = new Group();
  flightRoom(flight);
  avionics(flight);
  place(g, flight, 0, 0, flightDeck, 1);
}
