import * as T from 'three';
import { box, cable, cyl, group, label, mesh, tube } from './kit.mjs';

const sides = [-1, 1];
const across = [0, 0, Math.PI / 2];
const forward = [Math.PI / 2, 0, 0];

// Draw the longitudinal section in (z, y), then give it width along the axle.
function plate(parent, finish, x, width, section) {
  const contour = new T.Shape(section.map(([z, y]) => new T.Vector2(-z, y)));
  const geometry = new T.ExtrudeGeometry(contour, { depth: width, bevelEnabled: false });
  mesh(parent, geometry, finish, [x - width / 2, 0, 0], [0, Math.PI / 2, 0]);
}

function track(root, side) {
  const belt = group(root, side > 0 ? 'Port track' : 'Starboard track', [side * .38, .19, 0]);
  box(belt, 'graphite', [.153, .164, .92], [0, 0, 0], .025);
  for (let i = -2; i <= 2; i++) {
    const drive = Math.abs(i) === 2;
    const r = drive ? .146 : .078;
    const y = r - .146;
    const z = i * .23;
    cyl(belt, 'graphite', r, .17, [0, y, z], across, 20);
    cyl(belt, 'steel', r * .84, .18, [0, y, z], across, 20);
    cyl(belt, drive ? 'silver' : 'titanium', r * .57, .19, [0, y, z], across, 16);
    cyl(belt, 'graphite', r * .3, .2, [0, y, z], across, 8);
    cyl(belt, 'titanium', r * .18, .013, [side * .102, y, z], across, 6);
    if (drive) {
      for (let n = 0; n < 8; n++) {
        const a = n * Math.PI / 4;
        cyl(belt, 'silver', .009, .01, [side * .093, .102 * Math.cos(a), z + .102 * Math.sin(a)], across, 6);
      }
    } else {
      const x = side * .108;
      plate(belt, 'titanium', x, .016, [[z - .018, y + .013], [z + .089, .079],
        [z + .116, .056], [z + .018, y - .014]]);
      for (const [u, v] of [[z, y], [z + .103, .068]]) {
        cyl(belt, 'graphite', .027, .05, [side * .096, v, u], across, 12);
        cyl(belt, 'silver', .013, .035, [x, v, u], across, 6);
      }
    }
  }
  // Individual steel shoes wrap the two sprockets tangentially.
  function shoe(z, y, a) {
    box(belt, 'graphite', [.221, .032, .069], [0, y, z], 0, [a, 0, 0]);
    for (const s of sides) {
      box(belt, 'steel', [.113, .018, .019], [s * .057, y + .023 * Math.cos(a), z + .023 * Math.sin(a)], 0, [a, s * .2, 0]);
    }
    cyl(belt, 'titanium', .012, .019, [side * .11, y, z], across, 8);
  }
  for (const d of sides) {
    for (let i = -6; i <= 6; i++) shoe(i * .92 / 13, d * .158, d > 0 ? 0 : Math.PI);
    for (let i = 0; i < 7; i++) {
      const a = d * (i + .5) * Math.PI / 7;
      shoe(d * .46 + .158 * Math.sin(a), .158 * Math.cos(a), a);
    }
  }
}

