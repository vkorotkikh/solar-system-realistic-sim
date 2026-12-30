import { Group } from 'three';
import { block, drum } from './forms.mjs';
import { pipe } from './machinery.mjs';
import { prism, slab } from './plating.mjs';
import { dock } from './stations.mjs';
import { armor, beam, sides } from './wingParts.mjs';

// Bulk cargo crosses each wing in a closed transfer hull and leaves through a
// docking collar on the beam. The hull is five decks of the ship carried out
// sideways. Its floors face the engines, so their edges run from keel to beam.
// Everything here is drawn about the axis of the cargo tunnel, z = 0.

const deep = (dock.fore - dock.aft)/2, high = dock.half - armor;
const floors = [0, 1, 2, 3, 4], pitch = 2*deep/5;
const deck = i => i*pitch - deep;
const reach = 12; // How far the collar runs out to meet another ship.

// Bays along the hull. Two frames ring it, on either side of the handling hatch.
const flank = 28.4, root = 33.2, hoops = [39.4, 58.6], rim = 68.4;

const mix = (a, b, t) => a.map((n, i) => n + (b[i]-n)*t);
// Corners of a clipped rectangle across the tunnel, CCW from the beam.
const corners = ([x, h, w, c]) => [
  [h,c-w], [h,w-c], [h-c,w], [c-h,w], [-h,w-c], [-h,c-w], [c-h,-w], [h-c,-w],
].map(([y, z]) => [x, y, z]);
// The collar's octagon. Its walls stay equally thick all the way round.
const octagon = (x, r) => [x, r, r, 4.2 - .586*(10-r)];
const { tunnel } = dock;

// A length of hull around a clear opening, `hole` from the axis.
function tube(parent, finish, from, to, hole) {
  const [a, b] = [from, to].map(corners), [p, q] = [from, to].map(([x]) => corners(octagon(x, hole)));
  for (let i = 0; i < 8; i++) {
    const j = (i+1) % 8;
    prism(parent, finish, [[a[i],a[j],p[j],p[i]], [b[i],b[j],q[j],q[i]]]);
  }
}

// Plate on side `i` of a length of hull. `u` runs along that side.
function wrap(parent, finish, i, from, to, [u0, u1], depth, { bevel = .1, narrow = 0, sink = .1 } = {}) {
  const [a, b] = [from, to].map(corners), j = (i+1) % 8;
  const at = (ring, u) => mix(ring[i], ring[j], u);
  const [, y, z] = at(a, .5);
  slab(parent, finish, [at(a,u0), at(a,u1), at(b,u1-narrow), at(b,u0+narrow)], [0,y,z], depth, bevel, sink);
}

// Plate on the face of the collar, from `r0` to `r1` out from the axis.
function sector(parent, finish, x, i, [r0, r1], [u0, u1], depth, bevel = .06) {
  const [a, b] = [r0, r1].map(r => corners(octagon(x, r))), j = (i+1) % 8;
  slab(parent, finish, [mix(a[i],a[j],u0), mix(b[i],b[j],u0), mix(b[i],b[j],u1), mix(a[i],a[j],u1)], [1,0,0], depth, bevel, .1);
}

const lens = (parent, finish, x, y, z, r, h) => { drum(parent, finish, x, y, z, r, h, 12).rotation.y = Math.PI/2; };

// ---- Transfer hull ----

// Outline in [x, z] with each corner clipped, going round from x0, z0.
function outline([x0, x1], [z0, z1], [a = 0, b = 0, c = 0, d = 0] = []) {
  return [
    ...a ? [[x0,z0+a], [x0+a,z0]] : [[x0,z0]], ...b ? [[x1-b,z0], [x1,z0+b]] : [[x1,z0]],
    ...c ? [[x1,z1-c], [x1-c,z1]] : [[x1,z1]], ...d ? [[x0+d,z1], [x0,z1-d]] : [[x0,z1]],
  ];
}
// Plate on the upper or lower face, its foot `level` over the light hull.
const lay = (hull, s, finish, points, level = 0, depth = armor) =>
  slab(hull, finish, points.map(([x, z]) => [x, s*(high+level), z]), [0,s,0], depth, .1, .1);

