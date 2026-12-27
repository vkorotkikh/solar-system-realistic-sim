import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { stencil, strip } from './panels.mjs';
import { rake, shoulder } from './section.mjs';

const sides = [-1, 1];
const foot = { x: 16.6, y: 17.7 };
const roofHalfWidth = 7.9;
export const crownHeight = 30.4;
const run = foot.x - roofHalfWidth, rise = crownHeight - foot.y;
const cheekWidth = Math.hypot(run, rise);

function insignia(deck) {
  // Viewed from +Y with the bow at the top, page right points along -X.
  const mark = new Group();
  mark.position.y = -.01;
  mark.rotation.set(Math.PI / 2, Math.PI, 0);
  deck.add(mark);
  const white = material('cream').clone();
  white.name = 'Insignia';
  white.color.setHex(0xf3f0e7);

  // Single outlines keep the diagonal strokes and the counter of the R
  // crisp at close range, with no overlapping faces at the joins.
  const points = coords => coords.map(([x, y]) => new Vector2(x, y));
  function letter(z, shape) {
    const mesh = new Mesh(new ExtrudeGeometry(shape, {
      depth: .065, bevelEnabled: false, curveSegments: 24,
    }), white);
    mesh.position.y = z;
    mark.add(mesh);
  }
  letter(140, new Shape(points([
    [-5,-5], [-5,5], [-3.2,5], [0,.7], [3.2,5], [5,5], [5,-5],
    [3.15,-5], [3.15,1.9], [0,-2.3], [-3.15,1.9], [-3.15,-5],
  ])));
  const c = new Shape();
  const gap = .38;
  c.absarc(0, 0, 5.25, gap, 2 * Math.PI - gap, false);
  c.absarc(0, 0, 3.55, 2 * Math.PI - gap, gap, true);
  letter(128, c);
  drum(mark, 'oxide', 0, 128, .0325, 2.92, .065, 48);

  const r = new Shape(points([
    [-4.65,-5], [-4.65,5], [3.15,5], [4.65,3.5], [4.65,.1], [3.15,-1.4],
    [1.35,-1.4], [4.95,-5], [2.45,-5], [-1.15,-1.4], [-2.8,-1.4], [-2.8,-5],
  ]));
  r.holes.push(new Path(points([
    [-2.8,.35], [2.2,.35], [2.8,.95], [2.8,2.65], [2.2,3.25], [-2.8,3.25],
  ])));
  letter(116, r);
  letter(104, new Shape(points([
    [-4.65,-5], [-4.65,5], [-2.8,5], [2.8,-1.95], [2.8,5],
    [4.65,5], [4.65,-5], [2.8,-5], [-2.8,1.95], [-2.8,-5],
  ])));
}

function utilityBox(deck) {
  // The service covers step down toward the forward end of the trunk.
  block(deck, 'black', 0, .08, 78, 7, .37, 36);
  loft(deck, 'slate', [
    [60.4,0,.15,2.9,.45,.35], [62,0,.52,3.32,.76,.51],
    [93.8,0,.52,3.32,.76,.51], [95.6,0,.15,2.9,.45,.35],
  ]);
  loft(deck, 'cream', [
    [62,0,1.25,2.5,.41,.33], [63.2,0,1.42,2.93,.86,.61],
    [82,0,1.42,2.93,.86,.61], [83,0,1.22,2.65,.58,.44],
    [92,0,1.22,2.65,.58,.44], [94,0,1.08,2.37,.38,.31],
  ]);
  for (const z of [64, 70, 76, 81.3, 84, 91]) {
    const aft = z < 82;
    block(deck, 'steel', 0, aft ? 2.28 : 1.8, z, aft ? 4.6 : 4.35, .14, .21);
    for (const side of sides) {
      block(deck, 'steel', side * (aft ? 2.93 : 2.65), 1.45, z, .2, .38, .42);
    }
  }
  block(deck, 'slate', 0, 1.8, 87.5, 3.1, .16, 4.2);
  for (let i = -2; i <= 2; i++) block(deck, 'edge', 0, 1.9, 87.5 + i * .74, 2.7, .16, .32);
  for (const side of sides) {
    drum(deck, 'steel', side * 4.5, .34, 77, .42, 31, 10);
    for (const z of [63, 72, 81, 90]) block(deck, 'slate', side * 4.5, .34, z, 1.24, .91, .58);
  }
}