function telemetry(root) {
  const head = group(root, 'Stereo mapping head', [0, .77, .306]);
  cyl(head, 'steel', .121, .075, [0, .027, 0]);
  cyl(head, 'silver', .104, .018, [0, .069, 0]);
  cyl(head, 'mli', .08, .09, [0, .114, 0]);
  for (let n = 0; n < 8; n++) {
    const t = n * Math.PI / 4;
    cyl(head, 'graphite', .005, .008, [.111 * Math.cos(t), .066, .111 * Math.sin(t)], null, 6);
  }
  cable(head, 'black', [[0, .042, -.11], [.069, .083, -.155],
    [.114, .151, -.127], [.114, .181, -.071]], .009);
  const tilt = group(head, 'Gimbal', [0, .191, 0], [.18, 0, 0]);
  box(tilt, 'mli', [.446, .157, .168], [0, 0, 0], .021);
  box(tilt, 'graphite', [.407, .12, .08], [0, 0, .059], .024);
  for (const s of sides) {
    cyl(tilt, 'steel', .05, .034, [s * .141, 0, .107], forward);
    cyl(tilt, 'black', .041, .024, [s * .141, 0, .123], forward);
    cyl(tilt, 'silver', .033, .011, [s * .141, 0, .133], forward);
    cyl(tilt, 'glass', .029, .012, [s * .141, 0, .135], forward);
    cyl(tilt, 'black', .018, .005, [s * .141, 0, .141], forward, 20);
    cyl(tilt, 'glass', .012, .005, [s * .141, 0, .143], forward, 20);
    for (const d of sides) {
      cyl(tilt, 'silver', .004, .006, [s * .19, d * .041, .098], forward, 6);
      cyl(tilt, 'steel', .004, .004, [s * .193, .084, .038 + d * .057], null, 6);
    }
    cyl(tilt, 'graphite', .038, .014, [s * .221, 0, 0], across);
    cyl(tilt, 'silver', .026, .014, [s * .227, 0, 0], across, 8);
    cyl(tilt, 'indicator', .008, .013, [s * .077, 0, .1], forward, 8);
  }
  box(tilt, 'black', [.098, .072, .02], [0, 0, .1]);
  box(tilt, 'glass', [.076, .046, .014], [0, 0, .108]);
  box(tilt, 'white', [.45, .009, .208], [0, .079, .056], .003);
  box(tilt, 'graphite', [.446, .004, .071], [0, .073, .124]);

  // Separate mast feedthroughs leave the radio and work beacon above the rear deck.
  const radio = group(root, 'Local radio antenna', [.204, .761, -.406]);
  cyl(radio, 'steel', .03, .024, [0, .011, 0], null, 12);
  cyl(radio, 'gold', .021, .025, [0, .031, 0], null, 6);
  cyl(radio, 'black', .017, .07, [0, .075, 0], null, 12, .009);
  cyl(radio, 'white', .01, .226, [0, .219, 0], null, 12, .006);
  cyl(radio, 'graphite', .007, .012, [0, .336, 0], null, 10);
  const beacon = group(root, 'Hazard beacon', [-.204, .761, -.406]);
  cyl(beacon, 'titanium', .03, .024, [0, .011, 0], null, 12);
  cyl(beacon, 'silver', .013, .187, [0, .107, 0], null, 10, .008);
  cyl(beacon, 'black', .025, .066, [0, .216, 0], null, 12);
  cyl(beacon, 'amber', .026, .038, [0, .222, 0], null, 12);
}