function shell(hull, up) {
  const section = [high, deep, .5], [a, b] = hoops, x = (a+b)/2;
  prism(hull, 'slate', [corners([flank, ...section]), corners([a, ...section])]);
  // The cargo arms lie in two troughs, one on each side of the hatch.
  block(hull, 'slate', x, -up*.7, 0, b-a, 2*high-1.4, 2*deep);
  block(hull, 'slate', x, up*(high-.7), 0, b-a, 1.4, 3*pitch);
  for (const t of sides) block(hull, 'slate', x, up*(high-.7), t*(deep-.3), b-a, 1.4, .6);
  tube(hull, 'slate', [b, ...section], [rim, ...section], tunnel+.6);
  const end = [dock.wall, high-1.2, deep-.8, .5];
  tube(hull, 'slate', [rim, ...section], end, tunnel+.6);
  // Red orange marks the end of the hull, so that a pilot sees the port from any side.
  for (const i of [0, 2, 4, 6]) {
    for (const k of floors) wrap(hull, 'oxide', i, [rim, ...section], end, [k/5+.006, (k+1)/5-.006], armor);
  }
  // The root seats on the flank and carries the wing's load round the port in the keel.
  for (const s of sides) {
    block(hull, 'steel', 29.3, s*12.9, 0, 1.8, 2.5, 2*deep+.4);
    for (const k of floors) {
      const [p, q] = [deck(k)+.25, deck(k+1)-.25];
      slab(hull, 'plate', [[30.2,s*13.85,p], [30.2,s*13.85,q], [root,s*high,q], [root,s*high,p]], [.6,s,0], armor, .1, 1.2);
    }
    for (const h of hoops) block(hull, 'steel', h, s*(high+.2), 0, .8, 1.2, 2*deep+.4);
  }
  for (const h of hoops) block(hull, 'steel', h, 0, -deep, .78, 2*high, .5);
  // The wing's front slopes away beside the end of the hull and leaves this corner bare.
  for (const s of sides) slab(hull, 'plate', [[62.1,s*11.95,deep], [68.2,s*11.95,deep], [68.2,s*8,deep]], [0,0,1], .28, .08, .1);
}

// One lit window to a deck.
function lights(hull, s, x, z, length) {
  block(hull, 'edge', x, s*(high+.2), z, length, .6, 1.3);
  block(hull, 'black', x, s*(high+.48), z, length-.3, .1, 1);
  for (const d of [-1, 0, 1]) block(hull, 'lamp', x+d*(length-.5)/3, s*(high+.52), z, (length-.5)/3-.3, .06, .56);
}

function faces(hull, up) {
  const [a, b] = hoops;
  for (const s of sides) {
    // Two rails take the pull of a docked ship past the hatch and back to the keel.
    for (const t of sides) lay(hull, s, 'edge', outline([root+.05, rim-.05], t > 0 ? [deep-.65, deep+.03] : [-.03-deep, .65-deep]), 0, .56);
    // Floor edges run between the plates from the root to the rim.
    for (const k of [1, 2, 3, 4]) {
      const runs = s === up ? [[root,a], [b,rim]] : [[root,rim]];
      for (const [p, q] of runs) block(hull, 'steel', (p+q)/2, s*high, deck(k), q-p, .8, .36);
    }
    for (const k of floors) {
      const span = [deck(k)+(k ? .28 : .75), deck(k+1)-(k < 4 ? .28 : .75)], z = (span[0]+span[1])/2;
      lay(hull, s, 'plate', outline([root+.1, a-.5], span));
      lights(hull, s, 36.2, z, 4);
      lay(hull, s, 'plate', outline([b+.5, rim-.1], span));
      lay(hull, s, 'pale', outline([60, 67.4], [span[0]+.4, span[1]-.4], [.9,.9,.9,.9]), armor, .24);
    }
    if (s === up) continue;
    // The lower face has no hatch. Its plates run in courses with staggered joints.
    for (const [z0, z1, cuts] of [[0, 2, [a+.4, 50, b-.4]], [2, 3, [a+.4, 46.6, b-.4]], [3, 5, [a+.4, 50, b-.4]]]) {
      for (let i = 1; i < cuts.length; i++) {
        const x = [cuts[i-1]+.12, cuts[i]-.12], z = [deck(z0)+(z0 ? .28 : .75), deck(z1)-(z1 < 5 ? .28 : .75)];
        lay(hull, s, 'plate', outline(x, z));
      }
    }
  }
}

