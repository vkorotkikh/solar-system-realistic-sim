import { CylinderGeometry, TorusGeometry } from 'three';
import { Section, inlays, sides, carbon, iron, slate, steel, silver, ivory, rust, red, ochre, blue, teal, glass, ice, warm } from './kiteSection';

const brass = 0xc28c52, enamel = 0xc85230, rubber = 0x23252a;

// A common skid carries both heat exchangers. The pump end plates, pressure
// gauge and handwheel all face the aisle for servicing in place.
function coolantSkid(decks: Section, z: number) {
  const mid = -3.56;
  decks.box(carbon, mid, 1.18, z + .117, 3.08, 1.5, .234);
  decks.box(slate, mid, .421, z + .121, 3.02, .064, .167);
  decks.box(iron, mid, 1.78, z + 1.365, 3.01, .35, 2.267);
  decks.box(carbon, mid, 1.29, z + 2.395, 3.06, 1.114, .152);
  decks.box(ice, mid, .783, z + 2.313, 2.82, .049, .025);
  for (const side of sides) {
    const x = mid + side * .795, circuit = side < 0 ? enamel : blue;
    // The outer riser and inboard downcomer feed a stack of cooling plates.
    decks.box(carbon, x, 1.36, z + 1.753, 1.005, .62, 1.082);
    decks.box(circuit, x, .955, z + 2.191, 1.046, .22, .176);
    decks.label(side < 0 ? 'LOOP A   /   SUPPLY' : 'LOOP B   /   RETURN', x, .842, z + 2.191, .775, .086);
    if (decks.near) {
      // Slotted service covers are visible through the open deck.
      decks.box(slate, x, 1.292, z + 2.471, 1.041, .714, .022);
      decks.box(carbon, x, 1.292, z + 2.483, .957, .614, .012);
      const slots = Array.from({ length: 13 }, (_, i) => [x + (i - 6) * .069, 1.292, .035, .534]);
      inlays(decks, steel, slots, 'xy', z + 2.491);
    }
    const rows = decks.near ? 10 : 5;
    for (let i = 0; i < rows; i++) {
      const h = 1.369 + .72 * i / rows;
      decks.box(i % 2 ? steel : silver, x, 1.03, z + h, .807, .237, .42 / rows);
    }
    for (const end of sides) {
      const pipeX = x + end * .455;
      if (decks.near) {
        decks.drum(circuit, pipeX, .985, z + 1.472, .084, 1.447);
        for (const h of [1.295, 2.079]) decks.drum(steel, pipeX, .985, z + h, .102, .077);
      } else decks.box(circuit, pipeX, .985, z + 1.472, .158, .158, 1.447);
      decks.beam(steel, [x + end * .412, .875, z + .232], [x + end * .27, .875, z + .553], .106, .328);
      decks.box(carbon, x + end * .277, .384, z + .122, .415, .024, .071);
    }

    // A flanged pump with an inspection cap and a guarded impeller.
    const h = z + .795;
    decks.drum(iron, x, 1.154, h, .511, .99, true);
    decks.drum(circuit, x, .665, h, .539, .181, true);
    decks.drum(steel, x, .561, h, .466, .082, true);
    decks.drum(carbon, x, .513, h, .354, .055, true);
    decks.drum(slate, x, .456, h, .179, .123, true);
    if (decks.near) {
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6, u = Math.sin(angle), v = Math.cos(angle);
        decks.box(steel, x + u * .26, .458, h + v * .26, .039, .081, .191, angle - .31);
        decks.add(iron, new CylinderGeometry(.031, .031, .042, 6).translate(x + u * .414, .509, h + v * .414));
      }
      decks.drum(brass, x, .392, h, .125, .035, true);
      decks.drum(iron, x, .374, h, .078, .023, true);
      decks.box(ivory, x, .356, h, .102, .014, .016, .48 * side);
      decks.beam(slate, [mid + side * 1.462, .506, z + .192], [mid + side * 1.451, .906, z + 2.394], .109, .132);
      for (const height of [.256, 2.294]) {
        decks.box(ochre, mid + side * 1.46, height < 1 ? .516 : .886, z + height, .147, .175, .141);
      }
    }
    decks.box(slate, mid + side * .208, 1.01, z + .894, .526, .218, .218);
    decks.box(circuit, mid + side * .345, 1.087, z + 1.667, .441, .147, .119);
  }

  decks.box(iron, mid, 1.237, z + 1.278, .387, .994, .962);
  decks.drum(steel, mid, .736, z + 1.667, .249, .219, true);
  decks.drum(carbon, mid, .624, z + 1.667, .216, .04, true);
  for (let i = -3; i <= 3; i++) {
    const a = i * .603;
    decks.box(i > 1 ? red : ivory, mid + .17 * Math.sin(a), .6, z + 1.667 + .17 * Math.cos(a), .023, .026, .049, a);
  }
  decks.box(ochre, mid + .033, .582, z + 1.717, .028, .055, .154, .59);
  decks.box(silver, mid, .566, z + 1.667, .057, .039, .057);
  decks.label('kPa', mid, .599, z + 1.574, .103, .044);
  if (decks.near) for (let i = -6; i < 6; i++) {
    const a = (i + .5) * .3015;
    decks.box(silver, mid + .181 * Math.sin(a), .6, z + 1.667 + .181 * Math.cos(a), .009, .017, .021, a);
  }
  decks.box(carbon, mid, .715, z + 1.289, .391, .122, .104);
  decks.label('BYPASS', mid, .649, z + 1.289, .282, .058);
  decks.drum(steel, mid, .594, z + .894, .073, .41, true);
  decks.add(red, new TorusGeometry(.227, .035, 5, 20).rotateX(Math.PI / 2).translate(mid, .41, z + .894));
  for (const side of sides) decks.box(steel, mid, .41, z + .894, .054, .05, .464, side * .785);
  decks.drum(iron, mid, .41, z + .894, .081, .127, true);
}

