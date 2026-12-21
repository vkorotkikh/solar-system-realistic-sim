import { collarZ } from './stations.mjs';
import { ExtrudeGeometry, Group, Mesh, Shape } from 'three';
import { block, drum, loft, material } from './forms.mjs';

const sides = [-1, 1];
// Keep the name between the drive casings, aft of the wing roots.
const nameplateZ = 85;

// Narrow bridges support the counters in each cut-metal stencil.
const glyphs = {
  A: '0,0 2.6,10 3.3,10 3.3,7.3 1.5,0|3.7,10 4.4,10 7,0 5.5,0 3.7,7.3|2.5,2.7 4.5,2.7 4.2,4 2.8,4',
  C: '0,1.4 0,8.6 1.4,10 3.3,10 3.3,8.5 2,8.5 1.5,8 1.5,2 2,1.5 3.3,1.5 3.3,0 1.4,0|3.7,10 5.6,10 7,8.6 7,7 5.5,7 5.5,8 5,8.5 3.7,8.5|3.7,0 5.6,0 7,1.4 7,3 5.5,3 5.5,2 5,1.5 3.7,1.5',
  E: '0,0 1.5,0 1.5,10 0,10|1.9,10 6,10 7,9 7,8.5 1.9,8.5|1.9,5.75 6,5.75 6,4.25 1.9,4.25|1.9,1.5 7,1.5 7,1 6,0 1.9,0',
  I: '2,0 5,0 5,1.4 4.25,1.4 4.25,8.6 5,8.6 5,10 2,10 2,8.6 2.75,8.6 2.75,1.4 2,1.4',
  N: '0,0 1.5,0 1.5,10 0,10|1.9,10 5.1,3.7 5.1,0 1.9,6.3|5.5,0 7,0 7,10 5.5,10',
  O: '0,1.4 0,8.6 1.4,10 3.3,10 3.3,8.5 2,8.5 1.5,8 1.5,2 2,1.5 3.3,1.5 3.3,0 1.4,0|7,1.4 7,8.6 5.6,10 3.7,10 3.7,8.5 5,8.5 5.5,8 5.5,2 5,1.5 3.7,1.5 3.7,0 5.6,0',
  P: '0,0 1.5,0 1.5,10 0,10|1.9,10 5.6,10 7,8.6 7,5.5 5.6,4.1 1.9,4.1 1.9,5.6 5,5.6 5.5,6.1 5.5,8 5,8.5 1.9,8.5',
  R: '0,0 1.5,0 1.5,10 0,10|1.9,10 5.6,10 7,8.6 7,5.5 5.6,4.1 1.9,4.1 1.9,5.6 5,5.6 5.5,6.1 5.5,8 5,8.5 1.9,8.5|3,3.7 4.8,3.7 7,0 5.2,0',
  S: '0,9 1,10 6,10 7,9 7,8.5 0,8.5|0,8.1 1.5,8.1 1.5,5.75 5.6,5.75 7,4.35 7,1.9 5.5,1.9 5.5,4.25 1.4,4.25 0,5.65|0,1.5 7,1.5 7,1 6,0 1,0 0,1',
  U: '0,1.4 0,10 1.5,10 1.5,2 2,1.5 3.3,1.5 3.3,0 1.4,0|7,1.4 7,10 5.5,10 5.5,2 5,1.5 3.7,1.5 3.7,0 5.6,0',
  V: '0,10 1.7,10 3.5,2.3 5.3,10 7,10 4.4,0 2.6,0',
};

// Keep the first and last letter centres 56.4 m apart on the same nameplate.
function stencil(root, s, word) {
  const pitch = 56.4 / (word.length - 1);
  const shapes = [...word].flatMap((letter, i) => glyphs[letter].split('|').map(outline => {
    const left = (i - (word.length - 1)/2)*pitch - 3.5;
    const shape = new Shape();
    outline.split(' ').forEach((point, j) => {
      const [x,y] = point.split(',').map(Number);
      if (j) shape.lineTo(left+x,y-5);
      else shape.moveTo(left+x,y-5);
    });
    shape.closePath();
    return shape;
  }));
  const name = new Mesh(new ExtrudeGeometry(shapes, { depth: .065, bevelEnabled: false }), material('cream'));
  name.position.set(30.13*s, 0, nameplateZ);
  name.rotation.y = s*Math.PI/2;
  root.add(name);
}

