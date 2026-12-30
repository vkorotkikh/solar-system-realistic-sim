import { box, cable, cyl, group, label, tube } from './kit.mjs';

const across = [0, 0, Math.PI / 2];
const forward = [Math.PI / 2, 0, 0];
const sides = [-1, 1];

function blanket(parent) {
  const mat = group(parent, 'Pinned photovoltaic blanket · 20 m²');
  box(mat, 'graphite', [1, .016, 20], [0, .042, -10]);
  // Give each metre of flexible cells its own UV coverage.
  for (let i = 0; i < 20; i++) {
    box(mat, 'solar', [.95, .008, .985], [0, .054, -.5 - i]);
    box(mat, 'silver', [.95, .003, .006], [0, .051, -.005 - i]);
  }
  box(mat, 'silver', [.006, .002, 20], [0, .059, -10]);
  for (const side of sides) {
    box(mat, 'gold', [.005, .002, 20], [.455 * side, .059, -10]);
    box(mat, 'steel', [.003, .002, 20], [.23 * side, .059, -10]);
    const rail = group(mat, 'Folding edge rail', [.477 * side, 0, 0]);
    for (let i = 0; i < 10; i++) {
      box(rail, 'silver', [.04, .037, 1.965], [0, .043, -1 - 2 * i]);
      if (i) {
        cyl(rail, 'steel', .024, .04, [0, .043, -2 * i], across, 10);
        cyl(rail, 'gold', .012, .046, [0, .043, -2 * i], across, 8);
      }
    }
    for (let i = 0; i <= 10; i++) {
      const z = i === 10 ? -19.91 : -.09 - 2 * i;
      box(rail, 'orange', [.052, .012, .108], [-.008 * side, .067, z]);
      cyl(rail, 'titanium', .012, .08, [0, .04, z], null, 8);
      cyl(rail, 'graphite', .018, .014, [0, .084, z], null, 6);
    }
  }
  box(mat, 'silver', [1, .052, .042], [0, .045, -19.976]);
  for (const side of sides) {
    box(mat, 'orange', [.1, .062, .048], [side * .372, .045, -19.976]);
  }
}

function cassette(parent, id) {
  const sled = group(parent, 'Battery sled and pay-out drum', [0, 0, .42]);
  for (const side of sides) {
    const z = side * .249;
    box(sled, 'silver', [1.21, .055, .085], [0, .224, z], .008);
    for (const x of [-.46, .46]) {
      box(sled, 'steel', [.12, .114, .05], [x, .157, z]);
      cyl(sled, 'rubber', .1, .069, [x, .10, z + side * .048], forward, 20);
      cyl(sled, 'silver', .065, .074, [x, .10, z + side * .048], forward, 16);
      cyl(sled, 'graphite', .04, .083, [x, .10, z + side * .048], forward, 12);
      cyl(sled, 'orange', .022, .091, [x, .10, z + side * .048], forward, 6);
    }
    box(sled, 'titanium', [.067, .064, .639], [side * .55, .216, 0]);
    for (const x of [-.572, .572]) {
      cyl(sled, 'steel', .042, .016, [x, .008, z], null, 10, .034);
      cyl(sled, 'silver', .013, .201, [x, .114, z], null, 10);
      cyl(sled, 'orange', .023, .066, [x, .166, z], null, 8);
    }
  }

  const pack = group(sled, 'Insulated 5 kWh pack', [0, 0, .158]);
  box(pack, 'white', [1.145, .265, .357], [0, .379, 0], .031);
  box(pack, 'graphite', [1.15, .039, .365], [0, .501, 0], .014);
  box(pack, 'white', [1.156, .075, .373], [0, .553, 0], .022);
  box(pack, 'steel', [.45, .009, .203], [0, .59, 0]);
  for (let i = -6; i <= 6; i++) {
    box(pack, 'silver', [.018, .01, .184], [.033 * i, .595, 0]);
  }
  for (const side of sides) {
    const x = .494 * side;
    box(pack, 'orange', [.082, .333, .387], [x, .431, 0], .012);
    box(pack, 'steel', [.058, .099, .024], [x, .464, .195]);
    box(pack, 'silver', [.038, .06, .026], [x, .449, .206]);
    box(pack, 'graphite', [.012, .094, .215], [side * .572, .381, 0], .005);
    tube(pack, 'silver', [side * .591, .381, -.087], [side * .591, .381, .087], .012);
    for (const z of [-.12, .12]) {
      cyl(pack, 'steel', .014, .01, [x, .595, z], null, 6);
      cyl(pack, 'steel', .021, .034, [side * .578, .381, z * .68], across, 8);
    }
  }
  box(pack, 'graphite', [.249, .154, .024], [.292, .372, .178], .009);
  for (const x of [.238, .345]) {
    cyl(pack, 'teal', .043, .032, [x, .376, .2], forward, 16);
    cyl(pack, 'black', .031, .03, [x, .376, .208], forward, 12);
    for (const dx of [-.011, .011]) {
      cyl(pack, 'gold', .006, .014, [x + dx, .376, .224], forward, 8);
    }
  }
  label(pack, 'PV 0' + id + '   /   5 kWh', .423, .076, [-.092, .395, .18]);
  box(pack, 'graphite', [.07, .117, .01], [-.38, .39, .179]);
  for (let i = 0; i < 4; i++) {
    box(pack, i === 3 ? 'steel' : 'indicator', [.043, .012, .005], [-.38, .354 + i * .024, .186]);
  }

  const drum = group(sled, 'Blanket roller and terminal leads', [0, 0, -.176]);
  cyl(drum, 'blue', .078, 1.04, [0, .353, 0], across, 24);
  cyl(drum, 'silver', .039, 1.25, [0, .353, 0], across, 12);
  // Route the tail over the rear axle and down to the first row of cells.
  box(drum, 'blue', [1, .011, .126], [0, .272, -.062]);
  box(drum, 'blue', [1, .011, .26], [0, .162, -.186], 0, [-1.065, 0, 0]);
  cyl(drum, 'silver', .032, 1.08, [0, .236, -.107], across, 12);
  for (const side of sides) {
    const x = side * .54;
    box(drum, 'steel', [.042, .21, .12], [x, .302, 0], .012);
    tube(drum, 'silver', [x, .313, 0], [x, .236, -.107], .02);
    cyl(drum, 'silver', .108, .026, [side * .514, .353, 0], across, 18);
    cyl(drum, 'orange', .084, .032, [side * .577, .353, 0], across, 16);
    cyl(drum, 'orange', .082, .052, [side * .35, .353, 0], across, 18);
    box(drum, 'graphite', [.039, .03, .056], [side * .454, .066, -.273]);
    cable(drum, 'orange', [[side * .454, .066, -.273], [side * .474, .15, -.227],
      [side * .475, .303, -.147], [side * .449, .456, -.068],
      [side * .444, .489, .023], [side * .429, .415, .17]], .012);
    cyl(drum, 'steel', .024, .044, [side * .429, .415, .144], forward, 10);
  }
}