// Loads too big for the tunnel go in and out through the upper face.
function handlingHatch(hull, s) {
  const [a, b] = hoops, x0 = a+1, x1 = b-1, x = (x0+x1)/2, w = 1.5*pitch;
  const y = s*(high+.2);
  for (const t of sides) {
    block(hull, 'steel', x, y, t*(w-.2), b-a-.8, .9, .5);
    block(hull, 'steel', x+t*(x1-x0+.6)/2, y, 0, .6, .9, 2*w-1);
    // Each leaf swings up on the frame at its end, clear of both arms.
    const at = u => x + t*u, z = w-.6, l = (x1-x0)/2;
    lay(hull, s, 'plate', [[at(.04),-z], [at(l),-z], [at(l),z], [at(.04),z]], 0, .36);
    lay(hull, s, 'pale', [[at(1.8),1-z], [at(l-2),1-z], [at(l-.7),2.3-z], [at(l-.7),z-2.3], [at(l-2),z-1], [at(1.8),z-1]], .36, .24);
    for (const d of sides) block(hull, 'lamp', x+t*(l+.3), s*(high+.68), d*(w-1.4), .24, .1, 1.4);
  }
  // Tongues from alternate leaves lock across the joint.
  for (const k of floors) {
    const t = k % 2 ? 1 : -1, z = (k-2)*2.4;
    lay(hull, s, 'steel', outline([x+(t > 0 ? -.9 : -1.4), x+(t > 0 ? 1.4 : .9)], [z-1.05, z+1.05]), .36, .3);
  }
}

// A pair of folding arms, stowed flush, with the shoulder outboard and the elbow
// inboard. The fore arm telescopes, so they reach over the hold of a ship on the
// collar.
function arms(hull, s) {
  const [a, b] = hoops, y = s*11.95, turn = -s*Math.PI/2;
  for (const t of sides) {
    const z = t*(1.5*pitch + 1.95), upper = z-t*.85, fore = z+t*.85, shoulder = b-2.1, elbow = a+2;
    block(hull, 'black', (a+b)/2, s*10.75, z, b-a-1, .2, 3.8);
    drum(hull, 'steel', shoulder, y-s*.1, z, 1.55, 1.7, 16).rotation.x = turn;
    drum(hull, 'plate', shoulder, y+s*.8, z, 1.1, .3, 16).rotation.x = turn;
    beam(hull, 'pale', [shoulder-1,y,upper], [elbow,y,upper], 1.45, 1.3);
    beam(hull, 'pale', [elbow,y,fore], [shoulder-5.6,y,fore], 1.3, 1.1);
    beam(hull, 'edge', [shoulder-6,y,fore], [shoulder-4,y,fore], .9, .8);
    block(hull, 'steel', elbow, y, z, 1.6, 1.5, 3.2);
    for (const q of [upper, fore]) drum(hull, 'plate', elbow, y+s*.8, q, .6, .2, 12).rotation.x = turn;
    for (const q of [upper, fore]) block(hull, 'steel', (elbow+shoulder)/2-.8, y, q, .6, 1.46, 1.6);
    // Wrist and grapple.
    block(hull, 'steel', shoulder-3.6, y, fore, 1, 1.2, 1.2);
    for (const d of sides) block(hull, 'steel', shoulder-2.7, y, fore+d*.42, 1.2, .5, .24);
  }
}

// The aft wall stands behind the open frame, so it is light hull: plain shield
// panels, set between the same two frames.
function aftWall(hull) {
  for (const [x0, x1] of [[32.4,39], [39.8,49], [49,58.2], [59,68.2]]) {
    for (const [i, [y0, y1]] of [[-11.5,-4.2], [-4,4], [4.2,11.5]].entries()) {
      const at = (x, y) => [x, y, -deep];
      slab(hull, i === 1 ? 'slate' : 'steel', [at(x0+.1,y0), at(x1-.1,y0), at(x1-.1,y1), at(x0+.1,y1)], [0,0,-1], .2, .08, .1);
    }
  }
}

// ---- Docking collar ----

