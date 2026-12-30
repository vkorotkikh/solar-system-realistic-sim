import { box, cable, cyl, group, label, tube } from './kit.mjs';

const across = [0, 0, Math.PI / 2];
const forward = [Math.PI / 2, 0, 0];
const sides = [-1, 1];
const height = .62;
const tilt = 8 * Math.PI / 180;
const railX = .485;

function trestle(parent, deck, z, direction) {
  const legs = group(parent, 'Folding trestle and ground anchors', [0, 0, z]);
  box(deck, 'titanium', [1, .031, .042], [0, -.024, z]);
  for (const side of sides) {
    // Project each rail hinge into the level frame of the feet.
    const x = side * railX * Math.cos(tilt);
    const y = height + side * railX * Math.sin(tilt);
    const foot = group(legs, 'Anchor shoe', [x, 0, 0]);
    box(foot, 'steel', [.144, .018, .105], [side * .024, .009, 0]);
    cyl(foot, 'titanium', .015, .042, [side * .072, .021, 0], null, 8);
    cyl(foot, 'orange', .023, .015, [side * .072, .044, 0], null, 6);
    cyl(foot, 'silver', .032, .05, [0, .04, 0], null, 8, .023);
    cyl(foot, 'graphite', .016, .245, [0, .18, 0], null, 8);
    cyl(foot, 'silver', .02, y - .218, [0, (y + .206) / 2, 0], null, 8);
    cyl(foot, 'orange', .026, .057, [0, .23, 0], null, 8);
    cyl(foot, 'steel', .012, .068, [0, .23, 0], across, 6);
    tube(foot, 'steel', [0, .23, 0], [0, y - .022, direction * .42], .011, 6);
    box(foot, 'titanium', [.041, .031, .06], [0, y - .024, direction * .42]);
    // Tension ties cross in separate planes behind the legs.
    tube(legs, 'silver', [x, .055, side * .01], [-x, 2 * height - y - .03, side * .01], .004, 5);
    cyl(deck, 'steel', .031, .046, [side * railX, 0, z], across, 10);
    cyl(deck, 'gold', .015, .058, [side * railX, 0, z], across, 6);
    box(deck, 'orange', [.051, .012, .106], [side * .479, .026, z]);
  }
}

