import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';
import { plateauHalf, raisedY, raisedZ } from './stations.mjs';

const sides = [-1, 1];
const plateauAft = raisedZ - plateauHalf;
const plateauFore = raisedZ + plateauHalf;

// Each armor section runs from the buried keel joint to the crown. The
// uninterrupted inner shell shows through the expansion joints at the bends.
function shoulder(root) {
  // z, crown height, half beam, bevel
  const stations = [
    [187, 26, 11, 2], [224, 35, 23, 7], [plateauAft, raisedY, 23, 7],
    [plateauFore, raisedY, 23, 7], [328, 29.5, 17, 4],
  ];
  const section = ([z, y, w, cut], inset) =>
    [z, 0, (20+y-inset)/2, w-inset, (y-inset-20)/2, cut];
  loft(root, 'black', stations.map(station => section(station, .55)));
  const finishes = ['steel', 'plate', 'slate', 'steel'];
  for (let i = 0; i < finishes.length; i++) {
    const [aft, fore] = stations.slice(i, i+2);
    const at = t => section(aft.map((n, j) => n + (fore[j]-n)*t), 0);
    // Keep the whole flat mounting surface. Cut both joints into the slopes.
    loft(root, finishes[i], i === 2 ? [at(0), at(1)] : [at(.006), at(.994)]);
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
  const aft = incline(root, 26, 187, 9/37);
  const fore = incline(root, raisedY, plateauFore, (29.5-raisedY)/(328-plateauFore));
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
      [2, s*7, 0, 6.7, .51, .41], [18, s*6.5, .25, 6.2, 1.13, .87],
      [20.5, s*6, 0, 5.7, .52, .39],
    ]);
    block(fore, 'black', s*7, 1.03, 13, 9.7, 1, 10);
    for (let i = 0; i < 4; i++) {
      block(fore, 'steel', s*7, 1.62, 9.4+i*2.35, 9, .65, 1.38);
    }
    block(fore, 'oxide', s*7, .81, 5, 9.7, .4, 1.52);
  }
}

// A longitudinal cooling trunk on port and a covered power feed to starboard.
function serviceDeck(root) {
  const deck = incline(root, 35, 224, (raisedY-35)/(plateauAft-224));

  block(deck, 'black', -6.8, 0, 21, 11.5, .52, 34);
  for (const z of [12.5, 29.5]) {
    block(deck, 'steel', -6.8, .3, z, 10.9, .4, 16.2);
    block(deck, 'black', -6.8, .52, z, 9.6, .22, 15.1);
    for (let i = -3; i <= 3; i++) {
      block(deck, 'slate', -6.8, .79, z+i*1.96, 9.15, .56, 1.41).rotation.x = -.32;
    }
  }
  loft(deck, 'slate', [
    [1, 7, 0, 3, .7, .4], [8, 7, .8, 6, 1.6, 1],
    [29, 7, .8, 6, 1.6, 1], [32, 7, 0, 5, .8, .6],
  ]);
  for (const z of [11.5, 18.5, 25.5]) {
    block(deck, 'steel', 7, 2.37, z, 9.5, .36, 6.7);
    block(deck, 'oxide', 10, 2.55, z, 2.42, .15, 6.62);
  }
  // Recessed circular service hatch forward of the bus covers.
  for (const [finish, r, y] of [['black',5.4,0], ['edge',4.8,.18], ['slate',4.35,.32]]) {
    drum(deck, finish, 7, y, 38, r, .29, 16).rotation.x = -Math.PI/2;
  }
  for (const s of sides) block(deck, 'cream', 7+s*2.2, .46, 38, .66, .15, 4);
}

function cheek(root, s) {
  // Angled strips run along the chamfer, with steel rails on either side
  // of a recessed equipment channel below the elevated ring.
  const strip = (finish, z, length, width, offset, depth) =>
    block(root, finish, s*(19.5+offset), raisedY-3.5+offset, z, depth, width, length, s*Math.PI/4);
  strip('black', raisedZ, 2*plateauHalf-1, 8.8, .1, .72);

  // Tapered cable guards protect the exposed lines on the rising flank.
  loft(root, 'slate', [
    [228, s*23, 28, .49, 1.14, .35], [235, s*23, 29, 1.18, 2, .67],
    [262, s*23, 33, 1.18, 2, .67], [266, s*23, 33, .66, 1.35, .58],
  ]);
  for (const z of [238, 241, 256, 259]) {
    block(root, 'steel', s*24, 29+(z-235)*4/27, z, .83, 3.8, 1.14).rotation.x = -Math.atan(4/27);
  }
  const center = raisedY - 13;
  block(root, 'black', s*23, center, raisedZ, 1.2, 10.3, 44);
  for (const y of [center-5.2, center+5.2]) {
    block(root, 'steel', s*23.66, y, raisedZ, 1.41, .94, 44.4);
  }
  for (let i = 0; i < 4; i++) {
    const z = raisedZ + (i-1.5)*11;
    strip(i === 0 ? 'oxide' : 'plate', z, 10.63, 7.49, .49, .91);
    strip('steel', z, 9.7, 1.56, .89, .31);
    block(root, 'slate', s*23.7, center, z, .71, 8.8, 10.2);
    if ((s < 0 && i === 1) || (s > 0 && i > 1)) {
      for (let j = -2; j <= 2; j++) {
        block(root, 'steel', s*24.17, center, z+j*1.8, .91, 8.3, .92).rotation.y = s*.36;
      }
    } else {
      block(root, 'plate', s*24, center, z, .56, 7.94, 9.28);
      block(root, 'black', s*24.3, center+1.8, z-1.5, .23, 1.31, 4.5);
      block(root, 'edge', s*24.4, center+1.8, z-1.5, .17, .58, 3.46);
    }
  }
}

export function addSuperstructure(root) {
  const hump = new Group();
  hump.name = 'Superstructure';
  root.add(hump);
  shoulder(hump);
  endCaps(hump);
  serviceDeck(hump);
  for (const s of sides) cheek(hump, s);
}
