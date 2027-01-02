import { CatmullRomCurve3, LatheGeometry, Mesh, TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { criticalCare } from './criticalCare.mjs';
import { recoveryWard } from './recoveryWard.mjs';
import { theatreRooms } from './theatreRooms.mjs';
import { medicalBulkheads } from './seals.mjs';
import { sterileSupply } from './medicalRooms.mjs';
import layout from './layout.json' with { type: 'json' };

// D07. Two short runs of rooms flank the lift passage. A stretcher can
// turn between the paired pressure doors to reach either treatment wing.
const deck = layout.infirmaryDeck, sides = [-1, 1];
export const medicalFrames = [3.05, 10.45, 17.52];

// Beds and life support share the headwall datum. Each rank faces the
// stretcher lane. Widen the first two bays per bank for isolation doors.
export const icuStations = sides.flatMap(s => [
  ...[4.3, 6.6, 8.95, 10.8, 12.65, 14.5, 16.35, 18.2].map((x, i) =>
    ({ x: s*x, head: 3.17, toward: 1, isolated: i < 2 })),
  ...Array.from({ length: 7 }, (_, i) =>
    ({ x: s*(4+i*1.9), head: 13.67, toward: -1, isolated: false })),
]);

const trim = new RoundedBoxGeometry(1, 1, 1, 1, .085);
const paints = {
  enamel: 0xc4d4d9, sea: 0x147578, foam: 0x2c545f, amber: 0xf49339,
};
for (const [name, hex] of Object.entries(paints)) {
  const paint = material('cream').clone();
  paint.name = 'Infirmary ' + name;
  paint.color.setHex(hex);
  paint.metalness = name === 'foam' ? .02 : .23;
  paints[name] = paint;
}
const finish = name => paints[name] ?? material(name);

// Coordinates in metres from the walking surface. Keep fittings as separate
// meshes until the crew collision model has sampled the room.
function box(g, name, x, y, z, w, d, h) {
  const m = block(g, 'slate', x, y, deck + z, w, d, h);
  m.material = finish(name);
  return m;
}
function shell(g, name, ...dims) {
  const m = box(g, name, ...dims);
  m.geometry = trim;
  return m;
}
function post(g, name, x, y, z, r, h, top = r) {
  const m = drum(g, 'slate', x, y, deck + z, r, h, 12, top);
  m.material = finish(name);
  return m;
}
function badge(g, x, y, z, size) {
  box(g, 'enamel', x, y, z, size, .032, size * .32);
  box(g, 'enamel', x, y, z, size * .32, .034, size);
}

// Clipped fluid and power leads follow the equipment rather than passing
// through the transfer path. The mirrored suites share the same routing.
function lead(g, x, y, side, paint, radius, points) {
  const path = new CatmullRomCurve3(points.map(([u,v,h]) => new Vector3(x+side*u,y+v,deck+h)));
  g.add(new Mesh(new TubeGeometry(path, 14, radius, 6, false), finish(paint)));
}

// Recessed waveform panel. 'toward' is the normal of the screen in Y.
function scope(g, x, y, z, toward) {
  shell(g, 'steel', x, y, z, .93, .15, .58);
  box(g, 'black', x, y + toward * .078, z, .86, .015, .515);
  const trace = [[-.38, 0], [-.23, 0], [-.19, .04], [-.145, -.04], [-.10, .13], [-.05, -.06], [.01, 0], [.19, 0]];
  const front = y + toward * .09;
  for (let i = 1; i < trace.length; i++) {
    const [a, b] = trace[i - 1], [c, d] = trace[i];
    box(g, 'ion', x + (a+c)/2, front, z + .055 + (b+d)/2,
      Math.hypot(c-a, d-b) + .008, .015, .012).rotation.y = Math.atan2(b-d, c-a);
  }
  for (const s of sides) {
    box(g, 'sea', x + s * .14 - .09, front, z - .15, .24, .015, .045);
    box(g, s > 0 ? 'hot' : 'ion', x + .305, front, z + s * .105, .12, .015, .069);
  }
}

// Trim inside a solid bed or panel does not need a separate Walk collider.
function detail(g, name, ...dims) {
  const part = box(g, name, ...dims);
  part.userData.walkSurface = true;
  return part;
}

// Two telescoping rams support the platform. Keep rails inside a 1.162 m
// envelope, leaving room for a medic on either side in the isolation bays.
function berth(g, x, head, toward) {
  const y = head + toward * 1.68;
  loft(g, 'slate', [[0,0,0,.55,1.1,.12],[.135,0,0,.55,1.1,.12],[.245,0,0,.44,.95,.09]])
    .position.set(x,y,deck);
  for (const s of sides) {
    box(g, 'steel', x, y+s*.536, .39, .68, .51, .38);
    box(g, 'edge', x, y+s*.536, .61, .57, .39, .24);
    detail(g, 'slate', x, y+s*.536, .56, .695, .52, .067);
  }
  shell(g, 'enamel', x, y, .76, 1.16, 2.34, .18);
  box(g, 'foam', x, y, .93, 1.04, 2.19, .16);
  shell(g, 'enamel', x, y - toward * .78, 1.087, .8, .48, .16).rotation.x = -toward * .11;
  for (const side of sides) {
    const rail = x + side * .551;
    for (const t of sides) {
      detail(g, 'steel', rail, y + t * .6, .99, .05, .072, .36).rotation.x = -t*.36;
      detail(g, 'black', x+side*.529, y+t*.4, .927, .024, .1, .204);
    }
    box(g, 'enamel', rail, y, 1.16, .055, 1.42, .078);
    detail(g, 'sea', rail, y, 1.16, .060, .69, .087);
    detail(g, 'black', x, y + side * .4, 1.019, 1.08, .1, .018);
    detail(g, 'edge', x + .25, y + side * .4, 1.036, .128, .125, .024);
    detail(g, 'amber', x + .25, y + side * .4, 1.054, .071, .073, .015);
  }
  // The footboard doubles as a transfer handle. Its open centre gives a
  // second attendant a grip clear of the bed brake and the release tabs.
  const foot = y+toward*1.114;
  for (const s of sides) {
    box(g, 'sea', x+s*.39, foot, 1.004, .093, .096, .414).rotation.y = -s*.24;
    detail(g, 'amber', x+s*.322, foot-toward*.042, .154, .128, .064, .065);
  }
  box(g, 'sea', x, foot, 1.207, .746, .096, .064);
  detail(g, 'enamel', x, foot, 1.207, .443, .104, .072);
  box(g, 'steel', x, foot+toward*.074, .84, .8, .056, .183);
  detail(g, 'black', x, foot+toward*.106, .84, .58, .008, .133);
  for (const s of sides) detail(g, 'ion', x+s*.339, foot+toward*.106, .84, .026, .008, .096);

  // Shielded task light over the hook-up panel. Leave a finger gap
  // below its lip for the paired infusion bags.
  box(g, 'enamel', x, head + toward*.63, 2.425, 1.78, .96, .15);
  detail(g, 'steel', x, head + toward*.859, 2.344, 1.65, .383, .012);
  detail(g, 'lamp', x, head + toward*.872, 2.329, 1.49, .192, .018);
}

// A filtered return spans each pair of telescoping doors.
// The leaves are parked against the jambs with 1.48 m between seals.
function isolation(g, x) {
  box(g, 'enamel', x, 6.98, 3.09, 2.30, .28, 1.30);
  detail(g, 'black', x, 7.136, 3.262, 2.03, .045, .587);
  for (let i = -2; i <= 2; i++) {
    detail(g, 'plate', x, 7.18, 3.267+i*.106, 1.944, .065, .043).rotation.x = -.29;
  }
  detail(g, 'steel', x, 7.123, 2.468, 2.27, .019, .05);
  detail(g, 'black', x, 6.827, 3.25, 1.82, .026, .498);
  for (let i = -2; i <= 2; i++) {
    detail(g, 'plate', x, 6.794, 3.25+i*.095, 1.73, .055, .041).rotation.x = .29;
  }
  for (const t of sides) {
    // Washable liners and recessed night lighting stay flush with the
    // side partitions to preserve the narrow bedside working space.
    detail(g, 'sea', x+t*1.118, 5.106, 1.25, .008, 3.47, .162);
    detail(g, 'steel', x+t*1.118, 5.106, .218, .008, 3.47, .128);
    detail(g, 'ion', x+t*1.112, 5.39, .218, .004, .64, .027);
    const u = x+t*.938;
    box(g, 'enamel', u, 6.942, 1.22, .40, .162, 2.44);
    box(g, 'steel', x+t*.977, 7.058, 1.22, .322, .078, 2.44);
    detail(g, 'foam', x+t*.98, 7.1, 1.64, .23, .018, .81);
    detail(g, 'amber', x+t*.766, 7.029, 1.22, .041, .022, 2.44);
    detail(g, 'edge', x+t*.875, 7.127, 1.079, .037, .072, .254);
    detail(g, 'ion', x+t*.971, 7.109, 2.218, .24, .028, .036);
    detail(g, 'ion', x+t*.971, 6.855, .212, .24, .028, .036);
  }
  box(g, 'steel', x, 6.98, .011, 1.48, .176, .022);
  box(g, 'amber', x, 6.98, .026, 1.48, .025, .008);
}

function ward(g, s) {
  // The dorsal wall stops short of the chine. The ventral wall backs the
  // isolation rooms and stays inside the ward's pressure shutter.
  for (const [head, toward, start, end] of [[3.17,1,3.12,19.15], [13.67,-1,3.05,16.34]]) {
    const mid = s*(start+end)/2, width = end-start;
    box(g, 'slate', mid, head, 1.84, width, .36, 3.68);
    box(g, 'enamel', mid, head-toward*.2, 1.43, width-.08, .043, 2.73);
    detail(g, 'sea', mid, head-toward*.24, 1.09, width-.09, .061, .31);
    detail(g, 'sea', mid, head+toward*.188, .61, width-.09, .016, .22);
    detail(g, 'edge', mid, head+toward*.191, 2.79, width-.09, .022, .06);
  }
  // Two isolation rooms share a central partition. The remaining beds
  // are open on the sides so adjacent stations share a working aisle.
  for (const u of [3.15,5.45,7.75]) {
    box(g, 'plate', s*u, 5.215, 1.87, .056, 3.73, 3.74);
    box(g, 'steel', s*u, 7.068, 1.22, .078, .149, 2.44);
  }

  const x = s*9.6;
  box(g, 'sea', x, 2.914, 1.18, 1.18, .076, 1.11);
  badge(g, x, 2.86, 1.18, .72);

  // Overhead stretcher rail, guide lines and a flush first-aid marker.
  box(g, 'slate', s*11.1, 8.12, 3.53, 16, 1.5, .38);
  for (const t of sides) {
    detail(g, 'lamp', s*11.1, 8.12+t*.53, 3.32, 15.9, .085, .04);
    detail(g, 'steel', s*11.1, 8.12+t*.129, 3.29, 15.9, .099, .131);
    box(g, 'edge', s*11.1, 8.12+t*.97, .009, 16, .056, .018);
  }
  box(g, 'sea', x, 8.12, .011, 1.79, 1.79, .022);
  for (const t of sides) {
    box(g, 'enamel', x, 8.12, .025+t*.001, t > 0 ? .44 : 1.41, t > 0 ? 1.41 : .44, .004);
  }
  // Recessed emergency cabinet across the far end of the lane.
  box(g, 'slate', s*19.36, 8.12, 1.71, .52, 2.61, 3.42);
  for (const t of sides) {
    const y = 8.12+t*.603;
    box(g, 'enamel', s*19.045, y, 1.55, .11, 1.162, 2.85);
    detail(g, 'foam', s*18.98, y, 1.82, .02, .948, .88);
    detail(g, 'enamel', s*18.967, y, 1.82, .006, .588, .177);
    detail(g, 'enamel', s*18.966, y, 1.82, .008, .177, .588);
    detail(g, 'sea', s*18.977, y, 1.13, .026, 1.16, .22);
    detail(g, 'edge', s*18.924, 8.12+t*.139, 1.17, .06, .054, .369);
    for (const h of [1.018,1.323]) detail(g, 'steel', s*18.96, 8.12+t*.139, h, .06, .05, .041);
    detail(g, 'ion', s*18.973, y, 2.75, .034, .739, .04);
  }
}

// Four-place seats run along the inside rear wall of each waiting room.
function triageSeats(g, x) {
  box(g, 'slate', x, 2.557, .197, 3.14, .462, .394);
  shell(g, 'steel', x, 2.548, .416, 3.23, .628, .094);
  box(g, 'edge', x, 2.79, .975, 3.22, .117, 1.088);
  for (const s of sides) {
    shell(g, 'enamel', x+s*1.635, 2.56, .604, .084, .604, 1.208);
    detail(g, 'sea', x+s*1.635, 2.253, .86, .088, .021, .258);
    detail(g, 'ion', x+s*1.635, 2.252, .272, .048, .022, .098);
  }
  for (const offset of [-1.2, -.4, .4, 1.2]) {
    const u = x+offset;
    shell(g, 'foam', u, 2.473, .522, .728, .555, .122);
    shell(g, 'foam', u, 2.671, .95, .721, .127, .732);
    shell(g, 'sea', u, 2.642, 1.421, .514, .182, .186);
    for (const t of sides) {
      detail(g, 'black', u+t*.155, 2.589, .961, .066, .034, .711).rotation.y = t*.287;
      detail(g, 'edge', u+t*.251, 2.583, 1.294, .105, .052, .05);
    }
    detail(g, 'black', u, 2.577, .625, .63, .054, .078);
    detail(g, 'amber', u, 2.534, .625, .125, .044, .097);
  }
}

// Set the laboratory wall back 22 cm to allow a litter to pivot at each theatre.
const triageWall = -4.45, labWall = -4.23;

function reception(g, side) {
  const divide = (offset, a, b) => {
    const x = side*offset, y = (a+b)/2, length = b-a;
    box(g, 'enamel', x,y,1.88,.14,length,3.76);
    for (const t of sides) {
      detail(g,'slate',x+t*.075,y,.11,.012,length,.22);
      detail(g,'sea',x+t*.076,y,1.12,.014,length,.14);
      detail(g,'edge',x+t*.077,y,2.36,.016,length,.028);
    }
  };
  // Close each waiting bay and intake room against the longitudinal
  // pressure walls. Medical staff still have a clear route behind intake.
  for (const x of [3.05,10.45,18.87]) {
    divide(x,1.14,2.99);
    divide(x,x > 18 ? labWall : triageWall,-1.14);
  }
  for (const [a,b] of [[3.12,10.38],[10.52,18.8]]) {
    const x = side*(a+b)/2, w = b-a;
    const rear = a > 10 ? labWall : triageWall;
    box(g,'enamel',x,rear,1.88,w,.12,3.76);
    detail(g,'foam',x,rear-.067,.14,w,.018,.28);
    detail(g,'sea',x,rear-.069,1.12,w,.018,.14);
    detail(g,'slate',x,rear-.085,2.9,w,.06,.26);
    detail(g,'lamp',x,rear-.118,2.83,w-.24,.009,.034);
    for (const t of sides) {
      detail(g,'steel',x+t*(w/2-.08),rear-.082,1.86,.08,.036,3.72);
      detail(g,'lamp',x+t*(w/2-.24),1.1625,2.31,.048,.045,.46);
    }
  }
  // Break up the long view down the passage with illuminated door
  // frames. The two side lanes clear the full 2.24 m suit envelope.
  for (const offset of medicalFrames) {
    const x = side*offset;
    box(g,'slate',x,0,3.12,.14,2.04,1.28);
    for (const t of sides) {
      box(g,'steel',x,t*.944,1.24,.14,.152,2.48);
      detail(g,'steel',x+t*.084,0,2.87,.032,1.72,.27);
      detail(g,'sea',x+t*.08,0,2.65,.022,2.02,.064);
      detail(g,'ion',x,t*.865,2.06,.082,.009,.52);
      for (let i=0;i<4;i++) detail(g,'black',x+t*.075,0,3.22+i*.085,.012,1.38,.046);
    }
    detail(g,'lamp',x,0,2.47,.086,1.55,.024);
  }
  // The two ICU wards have distinct entries, aligned with the bed
  // aisles. Both independent air cabinets face the shared nursing bay.
  divide(3.05,6.4,7.4);
  // The service cabinet itself closes the last four metres. Carrying
  // the jamb to the aft wall would block the innermost bedside walkway.
  divide(3.05,9.7,9.97);
  box(g,'slate',side*2.922,9.91,1.88,.116,.12,3.76);
  box(g,'enamel',side*2.80,11.95,3.3525,.128,3.96,.815);
  box(g,'slate',side*3.05,8.55,3.12,.14,2.3,1.28);
  for (const t of sides) {
    box(g,'steel',side*3.05,8.55+t*1.111,1.24,.14,.078,2.48);
    detail(g,'ion',side*3.05,8.55+t*1.066,1.94,.075,.012,.86);
  }
  detail(g,'lamp',side*3.05,8.55,2.47,.086,1.68,.02);
}

// Each isolation partition carries three ready stretchers. Slide them
// inboard without turning them across the transfer lane.
function stretcherRack(g, s) {
  const x = s*2.47, y = 4.85;
  box(g, 'slate', s*3.061, y, 1.1, .122, 2.97, 2.2);
  for (const t of sides) {
    const end = y+t*1.42;
    box(g, 'steel', s*2.43, end, 1.1, 1.14, .115, 2.2);
    detail(g, 'sea', s*1.857, end, 1.1, .036, .119, 2.2);
  }
  for (const h of [.26, .96, 1.66]) {
    box(g, 'plate', s*2.43, y, h-.041, 1.14, 2.73, .094);
    detail(g, 'edge', s*1.856, y, h-.041, .038, 2.73, .097);
    detail(g, 'ion', s*1.835, y, h-.044, .006, .68, .026);

    // Match the 2.496 m frame and handgrips in the Marine training hall.
    box(g, 'steel', x, y, h+.056, .882, 1.936, .1);
    loft(g, 'cream', [[h+.106,0,0,.403,.95,.084],[h+.24,0,0,.37,.93,.071]])
      .position.set(x,y,deck);
    box(g, 'foam', x, y+.724, h+.291, .52, .332, .102);
    for (const t of sides) {
      const u = x+t*.432, v = y+t*.491;
      drum(g,'edge',u,y,deck+h+.06,.032,2.496,8).rotation.x = Math.PI/2;
      for (const end of sides) {
        drum(g,'oxide',u,y+end*1.107,deck+h+.06,.044,.242,8).rotation.x = Math.PI/2;
        detail(g, 'black', u, y+end*.953, h+.06, .104, .065, .1);
      }
      // Two captive bands wrap the pad. Recessed catches hold the
      // near rail in its cradle while the ship is under thrust.
      detail(g, 'black', x, v, h+.25, .862, .091, .02);
      detail(g, 'edge', x, v, h+.273, .14, .108, .026);
      detail(g, 'amber', x, v, h+.29, .08, .072, .009);
      for (const edge of sides) detail(g, 'black', x+edge*.422, v, h+.16, .028, .091, .19);
      detail(g, 'sea', s*1.96, v, h+.072, .125, .16, .155);
      detail(g, 'amber', s*1.896, v, h+.096, .014, .095, .047);
      detail(g, 'oxide', x, y, h+.242+t*.001, t > 0 ? .364 : .11, t > 0 ? .11 : .364, .004);
    }
  }
}

// A cantilevered instrument cart, secured to a floor socket when parked.
function cart(g, x, y) {
  box(g, 'black', x, y, .058, .84, .66, .116);
  box(g, 'steel', x, y, .173, .74, .59, .186);
  shell(g, 'enamel', x, y, .64, 1.02, .78, .89);
  box(g, 'slate', x, y+.394, .65, .87, .05, .73);
  for (let i = 0; i < 4; i++) {
    box(g, i === 3 ? 'oxide' : 'plate', x, y+.44, .38+.18*i, .81, .068, .155);
    box(g, 'edge', x, y+.491, .39+.18*i, .46, .036, .039);
  }
  shell(g, 'steel', x, y, 1.11, 1.09, .85, .08);
  shell(g, 'oxide', x, y, 1.26, .72, .51, .22);
  box(g, 'enamel', x, y, 1.37, .1, .53, .02);
  box(g, 'enamel', x, y, 1.38, .39, .1, .02);
  // The diagnostic case is latched down and the push bar folds across it.
  for (const t of sides) {
    box(g, 'steel', x+t*.245, y+.253, 1.268, .072, .042, .105);
    box(g, 'edge', x+t*.451, y-.34, 1.315, .048, .054, .409);
    box(g, 'sea', x+t*.438, y+.423, .64, .044, .048, .774);
  }
  box(g, 'sea', x, y-.34, 1.505, .94, .062, .058);
}

// The scanner shroud is a closed turned section with bevelled lips and
// a real bore. The small gaps between rings are the seals of the cowling.
const scanner = new LatheGeometry([
  [.91, -.68], [1.43, -.68], [1.61, -.46], [1.61, .42], [1.5, .59],
  [1.4, .65], [1.04, .65], [.91, .54], [.91, -.68],
].map(([r, y]) => new Vector2(r, y)), 40);
const iris = new LatheGeometry([
  [.91, -.04], [1.08, -.04], [1.08, .04], [.91, .04], [.91, -.04],
].map(([r, y]) => new Vector2(r, y)), 40);
const guide = new LatheGeometry([
  [.921,-.007], [.962,-.007], [.962,.007], [.921,.007], [.921,-.007],
].map(([r,y]) => new Vector2(r,y)), 40);
function imaging(g) {
  const x = 6.35, y = -10.98;
  const ring = (geometry, paint, offset, scale) => {
    const m = new Mesh(geometry, finish(paint));
    m.position.set(x, y + offset, deck+1.74);
    m.scale.set(scale, 1, scale);
    g.add(m);
  };
  shell(g, 'steel', x, y, .26, 3.73, 1.9, .52);
  ring(scanner, 'edge', 0, 1);
  ring(iris, 'black', .65, 1.21);
  ring(iris, 'sea', .664, .995);
  // Narrow light guide around the bore, with two banks of alignment marks.
  ring(guide, 'lamp', .71, 1);
  ring(iris, 'slate', -.65, .99);
  for (let i=-5; i<=5; i++) {
    const a = i*.214;
    box(g, i===0 ? 'amber' : 'edge', x+1.194*Math.sin(a), y+.695, 1.74+1.194*Math.cos(a),
      .031, .018, i%2===0 ? .139 : .073).rotation.y = a;
  }
  for (const t of sides) {
    const u = x+t*1.5;
    shell(g, 'sea', u, y, .94, .52, 1.59, 1.55);
    shell(g, 'enamel', u, y+.34, 1.78, .64, 1.18, 1.19);
    box(g, 'black', u, y+.942, 1.85, .5, .046, .62);
    for (let i = 0; i < 4; i++) box(g, i === 2 ? 'hot' : 'sea', u, y+.97, 1.68+.12*i, .32, .021, .056);
    box(g, 'edge', x + t*.33, -9.58, .99, .079, 4.27, .09);
    box(g, 'ion', x + t*.34, -7.437, .99, .05, .03, .04);
    box(g, 'steel', x+t*.41, -9.14, .54, .055, 2.16, .32);
    for (let i = 0; i < 11; i++) box(g, 'edge', x+t*.44, -10.11+i*.19, .54, .027, .043, .24);
  }
  shell(g, 'plate', x, -8.99, .14, 1.32, 3.29, .28);
  shell(g, 'sea', x, -8.99, .52, .86, 2.64, .65);
  shell(g, 'steel', x, -7.64, .54, .64, .085, .34);
  for (let i = 0; i < 4; i++) box(g, i === 0 ? 'hot' : 'edge', x-.194+i*.13, -7.587, .54, .085, .027, .093);
  shell(g, 'enamel', x, -9.46, .92, .95, 4.15, .14);
  shell(g, 'foam', x, -9.46, 1.09, .79, 4.11, .145);
  shell(g, 'enamel', x, -10.28, 1.2, .57, .32, .12);
  for (const v of [-9.68, -8.82]) {
    box(g, 'sea', x, v, 1.175, .82, .09, .027);
    box(g, 'amber', x+.168, v, 1.202, .109, .114, .039);
    for (const t of sides) box(g, 'sea', x+t*.406, v, 1.076, .027, .09, .192);
  }
  cart(g, x+2.44, -8.58);
}

// Articulated theatre light. Both arms terminate at a joint, and the five
// recessed reflector cups surround a central handle above the patient.
function lamp(g, x, y, s) {
  const pivot = x - s * 1.68;
  post(g, 'steel', pivot, y, 3.53, .28, .43);
  post(g, 'edge', pivot, y, 3.24, .155, .38);
  shell(g, 'enamel', x-s*.84, y, 3.12, 1.83, .22, .15);
  post(g, 'steel', x, y, 3.1, .15, .34);
  shell(g, 'enamel', x, y+.43, 3, .24, 1, .14);
  const cy = y+.86;
  post(g, 'steel', x, cy, 2.86, .104, .34);
  post(g, 'enamel', x, cy, 2.66, .68, .21, .32);
  post(g, 'sea', x, cy, 2.52, .66, .09);
  post(g, 'steel', x, cy, 2.39, .06, .22);
  for (let i = 0; i < 5; i++) {
    const u = x+.402*Math.cos(i*Math.PI*.4), v = cy+.402*Math.sin(i*Math.PI*.4);
    post(g, 'edge', u, v, 2.456, .207, .064, .177);
    post(g, 'lamp', u, v, 2.423, .155, .04);
  }
}

function theatre(g, s) {
  const x = s*13.55, y = -9.55;
  shell(g, 'steel', x, y, .145, 1.5, 2.33, .29);
  post(g, 'edge', x, y, .45, .47, .43, .32);
  post(g, 'slate', x, y, .73, .3, .33);
  for (const t of sides) {
    shell(g, 'edge', x+t*.54, y, .297, .16, 1.93, .048);
    for (const u of sides) {
      post(g, 'black', x+t*.54, y+u*.82, .327, .062, .025);
      post(g, 'steel', x+t*.54, y+u*.82, .35, .042, .03);
    }
    box(g, 'slate', x+t*.302, y+1.12, .154, .236, .17, .13);
    box(g, 'amber', x+t*.302, y+1.216, .163, .193, .036, .06);
    post(g, 'edge', x+t*.363, y+.69, .553, .052, .522);
    post(g, 'slate', x+t*.363, y+.69, .421, .094, .27);
  }
  shell(g, 'enamel', x, y, .89, 1.04, 2.38, .17);
  for (const v of [-.8, 0, .8]) shell(g, 'foam', x, y+v, 1.06, .94, .776, .18);
  shell(g, 'sea', x, y-.87, 1.2, .68, .45, .12);
  for (const t of sides) {
    post(g, 'steel', x+t*.6, y, .84, .09, .3);
    box(g, 'steel', x+t*.67, y, .935, .36, .22, .13);
    shell(g, 'foam', x+t*.82, y-.15, 1.04, .29, 1.12, .12);
    box(g, 'edge', x+t*.51, y, .874, .075, 2.41, .066);
    for (let j = 0; j < 6; j++) box(g, 'plate', x+t*.544, y-.98+j*.38, .875, .041, .072, .095);
    box(g, 'black', x, y+t*.5, 1.167, 1.07, .11, .027);
    box(g, 'amber', x+.21, y+t*.5, 1.189, .13, .14, .028);
  }
  // Park the light over the foot-side segment so staff at the entrance
  // can read the suite header above the instrument cabinets.
  lamp(g, x+s*.32, y-.29, s);
  // Crash cart, instrument column, anaesthetic bottles and twin screens.
  cart(g, x-s*2.18, -10.87);
  const pole = x+s*1.67;
  shell(g, 'steel', pole, y-.4, .15, 1.27, 1.44, .3);
  shell(g, 'enamel', pole, y-.6, .92, 1.19, .87, 1.27);
  post(g, 'edge', pole, y-.78, 2.55, .088, 2.38);
  post(g, 'slate', pole, y-.78, 3.6, .24, .29);
  for (const t of sides) {
    const u = pole+t*.26;
    post(g, 'sea', u, y-.03, .84, .185, 1.12, .18);
    post(g, 'edge', u, y-.03, 1.46, .178, .136, .067);
    post(g, 'amber', u, y-.03, 1.59, .068, .135);
    for (const h of [.52, 1.22]) post(g, 'steel', u, y-.03, h, .194, .076);
    box(g, 'plate', pole, y-.57, 2.11+t*.34, .16, .42, .14);
    scope(g, pole, y-.29, 2.11+t*.34, 1);
    post(g, 'steel', u, y-.03, 1.708, .022, .146);
    post(g, 'oxide', u, y-.03, 1.784, .094, .035);
    lead(g, pole, y, t, 'black', .018, [
      [.26,-.03,1.59],[.54,.018,1.59],[.542,.019,.894],[.48,-.22,.9],
    ]);
  }
  // IV pumps keep the lines clipped to the pedestal while the table is idle.
  post(g, 'steel', x-s*.98, y-.88, .053, .143, .106);
  post(g, 'steel', x-s*.98, y-.88, 1.06, .032, 2.12);
  box(g, 'edge', x-s*.98, y-.88, 2.12, .61, .055, .05);
  box(g, 'enamel', x-s*.98, y-.842, 1.316, .33, .18, .258);
  for (const t of sides) {
    const u = x-s*.98+t*.16;
    shell(g, 'enamel', u, y-.88, 1.93, .21, .088, .36);
    box(g, 'sea', u, y-.82, 1.98, .18, .03, .078);
    post(g, 'edge', u, y-.88, 1.72, .026, .084);
    lead(g, x-s*.98, y-.88, t, 'sea', .009, [
      [.16,0,1.712],[.162,.044,1.56],[.083,.044,1.433],
    ]);
    box(g, 'slate', x-s*.98+t*.076, y-.744, 1.328, .135, .029, .192);
    box(g, 'ion', x-s*.98+t*.076, y-.721, 1.372, .094, .022, .037);
  }
}

// Backlit review films, on the sterile side of the scanner partition.
function films(g, s) {
  const x = 10*s;
  shell(g, 'slate', x+s*.306, -9.86, 1.99, .2, 3.78, 1.81);
  box(g, 'edge', x+s*.413, -9.86, 1.99, .025, 3.61, 1.66);
  for (let i = 0; i < 3; i++) {
    const y = -11.02+i*1.16;
    box(g, 'black', x+s*.443, y, 1.99, .046, 1.12, 1.57);
    box(g, 'sea', x+s*.47, y, 2.653, .028, .99, .083);
    for (let j = 0; j < 3; j++) box(g, 'ion', x+s*.493, y-.343+j*.152, 2.653, .023, .086, .039);
    // Each plate samples a different projection from the same scan.
    for (let j = 0; j < 10; j++) {
      const z = 2.48-j*.119;
      const axis = y+(i-1)*.055*Math.cos(j*.59);
      box(g, 'edge', x+s*.47, axis, z, .052, .074, .092);
      if (j > 7) continue;
      const w = (.225+.138*Math.sin(.39*j))*(i === 1 ?1:.79);
      for (const t of sides) {
        box(g, 'edge', x+s*.46, axis+t*w*.57, z-.046, .053, w*.93, .042).rotation.x = -t*.23;
        box(g, 'plate', x+s*.456, axis+t*w, z-.108, .049, .104, .047).rotation.x = -t*1.16;
      }
    }
  }
}

function treatmentWall(g, s) {
  // One continuous recessed supply wall behind the imaging and trauma bays.
  box(g, 'slate', s*10.99, -13.87, 1.85, 16.22, 1.25, 3.7);
  for (let i = 0; i < 9; i++) {
    const x = s*(3.79+i*1.80);
    shell(g, 'enamel', x, -13.22, 1.41, 1.73, .32, 2.65);
    box(g, 'steel', x, -13.033, 1.93, 1.49, .065, 1.29);
    for (let j = 0; j < 3; j++) {
      const h = 1.51+j*.41;
      box(g, 'black', x, -12.98, h, 1.4, .064, .37);
      for (const t of sides) {
        const u = x+t*.35;
        box(g, (i+j)%4 === 0 ? 'oxide' : 'plate', u, -12.9, h, .65, .15, .29);
        box(g, 'edge', u, -12.816, h, .32, .032, .05);
      }
      box(g, 'plate', x, -13.045, .32+j*.31, 1.46, .103, .279);
      box(g, 'edge', x, -12.956, .32+j*.31, .72, .077, .043);
    }
    box(g, 'lamp', x, -13.05, 2.71, 1.35, .045, .06);
  }
  for (const x of [6.35, 13.55]) {
    box(g, 'sea', s*x, -13.147, 3.28, 6.73, .314, .65);
    badge(g, s*(x-2.44), -12.97, 3.28, .4);
  }
  // Shadow gap at the foot and stepped, enclosed supply ducts overhead.
  for (const u of [3.1, 10, 17.38]) {
    const x = s*u;
    box(g, 'slate', x, -12.72, 1.83, .54, .8, 3.66);
    box(g, 'edge', x, -12.28, 1.94, .34, .092, 2.53);
    box(g, 'ion', x, -12.23, 2.31, .075, .03, 1.49);
    box(g, 'slate', x, -8.75, 3.5, .54, 7.75, .42);
    box(g, 'edge', x, -8.75, 3.28, .36, 7.75, .065);
    box(g, 'lamp', x, -8.75, 3.22, .16, 7.62, .07);
  }
  // Opaque divider between paired rooms. The opening at the entrance
  // permits lateral stretcher transfer without crossing the ward aisle.
  box(g, 'steel', s*10, -10.04, 1.62, .34, 5.16, 3.24);
  for (const t of sides) {
    box(g, 'enamel', s*10+t*.18, -10.04, 1.55, .086, 4.95, 2.75);
    box(g, 'sea', s*10+t*.23, -10.04, 1.36, .02, 4.96, .24);
  }
  shell(g, 'slate', s*10, -7.43, 1.64, .49, .4, 3.27);
  box(g, 'amber', s*10, -7.222, 1.39, .42, .032, .26);
  box(g, 'lamp', s*10, -7.218, 2.35, .09, .036, 1.24);
  films(g, s);
  for (const t of sides) {
    box(g, 'steel', s*10+t*.29, -10.06, .94, .14, 4.71, .16);
    box(g, 'edge', s*10+t*.38, -10.06, .95, .074, 4.61, .064);
    for (const y of [-8.12, -9.35, -10.61, -11.84]) {
      box(g, 'slate', s*10+t*.27, y, .46, .06, .27, .61);
      for (let i = 0; i < 5; i++) box(g, 'plate', s*10+t*.309, y, .27+i*.082, .043, .205, .023);
    }
  }
}

function intake(g, s) {
  // Separate the counter rooms from the clinical aisle on the far side.
  cart(g, s*2.34, -3.66);
  for (const [offset, width] of [[5.73, 5.2], [15.66, 5.56]]) {
    const x = s*offset, lab = offset > 10;
    const y = (lab ? labWall : triageWall) + .79;
    shell(g, 'slate', x, y, .49, width, 1.29, .98);
    shell(g, 'edge', x, y, 1.01, width+.12, 1.36, .11);
    shell(g, 'enamel', x, y+.65, .58, width-.24, .089, .74);
    box(g, 'sea', x, y+.71, .58, 1.18, .077, .67);
    badge(g, x, y+.76, .58, .48);
    for (const t of sides) {
      const u = x+t*1.43;
      if (lab) {
        // Countertop analyzers with a latched specimen drawer below.
        shell(g, 'enamel', u, y, 1.49, 1.6, .89, .84);
        box(g, 'slate', u, y+.45, 1.45, 1.25, .05, .58);
        for (let i = 0; i < 5; i++) {
          box(g, 'sea', u-.48+i*.24, y+.49, 1.48, .117, .04, .36);
          box(g, 'ion', u-.48+i*.24, y+.52, 1.65, .12, .027, .065);
        }
      } else {
        box(g, 'edge', u, y, 1.33, .164, .17, .54);
        scope(g, u, y+.13, 1.52, 1);
        box(g, 'black', u, y-.33, 1.09, .82, .36, .04);
      }
    }
    box(g, 'slate', x, y, 3.54, width, 1.4, .42);
    box(g, 'sea', x, y, 3.15, width, 1.15, .4);
    box(g, 'lamp', x, y, 2.92, width-.2, .11, .065);
  }
  // Sterile consumables and suits travel clipped to the outboard bulkhead.
  for (let i = 0; i < 5; i++) {
    const x = s*18.91, y = -12.83+i*1.67;
    shell(g, 'slate', x, y, 1.59, 1.27, 1.64, 3.18);
    box(g, 'enamel', x-s*.65, y, 1.56, .08, 1.43, 2.65);
    box(g, 'sea', x-s*.7, y, 2.29, .042, 1.45, .41);
    box(g, 'steel', x-s*.76, y-.54, 1.44, .1, .096, .67);
    for (let j = 0; j < 4; j++) box(g, 'plate', x-s*.7, y, .42+j*.067, .04, .94, .032);
  }
}

export function infirmary(g) {
  medicalBulkheads(g, finish, medicalFrames);
  sterileSupply(g, finish);
  for (const s of sides) {
    // Distinguish the clean treatment zones from the two stretcher lanes.
    for (const x of [6.35, 13.55]) {
      // Leave the main tread visible below the equipment and carts.
      for (const t of sides) {
        box(g, 'sea', s*x+t*3.04, -9.58, .014, .065, 6.09, .028);
        box(g, 'sea', s*x, -9.58+t*3.01, .015, 6.08, .065, .03);
        for (let i = 0; i < 5; i++) {
          box(g, 'edge', s*x+t*2.86, -11.91+i*1.14, .017, .068, .54, .034);
          box(g, 'amber', s*x+t*2.86, -11.91+i*1.14, .042, .072, .048, .021);
        }
      }
    }
    ward(g, s);
    reception(g, s);
    triageSeats(g, s*6.6);
    triageSeats(g, s*14);
    stretcherRack(g, s);
    intake(g, s);
    treatmentWall(g, s);
    theatre(g, s);
  }
  for (const {x, head, toward, isolated} of icuStations) {
    berth(g, x, head, toward);
    if (isolated) isolation(g, x);
  }
  criticalCare(g, icuStations, finish);
  imaging(g);
  recoveryWard(g, finish);
  theatreRooms(g, finish);
}