function chassis(id, paint) {
  const root = group(null, id);
  const hull = group(root, 'Sealed power bay');
  box(hull, 'steel', [.57, .312, 1.16], [0, .285, 0], .06);
  box(hull, 'graphite', [.86, .173, 1.215], [0, .48, 0], .04);
  box(hull, 'titanium', [.882, .045, 1.17], [0, .552, 0], .012);
  plate(hull, 'white', 0, .768, [
    [-.58, .57], [-.58, .65], [-.478, .761], [.455, .761], [.58, .652], [.58, .57],
  ]);
  for (const s of sides) {
    track(root, s);
    cyl(hull, 'steel', .05, .69, [0, .19, s * .46], across, 16);
    box(hull, 'steel', [.012, .115, .307], [s * .384, .646, 0]);
    box(hull, 'white', [.014, .104, .297], [s * .386, .646, 0]);
    label(hull, id, .184, .047, [s * .394, .646, 0], [0, s * Math.PI / 2, 0]);
    const end = group(hull, s > 0 ? 'Work lights' : 'Rear service ports', [0, .476, s * .599], [0, s > 0 ? 0 : Math.PI, 0]);
    box(end, 'black', [.49, .103, .044], [0, 0, 0], .016);
    for (let i = -3; i <= 3; i++) box(end, 'titanium', [.006, .065, .012], [i * .018, 0, .025]);
    // The rear bevel is shorter than the front one.
    const panel = group(end, 'Service hatch', [0, .224, s > 0 ? -.072 : -.063], [s > 0 ? -.85 : -.743, 0, 0]);
    box(panel, 'graphite', [.441, .095, .013], [0, 0, 0], .006);
    box(panel, 'silver', [.424, .085, .013], [0, 0, .005], .006);
    label(panel, 'ARC', .093, .039, [0, 0, .013]);
    for (const p of sides) {
      for (let i = 0; i < 3; i++) {
        box(end, s > 0 ? 'light' : 'red', [.035, .036, .014], [p * (.113 + i * .041), 0, .026], .004);
        box(panel, paint, [.012, .044, .004], [p * (.104 + i * .021), 0, .011], 0, [0, 0, p * .33]);
      }
      for (const d of sides) cyl(panel, 'steel', .006, .006, [p * .191, d * .025, .012], forward, 6);
      box(hull, 'graphite', [.012, .076, .027], [s * .388, .664, p * .425]);
      box(hull, 'silver', [.019, .033, .025], [s * .393, .673, p * .425]);
      box(hull, 'steel', [.008, .12, .209], [s * .384, .661, p * .29]);
      box(hull, 'mli', [.009, .108, .197], [s * .386, .661, p * .29], .003);
      for (const d of sides) {
        cyl(hull, 'graphite', .006, .009, [s * .392, .701, p * .29 + d * .081], across, 6);
      }
      const vents = group(hull, 'Heat exchanger', [s * .29, .761, p * .324]);
      box(vents, 'graphite', [.108, .009, .162], [0, 0, 0]);
      for (let i = -3; i <= 3; i++) box(vents, 'silver', [.094, .016, .009], [0, .008, .021 * i], 0, [.47, 0, 0]);
      tube(hull, 'silver', [s * .295, .753, p * .189], [s * .295, .81, p * .189], .011);
    }
    tube(hull, 'silver', [s * .295, .81, -.189], [s * .295, .81, .189], .011);
    const x = s * .203;
    tube(hull, 'black', [x, .779, -.408], [x, .779, .261], .01);
    tube(hull, 'titanium', [x, .779, .261], [x, .758, .261], .016, 8);
    for (const z of [-.272, -.05, .176]) {
      box(hull, 'silver', [.05, .008, .02], [x, .789, z]);
      for (const d of sides) cyl(hull, 'steel', .005, .036, [x + d * .018, .779, z], null, 6);
    }
  }
  const pack = group(hull, 'Five removable battery covers');
  for (let i = 0; i < 5; i++) {
    const z = -.365 + i * .113;
    box(pack, 'titanium', [.335, .036, .107], [0, .772, z], .009);
    box(pack, 'mli', [.325, .021, .098], [0, .788, z], .009);
    box(pack, 'graphite', [.133, .006, .024], [0, .798, z]);
    box(pack, paint, [.021, .006, .024], [.118, .798, z]);
    cyl(pack, 'steel', .006, .132, [0, .815, z], across, 8);
    for (const s of sides) {
      box(pack, 'steel', [.012, .017, .012], [s * .055, .806, z]);
      for (const p of sides) cyl(pack, 'steel', .006, .008, [s * .139, .797, z + p * .03], null, 6);
    }
  }
  telemetry(root);
  return root;
}

