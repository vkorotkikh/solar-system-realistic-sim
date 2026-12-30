import { Group, Mesh, RingGeometry } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1, 1];
export const remotePadRadius = .9;

function station(parent, name, x, y, z) {
  const part = new Group();
  part.name = name;
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function bearing(g, finish, x, y, z, radius, height, top = radius) {
  return drum(g, finish, x, y, z, radius, height, 16, top).rotateX(-Math.PI / 2);
}

// Three cassettes across the transom, each with two covered launch tubes.
// The mounting skirt follows the aft bevel without blocking the stern jets.
function launchers(g) {
  // In the side elevation the bank rakes toward the bow by roughly
  // one unit for five of rise. Pitch the lids and casing together.
  const rack = station(g, 'Aft rocket tubes', 0, 1.55, 1.08);
  rack.rotation.x = 12 * Math.PI/180;
  rack.scale.z = .93;
  loft(rack, 'slate', [
    [-.99,0,.46,2.16,.48,.11],[-.81,0,.91,2.39,.93,.18],
    [.68,0,.91,2.39,.93,.18],[.93,0,.72,2.17,.74,.16],
  ]);
  block(rack, 'black', 0, 1.845, 0, 4.55, .088, 1.52);
  for (const s of sides) {
    block(rack, 'black', s * 2.389, .84, 0, .028, .971, 1.225);
    for (let i = -2; i <= 2; i++) block(rack, 'steel', s * 2.409, .84 + i * .182, 0, .05, .108, 1.09);
  }
  for (const x of [-1.46, 0, 1.46]) {
    const pair = station(rack, 'Twin canister', x, 1.87, 0);
    loft(pair, 'steel', [
      [-.736,0,.133,.696,.165,.106],[.736,0,.133,.696,.165,.106],
    ]);
    block(pair, 'black', 0, .305, 0, 1.216, .064, 1.324);
    for (const s of sides) {
      const axis = s * .286;
      block(pair, 'plate', axis, .343, 0, .516, .082, 1.194);
      block(pair, 'slate', axis, .388, 0, .405, .025, 1.08);
      block(pair, 'oxide', axis, .405, -.423, .26, .014, .056);
      block(pair, 'black', 0, .07, s * .788, 1.11, .17, .142);
      block(pair, 'plate', 0, .068, s * .865, .76, .088, .033);
    }
  }
}

// The asymmetric aft instrument pack folds into a low saddle for docking.
// Rotate its long axis across the roof and point the optics up and aft.
function array(g, open) {
  const base = station(g, 'Aft optical array', 0, 3.99, 4.15);
  bearing(base, 'black', 0, .055, 0, .766, .123);
  bearing(base, 'steel', 0, .149, 0, .66, .084, .57);
  const yoke = station(base, 'Azimuth bearing', 0, .19, 0);
  yoke.rotation.y = Math.PI / 6;
  const rise = open ? 1.466 : .303;
  block(yoke, 'steel', 0, .022, .109, 1.124, .086, 1.32);
  for (const s of sides) {
    const x = s * .414;
    block(yoke, 'slate', x, rise / 2, 0, .199, rise, .43);
    block(yoke, 'plate', x + s * .101, rise * .45, 0, .039, rise * .822, .351);
    if (open) block(yoke, 'steel', x, .517, .377, .188, 1.196, .17).rotation.x = -.459;
    drum(yoke, 'steel', x, rise, 0, .205, .27, 12).rotateY(Math.PI / 2);
  }
  const head = station(yoke, 'Optical head', 0, rise, 0);
  head.scale.setScalar(1.19);
  if (open) head.rotation.x = .4;
  loft(head, 'slate', [
    [-.744,0,.062,.827,.294,.096],[.616,0,.062,.877,.283,.102],
  ]);
  for (const s of sides) {
    const x = s * .851;
    block(head, 'black', x, .072, 0, .084, .526, 1.247);
    block(head, 'steel', x, .085, -.289, .14, .427, .525);
    block(head, 'plate', x, .085, .292, .14, .427, .531);
    block(head, 'steel', 0, .383, s * .502, 1.382, .058, .173);
    block(head, 'black', x + s * .08, .081, -.289, .027, .206, .373);
    block(head, 'oxide', x + s * .077, .184, .293, .019, .044, .434);
    for (let i = -1; i <= 1; i++) block(head, 'steel', x + s * .102, .075, -.29 + .085 * i, .033, .151, .045);
    block(head, 'plate', s * .426, .063, .634, .69, .335, .059);
  }
  for (const [x, r] of [[-.538,.163],[-.11,.173],[.407,.239]]) {
    drum(head, 'steel', x, .053, -.764, r, .135, 12);
    drum(head, 'black', x, .053, -.842, r * .83, .038, 12);
    drum(head, 'ion', x, .053, -.867, r * .41, .021, 12);
  }
  for (let i = -2; i <= 2; i++) block(head, 'black', i * .23, .368, 0, .122, .035, .642);
}

function access(g) {
  const hatch = station(g, 'Roof access hatch', 0, 3.99, 7.22);
  block(hatch, 'black', 0, .017, 0, 2.39, .052, 2.22);
  block(hatch, 'plate', 0, .061, 0, 2.256, .053, 2.088);
  block(hatch, 'slate', 0, .095, 0, 2.088, .031, 1.925);
  for (const s of sides) {
    block(hatch, 'black', s * .915, .113, 0, .259, .036, .519);
    block(hatch, 'edge', s * .915, .151, 0, .117, .055, .31);
    block(hatch, 'steel', s * .397, .122, 0, .767, .025, 1.641);
    for (const t of sides) {
      drum(hatch, 'steel', s * .716, .102, t * 1.044, .068, .356, 8).rotateY(Math.PI / 2);
    }
  }

  for (const s of sides) {
    const cheek = station(g, 'Flight deck cheek', s * 2.645, 3.32, 6.045);
    cheek.rotation.z = s * Math.atan2(1.01, 1.34);
    block(cheek, 'black', 0, 0, 0, .036, .971, 6.66);
    for (const z of [-2.2,0,2.2]) block(cheek, 'slate', s * .021, 0, z, .039, .89, 2.165);
    for (const z of [10.066, 11.532]) {
      const box = station(g, 'Side equipment locker', s * 2.499, 3.145, z);
      block(box, 'slate', 0, 0, 0, 1.113, 1.776, 1.405);
      block(box, 'steel', s * .549, 0, 0, .033, 1.284, 1.253);
      for (let i = -2; i <= 2; i++) block(box, 'slate', s * .569, .032, .231*i, .029, .662, .163);
      block(box, 'steel', 0, .921, 0, 1.103, .092, 1.366);
      block(box, 'black', 0, .979, 0, .881, .028, 1.126);
      for (const t of sides) {
        block(box, 'plate', 0, 1.01, 0, .106, .044, 1.32).rotation.y = t * .631;
        block(box, 'black', s * .575, t * .538, 0, .042, .083, 1.104);
      }
      block(box, 'steel', 0, 1.038, 0, .62, .077, .529);
    }
  }

  const cap = station(g, 'Dorsal coupling', 0, 3.99, 9.895);
  bearing(cap, 'black', 0, .027, 0, .743, .083);
  bearing(cap, 'steel', 0, .111, 0, .63, .099, .508);
  block(cap, 'plate', 0, .157, 0, 1.754, .12, .428);
  bearing(cap, 'slate', 0, .199, 0, .413, .137);
  block(cap, 'oxide', 0, .273, 0, .504, .018, .102);

  const cluster = station(g, 'Inclined tube cluster', -.407, 4.041, 11.446);
  block(cluster, 'black', 0, 0, 0, 1.276, .129, 1.208);
  for (const s of sides) for (const t of sides) {
    const tube = station(cluster, 'Capped tube', s * .263, .399 - t * .102, t * .25);
    tube.rotation.x = .936;
    bearing(tube, 'steel', 0, 0, 0, .192, 1.102);
    bearing(tube, 'black', 0, .444, 0, .21, .091);
    bearing(tube, 'plate', 0, .572, 0, .174, .055, .145);
  }
}

// The antenna sits on the starboard deck and sweeps forward. Its flexible
// tip clears the flight deck when the heel pivots down into the clips.
function antenna(g, open) {
  const base = station(g, 'Whip antenna', 4.7, 1.55, 4.4);
  loft(base, 'slate', [
    [-.563,0,.152,.325,.181,.092],[.493,0,.201,.31,.217,.077],
  ]);
  drum(base, 'steel', 0, .422, 0, .191, .448, 12).rotateY(Math.PI / 2);
  const pole = station(base, 'Spring mount', 0, .422, 0);
  const span = 7.8;
  pole.rotation.x = open ? -.628 : 0;
  const bend = t => open ? 2.08 * t * (1 - t) : 0;
  const radius = t => .076 - .052 * t;
  for (let i = 0; i < 8; i++) {
    const a = i / 8, b = (i + 1) / 8;
    const dy = bend(b) - bend(a), dz = span * (b - a);
    const section = drum(pole, 'black', 0, (bend(a) + bend(b)) / 2, span * (a + b) / 2,
      radius(a), Math.hypot(dy, dz) + .01, 8, radius(b));
    section.rotation.x = -Math.atan2(dy, dz);
    if (i === 0) {
      drum(pole, 'steel', 0, bend(b) / 2, dz / 2, .137, dz, 10, .091).rotation.x = section.rotation.x;
    }
  }
  for (const z of [3.47, 7.18]) {
    block(base, 'steel', 0, .13, z, .224, .405, .137);
    for (const s of sides) block(base, 'slate', s * .092, .365, z, .058, .158, .15);
  }
}

// The forward starboard pad is opposite the long port gun. Keep this
// short, asymmetric remote station inside the deck edge even when docked.
function grenadeLauncher(g) {
  const base = station(g, '40 mm remote grenade launcher', 4.28, 1.55, 19.82);
  const padRadius = .738;
  base.scale.setScalar(remotePadRadius / padRadius);
  bearing(base,'black',0,.061,0,padRadius,.138,.69);
  bearing(base,'steel',0,.193,0,.626,.137,.494);
  bearing(base,'oxide',0,.26,0,.461,.04);
  bearing(base,'slate',0,.395,0,.439,.24,.361);
  for (let i=0; i<8; i++) {
    const a = i*Math.PI/4;
    bearing(base,'edge',.565*Math.cos(a),.178,.565*Math.sin(a),.035,.045);
  }
  for (const side of sides) {
    const x = side*.235;
    loft(base,'steel',[
      [-.33,x,.583,.076,.132,.038],[-.16,x,.737,.086,.292,.043],
      [.145,x,.737,.086,.292,.043],[.32,x,.583,.076,.132,.038],
    ]);
    drum(base,'black',side*.331,.866,0,.159,.098,16).rotateY(Math.PI/2);
    drum(base,'plate',side*.387,.866,0,.102,.023,12).rotateY(Math.PI/2);
  }
  const head = station(base,'Launcher cradle',0,.866,0);
  head.rotation.x = -.08;
  loft(head,'black',[
    [-.574,0,0,.123,.104,.036],[-.501,0,0,.19,.165,.05],
    [.223,0,0,.19,.165,.05],[.298,0,0,.118,.109,.03],
  ]);
  block(head,'plate',0,.168,-.129,.31,.052,.674);
  for (let i=0; i<5; i++) block(head,'steel',0,.2,i*.079-.36,.251,.023,.041);
  drum(head,'steel',0,0,.443,.105,.31,16,.082);
  drum(head,'black',0,0,.755,.067,.352,16);
  drum(head,'steel',0,0,.928,.092,.085,16,.076);
  drum(head,'black',0,0,.978,.079,.046,16,.079,true);
  // The visual model assumes a 40 mm aperture independent of the mount scale.
  drum(head,'black',0,0,.973,.073,.01,16);
  const lip = new Mesh(new RingGeometry(.02/base.scale.x,.079,16),material('steel'));
  lip.position.z = 1.001;
  head.add(lip);
  // Outboard feed box and a hooded twin sight on the inboard cheek.
  block(head,'steel',.452,.006,-.28,.279,.174,.206);
  block(head,'slate',.524,-.066,-.096,.32,.474,.84);
  block(head,'plate',.524,.175,-.096,.356,.093,.875);
  block(head,'oxide',.524,.229,.113,.282,.018,.086);
  for (const z of [-.385,-.117,.151]) block(head,'steel',.69,-.081,z,.027,.335,.054);
  block(head,'steel',-.297,.14,-.082,.369,.102,.25);
  loft(head,'plate',[[-.281,-.427,.261,.172,.129,.035],[.254,-.427,.261,.172,.129,.035]]);
  block(head,'black',-.427,.261,.259,.285,.194,.03);
  for (const s of sides) drum(head,s<0?'ion':'edge',-.427+s*.069,.261,.281,.05,.023,12);
}

export function addSkiffFittings(g, open = false) {
  grenadeLauncher(g);
  launchers(g);
  array(g, open);
  access(g);
  antenna(g, open);
}