// The moving ring, with its seal face at x = 0. Two of these mate with each
// other: on each side a petal faces the socket of the other ship's collar.
function ringHead(head, docked) {
  tube(head, 'steel', octagon(-3.6, 9.7), octagon(-.3, 9.7), tunnel+.03);
  tube(head, 'black', octagon(-.5, 8.5), octagon(-.18, 8.5), tunnel+.24);
  tube(head, 'edge', octagon(-.5, 8), octagon(-.02, 8), 7.7);
  tube(head, 'edge', octagon(-.5, tunnel+.22), octagon(-.04, tunnel+.22), tunnel);
  const out = docked ? 1.5 : 0;
  for (let i = 0; i < 8; i++) {
    const on = (finish, x0, x1, u, depth, options) => wrap(head, finish, i, octagon(x0, 9.7), octagon(x1, 9.7), u, depth, options);
    if (i % 2) {
      // Covers over the couplings for propellant, coolant, gas and power.
      on('plate', -3.5, -.1, [.03,.97], armor);
      sector(head, 'slate', -.3, i, [8.55,9.65], [.01,.99], .18);
      for (const u of [[.05,.48], [.52,.95]]) sector(head, 'pale', -.12, i, [8.72,9.5], u, .12);
      continue;
    }
    on('pale', out-3.4, out, [.05,.46], .5, { bevel: .16, narrow: .07 });
    on('plate', -3.5, -2.5, [.52,.96], armor);
    on('black', -2.4, -.02, [.54,.94], .05, { bevel: .02 });
    for (const u of [[.515,.545], [.935,.965]]) on('edge', -2.4, -.02, u, .34);
    on('edge', -1.7, -.8, [.7,.78], .3);
    // Latches sit in pockets between the plates of the face.
    for (const [u, depth] of [[[.005,.2], .3], [[.28,.72], .2], [[.8,.995], .3]]) sector(head, 'plate', -.3, i, [8.55,9.62], u, depth);
    for (const u of [.24, .76]) {
      sector(head, 'black', -.3, i, [8.55,9.62], [u-.038,u+.038], .04, .01);
      sector(head, 'edge', -.3, i, [8.75,9.4], [u-.018,u+.018], .2);
    }
  }
  // Lights to line up on, and nothing here stands proud of the seal face.
  for (const s of sides) block(head, 'lamp', -.07, s*9.1, 0, .08, .2, 3.6);
  // Lidar and cameras on one side look at the other ship's target.
  block(head, 'black', -.09, 0, 9.1, .06, 3.4, .84);
  for (const [y, r] of [[-1.1,.28], [0,.36], [1.1,.28]]) {
    lens(head, 'edge', -.06, y, 9.1, r, .06);
    lens(head, 'ion', -.03, y, 9.1, r*.6, .05);
  }
  block(head, 'black', -.09, 0, -9.1, .06, 2.6, .84);
  block(head, 'cream', -.05, 0, -9.1, .06, 2.2, .14);
  block(head, 'cream', -.05, 0, -9.1, .07, .14, .7);
}

// Two armored leaves close the port. They open inward, so the pressure in the
// tunnel holds them on their seats, and lie flat along its walls.
function doors(head, open) {
  for (const s of sides) {
    const leaf = new Group();
    leaf.position.set(-.74, s*(open ? tunnel+.48 : tunnel), 0);
    if (open) leaf.rotation.z = -s*Math.PI/2;
    head.add(leaf);
    // y runs from the hinge to the joint between the leaves.
    const put = (finish, points, x, depth, bevel = .1) => slab(leaf, finish, points.map(([y, z]) => [x, -s*y, z]), [1,0,0], depth, bevel, x ? .05 : .3);
    const c = octagon(0, tunnel)[3], w = tunnel-.06;
    put('slate', [[.06,c-w], [c,-w], [w,-w], [w,w], [c,w], [.06,w-c]], 0, .06, .02);
    put('plate', [[.16,-2.2], [6.88,-2.2], [6.88,2.2], [.16,2.2]], .04, .22, .08);
    for (const t of sides) put('plate', [[.16,t*2.3], [6.88,t*2.3], [6.88,t*(w-.1)], [c+.1,t*(w-.1)], [.16,t*(w-c-.1)]], .04, .22, .08);
    put('pale', [[2.4,-3.6], [4.8,-3.6], [5.9,-2.5], [5.9,2.5], [4.8,3.6], [2.4,3.6]], .24, .16, .08);
    // Cross hairs for a pilot on the way in.
    put('cream', [[.6,-.15], [1.9,-.15], [1.9,.15], [.6,.15]], .24, .06, .01);
    for (const t of sides) put('cream', [[6.6,t*5.75], [6.85,t*5.75], [6.85,t*6.7], [6.6,t*6.7]], .24, .06, .01);
    // Tongues from alternate leaves lock across the joint.
    for (const k of [-2, -1, 0, 1, 2]) if ((k % 2 === 0) === (s > 0)) {
      put('steel', [[6,k*2.3-.95], [7.7,k*2.3-.95], [7.7,k*2.3+.95], [6,k*2.3+.95]], .24, .16, .06);
    }
  }
}

// The collar's seat on the hull, and four fenders at its corners. A ship that
// comes in askew meets the fenders first, and they pass the knock to the wing box.
function seat(hull) {
  tube(hull, 'steel', octagon(69.8, 9.9), octagon(72.5, 9.9), 9.1);
  for (let i = 0; i < 8; i++) wrap(hull, 'plate', i, octagon(70.1, 9.9), octagon(71.8, 9.9), [.02,.98], .24);
  for (const s of sides) for (const t of sides) {
    const post = (finish, x0, x1, d) => {
      const ring = x => [[10.7-d,6.8+d*2], [10.7-d,9.1-d*.4], [9.6-d*.4,10.1-d], [6.8+d*2,10.1-d]].map(([y, z]) => [x, s*y, t*z]);
      const rings = [x0, x1].map(ring);
      prism(hull, finish, s*t > 0 ? rings : rings.map(r => r.reverse()));
    };
    post('steel', 69.8, 74.2, .25);
    post('plate', 74.2, 75.1, 0);
    post('black', 75, 75.95, .4);
  }
}