// A pressure hull carries the loads. A few local guards stand proud of the
// utility runs, leaving fittings, brackets and diagonal webs exposed.
function flank(root, s, word) {
  const skin = (name, x, y, z, w, h, l) => block(root, name, x*s, y, z, w, h, l);
  skin('black', 28.2, 0, 138, .68, 31, 192);
  skin('steel', 28.8, 0, nameplateZ, 1.2, 22, 76);
  skin('black', 29.45, 0, nameplateZ, 1.02, 21, 75);
  for (let i = 0; i < 9; i++) skin('slate', 30, 0, nameplateZ + (i-4)*8.1, .26, 19, 7.98);
  skin('oxide', 30.05, 0, nameplateZ + 37.4, .34, 20.6, 1.6);
  stencil(root, s, word);

  for (const t of sides) {
    skin('steel', 29, t*15, 139, 1.3, 1.4, 191);
    for (const y of [9.4, 11.8, 13.3]) {
      const end = t > 0 ? 202 : 232;
      const start = y === 9.4 ? 124 : 44;
      drum(root, y === 11.8 ? 'edge' : 'steel', s*29, t*y, (start+end)/2, .53, end-start, 8);
    }
    for (const z of [46,67,88,111,126,138,165,189,201,219,230]) {
      skin('plate', 29.2, t*(z < 124 ? 12.75 : 11.8), z, 1.6, z < 124 ? 4.6 : 7.3, 1.15);
    }
    for (const z of [127,133,139]) skin('steel', 29.4, t*4, z, 1.6, 8, 1.38);
  }

  // Raise the locks clear of the new wing spar while keeping the cargo station.
  skin('black', 29.2, 12, 210, 1.5, 8.2, 17);
  skin('steel', 29.95, 12, 210, .52, 6.9, 13);
  for (const t of sides) {
    skin('slate', 30.27, 12, 210+t*2.9, .4, 6.2, 5.59);
    skin('oxide', 30.12, 12, 210+t*6.7, .68, 7.6, .61);
    skin('lamp', 30.23, 15.5, 210+t*3, .23, .31, 3.6);
    for (let i = 1; i < 5; i++) skin('steel', 30.51, 12, 210+t*i*1.16, .31, 4.73, .57);
  }
}

// Local +Y points out of the hull. The runs sit low between two full-depth
// spars, with short orange sleeves only where a branch can be disconnected.
function serviceRun(deck, from, to) {
  const length = to-from, center = (to+from)/2;
  block(deck,'black',0,.18,center,12,.7,length);
  for (const s of sides) {
    block(deck,'steel',5.86*s,1.05,center,.84,2.35,length);
    block(deck,'plate',5.86*s,2.31,center,1.31,.42,length);
  }
  for (const [x, r, paint] of [[-4,.56,'steel'],[-2.5,.34,'edge'],[.4,1.28,'slate'],[3.6,.73,'steel']]) {
    drum(deck,paint,x,r+.54,center,r,length,10);
  }
  const sections = Math.max(1, Math.round(length/16));
  const pitch = length/sections;
  for (let i=0; i<sections; i++) {
    const z = from+(i+.5)*pitch;
    const sign = i%2 ? -1 : 1;
    const brace = block(deck,'steel',0,3.25,z,1.14,1,Math.hypot(12,pitch));
    brace.rotation.y = sign*Math.atan2(12,pitch);
    if (i%3 === 0) {
      drum(deck,'oxide',.4,1.82,z-2,1.45,3.9,10);
      drum(deck,'edge',3.6,1.27,z+3,.86,1.33,10);
    } else {
      for (const dz of [-4, 4]) drum(deck,'steel',.4,1.82,z+dz,1.48,.73,10);
    }
  }
  for (let i=0; i<=sections; i++) {
    const z = from+i*pitch;
    block(deck,'plate',0,3,z,13.74,1.56,1.3);
    for (const s of sides) block(deck,'slate',s*6,1.8,z,1.9,3.9,2.35);
  }
}

