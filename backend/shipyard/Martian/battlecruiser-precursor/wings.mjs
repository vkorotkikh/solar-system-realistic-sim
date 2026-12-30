import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';
import { fit, mixed, sensorPod } from './machinery.mjs';
import { smallGun } from './pointDefense.mjs';
import { lettering, prism, slab } from './plating.mjs';
import { bay } from './stations.mjs';

const sides = [-1, 1];

// The wing is carried entirely by the keel. The aft sweep passes between
// the two drive casings with daylight above and below it.
const aft = z => 51 + (z - 140) * 19 / 58;
const rake = 35.5 / 34;
const fore = z => 70 - (z - 274) * rake;
const edge = z => z < 198 ? aft(z) : z > 274 ? fore(z) : 70;
const frame = (z, inside, outside, h, c, y = 0) =>
  [z, (inside + outside)/2, y, (outside - inside)/2, h, Math.min(c, (outside - inside)*.4)];

// The keel side is at 28.6 m. Seat the wing 20 cm into it, clear of the
// crew cell's light skin at 28.3 m. Aft of the cell the hull tapers.
const rootX = 28.4;
function structure(wing) {
  // A shallow web forms the bottom of the open girder bays. Only the
  // root spar and the trunk that holds the torpedoes need the full depth.
  loft(wing, 'black', [
    frame(140,28,50,3.4,.6), frame(198,rootX,69,3.4,.6),
    frame(272,rootX,69,3.4,.6), frame(275.5,rootX,fore(275.5)-5,3.4,.6),
  ]);
  loft(wing, 'steel', [140,198,308].map(z => frame(z,z === 140 ? 27 : rootX,32.7,5.9,.86)));
  loft(wing, 'slate', [bay.aft,bay.fore].map(z => frame(z,33.47,47.18,5.94,.48)));
  // The front is closed. Sensors, radio and guns take the place of the tubes.
  loft(wing, 'slate', [275,308].map(z => frame(z,rootX,Math.max(fore(z)-8.6,28.8),6.4,.3)));
  for (const s of sides) {
    // The last two service covers narrow to clear the raked instrument bar.
    const deck = z => [[30.2, s*6.4, z], [fore(z)-13.4, s*6.4, z]];
    for (const [a, b] of [[284.5, 289.5], [290, 296]]) {
      slab(wing, 'plate', [...deck(a), ...deck(b).reverse()], [0,s,0], .15, .06, .1);
    }
    deckPlan(wing, s);
    magazines(wing, s);
  }
  chine(wing);
  brow(wing);
  // From the tip the view ahead clears the bow. Aft it clears four engines, but
  // not six, so Acheron looks aft from the stern instead.
  sensorPod(wing, 69.05, 0, 202.4, 1.75, 11);
}

