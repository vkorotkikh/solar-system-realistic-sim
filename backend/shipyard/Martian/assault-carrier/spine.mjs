import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { stencil, strip } from './panels.mjs';
import { rake, shoulder } from './section.mjs';

const sides = [-1, 1];
const foot = { x: 16.6, y: 17.7 };
const roofHalfWidth = 7.9;
const foreBelt = 172;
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
  for (const z of [56, 58, 148, foreBelt]) {
    const length = z === foreBelt ? 2.7 : 1.1;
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
  // The forward number sits on the cheek itself, ahead of the belt.
  const number = new Group();
  number.position.set(-side * .55, .025, 179.8);
  number.rotation.z = side * Math.PI / 2;
  cheek.add(number);
  stencil(number, '32', 5.25, 0, 0, 0, side);

  block(roof, 'slate', side * 6.75, .04, 103, .56, .13, 86);
  for (const z of [66, 84, 98, 110, 122, 134, 144]) {
    block(roof, 'edge', side * 6.75, .11, z, .81, .13, .35);
  }
  // Cable covers alongside the two centreline gun bearings.
  block(roof, 'slate', side * 4.9, .025, 161, 2.6, .12, 21.6);
  for (const z of [155.7, 166.3]) {
    block(roof, 'black', side * 4.9, .082, z, 2.1, .12, 10.12);
    block(roof, 'plate', side * 4.9, .14, z, 1.7, .13, 9.5);
    block(roof, 'steel', side * 4.9, .21, z + 3.6, 1.4, .14, .46);
  }
}

// The ridge and base may end at different stations on a raked ring.
function crown(z, {
  width = foot.x, top = roofHalfWidth, height = crownHeight, base = foot.y, ridge = z,
} = {}) {
  return [[-width,base,z], [width,base,z], [top,height,ridge], [-top,height,ridge]];
}

// Mirror the diagonal of each cheek panel across the centreline.
function armor(deck, a, b, paint) {
  strip(deck, paint, a[1], a[2], b[2], b[1], [.96,0,0]);
  strip(deck, paint, a[2], a[3], b[3], b[2], [0,.8,0]);
  strip(deck, paint, a[0], b[0], b[3], a[3], [-.96,0,0]);
}

function join(deck, a, b) {
  // Keep the floor inside both sloping cheeks, even on the forward bevel.
  const inset = ([x,y,z]) => [x - Math.sign(x)*.84, y+.02, z];
  strip(deck, 'black', inset(a[0]), inset(a[1]), inset(b[1]), inset(b[0]), [0,-.78,0]);
  armor(deck, a, b, 'plate');
}

function forecastle(deck, start) {
  // Cut the corners of the crown back in plan. The knuckle and the lip
  // share a rake so each chamfer, including its paint stripe, is planar.
  const knuckle = 191.5, rim = 199.22, setback = 6.75;
  const cut = z => Math.max(0, z - knuckle) * .56;
  const chamfer = z => crown(z, {
    width: foot.x - cut(z), top: roofHalfWidth - cut(z), ridge: z - setback,
  });
  const turn = chamfer(knuckle), band = chamfer(rim);
  join(deck, start, turn);
  join(deck, turn, band);
  armor(deck, band, chamfer(200), 'oxide');

  // Recess the dark face behind the rim. The plates follow the same
  // rake, with pairs of diagonal seams widening toward the launchers.
  const station = (z, h) => z - h * setback / rise;
  function plate(paint, depth, ...corners) {
    const face = corners.map(([x,h]) => [x, foot.y + h, station(200,h) - depth]);
    strip(deck, paint, ...face, [0,0,.88]);
  }
  plate('black', .83, [-12,0], [12,0], [3.5,12.3], [-3.5,12.3]);
  plate('slate', .52, [-3.66,2.36], [3.66,2.36], [.79,11.67], [-.79,11.67]);
  for (const side of sides) {
    const wing = (paint, depth, ...corners) => {
      if (side < 0) corners.reverse();
      plate(paint, depth, ...corners.map(([x,h]) => [side*x,h]));
    };
    wing('slate', .4, [4.32,1.15], [7.29,1.15], [1.84,11.66], [1.08,11.66]);
    wing('steel', .25, [7.61,1.15], [10.18,1.15], [2.74,11.66], [2.16,11.66]);
    // A cut-in under the centre plate leaves two projecting lip sections.
    wing('slate', 0, [5.62,0], [10.92,0], [10.2,.95], [4.36,.95]);

    // Miter the lower stripe at the change of slope, wrapping into the lip.
    const line = (z, h) => [side*(foot.x - h*run/rise - cut(z) + .07), foot.y+h, station(z,h)];
    for (const [from,to] of [[foreBelt + 1.35, knuckle], [knuckle, rim + .04]]) {
      const edge = [line(from,.57), line(from,1.29), line(to,1.29), line(to,.57)];
      if (side < 0) edge.reverse();
      strip(deck, 'oxide', ...edge, [side*.13,0,0]);
    }
  }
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

  const aft = crown(47, {width: 10, top: 5.5, height: 27, base: 11.8});
  const mid = crown(54);
  join(deck, aft, mid);
  forecastle(deck, mid);
  strip(deck, 'steel', aft[0], aft[3], aft[2], aft[1], [0,0,-.8]);
  loft(deck, 'slate', [[46,0,19.4,7,5.6,2],[48,0,19.4,8.2,6,2.9]]);

  const roof = new Group();
  roof.position.y = crownHeight;
  deck.add(roof);
  for (const side of sides) cheekPanels(deck, roof, side);
  utilityBox(roof);
  insignia(roof);
}
