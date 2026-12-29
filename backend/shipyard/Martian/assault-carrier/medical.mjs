import { CatmullRomCurve3, LatheGeometry, Mesh, TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

// D07. A stretcher can leave either lift door, pass the triage islands and
// roll straight down the open spine between the two treatment suites.
const deck = layout.infirmaryDeck, sides = [-1, 1];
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

// Narrow equipment spine above each berth. The moving plinth has a lift
// ram and scuff guard. Straps cross the bedding and pin into the rail.
function berth(g, x, head, toward) {
  const y = head + toward * 1.68;
  loft(g, 'slate', [[0,0,0,.55,1.1,.12],[.135,0,0,.55,1.1,.12],[.245,0,0,.44,.95,.09]])
    .position.set(x,y,deck);
  for (const s of sides) {
    box(g, 'steel', x, y+s*.536, .39, .68, .51, .38);
    box(g, 'edge', x, y+s*.536, .61, .57, .39, .24);
  }
  shell(g, 'enamel', x, y, .76, 1.21, 2.34, .18);
  box(g, 'foam', x, y, .93, 1.04, 2.19, .16);
  shell(g, 'enamel', x, y - toward * .76, 1.087, .8, .48, .16).rotation.x = -toward * .11;
  for (const side of sides) {
    const rail = x + side * .578;
    for (const t of sides) {
      box(g, 'steel', rail, y + t * .6, .99, .05, .072, .36).rotation.x = -t*.36;
      box(g, 'black', x+side*.529, y+t*.4, .927, .024, .1, .204);
    }
    box(g, 'enamel', rail, y, 1.16, .076, 1.42, .078);
    box(g, 'sea', rail, y, 1.16, .083, .69, .087);
    box(g, 'black', x, y + side * .4, 1.019, 1.08, .1, .018);
    box(g, 'edge', x + .25, y + side * .4, 1.036, .128, .125, .024);
    box(g, 'amber', x + .25, y + side * .4, 1.054, .071, .073, .015);
  }
  // The footboard doubles as a transfer handle. Its open centre gives a
  // second attendant a grip clear of the bed brake and the release tabs.
  const foot = y+toward*1.114;
  for (const s of sides) {
    box(g, 'sea', x+s*.39, foot, 1.004, .093, .096, .414).rotation.y = -s*.24;
    box(g, 'amber', x+s*.322, foot-toward*.042, .154, .128, .064, .065);
  }
  box(g, 'sea', x, foot, 1.207, .746, .096, .064);
  box(g, 'enamel', x, foot, 1.207, .443, .104, .072);
  box(g, 'steel', x, foot+toward*.08, .804, .66, .054, .17);
  box(g, 'ion', x, foot+toward*.111, .81, .413, .012, .026);
  box(g, 'steel', x, head + toward * .29, 1.64, 2.76, .18, 1.41);
  box(g, 'sea', x, head + toward * .39, 1.2, 2.59, .04, .18);
  scope(g, x, head + toward * .44, 1.76, toward);
  for (const s of sides) {
    const u = x + s * .93;
      box(g, 'enamel', u, head + toward * .44, 1.72, .62, .16, .64);
    for (const j of sides) {
      box(g, 'slate', u + j*.119, head + toward * .53, 1.78, .147, .07, .22);
      box(g, j < 0 ? 'hot' : 'ion', u + j*.119, head + toward * .57, 1.81, .068, .016, .031);
    }
  }
  shell(g, 'enamel', x, head + toward*.59, 2.39, 2.76, 1.03, .13);
  box(g, 'lamp', x, head + toward*.96, 2.319, 2.18, .12, .025);
}

function ward(g, s) {
  const x = s * 9.6;
  // Two ranks of four, served by a common evacuation aisle. On the
  // starboard dorsal rank each isolation room has its own filtered return
  // and a sliding partition, shown retracted for access.
  for (const f of sides) {
    const isolated = s > 0 && f > 0;
    // Set the nearer service wall back from the lift corner. Its old
    // position left a gap barely wider than one suited Marine.
    const head = f > 0 ? 13.67 : 3.17;
    const setback = f < 0 ? .32 : 0;
    const mid = x+s*setback/2;
    box(g, 'slate', mid, head, 1.84, 13.4-setback, .4, 3.68);
    box(g, 'enamel', mid, head + f*.2, 1.43, 13.3-setback, .043, 2.73);
    box(g, 'sea', mid, head + f*.24, 1.09, 13.31-setback, .061, .31);
    for (let i = 0; i < 4; i++) {
      const cx = s * (4.65 + i*3.3);
      berth(g, cx, head, -f);
      const wall = cx - s * (1.65 - (i === 0 ? setback : 0));
      const depth = isolated ? 3.85 : 2.86;
      box(g, 'plate', wall, head - f*depth/2, isolated ? 1.87 : 1.04,
        .096, depth, isolated ? 3.74 : 2.08);
      box(g, 'enamel', wall, head - f*depth, 1.05, .137, .14, 2.1);
      box(g, 'sea', wall, head - f*depth, 1.41, .145, .145, .3);
      if (isolated) {
        box(g, 'enamel', cx, 9.86, 3.09, 3.3, .27, 1.28);
        box(g, 'black', cx, 9.71, 3.12, 2.8, .08, .46);
        for (const t of [-1, 0, 1]) box(g, 'plate', cx, 9.65, 3.12+t*.11, 2.7, .065, .04);
        for (const t of sides) {
          box(g, 'enamel', cx+t*1.23, 9.85, 1.22, .79, .14, 2.44);
          box(g, 'foam', cx+t*1.23, 9.75, 1.59, .58, .074, .72);
          box(g, 'amber', cx+t*.88, 9.74, 1.18, .045, .09, 2.36);
          box(g, 'steel', cx+t*1.033, 9.727, 1.065, .052, .073, .31);
          box(g, 'ion', cx+t*1.24, 9.763, 2.177, .47, .047, .027);
        }
      }
    }
    box(g, 'edge', x, 8.12 + f*1.15, .017, 13.4, .062, .034);
  }
  box(g, 'plate', s * 16.2, 8.42, 1.86, .14, 10.9, 3.72);
  for (const t of sides) {
    box(g, 'enamel', s*16.05, 8.12+t*1.17, 1.87, .24, .24, 3.73);
    box(g, 'ion', s*15.91, 8.12+t*1.17, 1.63, .04, .069, 1.34);
    box(g, 'enamel', s*16.04, 8.12+t*.5, 1.55, .22, .95, 2.85);
    box(g, 'foam', s*15.9, 8.12+t*.5, 1.72, .12, .66, .80);
    box(g, 'sea', s*15.9, 8.12+t*.5, 1.13, .12, .95, .24);
  }
  box(g, 'sea', x, 8.12, .017, 1.95, 1.95, .034);
  for (const t of sides) box(g, 'enamel', x, 8.12, .05+t*.004, t > 0 ? .48 : 1.5, t > 0 ? 1.5 : .48, .022);
  // Low-level light at the doors and continuous service rail over the aisle.
  box(g, 'slate', x, 8.12, 3.53, 13.30, 1.5, .38);
  for (const t of sides) box(g, 'lamp', x, 8.12+t*.53, 3.32, 13.2, .085, .04);
  box(g, 'sea', x, 2.91, 1.13, 1.18, .08, 1.11);
  badge(g, x, 2.86, 1.13, .72);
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
function imaging(g, s) {
  const x = s*6.35, y = -10.98;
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
  cart(g, x+s*2.44, -8.58);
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
  // Matched check-in and lab benches. Keep clear diagonal sight lines to
  // the operating rooms and place pathology at the outboard end.
  for (const [offset, width] of [[5.73, 5.2], [15.66, 5.56]]) {
    const x = s*offset, lab = offset > 10;
    shell(g, 'slate', x, -3.66, .49, width, 1.29, .98);
    shell(g, 'edge', x, -3.66, 1.01, width+.12, 1.36, .11);
    for (const t of sides) {
      shell(g, 'enamel', x, -3.66+t*.65, .58, width-.24, .089, .74);
      box(g, 'sea', x, -3.66+t*.71, .58, 1.18, .077, .67);
      badge(g, x, -3.66+t*.76, .58, .48);
      const u = x+t*1.43;
      if (lab) {
        // Countertop analyzers with a latched specimen drawer below.
        shell(g, 'enamel', u, -3.66, 1.49, 1.6, .89, .84);
        box(g, 'slate', u, -3.21, 1.45, 1.25, .05, .58);
        for (let i = 0; i < 5; i++) {
          box(g, 'sea', u-.48+i*.24, -3.17, 1.48, .117, .04, .36);
          box(g, 'ion', u-.48+i*.24, -3.14, 1.65, .12, .027, .065);
        }
      } else {
        box(g, 'edge', u, -3.66, 1.33, .164, .17, .54);
        scope(g, u, -3.53, 1.52, 1);
        box(g, 'black', u, -3.99, 1.09, .82, .36, .04);
      }
    }
    box(g, 'slate', x, -3.66, 3.54, width, 1.4, .42);
    box(g, 'sea', x, -3.66, 3.15, width, 1.15, .4);
    box(g, 'lamp', x, -3.66, 2.92, width-.2, .11, .065);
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
    intake(g, s);
    treatmentWall(g, s);
    imaging(g, s);
    theatre(g, s);
  }
}