// The raked edge faces forward and out, past the nose. It carries the forward
// radio arrays, a second set of sensors and two small guns. Work in a frame on
// the edge: +X outboard, +Y up, +Z straight out, and x runs inboard from the tip.
const run = Math.hypot(35.5, 34);
function brow(wing) {
  const face = new Group();
  face.position.set(70, 0, 274);
  face.rotation.y = Math.atan2(34, 35.5);
  wing.add(face);
  // Miter the outer end against the swept edge, and square the inner one off
  // at the front of the wing.
  const near = z => .427*z;
  const far = z => Math.max(1.044*z - run, (rootX-70-z*Math.sin(face.rotation.y))/Math.cos(face.rotation.y));
  const ring = (z, h) => [[far(z),-h,z], [near(z),-h,z], [near(z),h,z], [far(z),h,z]];
  const front = -.35;
  prism(face, 'slate', [ring(-9,6.3), ring(-5,6.3), ring(front-.6,4.5), ring(front-.3,4.2)]);
  const at = (f, y, z) => [near(z) + (far(z)-near(z))*f, y, z];
  const breaks = [0, .2, .4, .6, .8, 1];
  for (const s of sides) {
    for (let i = 1; i < breaks.length; i++) {
      const [a, b] = [breaks[i-1]+.003, breaks[i]-.003];
      const slope = t => [6.3 + (4.5-6.3)*t, -5 + (front-.6+5)*t];
      const on = (f, t) => { const [y, z] = slope(t); return at(f, s*y, z); };
      slab(face, 'plate', [on(a,.02), on(b,.02), on(b,.72), on(a,.72)], [0,s,.4], .15, .06, .1);
      slab(face, i === 3 ? 'oxide' : 'steel', [on(a,.78), on(b,.78), on(b,.98), on(a,.98)], [0,s,.4], .13, .05, .1);
      slab(face, i % 2 ? 'slate' : 'plate', [
        at(a,s*6.3,-8.9), at(b,s*6.3,-8.9), at(b,s*6.3,-5.2), at(a,s*6.3,-5.2),
      ], [0,s,0], .15, .06, .1);
    }
  }
  const panel = (finish, x0, x1, y0, y1, depth, z = front-.3) =>
    slab(face, finish, [[-x0,y0,z], [-x1,y0,z], [-x1,y1,z], [-x0,y1,z]], [0,0,1], depth, .1);

  // Guns at both ends, their barrels stowed along the edge.
  for (const x of [5.2, 44.4]) {
    panel('plate', x-3.6, x+3.6, -4.1, 4.1, .3);
    const bed = new Group();
    bed.position.set(-x, 0, front-.1);
    bed.rotation.x = Math.PI/2;
    face.add(bed);
    smallGun(bed, -Math.PI/2);
  }

  // Two telescopes and a ranging laser. They sit outboard, where the view dead
  // ahead clears the nose, and turn to follow a target.
  panel('steel', 9.4, 20.6, -4.1, 4.1, .2);
  for (const s of sides) panel('plate', 9.8, 20.2, s*2.9, s*4, .9);
  panel('black', 9.9, 20.1, -2.7, 2.7, .1, front-.1);
  for (const [x, r, glow] of [[12.2,1.75,'ion'], [15,.95,'hot'], [17.8,1.75,'ion']]) {
    const eye = new Group();
    eye.position.set(-x, 0, front+.1);
    eye.rotation.y = -Math.atan2(34, 35.5)*.75;
    face.add(eye);
    drum(eye, 'plate', 0, 0, 0, r, 1.5, 16);
    drum(eye, 'edge', 0, 0, .7, r*.94, .24, 16);
    drum(eye, 'black', 0, 0, .8, r*.8, .16, 16);
    drum(eye, glow, 0, 0, .9, r*.3, .1, 12);
  }

  // Flat radio arrays, steered electronically, with whip antennas between.
  for (const x of [25.6, 34.6]) {
    const bay = new Group();
    bay.position.set(-x, 0, front-.4);
    bay.rotation.x = Math.PI/2;
    face.add(bay);
    fit(bay, 'array', 7.8, 7.9);
  }
  for (const x of [21.1, 30.1, 39.2]) {
    panel('steel', x-.35, x+.35, -4.1, 4.1, .8);
    for (const s of sides) drum(face, 'edge', -x, s*2.6, front+2.2, .13, 4, 6, .06);
  }
  for (const s of sides) block(face, 'lamp', -40.2, s*2.6, front+.05, .5, 1.6, .2);
}

// The deck falls away from the magazine trunk toward a sharp outer edge.
const skin = x => 7.1 - .13*Math.max(0, x-48);

// A single row of fairings follows the web out to the continuous tip bar.
function chine(wing) {
  const sweep = [140,198,274];
  const depth = (z, inset) => Math.min(inset, edge(z) - 42);
  const wedge = (z, inset, scale) => {
    const x = edge(z) - inset;
    return [[-7.5,-5.5], [-1.6,-2.9], [0,-1.1], [0,1.1], [-1.6,2.9], [-7.5,5.5]]
      .map(([dx, y]) => [x-depth(z,-dx), y*scale, z]);
  };
  prism(wing, 'black', sweep.map(z => wedge(z, .5, .94)));
  const nose = z => [[-2.2,-1], [0,-.8], [0,.8], [-2.2,1]].map(([dx, y]) => [edge(z)+dx, y, z]);
  prism(wing, 'steel', sweep.map(nose));
  const cuts = [140,159,179,198,217,236,255,274];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i-1]+.35, b = cuts[i]-.35;
    for (const s of sides) {
      // Seat each fairing on the slope of the web, leaving a joint at each rib.
      const point = (z, t) => [edge(z) - (2.1 + 5.9*t), s*.94*(2.9 + 2.6*t), z];
      slab(wing, i % 3 === 2 ? 'steel' : 'plate', [
        point(a,.97), point(a,.03), point(b,.03), point(b,.97),
      ], [1,s*2,0], .15, .06, .1);
      if (i === 2 || i === 5) {
        // Put the aft lamp ahead of the outer nacelle's widened fairing.
        const z = (a+b)/2 + (i === 2 ? 3 : 0);
        block(wing, 'slate', edge(z)-1.45, s*2.12, z, .9, .58, 3.3);
        block(wing, 'lamp', edge(z)-1.1, s*2.25, z, .4, .3, 3);
      }
    }
  }
}