// A local +Z tool frame at each end keeps the two cutting directions opposed.
function linkage(root, name, rear, z, y) {
  const tool = group(root, name, [0, 0, 0], [0, rear ? Math.PI : 0, 0]);
  cyl(tool, 'graphite', .058, 1.025, [0, y, z], across);
  for (const s of sides) {
    const x = s * .476;
    plate(tool, 'titanium', x, .074, [
      [.272, .463], [.31, .557], [.725, .62], [.831, .581], [z + .044, y + .058],
      [z + .055, y - .034], [z - .027, y - .076], [.737, .465], [.32, .436],
    ]);
    // Stiffening flanges and a clamped drive line follow the two sections of the arm.
    const outer = x + s * .038;
    plate(tool, 'steel', outer, .008, [[.365, .535], [.748, .592], [.729, .485], [.365, .46]]);
    for (const [u, v] of [[.424, .505], [.685, .535]]) {
      box(tool, 'silver', [.012, .078, .014], [outer, v, u], 0, [.14, 0, 0]);
      for (const d of sides) {
        cyl(tool, 'graphite', .005, .009, [outer + .007 * s, v + d * .027, u + d * .004], across, 6);
      }
    }
    tube(tool, 'silver', [outer, .59, .756], [outer, y + .051, z], .01, 8);
    const rise = (y - .543) / (z - .747);
    const conduit = group(tool, 'Drive line', [x + .04 * s, .542, .747], [-Math.atan(rise), 0, 0]);
    const reach = Math.hypot(z - .747, y - .543);
    cyl(conduit, 'graphite', .012, reach, [0, 0, reach / 2], forward, 10);
    for (const t of [.22, .71]) {
      box(conduit, 'silver', [.024, .054, .018], [0, 0, reach * t]);
      cyl(conduit, 'steel', .006, .009, [s * .012, -.016, reach * t], across, 6);
    }
    for (const [u, v, r] of [[.32, .497, .082], [.757, .573, .048], [z, y, .089]]) {
      cyl(tool, 'graphite', r, .115, [x, v, u], across, 20);
      cyl(tool, 'silver', r * .79, .121, [x, v, u], across, 20);
      cyl(tool, 'steel', r * .46, .131, [x, v, u], across, 8);
      cyl(tool, 'gold', r * .19, .135, [x, v, u], across, 6);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        cyl(tool, 'graphite', r * .084, .009, [s * .537, v + r * .625 * Math.sin(a), u + r * .625 * Math.cos(a)], across, 6);
      }
    }
    cyl(tool, 'graphite', .026, .048, [s * .4, .723, .084], across, 8);
    cyl(tool, 'gold', .019, .014, [s * .422, .723, .084], across, 8);
    box(tool, 'titanium', [.132, .092, .084], [s * .421, .695, .219], .014);
    cyl(tool, 'graphite', .047, .064, [x, .695, .219], across, 16);
    cyl(tool, 'silver', .031, .075, [x, .695, .219], across, 8);
    tube(tool, 'silver', [x, .695, .219], [x, .573, .757], .019);
    tube(tool, 'steel', [x, .695, .219], [x, .623, .538], .036);
    tube(tool, 'titanium', [x, .626, .525], [x, .621, .549], .04);
    for (let i = 0; i < 3; i++) {
      const u = .295 + i * .031;
      tube(tool, 'graphite', [x, .695 - .227 * (u - .219), u], [x, .692 - .227 * (u - .219), u + .013], .038);
    }
    cable(tool, 'black', [[s * .417, .723, .084], [x, .782, .248],
      [x, .731, .465], [x, .631, .71], [x, .59, .748]], .01);
    cable(tool, 'titanium', [[s * .417, .711, .091], [x, .756, .246],
      [x, .704, .465], [x, .625, .674], [x, .591, .724]], .006);
    for (const [v, u] of [[.718, .465], [.663, .607]]) {
      box(tool, 'steel', [.025, .047, .012], [x, v, u], 0, [.35, 0, 0]);
    }
  }
  return group(tool, 'Tool carriage', [0, y, z]);
}

function rockChisel() {
  const tooth = group(null, 'Rock chisel');
  plate(tooth, 'graphite', 0, .036, [
    [.006, .243], [.013, .27], [.048, .274], [.077, .267], [.077, .246], [.037, .239],
  ]);
  cyl(tooth, 'gold', .007, .041, [0, .256, .053], across, 6);
  // Taper the insert on both axes to a short raised cutting edge.
  const tip = box(tooth, 'silver', [.033, .026, .047], [0, .2565, .0905]).geometry;
  const points = tip.attributes.position;
  for (let i = 0; i < points.count; i++) {
    if (points.getZ(i) > 0) points.setXY(i, points.getX(i) * .47, points.getY(i) * .2 + .0044);
  }
  tip.computeVertexNormals();
  return tooth;
}

