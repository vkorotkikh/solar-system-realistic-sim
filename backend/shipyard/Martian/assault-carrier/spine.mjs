import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { stencil, strip } from './panels.mjs';
import { rake, shoulder } from './section.mjs';
import { hullScale } from './scale.mjs';
import { dorsalOpenings } from './dorsalLayout.mjs';
import layout from './layout.json' with { type:'json' };

const sides = [-1, 1];
const foot = { x: 17.7, y: 17.7 };
const aftFoot = 14.75, roofHalfWidth = 9;
const flare = 104, taper = .054;
const gunCovers = [163.55, 174.25];
const foreBelt = (gunCovers[0] + gunCovers[1]) / 2;
const knuckle = 192.15, setback = 6.75;
const lip = { width: 7.25, top: 2.25 };
export const crownHeight = 30.4;
export const lightHoist = { halfWidth: 1.15, aft: 151.8, fore: 155.2 };
const rise = crownHeight - foot.y;

// The passages and light hoist all pierce the floor, neck and troop hull.
// Preserve the tapered outline of each armor plate surrounding the holes.
const openings = [lightHoist, ...dorsalOpenings.map(({ halfWidth, aft, fore }) => ({
  halfWidth:halfWidth/hullScale,
  aft:(aft+layout.deckOffsetM)/hullScale, fore:(fore+layout.deckOffsetM)/hullScale,
}))];
export function hoistPlate(g, paint, corners, depth) {
  const start = corners[0][2], end = corners[2][2];
  const outline = corners.map(([x,,z]) => new Vector2(x,z));
  const holes = [];
  // The forward pair straddles the flare. Notch both adjoining plates
  // back to the same side walls instead of leaving a seam in the passage.
  function notch(i,half,z) {
    const { x, y } = outline[i], edge = Math.sign(x)*half;
    outline.splice(i+1,0,new Vector2(edge,y),new Vector2(edge,z),
      new Vector2(-edge,z),new Vector2(-edge,y));
  }
  for (const { halfWidth, aft, fore } of openings) {
    if (fore <= start || aft >= end) continue;
    if (aft < start) notch(0,halfWidth,fore);
    else if (fore > end) notch(2,halfWidth,aft);
    else holes.push(new Path().moveTo(-halfWidth,aft).lineTo(halfWidth,aft)
      .lineTo(halfWidth,fore).lineTo(-halfWidth,fore).closePath());
  }
  const shape = new Shape(outline);
  shape.holes.push(...holes);
  const plate = new Mesh(new ExtrudeGeometry(shape, {
    depth:Math.abs(depth), bevelEnabled:false,
  }), material(paint));
  plate.rotation.x = Math.PI / 2;
  plate.position.y = corners[0][1] + Math.max(0,-depth);
  g.add(plate);
}

// The aft trunk has parallel rails. At the flare the foot steps out and
// both edges of the sloped armor begin their long taper toward the bow.
const offset = z => -Math.max(0, z - flare) * taper;
const bevel = (foot.x + offset(knuckle) - lip.width) / (200 - knuckle);
const tip = 200 - setback;
export function crownHalfWidth(z) {
  return Math.min(roofHalfWidth + offset(z), lip.top + (tip - z) * bevel);
}

function insignia(deck) {
  // Viewed from +Y with the bow at the top, page right points along -X.
  const mark = new Group();
  mark.position.y = -.01;
  mark.rotation.set(Math.PI / 2, Math.PI, 0);
  deck.add(mark);
  const white = material('cream').clone();
  white.name = 'Insignia';
  white.color.setHex(0xf3f0e7);

  // Each single outline scales with the roof, keeping the C circular.
  const size = z => (1 + crownHalfWidth(z) / 8) / 2;
  const points = coords => coords.map(([x, y]) => new Vector2(x, y));
  function letter(z, shape) {
    const mesh = new Mesh(new ExtrudeGeometry(shape, {
      depth: .065, bevelEnabled: false, curveSegments: 24,
    }), white);
    mesh.position.y = z;
    mesh.scale.set(size(z), size(z), 1);
    mark.add(mesh);
  }
  letter(133.5, new Shape(points([
    [-5,-5], [-5,5], [-3.2,5], [0,.7], [3.2,5], [5,5], [5,-5],
    [3.15,-5], [3.15,1.9], [0,-2.3], [-3.15,1.9], [-3.15,-5],
  ])));
  const c = new Shape();
  const gap = .38;
  c.absarc(0, 0, 5.25, gap, 2 * Math.PI - gap, false);
  c.absarc(0, 0, 3.55, 2 * Math.PI - gap, gap, true);
  letter(121.5, c);
  drum(mark, 'oxide', 0, 121.5, .0325, 2.92 * size(121.5), .065, 48);

  const r = new Shape(points([
    [-4.65,-5], [-4.65,5], [3.15,5], [4.65,3.5], [4.65,.1], [3.15,-1.4],
    [1.35,-1.4], [4.95,-5], [2.45,-5], [-1.15,-1.4], [-2.8,-1.4], [-2.8,-5],
  ]));
  r.holes.push(new Path(points([
    [-2.8,.35], [2.2,.35], [2.8,.95], [2.8,2.65], [2.2,3.25], [-2.8,3.25],
  ])));
  letter(109.5, r);
  letter(97.5, new Shape(points([
    [-4.65,-5], [-4.65,5], [-2.8,5], [2.8,-1.95], [2.8,5],
    [4.65,5], [4.65,-5], [2.8,-5], [-2.8,1.95], [-2.8,-5],
  ])));
}