// Deck frames over the web carry removable shields, radiators and hatches.
function deckPlan(wing, s) {
  const rim = z => edge(z) - 8.7;

  // Inboard walkway beside the keel, broken over each anchor.
  for (let i = 0; i < 8; i++) {
    const z = 141 + i*18;
    slab(wing, i % 3 === 1 ? 'slate' : 'steel', [
      [rootX, s*5.9, z], [32.4, s*5.9, z+1.6], [32.4, s*5.9, z+17.3], [rootX, s*5.9, z+17.3],
    ], [0, s, 0], .2, .08, .1);
  }

  bays(wing, s, [141.4, 197], 8, z => [33.7, 41.3, rim(z)], [
    { hatch: [172] }, { hatch: [160], radiator: [167, 174, 181] },
  ]);
  bays(wing, s, [217.6, 273.4], 8, () => [48.5, 54.8, rim(230)], [
    { hatch: [262], radiator: [227, 234, 241, 248] }, { radiator: [227, 234, 241], hatch: [255] },
  ]);
  // The hull number stays on a thin sign between two stringers, bow to the right.
  for (const x of [49, 60.7]) {
    const top = skin(x)-.2;
    block(wing, 'slate', x, s*(top+3.3)/2, 207.9, .48, top-3.3, 17.6);
  }
  slab(wing, 'plate', [[48.4,199], [rim(230),199], [rim(230),216.8], [48.4,216.8]]
    .map(([x, z]) => [x, s*(skin(x)-.16), z]), [0, s, 0], .16, .06, .12);
  const incline = new Group();
  incline.position.set(56, s*(skin(56)-.01), 207.6);
  incline.rotation.z = -s*Math.atan(.13);
  wing.add(incline);
  const number = new Group();
  number.rotation.set(-s*Math.PI/2, 0, -s*Math.PI/2);
  incline.add(number);
  lettering(number, wing.userData.number, 7.4);
}

// Bays between deck frames. `lines` gives the edges of each row at a station.
function bays(wing, s, [from, to], count, lines, plan) {
  const pitch = (to-from)/count;
  for (let i = 0; i <= count; i++) {
    const z = from + i*pitch, xs = lines(Math.min(z, to));
    slab(wing, 'steel', [[xs[0]-.3,z-.45], [xs.at(-1),z-.45], [xs.at(-1),z+.45], [xs[0]-.3,z+.45]]
      .map(([x, d]) => [x, s*(skin(x)-.7), d]), [0, s, 0], .7, .15, 2.4);
    if (i === count) break;
    const edges = lines(z);
    for (let j = 1; j < edges.length; j++) {
      const w = edges[j]-edges[j-1]-.5, x = (edges[j]+edges[j-1])/2;
      if (w < 2) continue;
      const [kind = mixed(i, j)] = Object.entries(plan[j-1]).find(([, at]) => at.some(n => n >= z && n < z+pitch)) ?? [];
      const cell = new Group();
      cell.position.set(x, s*(skin(x)-1.1), z+pitch/2);
      cell.rotation.z = s > 0 ? -Math.atan(x > 48 ? .13 : 0) : Math.PI + Math.atan(x > 48 ? .13 : 0);
      wing.add(cell);
      fit(cell, kind, w, pitch-1.2, i+j);
    }
  }
  const [inner, middle] = lines(to);
  for (const x of [inner-.4, middle]) {
    block(wing, 'plate', x, s*(skin(x)-.9), (from+to)/2, .6, 1.8, to-from);
  }
}

// A sealed trunk feeds the bow. Each pair of lift-off covers lines up with
// one rack station inside. A recessed cable run separates the two banks.
function magazines(wing, s) {
  const x = (bay.columns[0]+bay.columns[1])/2;
  const racks = 5, pitch = (bay.fore - bay.aft)/racks;
  const surface = 6.46;
  loft(wing, 'black', [bay.aft,bay.fore].map(z => frame(z,x-6.65,x+6.65,.3,.14,s*(surface-.3))));
  for (const d of sides) {
    drum(wing, d < 0 ? 'edge' : 'steel', x+d*.24, s*(surface+.035), (bay.aft+bay.fore)/2,
      .11, bay.fore-bay.aft-.3, 8);
  }
  for (let i = 0; i < racks; i++) {
    const z = bay.aft + (i+.5)*pitch, l = pitch/2-.23;
    block(wing, 'steel', x, s*(surface+.1), z, 1.22, .24, .34);
    for (const d of sides) {
      const point = (u, v) => [x+d*u, s*surface, z+v];
      slab(wing, (i+d)%3 ? 'plate' : 'slate', [
        point(.74,-l), point(6.27,-l), point(6.27,l-1), point(5.27,l), point(.74,l),
      ], [0,s,0], .16, .06, .09);
      // Outboard catches and a painted index at each end of the bank.
      for (const v of sides) block(wing, 'steel', x+d*5.94, s*(surface+.16), z+v*(l-2), .52, .14, 1.22);
      if (i === 0 || i === racks-1) block(wing, 'oxide', x+d*2, s*(surface+.17), z, 1.72, .05, .36);
    }
  }
}

export function addWings(ship) {
  const wing = new Group();
  wing.name = 'Starboard wing';
  wing.userData.number = '02';
  structure(wing);
  const port = wing.clone();
  port.name = 'Port wing';
  port.rotation.z = Math.PI;
  ship.add(port, wing);
}