function scoopDrum(drum, chisel) {
  cyl(drum, 'graphite', .187, .84, [0, 0, 0], across, 40);
  for (const s of sides) {
    cyl(drum, 'steel', .22, .021, [s * .413, 0, 0], across, 36);
    cyl(drum, 'graphite', .195, .012, [s * .424, 0, 0], across, 36);
    cyl(drum, 'titanium', .171, .018, [s * .426, 0, 0], across, 36);
    cyl(drum, 'steel', .21, .011, [s * .135, 0, 0], across, 36);
    cyl(drum, 'graphite', .124, .013, [s * .432, 0, 0], across, 36);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      cyl(drum, 'silver', .013, .012, [s * .436, .148 * Math.sin(a), .148 * Math.cos(a)], across, 6);
    }
  }
  // Stagger the three banks so only one row of teeth enters the cut at a time.
  for (let row = -1; row <= 1; row++) {
    for (let i = 0; i < 5; i++) {
      const a = (i + row / 3) * 2 * Math.PI / 5;
      const scoop = group(drum, 'Serrated bucket', [row * .27, 0, 0], [a, 0, 0]);
      plate(scoop, 'titanium', 0, .248, [
        [-.08, .163], [-.063, .231], [-.029, .26], [.042, .261],
        [.042, .247], [-.026, .246], [-.051, .226], [-.067, .165],
      ]);
      for (const s of sides) {
        plate(scoop, 'steel', s * .119, .011, [
          [-.069, .166], [-.051, .227], [-.025, .25], [.042, .255], [.028, .18],
        ]);
        plate(scoop, 'steel', s * .065, .012, [[-.103, .151], [-.061, .237], [-.017, .26], [-.071, .175]]);
      }
      for (let j = -2; j <= 2; j++) {
        const tooth = chisel.clone();
        tooth.position.x = j * .05;
        scoop.add(tooth);
      }
    }
  }
}

export function excavator() {
  const root = chassis('ARC  E-01', 'orange');
  const chisel = rockChisel();
  scoopDrum(linkage(root, 'Forward bucket drum', false, 1.163, .292), chisel);
  scoopDrum(linkage(root, 'Aft bucket drum', true, 1.163, .406), chisel);
  return root;
}