// Twin insulated busbars link the pump skid, service panel and shop. They
// stay on the rear wall when the overhead is cut away for deck inspection.
function distribution(decks: Section, z: number) {
  decks.box(carbon, 0, 1.792, z + 2.414, 4.173, .345, .305);
  for (const side of sides) {
    decks.box(side < 0 ? silver : enamel, 0, 1.611, z + 2.414 + side * .067, 4.21, .063, .073);
    const x = 1.445 * side;
    decks.box(iron, x, 1.815, z + 1.193, .798, .334, 2.217);
    decks.box(slate, x, 1.655, z + 1.395, .692, .063, 1.679);
    decks.box(carbon, x, 1.612, z + 2.073, .617, .031, .196);
    decks.label(side < 0 ? 'PUMP BUS' : 'SHOP BUS', x, 1.593, z + 2.073, .477, .095);
    for (const edge of sides) decks.box(steel, x + edge * .308, 1.603, z + 2.414, .077, .094, .295);
    for (let i = 0; i < 3; i++) {
      const h = z + 1.767 - i * .365;
      decks.box(carbon, x, 1.619, h, .599, .047, .289);
      decks.box(i ? steel : ochre, x - .127, 1.592, h, .239, .049, .14);
      if (decks.near) {
        decks.box(iron, x - .127, 1.576, h, .18, .027, .057);
        decks.box(ice, x + .159, 1.59, h + .056, .155, .011, .025);
        decks.box(teal, x + .159, 1.59, h - .034, .155, .011, .041);
      }
    }
    if (decks.near) {
      decks.box(carbon, x, 1.616, z + .711, .603, .032, .19);
      const vents = Array.from({ length: 9 }, (_, i) => [x + (i - 4) * .061, z + .712, .023, .141]);
      inlays(decks, steel, vents, 'xz', 1.598);
    }
  }

  const display = z + 1.572;
  decks.box(iron, 0, 1.793, display, 2.097, .391, 1.403);
  decks.box(glass, 0, 1.595, display + .046, 1.953, .037, 1.214);
  if (decks.near) {
    decks.display('reactor', 0, 1.572, display + .046, 1.896, 1.18);
    decks.label('DRIVE SERVICE', -.585, 1.593, display - .629, .64, .079);
    for (let i = 0; i < 3; i++) decks.box(i ? steel : teal, .567 + .122 * i, 1.587, display - .629, .09, .029, .052);
  } else {
    for (let i = 0; i < 5; i++) {
      const h = .475 + .196 * Math.sin(2 * i);
      decks.box(i === 2 ? warm : teal, -.566 + i * .191, 1.577, display - .292 + h / 2, .134, .026, h);
      decks.box(ice, .592, 1.577, display - .199 + i * .145, .293, .026, .037);
    }
  }

  // The return plenum sits behind the console, clear of a standing operator.
  decks.box(carbon, 0, 1.845, z + .469, 2.11, .281, .854);
  const grates = Array.from({ length: 8 }, (_, i) => [0, z + .166 + i * .081, 1.919, .042]);
  inlays(decks, slate, grates, 'xz', 1.702);
  decks.box(steel, 0, 1.719, z + .854, 2.095, .305, .059);
}

