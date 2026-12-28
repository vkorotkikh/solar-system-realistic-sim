import { Group } from 'three';
import { block, loft } from './forms.mjs';
import { fit, sensorPod } from './machinery.mjs';
import { prism, slab } from './plating.mjs';
import { launch } from './stations.mjs';
import { armor, beam, girder, height, sides } from './wingParts.mjs';

// Behind the armored front each wing is an open frame that carries closed pods.
// Its decks stack along the thrust, as in the hull.

const bulkhead = launch.aft;
const aft = z => 51 + (z - 140) * 19 / 58;
const middle = z => 40 + (z - 140) * 9 / 93;
const edge = z => z < 198 ? aft(z) : 70;

// Frames line up with every second frame of the hull, so the thrust runs straight
// across. The one at the cargo lock stops short to leave the lock clear.
const frames = [141, 152.5, 164, 175.5, 187, 198.5, 210, 221.5, 232.4];
const lockFrame = 6;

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

export function addFrame(wing) {
  for (let i = 0; i < frames.length; i++) ring(wing, i);
  longerons(wing);
  duct(wing);
  pods(wing);
  lockWell(wing);
  tip(wing);
}
