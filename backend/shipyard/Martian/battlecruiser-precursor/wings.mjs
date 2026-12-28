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

function structure(wing) {
  // A shallow web forms the bottom of the open girder bays. Only the
  // root spar and the trunk that holds the torpedoes need the full depth.
  loft(wing, 'black', [
    frame(140,28,50,3.4,.6), frame(198,28,69,3.4,.6),
    frame(272,28,69,3.4,.6), frame(275.5,28,fore(275.5)-5,3.4,.6),
  ]);
  loft(wing, 'steel', [140,308].map(z => frame(z,27,32.7,5.9,.86)));
  loft(wing, 'slate', [bay.aft,bay.fore].map(z => frame(z,33.47,47.18,5.94,.48)));
  // The front is closed. Sensors, radio and guns take the place of the tubes.
  loft(wing, 'slate', [275,308].map(z => frame(z,28,Math.max(fore(z)-8.6,28.8),6.4,.3)));
  for (const s of sides) {
    // The deck over it steps up in two layers.
    const deck = (x, y, z) => [x, s*y, z];
    slab(wing, 'plate', [deck(29.4,6.3,283.8), deck(50.4,6.3,283.8), deck(33.6,6.3,300), deck(29.4,6.3,300)], [0,s,0], .28, .12, .1);
    slab(wing, 'pale', [deck(30.4,6.58,285), deck(42,6.58,285), deck(43.6,6.58,287.4), deck(34.4,6.58,296.6), deck(30.4,6.58,296.6)], [0,s,0], .24, .12, .1);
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
  const near = z => .427*z, far = z => 1.044*z - run;
  const ring = (z, h) => [[far(z),-h,z], [near(z),-h,z], [near(z),h,z], [far(z),h,z]];
  const front = -.35;
  prism(face, 'slate', [ring(-9,6.3), ring(-5,6.3), ring(front-.6,4.5), ring(front-.3,4.2)]);
  const at = (f, y, z) => [near(z) + (far(z)-near(z))*f, y, z];
  const breaks = [0, .2, .4, .6, .8, 1];
  for (const s of sides) {
    for (let i = 1; i < breaks.length; i++) {
      const [a, b] = [breaks[i-1]+.003, breaks[i]-.003];
      const slope = t => [6.3 + (4.5-6.3)*t, -5 + (front-.6+5)*t];
      const on = (f, t, rise = 0) => { const [y, z] = slope(t); return at(f, s*(y+rise), z+rise*.4); };
      slab(face, 'plate', [on(a,.02), on(b,.02), on(b,.64), on(a,.64)], [0,s,.4], .3, .1);
      slab(face, 'oxide', [on(a,.68), on(b,.68), on(b,.98), on(a,.98)], [0,s,.4], .3, .1);
      const [p, q] = i % 2 ? [a+.02, b-.05] : [a+.05, b-.02];
      slab(face, 'pale', [on(p,.12,.3), on(q,.12,.3), on(q-.015,.54,.3), on(p,.54,.3)], [0,s,.4], .24, .12, .1);
      slab(face, i % 2 ? 'pale' : 'plate', [[at(a,6.3,-9)[0],s*6.3,-9], [at(b,6.3,-9)[0],s*6.3,-9], at(b,s*6.3,-5.2), at(a,s*6.3,-5.2)], [0,s,0], .28, .1);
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

// The deck falls away from the launcher trunk toward a sharp outer edge.
const skin = x => 7.1 - .13*Math.max(0, x-48);

// Wedge-shaped edge armor with a dark shadow line beneath the outer plates.
function chine(wing) {
  const sweep = [140,198,274];
  const depth = (z, inset) => Math.min(inset, edge(z) - 42);
  const wedge = (z, inset, scale) => {
    const x = edge(z) - inset;
    return [[-7.5,-5.5], [-1.6,-2.9], [0,-1.1], [0,1.1], [-1.6,2.9], [-7.5,5.5]]
      .map(([dx, y]) => [x-depth(z,-dx), y*scale, z]);
  };
  prism(wing, 'black', sweep.map(z => wedge(z, .5, .94)));
  // A continuous nose bar ties the plates together at the tip.
  const nose = z => [[-2.2,-1], [0,-.8], [0,.8], [-2.2,1]].map(([dx, y]) => [edge(z)+dx, y, z]);
  prism(wing, 'steel', sweep.map(nose));
  const cuts = [140,159,179,198,217,236,255,274];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i-1]+.35, b = cuts[i]-.35;
    for (const s of sides) {
      const point = (z, inset, y) => [edge(z)-depth(z,inset), s*y, z];
      const out = [1, s*2, 0];
      slab(wing, i % 3 === 2 ? 'steel' : 'plate', [
        point(a,7.4,5.5), point(a,1.9,2.9), point(b,1.9,2.9), point(b,7.4,5.5),
      ], out, .3, .1);
      const step = i % 2 ? [a+1.4,b-5] : [a+5,b-1.4];
      slab(wing, 'pale', [
        point(step[0],6.6,5.36+.26), point(step[0],2.9,3.4+.28), point(step[1],2.9,3.4+.28), point(step[1],6.6,5.36+.26),
      ], out, .22, .1, .1);
      if (i === 2 || i === 5) block(wing, 'lamp', edge((a+b)/2)-1.1, s*2.25, (a+b)/2, .4, .3, 3);
    }
  }
  for (const s of sides) {
    const stripe = z => [[-8.3,5.7], [-7.8,5.7], [-7.8,6.35], [-8.3,6.35]]
      .map(([dx, y]) => [edge(z)+dx, s*y, z]);
    const rings = sweep.map(z => s > 0 ? stripe(z) : stripe(z).reverse());
    prism(wing, 'oxide', rings);
  }
}

// Only the leading edge and the magazines are armored. The rest of the deck
// is light: frames over the web, shield panels, radiators and hatches.
function deckPlan(wing, s) {
  const rim = z => edge(z) - 8.7;

  // Inboard walkway beside the keel, broken over each anchor.
  for (let i = 0; i < 8; i++) {
    const z = 141 + i*18;
    slab(wing, i % 3 === 1 ? 'slate' : 'steel', [
      [28, s*5.9, z], [32.4, s*5.9, z+1.6], [32.4, s*5.9, z+17.3], [28, s*5.9, z+17.3],
    ], [0, s, 0], .8);
  }

  bays(wing, s, [141.4, 197], 8, z => [33.7, 41.3, rim(z)], [
    { hatch: [172] }, { hatch: [160], radiator: [167, 174, 181] },
  ]);
  bays(wing, s, [217.6, 273.4], 8, () => [48.5, 54.8, rim(230)], [
    { hatch: [262], radiator: [227, 234, 241, 248] }, { radiator: [227, 234, 241], hatch: [255] },
  ]);
  // The hull number stays on a painted plate, read with the bow to the right.
  slab(wing, 'plate', [[48.4,199], [rim(230),199], [rim(230),216.8], [48.4,216.8]]
    .map(([x, z]) => [x, s*(skin(x)-.7), z]), [0, s, 0], .7);
  const incline = new Group();
  incline.position.set(56, s*(skin(56)+.06), 207.6);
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

// Long armored lids over the stores of torpedoes, layered like the hull. The
// stores reload the bow, so nothing opens forward out of the wing.
function magazines(wing, s) {
  const x = (bay.columns[0]+bay.columns[1])/2;
  const pitch = (bay.fore - bay.aft)/4;
  loft(wing, 'black', [bay.aft,bay.fore].map(z => frame(z,x-6.65,x+6.65,1,.5,s*6)));
  for (let i = 0; i < 4; i++) {
    const z = bay.aft + (i+.5)*pitch, l = pitch/2-.13;
    const lay = (finish, y, depth, points) => slab(wing, finish, points.map(([u, v]) => [x+u, s*y, z+v*l]), [0,s,0], depth, .12, .2);
    lay('plate', 6.95, .4, [[-6.3,-1], [6.3,-1], [6.3,1], [-6.3,1]]);
    lay('pale', 7.35, .24, i % 2 ? [[-5.3,-.86], [5.3,-.86], [5.3,.5], [2.2,.86], [-5.3,.86]] : [[-5.3,-.86], [2.2,-.86], [5.3,-.5], [5.3,.86], [-5.3,.86]]);
    lay('plate', 7.59, .2, [[-4.2,-.6], [1,-.6], [1,.2], [-1.4,.6], [-4.2,.6]]);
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