function machineShop(decks: Section, z: number) {
  const pipe = (paint: number, x: number, y: number, h: number, r: number, length: number) =>
    decks.add(paint, new CylinderGeometry(r, r, length, 12).rotateZ(Math.PI / 2).translate(x, y, z + h));
  // A lipped steel worktop ties the drawers and tool board together.
  decks.box(carbon, 3.55, 1.13, z + .463, 2.98, 1.22, .926);
  decks.box(silver, 3.55, 1.1, z + .96, 3.12, 1.36, .105);
  decks.box(steel, 3.55, 1.591, z + 1.054, 3.095, .073, .111);
  decks.box(iron, 3.55, 1.76, z + 1.72, 3.02, .249, 1.46);
  decks.box(slate, 3.55, 1.5, z + 2.45, 3.08, .72, .14);
  decks.box(warm, 3.55, 1.17, z + 2.376, 2.81, .072, .036);
  decks.box(enamel, 3.55, 1.135, z + 2.457, 3.041, .037, .108);
  decks.label('MACHINE SHOP', 2.55, 1.113, z + 2.457, .744, .08);
  for (const x of [2.6, 3.55, 4.5]) {
    for (const h of [.32, .69]) {
      decks.box(x < 3 ? rust : decks.near ? 0x607c8e : slate, x, .5, z + h, .88, .11, .32);
      decks.box(iron, x, .438, z + h + .053, .65, .032, .098);
      decks.box(silver, x, .407, z + h + .067, .56, .041, .05);
      if (decks.near) {
        const labels = x < 3 ? ['TAPS', 'BITS'] : x < 4 ? ['DIES', 'JAWS'] : ['SEALS', 'RINGS'];
        decks.box(rubber, x - .245, .43, z + h - .065, .211, .05, .066);
        decks.label(labels[h < .5 ? 0 : 1], x - .245, .402, z + h - .065, .177, .043);
      } else decks.box(x < 3 ? ochre : ivory, x - .27, .43, z + h - .065, .15, .05, .066);
    }
  }
  // Pillar drill bolted through the bench. The quill lines up with the slotted bed.
  decks.box(iron, 2.5, .98, z + 1.06, .67, 1.04, .104);
  decks.drum(steel, 2.5, 1.26, z + 1.58, .094, 1.02);
  decks.box(slate, 2.5, .954, z + 1.315, .522, .784, .096);
  for (const side of sides) decks.box(carbon, 2.5 + .125 * side, .757, z + 1.365, .045, .34, .023);
  decks.soft(rust, 2.5, 1.12, z + 2.006, .503, .965, .307, .066);
  decks.soft(ochre, 2.5, 1.12, z + 2.172, .555, 1.02, .086, .035);
  decks.box(carbon, 2.5, .622, z + 2.027, .31, .079, .129);
  decks.box(red, 2.5, .578, z + 2.027, .093, .027, .082);
  decks.drum(iron, 2.5, .757, z + 1.78, .1, .16);
  decks.drum(silver, 2.5, .757, z + 1.58, .028, .261);
  decks.beam(silver, [2.32, .86, z + 1.985], [2.134, .63, z + 1.727], .043);
  decks.soft(red, 2.134, .63, z + 1.727, .098, .098, .098, .043);
  if (decks.near) {
    decks.drum(steel, 2.5, .757, z + 1.709, .093, .038);
    decks.add(iron, new CylinderGeometry(.082, .037, .073, 10).rotateX(Math.PI / 2).translate(2.5, .757, z + 1.656));
    for (const side of sides) decks.add(steel, new CylinderGeometry(.032, .032, .026, 6)
      .rotateX(Math.PI / 2).translate(2.5 + .244 * side, .535, z + 1.123));
  }
  // Leave a gap behind the gripper. Keep each spanner captive in coast.
  decks.box(slate, 3.944, 1.58, z + 1.99, 1.991, .16, .084);
  const tools = [3.103, 3.754, 4.079, 4.404, 4.729];
  for (const [i, x] of tools.entries()) {
    const length = .458 + i * .031;
    if (decks.near) decks.box(ochre, x, 1.461, z + 1.925, .112, .142, .037);
    decks.box(silver, x, 1.47, z + 1.99 - length / 2, .059, .081, length);
    decks.box(steel, x, 1.47, z + 1.986, .155, .104, .095, -.21);
    for (const end of sides) decks.box(steel, x + end * .051 - .017, 1.47,
      z + 2.06 + end * .011, .049, .091, .089, -.21);
    decks.box(i < 2 ? red : slate, x, 1.47, z + 2.04 - length, .078, .094, .159);
  }

  // The clamped pump coupling matches the access cap on the port skid.
  decks.drum(iron, 3.38, .78, z + 1.074, .29, .135);
  decks.soft(rust, 3.38, .79, z + 1.24, .71, .41, .214, .048);
  for (const x of [3.14, 3.62]) {
    decks.box(steel, x, .79, z + 1.37, .152, .44, .178);
    decks.box(silver, x, .79, z + 1.47, .185, .46, .057);
  }
  if (decks.near) {
    decks.drum(blue, 3.38, .792, z + 1.489, .1475, .457, true);
    decks.drum(brass, 3.38, .545, z + 1.489, .125, .046, true);
    decks.drum(silver, 3.38, .479, z + 1.489, .055, .102, true);
    decks.box(iron, 3.38, .426, z + 1.489, .064, .012, .015, .48);
    pipe(silver, 3.83, .79, 1.23, .036, .29);
    decks.drum(steel, 3.94, .79, z + 1.23, .024, .36);
  } else {
    decks.box(silver, 3.83, .79, z + 1.23, .29, .063, .063);
    decks.box(steel, 3.94, .79, z + 1.23, .065, .062, .36);
  }
  // Swing lamp above the field kit, with the service arm free to pivot beside it.
  const lampBase = decks.near ? 4.76 : 4.59;
  decks.box(iron, lampBase, .67, z + 1.052, .281, .31, .083);
  decks.beam(red, [lampBase, .67, z + 1], [4.85, .67, z + 1.85], .104, .11);
  decks.beam(rust, [4.85, .67, z + 1.85], [4.381, .67, z + 2.29], .096, .093);
  decks.drum(steel, 4.85, .67, z + 1.85, .103, .19, true);
  decks.box(iron, 4.348, .67, z + 2.25, .52, .34, .16, .37);
  decks.box(warm, 4.313, .655, z + 2.16, .43, .315, .055, .37);
  if (!decks.near) return;

  for (const x of [2.595, 4.349]) {
    decks.box(iron, x, 1.5, z + 2.524, .933, .514, .022);
    decks.box(steel, x, 1.5, z + 2.535, .875, .459, .014);
    decks.box(iron, x, 1.419, z + 2.543, .316, .087, .009);
    decks.box(ochre, x, 1.419, z + 2.553, .232, .029, .024);
  }

  // Open field kit. Drivers and a sliding caliper clip into the lid, with
  // a torch and short lengths of tubing in separate recesses in the foam.
  const kit = 4.28;
  decks.soft(rubber, kit, .635, z + 1.093, .5, .33, .16, .022);
  decks.soft(rubber, kit, .795, z + 1.33, .5, .06, .33, .019);
  decks.box(carbon, kit, .76, z + 1.332, .452, .014, .288);
  decks.box(iron, kit, .635, z + 1.174, .454, .28, .012);
  decks.label('KITE 09', kit, .467, z + 1.096, .194, .047);
  for (const side of sides) {
    const x = kit + side * .178;
    decks.box(steel, x, .461, z + 1.119, .047, .023, .09);
    decks.box(enamel, x, .445, z + 1.102, .035, .012, .052);
    decks.box(iron, x, .763, z + 1.175, .083, .041, .04);
    decks.box(carbon, kit, .637 + side * .063, z + 1.181, .421, .089, .009);
  }
  for (let i = 0; i < 4; i++) {
    const x = kit - .181 + i * .061, length = .141 - i * .017;
    decks.drum(i < 2 ? enamel : ochre, x, .732, z + 1.405, .021, .096);
    decks.add(silver, new CylinderGeometry(.006, .006, length, 6)
      .rotateX(Math.PI / 2).translate(x, .732, z + 1.359 - length / 2));
    decks.box(rubber, x, .72, z + 1.375, .049, .036, .027);
  }
  decks.box(silver, kit + .127, .741, z + 1.331, .024, .027, .25);
  for (const h of [1.385, 1.448]) {
    decks.box(silver, kit + .112, .734, z + h, .133, .021, .013);
    decks.box(steel, kit + .127, .722, z + h, .059, .033, .028);
  }
  pipe(blue, kit - .059, .576, 1.208, .034, .231);
  pipe(brass, kit + .095, .576, 1.208, .024, .106);
  pipe(steel, kit + .162, .576, 1.208, .016, .046);
  for (const y of [.68, .716]) pipe(silver, kit, y, 1.195, .016, .319);
  for (const dx of [-.114, .031]) decks.box(rubber, kit + dx, .642, z + 1.218, .019, .208, .056);

  // The rotary carriage is cantilevered from the tool board so it stays
  // supported with the deck roof off. Its gripper parks above the workpiece.
  decks.box(slate, 3.38, 1.023, z + 2.591, .344, 1.448, .162);
  decks.box(ochre, 3.38, 1.023, z + 2.677, .104, 1.448, .018);
  decks.drum(iron, 3.38, .525, z + 2.493, .203, .117);
  decks.drum(steel, 3.38, .525, z + 2.422, .156, .041);
  for (const side of sides) {
    const y = .525 + side * .078;
    decks.beam(silver, [3.38, y, z + 2.355], [3.778, y, z + 2.127], .084, .043);
    decks.beam(steel, [3.778, y, z + 2.127], [3.38, y, z + 1.92], .072, .043);
    const x = 3.38 + side * .055;
    decks.beam(steel, [x, .525, z + 1.89], [x + side * .058, .525, z + 1.794], .037, .057);
    decks.box(rubber, x + side * .058, .525, z + 1.768, .041, .069, .061);
  }
  decks.beam(rubber, [3.442, .525, z + 2.204], [3.71, .525, z + 2.127], .052);
  decks.beam(enamel, [3.38, .525, z + 2.355], [3.442, .525, z + 2.204], .039);
  for (const [x, h] of [[3.38, 2.355], [3.778, 2.127], [3.38, 1.92]]) {
    decks.drum(slate, x, .525, z + h, .091, .221, true);
    decks.drum(ochre, x, .407, z + h, .053, .024, true);
  }
}

export function engineRoom(decks: Section, z: number) {
  coolantSkid(decks, z);
  distribution(decks, z);
  machineShop(decks, z);
  if (!decks.near) return;
  for (const side of sides) {
    const x = 3.56 * side;
    inlays(decks, carbon, [[x, .203, 3.103, .186]], 'xy', z + .004);
    inlays(decks, ochre, [[x, .143, 3.017, .024]], 'xy', z + .006);
    decks.label(side < 0 ? 'COOLANT SERVICE' : 'MACHINE SHOP', x, .219, z + .007, .957, .093, 0, -Math.PI / 2);
  }
}