function blanket(parent) {
  const deck = group(parent, 'Raised photovoltaic blanket · 20 m²', [0, height, 0], [0, 0, tilt]);
  box(deck, 'graphite', [1, .008, 20], [0, 0, -10]);
  // Give each metre of flexible cells its own UV coverage.
  for (let i = 0; i < 20; i++) {
    box(deck, 'solar', [.95, .004, .985], [0, .006, -.5 - i]);
    box(deck, 'silver', [.95, .003, .006], [0, .006, -.005 - i]);
  }
  box(deck, 'silver', [.006, .002, 20], [0, .009, -10]);
  for (const side of sides) {
    box(deck, 'gold', [.005, .002, 20], [.455 * side, .009, -10]);
    box(deck, 'steel', [.003, .002, 20], [.23 * side, .009, -10]);
    const rail = group(deck, 'Folding edge rail', [railX * side, 0, 0]);
    // Each two-metre span folds in half for the cassette.
    for (let i = 0; i < 10; i++) {
      const z = -1 - 2 * i;
      for (const offset of [-.5, .5]) box(rail, 'silver', [.036, .045, .968], [0, 0, z + offset]);
      box(rail, 'steel', [.042, .049, .084], [0, 0, z]);
      cyl(rail, 'titanium', .016, .052, [0, -.018, z], across, 8);
    }
    tube(rail, 'black', [-.04 * side, -.011, -.04], [-.04 * side, -.011, -19.97], .008, 8);
    box(rail, 'graphite', [.088, .052, .09], [-.045 * side, -.028, -.048]);
  }
  trestle(parent, deck, -.09, -1);
  for (let z = -2; z > -20; z -= 2) trestle(parent, deck, z, -1);
  trestle(parent, deck, -19.91, 1);
  for (const z of [-.024, -19.976]) {
    box(deck, 'silver', [1, .052, .042], [0, 0, z]);
    for (const side of sides) {
      box(deck, 'orange', [.1, .062, .048], [side * .35, 0, z]);
      cyl(deck, 'graphite', .012, .009, [side * .35, .034, z], null, 6);
    }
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
    cyl(pack, 'rubber', .036, .016, [x, .376, .218], forward, 12);
    box(pack, 'silver', [.043, .009, .008], [x, .376, .227]);
    cable(pack, 'black', [[x, .345, .217], [x, .304, .207], [x - .031, .314, .189]], .004);
  }
  label(pack, 'PV 0' + id + '   /   5 kWh', .423, .076, [-.092, .395, .18]);
  box(pack, 'graphite', [.07, .117, .01], [-.38, .39, .179]);
  for (let i = 0; i < 4; i++) {
    box(pack, i === 3 ? 'steel' : 'indicator', [.043, .012, .005], [-.38, .354 + i * .024, .186]);
  }
  const outlet = group(sled, 'Field power cable gland', [0, .19, .24], [.35, 0, 0]);
  cyl(outlet, 'graphite', .051, .067, [0, 0, .018], forward, 12);
  cyl(outlet, 'teal', .041, .018, [0, 0, .054], forward, 8);
  cyl(outlet, 'black', .028, .006, [0, 0, .064], forward, 12);

  const drum = group(sled, 'Blanket roller and terminal leads', [0, 0, -.176]);
  cyl(drum, 'blue', .078, 1.04, [0, .353, 0], across, 24);
  cyl(drum, 'silver', .039, 1.25, [0, .353, 0], across, 12);
  for (const side of sides) {
    const x = side * .54;
    box(drum, 'steel', [.042, .21, .12], [x, .302, 0], .012);
    cyl(drum, 'silver', .108, .026, [side * .514, .353, 0], across, 18);
    cyl(drum, 'orange', .084, .032, [side * .577, .353, 0], across, 16);
    cyl(drum, 'titanium', .062, .016, [side * .599, .353, 0], across, 8);
    cyl(drum, 'orange', .082, .052, [side * .35, .353, 0], across, 18);

    // The two take-up straps leave the reel tangent at different heights.
    const y = height + side * .35 * Math.sin(tilt);
    const rise = y - .353;
    const run = .268;
    const distance = Math.hypot(rise, run);
    const angle = Math.atan2(rise, run) - Math.asin(.082 / distance);
    const length = Math.sqrt(distance ** 2 - .082 ** 2);
    const strap = group(drum, 'Web tensioner', [side * .35, y, -run], [angle, 0, 0]);
    box(strap, 'orange', [.052, .005, length], [0, 0, length / 2]);
    box(strap, 'steel', [.075, .017, .065], [0, 0, .102]);
    box(strap, 'graphite', [.055, .012, .046], [0, .006, .102]);
    cyl(strap, 'silver', .009, .078, [0, .012, .102], across, 8);

    const lead = side * .44;
    const terminal = height + lead * Math.sin(tilt) - .03;
    cyl(drum, 'teal', .019, .038, [lead, terminal, -.242], forward, 8);
    cable(drum, side > 0 ? 'orange' : 'black', [[lead, terminal, -.242], [lead, terminal, -.187],
      [side * .449, .478, -.068], [side * .444, .473, .023], [side * .429, .415, .144]], .012);
    cyl(drum, 'rubber', .017, .047, [side * .429, .415, .122], forward, 10);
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
  cyl(stand, 'steel', .048, .031, [0, .268, 0], null, 12);
  cyl(stand, 'silver', .066, .055, [0, .314, 0], null, 12);
  cyl(stand, 'black', .05, .023, [0, .35, 0], null, 16);
  cyl(stand, 'silver', .089, .039, [0, .664, 0], null, 16, .106);
  cyl(stand, 'orange', .112, .077, [0, .719, 0], null, 12, .091);
  cyl(stand, 'graphite', .088, .019, [0, .765, 0], null, 16);
  for (let i = 0; i < 3; i++) {
    const leg = group(stand, 'Telescoping leg ' + (i + 1), [0, 0, 0], [0, Math.PI * (1 + i * 2 / 3), 0]);
    cyl(leg, 'steel', .068, .02, [0, .01, .472], null, 10, .059);
    cyl(leg, 'graphite', .045, .014, [0, .025, .472], null, 10);
    cyl(leg, 'silver', .035, .036, [0, .048, .472], null, 10, .025);
    cyl(leg, 'steel', .012, .077, [0, .049, .472], across, 8);
    tube(leg, 'steel', [0, .049, .472], [0, .411, .261], .019);
    tube(leg, 'graphite', [0, .064, .463], [0, .115, .434], .023);
    tube(leg, 'silver', [0, .313, .318], [0, .517, .201], .026);
    tube(leg, 'orange', [0, .294, .329], [0, .341, .301], .034);
    cyl(leg, 'graphite', .014, .082, [0, .314, .317], across, 8);
    cyl(leg, 'silver', .009, .091, [0, .314, .317], across, 6);
    box(leg, 'black', [.028, .078, .016], [0, .332, .343], .004, [-.526, 0, 0]);
    tube(leg, 'graphite', [0, .314, .049], [0, .314, .315], .011);
    tube(leg, 'steel', [0, .314, .063], [0, .314, .174], .015);
    cyl(leg, 'orange', .016, .048, [0, .314, .17], across, 8);
    for (const side of sides) {
      tube(leg, 'white', [side * .018, .359, .29], [side * .034, .713, .085], .016);
      tube(leg, 'graphite', [side * .031, .631, .132], [side * .033, .694, .096], .02);
      cyl(leg, 'gold', .015, .01, [side * .061, .71, .096], across, 6);
    }
    cyl(leg, 'titanium', .015, .089, [0, .479, .221], across, 8);
    cyl(leg, 'steel', .008, .097, [0, .479, .221], across, 6);
    cyl(leg, 'graphite', .034, .103, [0, .71, .096], across, 12);
    cyl(leg, 'silver', .018, .115, [0, .71, .096], across, 6);
  }

  const mast = group(root, 'Instrument mast');
  cyl(mast, 'silver', .041, .475, [0, .991, 0], null, 16);
  cyl(mast, 'graphite', .029, .237, [0, 1.302, 0], null, 16);
  for (const y of [.778, 1.174, 1.218]) cyl(mast, 'orange', .049, .024, [0, y, 0], null, 16);
  for (let i = 0; i < 6; i++) {
    box(mast, 'graphite', [i % 3 ? .015 : .029, .004, .004], [0, 1.06 + i * .017, .041]);
  }
  cyl(mast, 'steel', .014, .079, [0, 1.195, -.041], across, 8);
  box(mast, 'graphite', [.029, .082, .017], [-.038, 1.161, -.05], .005);
  box(mast, 'white', [.19, .236, .116], [0, .926, .079], .023);
  box(mast, 'graphite', [.192, .238, .021], [0, .926, .077], .009);
  box(mast, 'graphite', [.138, .087, .008], [0, .953, .137], .004);
  for (const side of sides) {
    box(mast, 'white', [.066, .04, .002], [side * .033, .953 + side * .02, .142]);
    for (const y of [.837, 1.015]) cyl(mast, 'steel', .006, .005, [side * .068, y, .137], forward, 6);
  }
  box(mast, 'teal', [.042, .009, .006], [0, .891, .139]);
  box(mast, 'indicator', [.016, .005, .007], [0, .891, .14]);
  label(mast, 'ARC  /  R1', .127, .027, [0, .862, .139]);
  cable(mast, 'orange', [[.046, 1.032, .067], [.075, 1.108, .039], [.061, 1.199, 0],
    [.053, 1.305, -.022], [.07, 1.397, -.029]], .007);
  cyl(mast, 'steel', .015, .048, [.046, 1.051, .067], null, 10);

  const head = group(root, 'Omnidirectional ranging head', [0, 1.46, 0]);
  cyl(head, 'steel', .048, .024, [0, -.114, 0], null, 16);
  cyl(head, 'white', .049, .064, [0, -.074, 0], null, 24, .113);
  cyl(head, 'graphite', .108, .089, [0, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const sensor = group(head, 'Optical port', [0, 0, 0], [0, i * Math.PI / 4, 0]);
    cyl(sensor, 'silver', .031, .013, [0, 0, .11], forward, 16);
    cyl(sensor, 'black', .027, .012, [0, 0, .121], forward, 16);
    cyl(sensor, 'glass', .022, .007, [0, 0, .129], forward, 16, .019);
    cyl(sensor, 'indicator', .006, .003, [0, 0, .133], forward, 8);
    box(sensor, 'steel', [.062, .006, .036], [0, .035, .12]);
    cyl(sensor, 'steel', .006, .006, [0, .085, .093], null, 6);
  }
  cyl(head, 'orange', .113, .017, [0, .05, 0]);
  cyl(head, 'white', .122, .025, [0, .071, 0], null, 24, .11);
  cyl(head, 'teal', .064, .012, [0, .089, 0]);
  cyl(head, 'white', .062, .038, [0, .113, 0], null, 20, .045);
  return root;
}
