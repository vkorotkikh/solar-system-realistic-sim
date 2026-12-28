import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';
import { fit, sensorPod } from './machinery.mjs';
import { lettering, prism, slab } from './plating.mjs';
import { launch } from './stations.mjs';

// Pavonis carries her missiles in the wings. The front of each wing is a closed
// box: light hull plates over the frames and thin armor over those. Two launch
// bays open through its upper face. Behind it the wing is an open frame that
// carries closed pods. Like the hull, both parts are decks stacked along the thrust.

const sides = [-1, 1];
export const height = { frame: 12, front: 13.2 };
const armor = .3, hull = height.front - armor;
const shoulder = 8; // Half the depth of the outer edge, where the slopes start.

const aft = z => 51 + (z - 140) * 19 / 58;
const middle = z => 40 + (z - 140) * 9 / 93;
const edge = z => z < 198 ? aft(z) : 70;

// Frames line up with every second frame of the hull, so the thrust runs straight
// across. The one at the cargo lock stops short to leave the lock clear.
const frames = [141, 152.5, 164, 175.5, 187, 198.5, 210, 221.5, 232.4];
const lockFrame = 6;

// ---- Building blocks ----

const add = (a, b, k = 1) => a.map((n, i) => n + k*b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => a.map(n => n / Math.hypot(...a));

// Straight member of rectangular section, `w` across and `h` deep.
function beam(parent, finish, a, b, w, h = w, up = [0, 1, 0]) {
  const d = unit(add(b, a, -1));
  const u = unit(cross(up, d)), v = cross(d, u);
  const ring = p => [[-1,-1], [1,-1], [1,1], [-1,1]].map(([i, j]) => add(add(p, u, i*w/2), v, j*h/2));
  prism(parent, finish, [ring(a), ring(b)]);
}

// An I-beam: two flanges on a web, with stiffeners along it.
function girder(parent, a, b, w, h, up = [0, 1, 0]) {
  const d = unit(add(b, a, -1)), v = cross(d, unit(cross(up, d)));
  for (const s of sides) beam(parent, 'steel', add(a, v, s*(h/2-.17)), add(b, v, s*(h/2-.17)), w, .34, up);
  beam(parent, 'slate', a, b, w*.3, h-.5, up);
  const length = Math.hypot(...add(b, a, -1)), count = Math.floor(length/3.2);
  for (let i = 1; i < count; i++) {
    const p = add(a, d, length*i/count);
    beam(parent, 'steel', add(p, d, -.11), add(p, d, .11), w*.86, h-.5, up);
  }
}

// A solid between two outlines of [x, z] with matching corners, mirrored by `s`.
function tier(parent, finish, s, y0, low, y1, high = low) {
  const area = low.reduce((sum, [x, z], i) => {
    const [x1, z1] = low[(i+1) % low.length];
    return sum + z*x1 - x*z1;
  }, 0);
  const ring = (outline, y) => {
    const points = outline.map(([x, z]) => [x, s*y, z]);
    return area*s > 0 ? points : points.reverse();
  };
  prism(parent, finish, [ring(low, y0), ring(high, y1)]);
}

const box = (x0, x1, z0, z1) => [[x0,z0], [x1,z0], [x1,z1], [x0,z1]];

// Armor plate on a four-cornered face, with up to two more on top. `style`
// picks how the upper plates are cut; the corners run a, b along one side and
// c, d back along the other.
function plate(parent, finish, corners, out, style = -1) {
  slab(parent, finish, corners, out, armor, .1, .1);
  if (style < 0) return;
  const [a, b, c, d] = corners;
  const n = unit(cross(add(b, a, -1), add(d, a, -1)));
  const lift = n[0]*out[0] + n[1]*out[1] + n[2]*out[2] > 0 ? 1 : -1;
  const at = (u, v, level) => add(a.map((_, i) =>
    (a[i]*(1-u) + b[i]*u)*(1-v) + (d[i]*(1-u) + c[i]*u)*v), n, lift*(armor + level*.24));
  const lay = (paint, level, ...points) => slab(parent, paint, points.map(([u, v]) => at(u, v, level)), out, .24, .12, .1);
  if (style === 0) {
    lay('pale', 0, [.08,.1], [.92,.1], [.92,.62], [.7,.9], [.08,.9]);
    lay('plate', 1, [.16,.22], [.66,.22], [.66,.5], [.5,.74], [.16,.74]);
  } else if (style === 1) {
    lay('plate', 0, [.08,.1], [.56,.1], [.44,.9], [.08,.9]);
    lay('pale', 0, [.62,.1], [.92,.1], [.92,.9], [.5,.9]);
  } else {
    lay('pale', 0, [.08,.1], [.92,.1], [.92,.9], [.3,.9], [.08,.6]);
  }
}

// ---- Armored front ----

// The outline at the outer edge, and the smaller one where the slopes meet the
// flat faces. Both stay clear of the armor's depth.
const { aft: bulkhead, nose } = launch;
const rakeAt = (z, inset) => (246.32 - armor - inset - .7223*z) / .6917;
const slope = 8;
const rim = 70 - armor, flat = rim - slope;

// The flat faces run out to `outer`. Ahead of `step` the slope cuts across them.
const outer = 60.45, inboard = 48.9, step = 265.2, fore = 281.2;
const slopeAt = x => (246.02 - slope - .6917*x) / .7223;

function shell(wing, s, bays) {
  const { floor, bays: wells, z: [z0, z1], brow } = launch, top = hull;

  // Solid parts of the box, up to the light hull plates. The bays are wells.
  if (bays) {
    const edges = [28, ...wells.flat(), outer];
    for (let i = 0; i < edges.length; i += 2) tier(wing, 'slate', s, floor, box(edges[i], edges[i+1], bulkhead, step), top);
    for (const [x0, x1] of wells) {
      tier(wing, 'slate', s, floor, box(x0, x1, bulkhead, z0), top);
      tier(wing, 'slate', s, floor, box(x0, x1, z1, step), top);
    }
  } else tier(wing, 'slate', s, floor, box(28, outer, bulkhead, step), top);
  tier(wing, 'slate', s, floor, box(28, inboard, step, fore), top);
  const side = [[outer,bulkhead], [rim,bulkhead], [rim,274], [outer,fore]];
  tier(wing, 'slate', s, floor, side, shoulder);
  tier(wing, 'slate', s, shoulder, side, top,
    [[outer,bulkhead], [flat,bulkhead], [flat,slopeAt(flat)], [outer,slopeAt(outer)]]);
  const wedge = [[inboard,step], [outer,step], [outer,fore], [inboard,fore]];
  tier(wing, 'slate', s, floor, wedge, shoulder+.7);
  tier(wing, 'slate', s, shoulder+.6, wedge, top, [[inboard,step], [outer,step], [outer,slopeAt(outer)], [rakeAt(fore,slope),fore]]);
  const tip = [[28,fore], [rakeAt(fore,0),fore], [rakeAt(nose,0),nose], [28,nose]];
  tier(wing, 'slate', s, 0, tip, shoulder);
  tier(wing, 'slate', s, shoulder, tip, top, [[28,fore], [rakeAt(fore,slope),fore], [rakeAt(brow,slope),brow], [28,brow]]);
}

// Two launch bays, side by side. Each has a pair of doors that swing up and
// out, and a cradle that lifts three missiles clear of the wing at a time.
// `open` lists the bays, 0 or 1, whose doors stand open.
function launchBays(wing, s, open) {
  const { bays, z: [z0, z1], floor } = launch;
  bays.forEach(([x0, x1], i) => {
    const x = (x0+x1)/2, z = (z0+z1)/2, w = (x1-x0)/2, l = (z1-z0)/2, isOpen = open.includes(i);
    // A raised coaming seals the doors and keeps the blast off the armor.
    for (const d of sides) {
      block(wing, 'steel', x+d*(w+.25), s*(hull+.2), z, .5, .75, 2*l+1);
      block(wing, 'steel', x, s*(hull+.2), z+d*(l+.25), 2*w, .75, .5);
      block(wing, 'oxide', x+d*(w+.72), s*(hull+armor-.02), z, .4, .12, 2*l+1.8);
      block(wing, 'oxide', x, s*(hull+armor-.02), z+d*(l+.72), 2*w+1, .12, .4);
      block(wing, 'lamp', x+d*(w+.25), s*(hull+.6), z1-1, .24, .1, 1.4);
    }
    for (const d of sides) {
      const leaf = new Group();
      leaf.position.set(x+d*(w-.05), s*hull, z);
      if (isOpen) leaf.rotation.z = -s*d*1.85;
      wing.add(leaf);
      // u runs from the hinge to the middle of the bay, v along it.
      const lay = (finish, y, depth, points) => slab(leaf, finish, points.map(([u, v]) => [-d*u*(w-.12), s*y, v*(l-.1)]), [0,s,0], depth, .13, y ? .1 : .6);
      lay('plate', 0, .42, [[0,-1], [1,-1], [1,1], [0,1]]);
      lay('pale', .42, .24, [[.1,-.93], [.88,-.93], [.88,.52], [.5,.74], [.1,.74]]);
      lay('plate', .66, .2, [[.24,-.8], [.72,-.8], [.72,.1], [.48,.24], [.24,.24]]);
      lay('oxide', .42, .1, [[.1,.8], [.88,.8], [.88,.92], [.1,.92]]);
      if (isOpen) for (let k = -3; k <= 3; k++) block(leaf, 'slate', -d*w/2, -s*.7, k*(l-.6)/3, w*.88, .3, .4);
    }
    if (!isOpen) return;
    // The cradle, raised, over the shaft it came up.
    for (const d of sides) {
      block(wing, 'black', x+d*(w-.15), s*(floor+hull)/2, z, .1, hull-floor, 2*l-.2);
      for (let k = -3; k <= 3; k++) block(wing, 'steel', x+d*(w-.3), s*(floor+hull)/2, z+k*3.2, .3, hull-floor-.4, .4);
      block(wing, 'lamp', x+d*(w-.45), s*(hull-1.2), z, .1, .2, 12);
      beam(wing, 'edge', [x-w+1,s*floor,z+d*4.4], [x+w-1,s*(hull-2.2),z+d*4.4], .4, .4);
      beam(wing, 'edge', [x+w-1,s*floor,z+d*4.4], [x-w+1,s*(hull-2.2),z+d*4.4], .4, .4);
    }
    for (const d of [-5, 0, 5]) block(wing, 'steel', x, s*(hull-1.7), z+d, 2*w-1.6, .7, .8);
    for (const d of [-1, 0, 1]) {
      block(wing, 'slate', x+d*3.5, s*(hull-1.2), z, 1.4, .4, 13);
      missile(wing, x+d*3.5, s*(hull+.5), z);
    }
  });
}

// Drawn at rest in its cradle, nose toward the bow.
export function missile(parent, x, y, z) {
  drum(parent, 'cream', x, y, z-.6, 1.3, 8.6, 12);
  drum(parent, 'steel', x, y, z+4.9, 1.3, 2.4, 12, 1.05);
  drum(parent, 'oxide', x, y, z+6.35, 1.05, .5, 12, .9);
  drum(parent, 'slate', x, y, z+6.75, .9, .3, 12, .45);
  drum(parent, 'black', x, y, z-5.4, .95, 1, 12, 1.2);
  for (const d of [-3.4, 2]) drum(parent, 'steel', x, y, z+d, 1.4, .5, 12);
  for (const t of sides) {
    block(parent, 'steel', x+t*.95, y+.95, z-4, .7, .14, 1.6, t*Math.PI/4);
    block(parent, 'steel', x+t*.95, y-.95, z-4, .7, .14, 1.6, -t*Math.PI/4);
  }
}

function frontArmor(wing, s, bays) {
  const { brow } = launch;
  const top = [0, s, 0];
  const at = (x, z, y = hull) => [x, s*y, z];
  const cuts = (a, b, n, gap = .11) => Array.from({ length: n }, (_, i) => [a+(b-a)*i/n+gap, a+(b-a)*(i+1)/n-gap]);

  // The raked edge meets the enemy first. Its upper course is red orange.
  const mix = (p, q, t) => p.map((n, i) => n + (q[i]-n)*t);
  const [r0, r1] = [[rim, 274], [rakeAt(nose, 0), nose]], [t0, t1] = [[flat, slopeAt(flat)], [rakeAt(brow, slope), brow]];
  const lowAt = t => at(r0[0]+(r1[0]-r0[0])*t, r0[1]+(r1[1]-r0[1])*t, shoulder);
  const highAt = t => at(t0[0]+(t1[0]-t0[0])*t, t0[1]+(t1[1]-t0[1])*t);
  const run = list => list.slice(1).map((b, i) => [list[i]+.003, b-.003]).entries();
  for (const [i, [a, b]] of run([0, .3, .66, 1])) {
    const out = [.6917, s*1.2, .7223];
    plate(wing, 'plate', [lowAt(a), lowAt(b), mix(lowAt(b), highAt(b), .66), mix(lowAt(a), highAt(a), .66)], out, [2,0,1][i]);
  }
  for (const [, [a, b]] of run([0, .2, .4, .6, .8, 1])) {
    plate(wing, 'oxide', [mix(lowAt(a), highAt(a), .685), mix(lowAt(b), highAt(b), .685), highAt(b), highAt(a)], [.6917, s*1.2, .7223]);
  }
  if (bays) {
    // Two courses with staggered joints, and a dark channel between them for
    // the running lights.
    const on = (t, y) => [lowAt(t)[0], y, lowAt(t)[2]], out = [1, 0, 1];
    for (const [i, [a, b]] of run([0, .18, .54, .8, 1])) plate(wing, 'plate', [on(a,1), on(b,1), on(b,shoulder), on(a,shoulder)], out, [-1,0,2,1][i]);
    for (const [i, [a, b]] of run([0, .4, .62, 1])) plate(wing, 'plate', [on(a,-1), on(b,-1), on(b,-shoulder), on(a,-shoulder)], out, [2,-1,0][i]);
    for (const [i, [a, b]] of run([0, .25, .5, .75, 1])) {
      slab(wing, 'black', [on(a,-.9), on(b,-.9), on(b,.9), on(a,.9)], out, .05, .02, .1);
      if (i % 2) slab(wing, 'lamp', [on(a+.07,-.2), on(b-.07,-.2), on(b-.07,.2), on(a+.07,.2)], out, .16, .04, .1);
    }
  }
  // The blunt nose beside the hull.
  const [nx] = r1, [bx] = t1;
  plate(wing, 'plate', [at(28.2,nose,shoulder), at(nx-.1,nose,shoulder), at(bx-.1,brow), at(28.2,brow)], [0,s,1], 0);
  if (bays) for (const [a, b] of [[-shoulder+.1,-.11], [.11,shoulder-.1]]) {
    slab(wing, 'plate', [[28.2,a,nose], [nx-.1,a,nose], [nx-.1,b,nose], [28.2,b,nose]], [0,0,1], armor, .1, .1);
  }

  // Outer edge. The middle of each slope stays smooth for the hull number.
  for (const [i, [a, b]] of cuts(bulkhead, t0[1], 3).entries()) {
    const end = i === 2 ? 274 : b;
    plate(wing, i === 1 ? 'slate' : 'plate', [at(rim,a,shoulder), at(rim,end-.1,shoulder), at(flat,b), at(flat,a)], [1,s,0], i === 1 ? -1 : 2);
    plate(wing, 'plate', [at(rim,a,1), at(rim,end-.1,1), at(rim,end-.1,shoulder), at(rim,a,shoulder)], [1,0,0], bays ? [0,-1,2][i] : [-1,2,1][i]);
    if (bays) slab(wing, 'black', [at(rim,a,-.9), at(rim,end-.1,-.9), at(rim,end-.1,.9), at(rim,a,.9)], [1,0,0], .05, .02, .1);
  }
  // Flat faces. The upper one is plated around the launch bays, the lower one
  // from side to side.
  const face = (x0, x1, a, b, style) => plate(wing, 'plate', [at(x0+.1,a+.1), at(x0+.1,b-.1), at(x1-.1,b-.1), at(x1-.1,a+.1)], top, style);
  if (bays) {
    const [[x0, x1], [x2, x3]] = launch.bays, [z0, z1] = launch.z, k = 1;
    face(28.6, x0-k, bulkhead, step-.1);
    face(x1+k, x2-k, bulkhead, step-.1);
    face(x3+k, flat-.05, bulkhead, 249, 0);
    face(x3+k, flat-.05, 249, step-.1, 1);
    face(x0-k, x1+k, bulkhead, z0-k, 1);
    face(x2-k, x3+k, bulkhead, z0-k, 0);
    face(x0-k, x1+k, z1+k, step-.1);
    face(x2-k, x3+k, z1+k, step-.1);
  } else {
    face(28.6, 45.2, bulkhead, 247, 0);
    face(45.2, flat-.05, bulkhead, 243, 2);
    face(28.6, 45.2, 247, step-.1, 1);
    face(45.2, flat-.05, 243, step-.1, 0);
  }
  face(28.6, inboard, step-.1, fore, bays ? 0 : 2);
  const reach = z => Math.min(flat, rakeAt(z, slope)) - .12;
  const mid = 271.8;
  const upper = (finish, points) => slab(wing, finish, points.map(([x, z]) => at(x, z, hull+armor)), top, .24, .12, .1);
  slab(wing, 'plate', [at(inboard+.1,step), at(flat-.12,step), at(flat-.12,t0[1]-.1), at(reach(mid),mid), at(inboard+.1,mid)], top, armor, .1, .1);
  slab(wing, 'slate', [at(inboard+.1,mid+.2), at(reach(mid+.2),mid+.2), at(reach(fore),fore-.1), at(inboard+.1,fore-.1)], top, armor, .1, .1);
  upper('pale', [[29.8,fore+1.2], [38.6,fore+1.2], [38.6,fore+6], [34,brow-1.6], [29.8,brow-1.6]]);
  const split = 39.6;
  plate(wing, 'plate', [at(28.7,fore+.1), at(split,fore+.1), at(Math.min(split,reach(brow)),brow-.1), at(28.7,brow-.1)], top);
  slab(wing, 'plate', [at(split+.2,fore+.1), at(reach(fore),fore+.1), at(split+.2,brow - (split+.2-reach(brow))*.9577-.2)], top, armor, .1, .1);

  // Tracking camera for the launch, ahead of both bays.
  if (!bays) return;
  const lens = -s*Math.PI/2;
  block(wing, 'black', inboard+4, s*(hull+armor+.05), 268.6, 2.6, .12, 2.6);
  drum(wing, 'edge', inboard+4, s*(hull+armor+.3), 268.6, .8, .5, 12).rotation.x = lens;
  drum(wing, 'ion', inboard+4, s*(hull+armor+.56), 268.6, .4, .1, 10).rotation.x = lens;
}

// The aft wall faces the frame. It is light hull, with access to each floor.
function backWall(wing) {
  const z = bulkhead;
  for (const [a, b] of [[28.5,40], [47.4,54.4], [54.6,61.4]]) {
    for (const s of sides) {
      slab(wing, 'steel', [[a,s*.4,z], [b-.2,s*.4,z], [b-.2,s*6.2,z], [a,s*6.2,z]], [0,0,-1], .25, .1);
      slab(wing, 'slate', [[a,s*6.5,z], [b-.2,s*6.5,z], [b-.2,s*12.4,z], [a,s*12.4,z]], [0,0,-1], .25, .1);
    }
  }
  for (const s of sides) {
    slab(wing, 'slate', [[61.6,s*.4,z], [rim-.3,s*.4,z], [rim-.3,s*7.6,z], [61.6,s*12.3,z]], [0,0,-1], .25, .1);
    // The cut edge shows the armor standing on the hull plates.
    beam(wing, 'edge', [28.3,s*12.6,z-.1], [flat,s*12.6,z-.1], .3, .3);
    beam(wing, 'edge', [flat,s*12.6,z-.1], [rim-.2,s*(shoulder-.2),z-.1], .3, .3);
  }
  for (const [x, y] of [[51,3.2], [51,-3.2], [58,9]]) {
    drum(wing, 'edge', x, y, z-.4, 1.5, .3, 12);
    drum(wing, 'black', x, y, z-.5, 1.15, .3, 12);
    block(wing, 'lamp', x, y+2.1, z-.4, 1.4, .24, .2);
  }
}

// ---- Open frame ----

function ring(wing, i) {
  const z = frames[i], e = edge(z) - .6, m = middle(z), h = height.frame-.6;
  const clear = i === lockFrame, root = clear ? m : 28.4, up = [0, 0, 1];
  for (const s of sides) {
    girder(wing, [root,s*h,z], [e-6,s*h,z], 1.1, 1.2);
    beam(wing, 'steel', [e-6,s*h,z], [e,s*7,z], 1, 1.1, up);
    if (clear) girder(wing, [28.4,s*5.6,z], [m,s*5.6,z], 1.1, 1);
    // Bracing within the frame.
    beam(wing, 'slate', [m,s*2,z], [m+(e-6-m)*.98,s*(h-.5),z], .5, .5, up);
    if (!clear) beam(wing, 'slate', [m,s*2,z], [31.4,s*(h-.5),z], .5, .5, up);
    beam(wing, 'edge', [m,s*h,z-.8], [m,s*h,z+.8], 1.7, 1.45);
    beam(wing, 'edge', [e-6,s*h,z-.8], [e-6,s*h,z+.8], 1.5, 1.45);
  }
  girder(wing, [m,-h,z], [m,h,z], 1, 1.1, up);
  beam(wing, 'steel', [e,-7,z], [e,7,z], 1, 1, up);
  // A floor across the inner half, as in the hull.
  if (!clear) block(wing, 'slate', (31+m)/2, 0, z, m-31, 9, .22);
}

function longerons(wing) {
  // Passage for the crew from the hull to the missile floors, inside the root
  // spar. It also joins the wing to the keel along its whole length.
  loft(wing, 'slate', [[140,29.4,0,2.4,3.4,.7], [bulkhead+.3,29.4,0,2.4,3.4,.7]]);
  for (let i = 0; i < 16; i++) {
    const z = 143 + i*5.75;
    loft(wing, 'steel', [[z-.3,29.4,0,2.65,3.65,.8], [z+.3,29.4,0,2.65,3.65,.8]]);
    if (i % 3 === 1) block(wing, 'lamp', 31.85, 1.3, z+2.9, .1, .3, 1.8);
  }
  for (let i = 0; i < frames.length-1; i++) {
    const [a, b] = [frames[i], frames[i+1]], h = height.frame-.6;
    const beside = i === lockFrame-1 || i === lockFrame;
    const at = (z, k) => k === 'edge' ? edge(z)-.6 : k === 'knee' ? edge(z)-6.6 : middle(z);
    for (const s of sides) {
      for (const [k, y] of [['middle', h], ['knee', h], ['edge', 7]]) {
        // The swept edge breaks at a frame, so each length is straight.
        girder(wing, [at(a,k),s*y,a], [at(b,k),s*y,b], k === 'edge' ? 1 : 1.2, k === 'edge' ? 1.2 : 1.1);
      }
      const [p, q] = i % 2 ? [a, b] : [b, a];
      if (!beside) beam(wing, 'slate', [31,s*h,p], [middle(q)-.4,s*h,q], .5, .5);
      if (!beside) beam(wing, 'slate', [middle(p),s*h,p], [edge(q)-6.9,s*h,q], .5, .5);
      beam(wing, 'slate', [edge(p)-6.6,s*h,p], [edge(q)-.6,s*7,q], .46, .46);
    }
    beam(wing, 'slate', [edge(a)-.6,(i%2 ? 1 : -1)*6.6,a], [edge(b)-.6,(i%2 ? -1 : 1)*6.6,b], .5, .5);
  }
  // Skids tie the aft end to the outline and take the wing's first knock.
  const h = height.frame-.6, e = aft(140);
  for (const s of sides) beam(wing, 'oxide', [30,s*h,140.35], [e-6.6,s*h,140.35], .7, .9);
  beam(wing, 'oxide', [e-.7,-7,140.35], [e-.7,7,140.35], .7, .7, [0,0,1]);
}

// Coolant and power for the front run through one armored duct, in lengths
// that lift off between frames.
function duct(wing) {
  for (let i = 0; i < frames.length-1; i++) {
    const [a, b] = [frames[i]+.2, frames[i+1]-.2];
    const x = z => middle(z)-3.4;
    prism(wing, 'slate', [a, b].map(z => [[x(z)-1.8,-1.3,z], [x(z)+1.8,-1.3,z], [x(z)+1.8,1.3,z], [x(z)-1.8,1.3,z]]));
    for (const s of sides) {
      const outline = [[x(a)-1.7,s*1.3,a+.3], [x(a)+1.7,s*1.3,a+.3], [x(b)+1.7,s*1.3,b-.3], [x(b)-1.7,s*1.3,b-.3]];
      slab(wing, 'plate', outline, [0,s,0], armor, .1, .1);
      slab(wing, 'pale', [[x(a)-1,s*1.6,a+1.6], [x(a)+1,s*1.6,a+1.6], [x(b)+1,s*1.6,b-1.6], [x(b)-1,s*1.6,b-1.6]], [0,s,0], .16, .08, .1);
    }
  }
}

// A closed pod, hung in the frame. `faces` says what looks out of it above
// and below, as [fitting, count along the pod].
function pod(wing, [x0, x1], [y0, y1], [z0, z1], { base = 'slate', up, down, trim = 'steel' } = {}) {
  const x = (x0+x1)/2, y = (y0+y1)/2, w = (x1-x0)/2, h = (y1-y0)/2, c = Math.min(w, h)*.24;
  loft(wing, base, [[z0,x,y,w-c,h-c,c*.6], [z0+c,x,y,w,h,c], [z1-c,x,y,w,h,c], [z1,x,y,w-c,h-c,c*.6]]);
  const bands = Math.max(2, Math.round((z1-z0)/5.5));
  for (let i = 0; i <= bands; i++) {
    const z = z0+c+.35 + (z1-z0-2*c-.7)*i/bands;
    loft(wing, trim, [[z-.25,x,y,w+.2,h+.2,c], [z+.25,x,y,w+.2,h+.2,c]]);
  }
  // Shield panels on both flanks between the bands.
  for (let i = 0; i < bands; i++) {
    const a = z0+c+.75 + (z1-z0-2*c-.7)*i/bands, b = z0+c-.05 + (z1-z0-2*c-.7)*(i+1)/bands;
    for (const s of sides) {
      slab(wing, (i+(s>0)) % 2 ? 'steel' : 'slate', [[x+s*w,y-h+c+.2,a], [x+s*w,y+h-c-.2,a], [x+s*w,y+h-c-.2,b], [x+s*w,y-h+c+.2,b]], [s,0,0], .14, .06, .1);
    }
  }
  for (const [face, s] of [[up, 1], [down, -1]]) {
    if (!face) continue;
    face.forEach((kind, i) => {
      const l = (z1-z0-2*c)/face.length;
      const cell = new Group();
      cell.position.set(x, y+s*h-s*.1, z0+c+(i+.5)*l);
      cell.rotation.z = s > 0 ? 0 : Math.PI;
      wing.add(cell);
      fit(cell, kind, 2*(w-c)-.3, l-.9, i);
    });
  }
}

function pods(wing) {
  const f = frames, gap = .9;
  const cell = (i, n = 1) => [f[i]+gap, f[i+n]-gap];
  // Drones that repair the frame and the hull leave through three round doors.
  pod(wing, [32.4,38.6], [3,10.4], cell(1), { up: ['hatch','hatch'], down: null, base: 'steel', trim: 'oxide' });
  // Their fuel and gas, filled from outside.
  pod(wing, [32.4,38.2], [-10.4,-3], cell(1), { down: ['panel','port'] });
  // Batteries keep the doors working if the duct is cut.
  pod(wing, [32,37.4], [-10.6,-4.4], cell(0), { down: ['dump','panel'] });
  // Workshop where missiles are checked before they go forward.
  pod(wing, [44.4,53], [-10.6,-1.4], [f[2]+gap, f[4]-gap], { down: ['panel','hatch','panel','door'] });
  // Spare parts for the frame.
  pod(wing, [44.4,51.4], [2.4,10.6], cell(2), { up: ['panel','hatch'], base: 'steel' });
  // Decoys fire out of both faces.
  pod(wing, [46.6,56.6], [2.6,10.6], cell(4), { up: ['decoys'], trim: 'oxide' });
  pod(wing, [46.6,56.6], [-10.6,-2.6], cell(4), { down: ['decoys'], trim: 'oxide' });
  // Shelter for a work party caught outside.
  pod(wing, [32.4,40.4], [2.8,10.6], cell(3), { up: ['hatch','panel'] });
  pod(wing, [32.4,40.4], [-10.6,-2.8], cell(3), { down: ['panel','hatch'] });
  // Lift from the hull's magazine to the missile floors.
  pod(wing, [32.6,42.6], [2.4,10.8], cell(7), { up: ['door'], base: 'steel' });
  pod(wing, [32.6,42.6], [-10.8,-2.4], cell(7), { down: ['door'], base: 'steel' });
  // Pumps for the wing's own radiators, which lie flush with the frame.
  pod(wing, [51.4,60.6], [-6.4,6.4], [f[5]+gap, f[7]-gap], {});
  for (const i of [5, 6, 7]) for (const s of sides) {
    const [a, b] = cell(i), x0 = middle((a+b)/2)+1.6, x1 = 61.8;
    for (const [p, q] of [[x0, (x0+x1)/2], [(x0+x1)/2, x1]]) {
      const bay = new Group();
      bay.position.set((p+q)/2, s*(height.frame-1.35), (a+b)/2);
      bay.rotation.z = s > 0 ? 0 : Math.PI;
      wing.add(bay);
      fit(bay, 'radiator', q-p-.3, b-a);
    }
  }
}

// Clear well beside the hull's cargo lock, with a landing deck under it.
function lockWell(wing) {
  const [a, b] = [frames[lockFrame-1]+.7, frames[lockFrame+1]-.7];
  for (const s of sides) {
    const at = (x, z) => [x, s*5.9, z];
    for (let i = 0; i < 4; i++) {
      const p = a+(b-a)*i/4+.12, q = a+(b-a)*(i+1)/4-.12;
      slab(wing, i % 2 ? 'steel' : 'slate', [at(29,p), at(middle(p)-1,p), at(middle(q)-1,q), at(29,q)], [0,s,0], .3, .1);
    }
    for (const z of [a, b]) block(wing, 'oxide', 36, s*6.3, z, 13, .24, .4);
    for (const z of [a+3, b-3]) block(wing, 'lamp', middle(z)-1.5, s*6.4, z, .3, .3, 2);
  }
}

// Jets at the tip roll the ship with the longest arm she has.
function tip(wing) {
  for (const s of sides) {
    const x = 66.6, z = 226.8;
    block(wing, 'steel', x-1, s*7.2, z, 5.6, 2.4, 7.4);
    const bed = new Group();
    bed.position.set(x-1, s*8.3, z);
    bed.rotation.z = s > 0 ? 0 : Math.PI;
    wing.add(bed);
    fit(bed, 'jets', 5.4, 7);
  }
  sensorPod(wing, 69.05, 0, 204.4, 1.75, 11);
  block(wing, 'steel', 68.2, 0, 204.4, 1.8, 1.8, 6);
}

// The hull number on all four slopes, upright from the beam.
function numbers(ship, word) {
  const marks = new Group();
  marks.name = 'Wing numbers';
  ship.add(marks);
  const top = slopeAt(flat), z = bulkhead + (top-bulkhead)/2;
  for (const side of sides) for (const s of sides) {
    const sign = new Group();
    sign.position.set(side*(rim+flat)/2, s*(hull+shoulder)/2, z);
    sign.rotation.set(-s*Math.atan2(slope, hull-shoulder), side*Math.PI/2, 0, 'YXZ');
    marks.add(sign);
    const face = new Group();
    face.position.z = armor+.02;
    sign.add(face);
    lettering(face, word, 7);
  }
}

// `up` is the side the launch bays open on. The port wing is drawn upside down
// and turned over, so its bays open on -1 here.
function makeWing(up, open) {
  const wing = new Group();
  // Handling floors run through the middle of the front.
  const outline = [[28,bulkhead], [rim,bulkhead], [rim,274.3], [rakeAt(nose,0),nose], [28,nose]];
  for (const s of sides) {
    tier(wing, 'slate', s, 0, outline, launch.floor);
    shell(wing, s, s === up);
    frontArmor(wing, s, s === up);
  }
  launchBays(wing, up, open);
  backWall(wing);
  for (let i = 0; i < frames.length; i++) ring(wing, i);
  longerons(wing);
  duct(wing);
  pods(wing);
  lockWell(wing);
  tip(wing);
  return wing;
}

export function addMissileWings(ship, open = []) {
  const port = makeWing(-1, open), wing = makeWing(1, open);
  wing.name = 'Starboard wing';
  port.name = 'Port wing';
  port.rotation.z = Math.PI;
  ship.add(port, wing);
  numbers(ship, '01');
}