function utilityBox(roof) {
  const deck = new Group();
  // Leave a clear seam between the last cover and the N.
  deck.scale.z = 30 / 36;
  deck.position.z = 10;
  roof.add(deck);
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

function cheekPanels(deck, side, forward) {
  // The local X axis runs down the cheek. Shear the forward bank along
  // the roof line so rails, stencils and belt ends stay on the armor.
  const bank = new Group();
  if (forward) {
    bank.matrixAutoUpdate = false;
    bank.matrix.makeShear(0, 0, 0, 0, -side * taper, 0);
    bank.matrix.setPosition(side * flare * taper, 0, 0);
  }
  deck.add(bank);
  const cheek = new Group(), roof = new Group();
  bank.add(cheek, roof);
  roof.position.y = crownHeight;
  const width = forward ? foot.x : aftFoot;
  const run = width - roofHalfWidth, cheekWidth = Math.hypot(run, rise);
  cheek.position.set(side * (width + roofHalfWidth) / 2, (foot.y + crownHeight) / 2, 0);
  cheek.rotation.z = Math.atan2(-rise * side, run);

  const start = forward ? flare + .5 : 60, end = forward ? 146 : 98.5;
  const mid = (start + end) / 2, length = end - start;
  const rail = side * (cheekWidth / 2 - 1.32);
  block(cheek, 'black', rail, .04, mid, 2.45, .15, length);
  block(cheek, 'oxide', rail - side, .12, mid, .32, .12, length - .5);
  for (let i = 0; i < 4; i++) {
    const z = start + (i + .5) * length / 4;
    block(cheek, 'steel', rail + side * .2, .14, z, 1.74, .14, length / 4 - .8);
    block(cheek, 'edge', rail + side * .2, .23, z, .67, .09, .18);
  }
  for (const z of forward ? [148, foreBelt] : [56, 58]) {
    const belt = z === foreBelt ? 2.7 : 1.1;
    block(cheek, 'oxide', 0, .075, z, cheekWidth, .2, belt);
    block(roof, 'oxide', side * (roofHalfWidth - 1.12), .07, z, 2.24, .19, belt);
  }
  block(cheek, 'slate', 0, .08, mid, 4.6, .24, 36);
  block(cheek, 'black', 0, .22, mid, 3.4, .18, 35);
  for (let z = mid - 15; z <= mid + 15; z += 5) {
    block(cheek, 'steel', 0, .34, z, 2.9, .15, 4.7);
    block(cheek, 'plate', side * .7, .45, z, .65, .13, 4.2);
  }
  const light = side * (forward ? 4 : 3.5);
  for (const z of forward ? [118, 138, 156] : [69, 90]) {
    block(cheek, 'black', light, .14, z, 1.2, .35, 3.6);
    block(cheek, 'lamp', light, .33, z, .28, .08, 2.25);
  }
  const edge = side * (roofHalfWidth - 1.15);
  block(roof, 'slate', edge, .04, mid, .56, .13, length);
  for (const z of forward ? [110, 122, 134, 144] : [66, 84, 96]) {
    block(roof, 'edge', edge, .11, z, .81, .13, .35);
  }
  if (!forward) return;

  const number = new Group();
  number.position.set(-side * .55, .025, 179.8);
  number.rotation.z = side * Math.PI / 2;
  cheek.add(number);
  stencil(number, '32', 5.25, 0, 0, 0, side);

  // Short covers flank the two gun bearings, clear of the intervening belt.
  const x = side * (roofHalfWidth - 1.58);
  for (const z of gunCovers) {
    block(roof, 'slate', x, .025, z, 1.8, .12, 7.6);
    block(roof, 'black', x, .082, z, 1.51, .12, 7.3);
    block(roof, 'plate', x, .14, z, 1.21, .13, 6.8);
    block(roof, 'steel', x, .21, z + 2.6, 1, .14, .46);
  }
}

// The ridge and base may end at different stations on a raked ring.
function crown(z, {
  ridge = z, width = foot.x + offset(z), top = crownHalfWidth(ridge), height = crownHeight, base = foot.y,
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
  const floor = [inset(a[0]), inset(a[1]), inset(b[1]), inset(b[0])];
  if (openings.some(({ aft, fore }) => a[0][2] < fore && b[0][2] > aft)) {
    hoistPlate(deck, 'black', floor, -.78);
  } else strip(deck, 'black', ...floor, [0,-.78,0]);
  armor(deck, a, b, 'plate');
}

function forecastle(deck, start) {
  // Intersect the two sloping planes at the foot and the ridge. The
  // same bevel at both heights keeps the whole chamfer flat to the lip.
  const ridge = tip - (roofHalfWidth + offset(tip) - lip.top) / (bevel - taper);
  const turn = crown(knuckle, { ridge });
  const chamfer = z => crown(z, {width: lip.width + (200 - z) * bevel, ridge: z - setback});
  const band = chamfer(199.22);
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
  plate('black', .83, [-7.38,0], [7.38,0], [2.58,12.3], [-2.58,12.3]);
  plate('slate', .52, [-2.23,2.36], [2.23,2.36], [.52,11.67], [-.52,11.67]);
  for (const side of sides) {
    const wing = (paint, depth, ...corners) => {
      if (side < 0) corners.reverse();
      plate(paint, depth, ...corners.map(([x,h]) => [side*x,h]));
    };
    wing('slate', .4, [2.7,1.15], [4.5,1.15], [1.27,11.66], [.74,11.66]);
    wing('steel', .25, [4.7,1.15], [6.18,1.15], [1.88,11.66], [1.48,11.66]);
    // A cut-in under the centre plate leaves two projecting lip sections.
    wing('slate', 0, [3.45,0], [6.33,0], [5.9,.95], [2.75,.95]);

    // Miter the lower stripe at the change of slope, wrapping into the lip.
    const line = (ring, h) => {
      const [, [x,,z], [u,,v]] = ring;
      return [side*(x + (u-x)*h/rise + .07), foot.y+h, z + (v-z)*h/rise];
    };
    for (const [from,to] of [[crown(foreBelt + 1.35), turn], [turn, band]]) {
      const edge = [line(from,.57), line(from,1.29), line(to,1.29), line(to,.57)];
      if (side < 0) edge.reverse();
      strip(deck, 'oxide', ...edge, [side*.13,0,0]);
    }
  }
}

function neck(deck) {
  const low = shoulder.y - .1, high = foot.y + .1;
  const x = foot.x + offset(rake(high)) - .85;
  // Extend into the deck and tuck the forward end behind the launcher lintel.
  hoistPlate(deck, 'black', [[x,high,59], [-x,high,59], [-x,high,180], [x,high,180]], high-low);
  strip(deck, 'black', [x,low,180], [x,high,180],
    [x,high,rake(high) - .04], [x,low,rake(low) - .04], [2*x,0,0]);
  // Follow the shorter shoulder taper. At the first tank saddle the
  // neck rests on the outer skin, leaving the inner face for the feet.
  const seat = (z,base,cut) => [z,0,(high+base)/2,x,(high-base)/2,cut];
  loft(deck, 'black', [
    [51,0,14.5,12,.78,.2], seat(54,16.1,.25), seat(layout.tankAftM,low,.15), seat(59,low,.15),
  ]);
}

export function addSpine(ship) {
  const deck = new Group();
  deck.name = 'Dorsal command spine';
  ship.add(deck);
  neck(deck);

  const aft = crown(47, {width: 10, top: 5.5, height: 27, base: 11.8});
  const trunk = crown(54, {width: aftFoot});
  const end = crown(99, {width: aftFoot});
  const mid = crown(flare);
  join(deck, aft, trunk);
  join(deck, trunk, end);
  join(deck, end, mid);
  forecastle(deck, mid);
  strip(deck, 'steel', aft[0], aft[3], aft[2], aft[1], [0,0,-.8]);
  loft(deck, 'slate', [[46,0,19.4,7,5.6,2],[48,0,19.4,8.2,6,2.9]]);

  const roof = new Group();
  roof.position.y = crownHeight;
  deck.add(roof);
  for (const side of sides) {
    cheekPanels(deck, side, false);
    cheekPanels(deck, side, true);
  }
  utilityBox(roof);
  insignia(roof);
}
