import { Group } from 'three';
import { addDock } from './cargoDock.mjs';
import { block, drum } from './forms.mjs';
import { lettering, slab } from './plating.mjs';
import { launch } from './stations.mjs';
import { addFrame } from './wingFrame.mjs';
import { armor, beam, box, height, plate, sides, tier } from './wingParts.mjs';

// Pavonis carries her missiles in the wings. The front of each wing is a closed
// box: light hull plates over the frames and thin armor over those. Two launch
// bays open through its upper face. Behind it the wing is an open frame that
// carries closed pods. Like the hull, both parts are decks stacked along the thrust.

const hull = height.front - armor;
const shoulder = 8; // Half the depth of the outer edge, where the slopes start.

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
function makeWing(up, open, docked) {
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
  addFrame(wing);
  addDock(wing, up, docked);
  return wing;
}

export function addMissileWings(ship, open = [], docked = false) {
  const port = makeWing(-1, open, docked), wing = makeWing(1, open, docked);
  wing.name = 'Starboard wing';
  port.name = 'Port wing';
  port.rotation.z = Math.PI;
  ship.add(port, wing);
  numbers(ship, '01');
}