function deckAt(root, y, z, slope=0) {
  const deck = new Group();
  deck.position.set(0,y,z);
  deck.rotation.x = -Math.atan(slope);
  root.add(deck);
  return deck;
}

// The plant expands vertically between the four drives. Its shoulders roll
// down to the midship pressure hull well aft of either docking collar.
function plant(deck) {
  loft(deck,'slate', [
    [36,0,24,16,6,3], [42,0,30,19.6,12,5],
    [90,0,30,19.6,12,5], [143,0,21,19.6,3,2],
  ]);
  const top = deckAt(deck,42,42);
  const ramp = deckAt(deck,42,90,-18/53);
  serviceRun(top,1,47);
  serviceRun(ramp,0,54);
  for (const s of sides) {
    // Split guard over the two auxiliary machinery galleries, open ends aft.
    block(top,'black',s*10.75,0,24,8.5,1.45,48);
    for (const z of [6, 32]) {
      const plate = z === 6 ? 'oxide' : 'steel';
      loft(top,plate,[
        [z-5,s*11,-.6,4.2,1.35,.78], [z-3,s*11,.14,4.4,2.06,1.2],
        [z+5,s*11,.14,4.4,2.06,1.2], [z+7,s*11,-.6,4.2,1.35,.78],
      ]);
    }
    for (const z of [13,40]) {
      for (let j=0; j<(z===13 ? 7 : 3); j++) {
        block(top,'plate',s*10.76,1,z+2*j,7.4,1.26,1).rotation.x = -.48;
      }
    }
    block(ramp,'black',s*10.83,.08,26,8.2,1.18,53);
    for (let j=0; j<3; j++) {
      const x = s*(8.4+j*2.43);
      drum(ramp,j === 1 ? 'edge' : 'steel',x,1.12,26,.73,52,8);
      for (const z of [5,23,46]) drum(ramp,'slate',x,1.12,z,.98,2,8);
    }
    for (const z of [1,13,34,51]) block(ramp,'plate',s*10.79,1.3,z,8.88,2.67,1.4);
    block(ramp,'oxide',s*10.79,2.75,13,7.45,.33,1.32);
    // Cross-members on the stern bulkhead read between the drive bells.
    block(deck,'black',s*6.4,25.55,36,11.4,6.2,1.5);
    for (let j=0;j<5;j++) block(deck,'steel',s*(2.5+2*j),25.55,35.2,.92,5.4,1.07);
  }
}

function spine(parent, side, heavy) {
  const deck = new Group();
  if (side < 0) deck.rotation.z = Math.PI;
  parent.add(deck);
  plant(deck);
  const z = collarZ(heavy);
  block(deck,'black',0,24.23,189,36,.72,91);
  for (const s of sides) {
    block(deck,'steel',s*17.77,25.1,189,1.34,2.7,91);
    for (const x of [12.7,15.21]) {
      drum(deck,'steel',s*x,25.7,188,1.04,90,10);
      for (const at of [148,165,198,219,231]) drum(deck,'plate',s*x,25.7,at,1.24,1.3,10);
    }
    for (const at of [151,181,214]) {
      block(deck,'plate',s*14.3,27,at,7.58,1.1,8.87);
      block(deck,'slate',s*14.3,27.6,at,6.6,.72,6.74);
      block(deck,'lamp',s*14.3,28,at-1.9,3,.24,.49);
    }
  }
  const bed = deckAt(deck,24.5,0);
  if (side < 0) {
    serviceRun(bed,144,232);
  } else {
    if (!heavy) serviceRun(bed,144,z-15);
    serviceRun(bed,z+15,heavy ? 190 : 232);
    block(deck,'slate',0,25.36,z,21,1.95,30);
    block(deck,'black',0,26.3,z,19,.65,25);
    for (const [y, r, f] of [[27,9,'plate'], [28,8,'oxide'], [29,7.5,'steel'], [29.3,6.4,'black'], [29.4,5.1,'plate']]) {
      drum(deck,f,0,y,z,r,1.1).rotation.x = -Math.PI/2;
    }
    for (const t of sides) block(deck,'lamp',0,26.77,z+t*11,6,.32,.49);
  }
}