export function array() {
  const root = group(null, 'Twin solar field');
  for (const side of sides) {
    const id = side < 0 ? 1 : 2;
    const lane = group(root, 'Solar cassette ' + id, [.75 * side, 0, 0]);
    blanket(lane);
    cassette(lane, id);
  }
  return root;
}

export function beacon() {
  const root = group(null, 'Ranging beacon');
  const stand = group(root, 'Folding survey tripod');
  cyl(stand, 'graphite', .043, .475, [0, .499, 0], null, 16);
  cyl(stand, 'silver', .066, .055, [0, .314, 0], null, 12);
  cyl(stand, 'orange', .112, .077, [0, .719, 0], null, 12, .091);
  for (let i = 0; i < 3; i++) {
    const leg = group(stand, 'Telescoping leg ' + (i + 1), [0, 0, 0], [0, Math.PI * (1 + i * 2 / 3), 0]);
    cyl(leg, 'steel', .068, .02, [0, .01, .472], null, 10, .059);
    cyl(leg, 'silver', .035, .039, [0, .039, .472], null, 10);
    tube(leg, 'steel', [0, .049, .472], [0, .411, .261], .019);
    tube(leg, 'silver', [0, .313, .318], [0, .517, .201], .026);
    tube(leg, 'orange', [0, .294, .329], [0, .341, .301], .034);
    tube(leg, 'graphite', [0, .314, .049], [0, .314, .315], .011);
    for (const side of sides) {
      tube(leg, 'white', [side * .018, .359, .29], [side * .034, .713, .085], .016);
    }
    cyl(leg, 'graphite', .034, .103, [0, .71, .096], across, 12);
    cyl(leg, 'silver', .018, .115, [0, .71, .096], across, 6);
  }

  const mast = group(root, 'Instrument mast');
  cyl(mast, 'silver', .041, .475, [0, .991, 0], null, 16);
  cyl(mast, 'graphite', .029, .237, [0, 1.302, 0], null, 16);
  for (const y of [.778, 1.174, 1.218]) cyl(mast, 'orange', .049, .024, [0, y, 0], null, 16);
  box(mast, 'white', [.19, .236, .116], [0, .926, .079], .023);
  box(mast, 'graphite', [.138, .087, .008], [0, .953, .137], .004);
  for (const side of sides) {
    box(mast, 'white', [.066, .04, .002], [side * .033, .953 + side * .02, .142]);
  }
  label(mast, 'ARC  /  R1', .127, .027, [0, .862, .139]);
  cable(mast, 'orange', [[.046, 1.032, .067], [.075, 1.108, .039], [.061, 1.199, 0],
    [.053, 1.305, -.022], [.07, 1.397, -.029]], .007);
  cyl(mast, 'steel', .015, .048, [.046, 1.051, .067], null, 10);

  const head = group(root, 'Omnidirectional ranging head', [0, 1.46, 0]);
  cyl(head, 'white', .049, .064, [0, -.074, 0], null, 24, .113);
  cyl(head, 'graphite', .108, .089, [0, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const sensor = group(head, 'Optical port', [0, 0, 0], [0, i * Math.PI / 4, 0]);
    cyl(sensor, 'steel', .029, .014, [0, 0, .11], forward, 12);
    cyl(sensor, 'glass', .022, .009, [0, 0, .118], forward, 16);
    cyl(sensor, 'indicator', .006, .003, [0, 0, .123], forward, 8);
  }
  cyl(head, 'orange', .113, .017, [0, .05, 0]);
  cyl(head, 'white', .122, .025, [0, .071, 0], null, 24, .11);
  cyl(head, 'teal', .064, .012, [0, .089, 0]);
  cyl(head, 'white', .062, .038, [0, .113, 0], null, 20, .045);
  return root;
}