function cheekPanels(deck, roof, side) {
  const cheek = new Group();
  deck.add(cheek);
  cheek.position.set(side * (foot.x + roofHalfWidth) / 2, (foot.y + crownHeight) / 2, 0);
  cheek.rotation.z = Math.atan2(-rise * side, run);

  // Cheek X follows the slope down toward the neck, Y is normal to the plate.
  const rail = side * (cheekWidth / 2 - 1.32);
  block(cheek, 'black', rail, .04, 103, 2.45, .15, 86);
  block(cheek, 'oxide', rail - side, .12, 103, .32, .12, 85);
  for (let z = 65; z < 146; z += 10.8) {
    block(cheek, 'steel', rail + side * .2, .14, z, 1.74, .14, 9.7);
    block(cheek, 'edge', rail + side * .2, .23, z, .67, .09, .18);
  }
  for (const z of [56, 58, 148, 176]) {
    const length = z === 176 ? 3 : 1.1;
    block(cheek, 'oxide', 0, .075, z, cheekWidth, .2, length);
    block(roof, 'oxide', side * (roofHalfWidth - 1.12), .07, z, 2.24, .19, length);
  }
  block(cheek, 'slate', 0, .08, 104, 4.6, .24, 75);
  block(cheek, 'black', 0, .22, 104, 3.4, .18, 73);
  for (let z = 70; z < 140; z += 5) {
    block(cheek, 'steel', 0, .34, z, 2.9, .15, 4.7);
    block(cheek, 'plate', side * .7, .45, z, .65, .13, 4.2);
  }
  for (const z of [69, 90, 118, 138, 156]) {
    block(cheek, 'black', side * 4, .14, z, 1.2, .35, 3.6);
    block(cheek, 'lamp', side * 4, .33, z, .28, .08, 2.25);
  }
  block(cheek, 'steel', 0, .03, 166, 9.7, .11, 16.1);
  const number = new Group();
  number.position.set(0, .096, 166);
  number.rotation.z = side * Math.PI / 2;
  cheek.add(number);
  stencil(number, '32', 6.6, 0, 0, 0, side);

  block(roof, 'slate', side * 6.75, .04, 103, .56, .13, 86);
  for (const z of [66, 84, 98, 110, 122, 134, 144]) {
    block(roof, 'edge', side * 6.75, .11, z, .81, .13, .35);
  }
  for (const z of [155, 163, 171]) {
    block(roof, 'steel', side * 5.24, .04, z, 4, .15, 7.64);
    block(roof, 'slate', side * 5.24, .11, z, 2.55, .12, 4.42);
    block(roof, 'plate', side * 5.24, .18, z, 2.23, .11, 4.1);
  }
}

// Each ring is one trapezoid. Return the cheeks horizontally so their
// thickness stays clear of the narrow shadow between the two hulls.
function crown(z, width = foot.x, top = roofHalfWidth, height = crownHeight, base = foot.y) {
  return [[-width,base,z], [width,base,z], [top,height,z], [-top,height,z]];
}

// Mirror the diagonal of each cheek panel across the centreline. Inset
// the floor inside its edges so it cannot project through the sloped sides.
function join(deck, a, b, nose = false) {
  const paint = nose ? 'oxide' : 'plate';
  const dx = nose ? .7 : .96, dz = nose ? .8 : 0;
  const floor = ([x,y,z]) => [x - Math.sign(x)*.62, y+.02, z];
  strip(deck, 'black', floor(a[0]), floor(a[1]), floor(b[1]), floor(b[0]), [0,-.78,dz]);
  strip(deck, paint, a[1], a[2], b[2], b[1], [dx,0,dz]);
  strip(deck, paint, a[2], a[3], b[3], b[2], [0,.8,dz]);
  strip(deck, paint, a[0], b[0], b[3], a[3], [-dx,0,dz]);
}

function neck(deck) {
  const x = 15.4, low = shoulder.y - .1, high = foot.y + .1;
  // Extend into the deck and tuck the forward end behind the launcher lintel.
  strip(deck, 'black', [x,low,59], [x,high,59],
    [x,high,rake(high) - .04], [x,low,rake(low) - .04], [2*x,0,0]);
  loft(deck, 'black', [
    [51,0,14.5,12,.78,.2], [54,0,16.35,x,1.45,.25], [59,0,17.35,x,.45,.15],
  ]);
}

export function addSpine(ship) {
  const deck = new Group();
  deck.name = 'Dorsal command spine';
  ship.add(deck);
  neck(deck);

  const aft = crown(47, 10, 5.5, 27, 11.8);
  const brow = crown(190, 15.8, 7.45, 29.9);
  const rings = [aft, crown(54), crown(178), brow];
  for (let i = 1; i < rings.length; i++) join(deck, rings[i-1], rings[i]);
  strip(deck, 'steel', aft[0], aft[3], aft[2], aft[1], [0,0,-.8]);
  loft(deck, 'slate', [[46,0,19.4,7,5.6,2],[48,0,19.4,8.2,6,2.9]]);

  // Sweep the leading edge back over the launcher well. Both edges of the
  // lip must lie in the same plane as the brow's bevel on each side.
  const [x,y,z] = brow[1];
  const slope = (x - brow[2][0]) / (brow[2][1] - y);
  const lip = (side, t) => {
    const h = y + 8*t, station = 200 - 4.6*t;
    return [side * (x - slope*(h-y) - .72*(station-z)), h, station];
  };
  join(deck, brow, [lip(-1,0), lip(1,0), lip(1,1), lip(-1,1)], true);
  strip(deck, 'slate', lip(-1,0), lip(1,0), lip(1,.4), lip(-1,.4), [0,0,.7]);
  strip(deck, 'steel', lip(-1,.4), lip(1,.4), lip(1,1), lip(-1,1), [0,0,.7]);

  const roof = new Group();
  roof.position.y = crownHeight;
  deck.add(roof);
  for (const side of sides) cheekPanels(deck, roof, side);
  utilityBox(roof);
  insignia(roof);
}