function shoulders(parent, heavy) {
  for (const s of sides) {
    const flank = new Group();
    flank.position.set(28*s,0,0);
    flank.rotation.z = -s*Math.PI/2;
    flank.scale.y = .76;
    parent.add(flank);
    for (const t of sides) {
      // Three small blast guards over the feed trunk. The aft three
      // bays expose the stringers and their anchor points on the chamfer.
      const rail = new Group();
      rail.position.set(24*s,20*t,0);
      rail.rotation.z = -s*t*Math.PI/4 + (t < 0 ? Math.PI : 0);
      rail.scale.set(.85,.76,1);
      parent.add(rail);
      // Lead the two small feeds around the cargo lock into the shoulder.
      for (const x of [-2, 2]) drum(rail,x < 0 ? 'plate' : 'steel',x,.8,215,.91,43,10);
      for (const z of [194,211,228]) block(rail,'steel',0,.82,z,8.1,2.05,1.58);
      serviceRun(rail,237,279);
      for (const z of [288,304,320]) {
        block(rail,'black',0,.4,z,11,1.1,15.85);
        block(rail,z===304?'steel':'oxide',0,1.28,z,10.8,1.21,15.47);
        block(rail,'slate',0,1.92,z,2.3,.33,11.7);
        block(rail,'black',0,2.05,z,1.6,.28,10.2);
      }
      block(flank,'black',t*11.65,.53,284,8.35,1.45,96);
      drum(flank,'plate',t*12.26,1.6,285,1.08,95,10);
      drum(flank,'edge',t*9.71,1.57,285,.49,95,8);
      for (const z of [241,256,274,297,310,328]) {
        block(flank,'steel',t*11.75,1.6,z,8,2.92,1.44);
        block(flank,'slate',t*11.75,3,z,4.7,.46,1.7);
      }
    }
    serviceRun(flank,309,330);
    // The ventral spine remains exposed. The heavy dorsal deck is already
    // occupied by the raised mount and its sloping foundation.
    if (heavy && s > 0) continue;
    const deck = deckAt(parent,s*24,0);
    if (s < 0) deck.rotation.z = Math.PI;
    serviceRun(deck,237,330);
    for (const t of sides) {
      block(deck,'black',t*13,.13,284,12.91,.94,94);
      for (const x of [9,12,16.5]) drum(deck,'steel',t*x,1.36,284,x===12?1.76:.89,93,10);
      for (const z of [245,262,285,305,322]) {
        block(deck,'plate',t*13,1.1,z,13.3,2.7,1.85);
        if (z!==245 && z!==305) continue;
        block(deck,'steel',t*13,2.9,z,12.8,1.57,13.76);
        block(deck,'slate',t*13,3.86,z,10.95,.58,10.4);
        block(deck,'lamp',t*13,4.21,z+3,4.2,.13,.58);
      }
    }
  }
}

export function addHull(root, heavy = false) {
  const core = new Group();
  core.name = 'Armored keel';
  root.add(core);
  loft(core,'slate',[[36,0,0,25,21,7],[41,0,0,28,24,8],[335,0,0,28,24,8]]);
  for (const z of [42, 97, 180, 234, 332]) {
    const belt = [[z-2.4,28.2],[z-1.8,29.3],[z+1.8,29.3],[z+2.4,28.2]];
    loft(core,z === 234 ? 'oxide' : 'steel',belt.map(([at,r]) => [at,0,0,r,r-4,8]));
  }
  // Pressure plug on the centerline of the stern, well forward of the four bells.
  for (const [z, r, paint] of [[35,19,'steel'],[34,16,'black'],[33.5,15,'plate'],[33,12,'slate']]) {
    drum(core,paint,0,0,z,r,2,24);
  }
  for (let i = 0; i < 12; i++) {
    const a = Math.PI*i/6;
    block(core, i % 3 ? 'plate' : 'oxide', Math.cos(a)*16, Math.sin(a)*16, 33, 4.36,1.51,3.04,a);
  }
  for (const s of sides) {
    flank(core, s, heavy ? 'ASCRAEUS' : 'PAVONIS');
    spine(core, s, heavy);
  }
  const mantles = new Group();
  mantles.name = 'Forward shoulders';
  root.add(mantles);
  shoulders(mantles, heavy);
}