// Two telescoping lengths of tunnel carry the ring out on four rams. They nest
// in the end of the hull when the collar is stowed.
function extension(hull) {
  const lip = dock.lip + reach, outer = 8.95, inner = 8.35, join = 79;
  tube(hull, 'slate', octagon(70.5, outer), octagon(join, outer), inner+.1);
  tube(hull, 'edge', octagon(join-.6, outer+.3), octagon(join+.2, outer+.3), inner+.05);
  tube(hull, 'slate', octagon(join-1.5, inner), octagon(lip-3.5, inner), tunnel+.85);
  for (const [r, x0, x1, count] of [[outer, 72, join-.6, 3], [inner, join+.2, lip-3.6, 3]]) {
    const step = (x1-x0)/count;
    for (let k = 0; k < count; k++) {
      const [a, b] = [x0+k*step, x0+(k+1)*step];
      for (let i = 0; i < 8; i++) wrap(hull, (i+k) % 2 ? 'steel' : 'plate', i, octagon(a+.12, r), octagon(b-.12, r), [.02,.98], .16, { bevel: .08 });
    }
  }
  for (const s of sides) for (const t of sides) {
    const y = s*7.6, z = t*7.6;
    pipe(hull, 'steel', [71.6,y,z], [78.4,y,z], .46, 8);
    pipe(hull, 'edge', [78.4,y,z], [lip-3.5,y,z], .28, 8);
  }
}

// The tunnel as another ship sees it: a lit way in, with rails on its floor and
// a rack of twelve 40-foot containers riding out on them.
function cargoWay(hull) {
  const x0 = hoops[1], lip = dock.lip + reach, long = lip-1-x0, x = x0+long/2, floor = -tunnel-.06;
  block(hull, 'slate', x, 0, floor-.4, long, 9, .8);
  for (const y of [-3, 3]) block(hull, 'edge', x, y, floor+.1, long, .5, .4);
  for (let i = 0; i < 14; i++) block(hull, 'steel', x0+1.5+i*2, 0, floor+.06, .5, 5, .3);
  for (const s of sides) block(hull, 'lamp', x+7, s*3.4, tunnel+.6, long-16, .3, .5);
  tube(hull, 'pale', octagon(x0-.2, tunnel+.7), octagon(77.4, tunnel+.7), tunnel+.55);
  for (const a of [62, 69, 76]) {
    tube(hull, 'steel', octagon(a-.25, tunnel+.65), octagon(a+.25, tunnel+.65), tunnel+.12);
    tube(hull, 'lamp', octagon(a+.2, tunnel+.5), octagon(a+.3, tunnel+.5), tunnel+.3);
  }
  // The gate to the sorting hall inside the hull.
  block(hull, 'black', x0+.1, 0, 0, .3, 11, 13);
  for (const s of sides) block(hull, 'lamp', x0+.3, s*5.2, 0, .1, .3, 9);
  const [w, h, l] = [2.44, 2.59, 12.19], front = 84;
  block(hull, 'steel', front-l/2, 0, floor+.55, l+.6, 8, .5);
  for (let i = 0; i < 12; i++) {
    const y = (i%3-1)*(w+.12), z = floor+.86 + h/2 + Math.floor(i/3)*(h+.1);
    block(hull, ['cream','edge','pale','weave','cream','steel','edge','pale','cream','steel','weave','edge'][i], front-l/2, y, z, l, w, h);
    block(hull, 'black', front+.02, y, z, .06, .08, h-.2);
    for (const d of [-.8, -.35, .35, .8]) block(hull, 'edge', front+.06, y+d, z, .1, .07, h-.3);
  }
}

export function addDock(wing, up, docked) {
  const hull = new Group();
  hull.position.z = (dock.aft + dock.fore)/2;
  wing.add(hull);
  shell(hull, up);
  faces(hull, up);
  handlingHatch(hull, up);
  arms(hull, up);
  aftWall(hull);
  seat(hull);
  const head = new Group();
  head.position.x = dock.lip + (docked ? reach : 0);
  hull.add(head);
  ringHead(head, docked);
  doors(head, docked);
  if (!docked) return;
  extension(hull);
  cargoWay(hull);
}
