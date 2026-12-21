import { shoulderOffset } from './stations.mjs';
import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';

const sides = [-1, 1];

// Each armor section runs from the buried keel joint to the crown. The
// uninterrupted inner shell shows through the expansion joints at the bends.
function shoulder(root) {
  // z, crown height, half beam, bevel
  const stations = [
    [238, 26, 11, 2], [275, 37, 23, 7], [327, 50, 23, 7],
    [363, 50, 23, 7], [379, 29.5, 17, 4],
  ];
  const section = ([z, y, w, cut], inset) =>
    [z, 0, (20+y-inset)/2, w-inset, (y-inset-20)/2, cut];
  loft(root, 'black', stations.map(station => section(station, .55)));
  const finishes = ['steel', 'plate', 'slate', 'steel'];
  for (let i = 0; i < finishes.length; i++) {
    const [aft, fore] = stations.slice(i, i+2);
    const at = t => section(aft.map((n, j) => n + (fore[j]-n)*t), 0);
    loft(root, finishes[i], [at(.006), at(.994)]);
  }
}

function incline(root, y, z, slope) {
  const deck = new Group();
  deck.position.set(0, y, z);
  deck.rotation.x = -Math.atan(slope);
  root.add(deck);
  return deck;
}

function endCaps(root) {
  const aft = incline(root, 26, 238, 11/37);
  const fore = incline(root, 50, 363, -20.5/16);
  for (const s of sides) {
    // Paired swept strakes spread toward the cooling trunk.
    loft(aft, 'slate', [
      [2, s*5, 0, 3, .52, .37], [26, s*8.5, 0, 5, .88, .53],
      [36, s*8.5, 0, 5, .88, .53],
    ]);
    loft(aft, s < 0 ? 'oxide' : 'steel', [
      [3, s*5, .48, 2.2, .25, .16], [26, s*8.5, .83, 4.18, .25, .16],
    ]);
    for (const z of [29, 32]) block(aft, 'cream', s*8.5, .9, z, 8.36, .19, 1.21);

    // Split blast doors beneath the overhang of the second pair of rails.
    loft(fore, 'slate', [
      [2, s*7, 0, 6.7, .51, .41], [20, s*6.5, .25, 6.2, 1.13, .87],
      [23, s*6, 0, 5.7, .52, .39],
    ]);
    block(fore, 'black', s*7, 1.03, 13, 9.7, 1, 10);
    for (let i = 0; i < 4; i++) {
      block(fore, 'steel', s*7, 1.62, 9.4+i*2.35, 9, .65, 1.38);
    }
    block(fore, 'oxide', s*7, .81, 5, 9.7, .4, 1.52);
  }
}

// A longitudinal cooling trunk on port and a covered power feed to starboard.
// The equipment follows the 1:4 rise of the dorsal armor.
function serviceDeck(root) {
  const deck = incline(root, 37, 275, .25);

  block(deck, 'black', -6.8, 0, 24, 11.5, .52, 40);
  for (const z of [14, 34]) {
    block(deck, 'steel', -6.8, .3, z, 10.9, .4, 19.2);
    block(deck, 'black', -6.8, .52, z, 9.6, .22, 18.1);
    for (let i = -4; i <= 4; i++) {
      block(deck, 'slate', -6.8, .79, z+i*1.96, 9.15, .56, 1.41).rotation.x = -.32;
    }
  }
  loft(deck, 'slate', [
    [1, 7, 0, 3, .7, .4], [8, 7, .8, 6, 1.6, 1],
    [32, 7, .8, 6, 1.6, 1], [37, 7, 0, 5, .8, .6],
  ]);
  for (const z of [12, 20, 28]) {
    block(deck, 'steel', 7, 2.37, z, 9.5, .36, 7.7);
    block(deck, 'oxide', 10, 2.55, z, 2.42, .15, 7.62);
  }
  // Recessed circular service hatch forward of the bus covers.
  for (const [finish, r, y] of [['black',5.4,0], ['edge',4.8,.18], ['slate',4.35,.32]]) {
    drum(deck, finish, 7, y, 44, r, .29, 16).rotation.x = -Math.PI/2;
  }
  for (const s of sides) block(deck, 'cream', 7+s*2.2, .46, 44, .66, .15, 4);
}

function cheek(root, s) {
  // Angled strips run along the chamfer, with steel rails on either side
  // of a recessed equipment channel below the elevated ring.
  const strip = (finish, z, length, width, offset, depth) =>
    block(root, finish, s*(19.5+offset), 46.5+offset, z, depth, width, length, s*Math.PI/4);
  strip('black', 345, 35, 8.8, .1, .72);
  for (const z of [333.5, 345, 356.5]) {
    strip(z === 333.5 ? 'oxide' : 'plate', z, 11.13, 7.49, .49, .91);
    strip('steel', z, 9.7, 1.56, .89, .31);
  }

  // Tapered cable guards protect the exposed lines on the rising flank.
  loft(root, 'slate', [
    [279, s*23, 28.9, .49, 1.14, .35], [286, s*23, 30, 1.18, 2, .67],
    [313, s*23, 34, 1.18, 2, .67], [317, s*23, 34, .66, 1.35, .58],
  ]);
  for (const z of [289, 292, 307, 310]) {
    block(root, 'steel', s*24, 30+(z-286)*4/27, z, .83, 3.8, 1.14).rotation.x = -Math.atan(4/27);
  }
  block(root, 'black', s*23, 35.7, 340, 1.2, 10.3, 44);
  for (const y of [30.5, 40.9]) {
    block(root, 'steel', s*23.66, y, 340, 1.41, .94, 44.4);
  }
  for (const z of [324, 335, 346, 357]) {
    block(root, 'slate', s*23.7, 35.7, z, .71, 8.8, 10.2);
    if ((s < 0 && z === 335) || (s > 0 && z > 335)) {
      for (let i = -2; i <= 2; i++) {
        block(root, 'steel', s*24.17, 35.7, z+i*1.8, .91, 8.3, .92).rotation.y = s*.36;
      }
    } else {
      block(root, 'plate', s*24, 35.7, z, .56, 7.94, 9.28);
      block(root, 'black', s*24.3, 37.5, z-1.5, .23, 1.31, 4.5);
      block(root, 'edge', s*24.4, 37.5, z-1.5, .17, .58, 3.46);
    }
  }
}

export function addSuperstructure(root) {
  const hump = new Group();
  hump.name = 'Superstructure';
  // The aft slope starts at the former docking collar.
  hump.position.z = shoulderOffset;
  root.add(hump);
  shoulder(hump);
  endCaps(hump);
  serviceDeck(hump);
  for (const s of sides) cheek(hump, s);
}
