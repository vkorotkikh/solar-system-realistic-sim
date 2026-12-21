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

// Flat-faced service bays between the four drive roots. In this frame the
// casings are mirror images, but the ship name reads forward on both flanks.
function flank(root, s, word) {
  const skin = (name, x, y, z, w, h, l) => block(root, name, x*s, y, z, w, h, l);
  skin('black', 28.2, 0, 140, .68, 31, 197);
  for (let i = 0; i < 11; i++) {
    const z = 51 + 17.9*i;
    for (const t of sides) {
      skin(i % 3 === 0 ? 'plate' : 'steel', 28.62, t*7.67, z, .36, 15.05, 17.64);
      skin('slate', 28.87, t*7.67, z, .22, 14.27, 16.88);
      skin('edge', 29, t*13.5, z-5, .14, .34, 4);
      skin('black', 29.01, t*12.27, z-5, .18, 1, 4);
      skin('oxide', 29.04, t*6.9, z+8.04, .21, 3, .35);
    }
    if (i % 3 === 0) skin('plate', 29, 0, z-8, 1.15, 31, 1.35);
  }
  for (const t of sides) {
    skin('black', 29.1, t*15.35, 139, 1.13, 1.12, 194);
    skin('steel', 29.72, t*15.35, 139, .35, .55, 192);
  }
  skin('black', 29.45, 0, nameplateZ, 1.02, 21, 75);
  for (let i = 0; i < 9; i++) skin('slate', 30, 0, nameplateZ + (i-4)*8.1, .26, 19, 7.98);
  skin('oxide', 30.05, 0, nameplateZ + 37.4, .34, 20.6, 1.6);

  stencil(root, s, word);

  // Louvered airlock, sill lights, and a sliding door ahead of the casings.
  skin('black', 29, 0, 210, 1.5, 22, 26);
  for (const t of sides) {
    skin('plate', 29.8, t*5.24, 210, .6, 10.05, 24);
    skin('slate', 30.16, t*5.24, 210, .34, 8.87, 23.3);
    for (let i = 0; i < 12; i++) skin('steel', 30.43, t*5, 200 + i*1.85, .47, 7.3, .75);
    skin('oxide', 30, 0, 210+t*12.5, .73, 21, .63);
    for (let i = 0; i < 4; i++) skin('lamp', 30.16, t*10.02, 207+i*2, .17, .29, 1.36);
  }
}

function spine(parent, side, heavy) {
  const deck = new Group();
  if (side < 0) deck.rotation.z = Math.PI;
  parent.add(deck);
  const box = (...args) => block(deck, ...args);
  box('black', 0, 24.22, 139, 35, .65, 192);
  for (const s of sides) {
    box('steel', s*17.8, 24.59, 138, .89, 1.6, 191);
    for (let j = 0; j < 5; j++) {
      const z = 62+j*38;
      box('plate', s*8.54, 24.69, z, 16.65, .89, 37.1);
      box('slate', s*8.54, 25.2, z, 15.48, .39, 35.8);
      for (let i = 0; i < 3; i++) {
        box('steel', s*8.54, 25.39, z+(i-1)*11.6, 14.79, .28, 11.27);
      }
      box('black', s*13.1, 25.55, z-13, 2.52, .38, 7.32);
      for (let i = 0; i < 6; i++) box('plate',s*13.1,25.82,z-15.6+i,2.12,.23,.5);
      box('lamp', s*4.4, 25.58, z-15, 3.81, .24, .26);
    }
  }
  if (side < 0) {
    box('black', 0, 26.1, 133, 32, 1.2, 68);
    for (const s of sides) {
      box('plate', 7.81*s, 26.76, 133, 15.2, .62, 66.65);
      box('oxide', 14.32*s, 27.19, 133, 1.5, .36, 66);
      for (let i = 0; i < 7; i++) box('slate', 7*s, 27.28, 106+i*9, 12.4, .49, 1);
    }
  } else {
    // A low dorsal docking collar over the approach trunk.
    const z = collarZ(heavy);
    box('black', 0, 26, z, 20, 1.1, 31);
    for (const [y, r, f] of [[27,9,'plate'], [28,8,'oxide'], [29,7.5,'steel'], [29.3,6.4,'black'], [29.4,5.1,'plate']]) {
      const ring = drum(deck, f, 0, y, z, r, 1.1);
      ring.rotation.x = -Math.PI/2;
    }
    for (const t of sides) box('lamp', 0, 26.61, z+t*12, 6, .19, .45);
  }
}

function shoulders(parent, heavy) {
  // A recessed central equipment belt under overlapping removable covers.
  for (const s of sides) {
    for (const t of sides) {
      for (let i = 0; i < 6; i++) {
        const z = 244 + i*15.45;
        const cap = (finish, off, width, depth, length) =>
          block(parent, finish, s*(24+off), t*(20+off), z, depth, width, length, s*t*Math.PI/4);
        cap('black', .37, 11.3, 1.56, 15.25);
        cap(i < 2 ? 'cream' : 'oxide', .95, 10.88, .99, 14.7);
        cap('steel', 1.34, 1.82, .42, 11.6);
        cap('black', 1.52, 1.18, .33, 9.6);
      }
    }
    block(parent, 'black', s*28.44, 0, 285, 1.2, 31.4, 96);
    for (let i = 0; i < 5; i++) {
      const z = 246.5 + i*19;
      for (const t of sides) {
        block(parent,'plate',s*29.4,t*11.45,z,1.4,8.1,18.42);
        block(parent,'steel',s*30.14,t*11.15,z,.4,5.6,16.9);
        block(parent,'black',s*30.32,t*10,z-4,.3,1,6.6);
        block(parent,'edge',s*30.47,t*10,z-3,.25,.4,3.2);
      }
      block(parent,'steel',s*29.5,0,z-9.3,1.55,14.7,.92);
      for (let j = 0; j < 10; j++) {
        block(parent,'plate',s*29.48,0,z-7.94+j*1.74,.92,12.6,.55).rotation.y = s*.4;
      }
    }
    for (let i = 0; i < 6; i++) {
      const z = 244 + i*15.45;
      block(parent, 'black', 0, 24.36*s, z, 38.5, .97, 15.28);
      for (const t of sides) {
        block(parent, 'plate', t*9.64, 25.12*s, z, 18.83, 1.08, 14.88);
        block(parent, 'steel', t*9.64, 25.8*s, z, 16.92, .68, 13.91);
        block(parent, 'cream', t*14.6, 26.2*s, z, 4.78, .32, 13.91);
      }
    }
  }
  // The raised battery replaces the dorsal equipment ridge on Ascraeus.
  if (heavy) return;
  loft(parent,'slate',[[250,0,25,8,1.5,1],[259,0,26.5,10,4.5,2],[307,0,26.5,10,4.5,2],[322,0,25,8,1.5,1]]);
  for (let i = 0; i < 4; i++) {
    const z = 265+i*12;
    block(parent, 'oxide',0,31.26,z,15.88,.67,11.56);
    block(parent, 'black',0,31.61,z,10.1,.33,7);
    for (const s of sides) block(parent,'lamp',3.22*s,31.83,z,1,.15,4.03);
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