function blade(carriage) {
  // Keep the transverse pivot behind the moldboard and tie it into the ribs.
  const frame = group(carriage, 'Moldboard', [0, 0, .091]);
  const profile = Array.from({length: 49}, (_, i) => {
    const a = -1.13 + 2.05 * i / 48;
    return [.281 - .239 * Math.cos(a), .025 + .239 * Math.sin(a)];
  });
  plate(frame, 'titanium', 0, 1.07, [...profile, ...profile.map(([z, y]) => [z - .023, y]).reverse()]);
  box(frame, 'steel', [1.09, .058, .074], [0, .214, .113], .009);
  box(frame, 'steel', [1.036, .078, .083], [0, .026, -.02]);
  for (let i = -2; i <= 2; i++) {
    plate(frame, 'steel', i * .199, .026, [
      [-.12, .037], [.058, .213], [.097, .197], [.026, .058],
      [.02, -.026], [.09, -.14], [.054, -.14], [-.12, -.037],
    ]);
  }
  for (const s of sides) {
    plate(frame, 'titanium', s * .535, .02, [[-.018, -.061], [.162, -.185],
      [.202, -.169], [.202, .185], [.143, .238], [.03, .145]]);
    plate(frame, 'graphite', s * .525, .022, [[.033, -.053], [.177, -.17],
      [.196, -.163], [.196, -.096], [.067, .012]]);
    for (const y of [-.129, -.026, .077, .16]) {
      cyl(frame, 'silver', .012, .013, [s * .52, y, .157], across, 6);
    }
    for (let n = 0; n < 4; n++) {
      box(frame, 'orange', [.026, .038, .004], [s * (.394 - n * .052), .214, .151], 0, [0, 0, s * .42]);
    }
    const gauge = group(frame, 'Blade depth receiver', [s * .477, .211, .113]);
    cyl(gauge, 'steel', .039, .022, [0, .042, 0], null, 16);
    cyl(gauge, 'graphite', .029, .042, [0, .07, 0], null, 12, .02);
    cyl(gauge, 'steel', .016, .325, [0, .16, 0], null, 12);
    for (let n = 0; n < 3; n++) cyl(gauge, 'white', .018, .031, [0, .108 + .072 * n, 0], null, 12);
    cyl(gauge, 'black', .035, .103, [0, .346, 0], null, 12);
    cyl(gauge, 'amber', .036, .037, [0, .361, 0], null, 12);
    cyl(gauge, 'silver', .041, .012, [0, .398, 0], null, 16);
    cyl(gauge, 'glass', .026, .028, [0, .32, .024], forward, 12);
    cable(frame, 'black', [[s * .414, .025, -.085], [s * .444, .087, -.027],
      [s * .462, .194, .054], [s * .477, .253, .09]], .008);
  }
  for (let i = -2; i <= 2; i++) {
    const wear = group(frame, 'Replaceable cutting edge', [i * .21, -.159, .156], [-.895, 0, 0]);
    box(wear, 'silver', [.207, .106, .024], [0, 0, 0], .004);
    box(wear, 'steel', [.206, .012, .015], [0, -.056, -.011], 0, [.3, 0, 0]);
    for (const s of sides) {
      cyl(wear, 'steel', .016, .006, [s * .064, .022, .013], forward, 12);
      cyl(wear, 'graphite', .009, .008, [s * .064, .022, .016], forward, 6);
    }
    for (let j = 0; j < 3; j++) {
      const length = .019 + .011 * ((i + 2 + j * 3) % 4);
      box(wear, 'steel', [.003, length, .001], [j * .061 - .071, -.05 + length / 2, .012], 0, [0, 0, .16]);
    }
  }
}

export function roller() {
  const root = chassis('ARC  G-01', 'teal');
  blade(linkage(root, 'Grading blade', false, 1.153, .213));
  const drum = linkage(root, 'Vibratory compactor', true, 1.11, .34);
  cyl(drum, 'silver', .34, .844, [0, 0, 0], across, 56);
  for (const s of sides) {
    cyl(drum, 'steel', .317, .009, [s * .426, 0, 0], across, 48);
    cyl(drum, 'titanium', .263, .012, [s * .428, 0, 0], across, 48);
    cyl(drum, 'graphite', .177, .016, [s * .431, 0, 0], across);
    cyl(drum, 'steel', .131, .015, [s * .435, 0, 0], across);
    cyl(drum, 'graphite', .099, .019, [s * .437, 0, 0], across);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      cyl(drum, 'silver', .012, .011, [s * .435, .213 * Math.cos(a), .213 * Math.sin(a)], across, 6);
    }
    plate(drum, 'steel', s * .478, .028, [[-.056, .043], [.017, .36], [.084, .36], [.049, .032]]);
    tube(drum, 'graphite', [s * .478, .048, .048], [s * .478, .348, .082], .012);
    for (const h of [.107, .297]) {
      cyl(drum, 'silver', .011, .039, [s * .478, h, h * .12], across, 6);
    }
  }
  const scraper = group(drum, 'Segmented drum scraper', [0, .36, .042]);
  box(scraper, 'graphite', [.976, .031, .11], [0, 0, 0], .008);
  box(scraper, 'titanium', [.962, .012, .056], [0, .017, -.017]);
  for (let i = -2; i <= 2; i++) {
    box(scraper, 'steel', [.165, .047, .013], [i * .167, -.01, .057], 0, [-.35, 0, 0]);
    for (const s of sides) cyl(scraper, 'silver', .01, .011, [i * .167 + s * .049, .023, -.017], null, 6);
  }
  return root;
}
