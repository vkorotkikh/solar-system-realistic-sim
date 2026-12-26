import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { shell, stencil, strip } from './panels.mjs';

const sides = [-1, 1];

function insignia(deck) {
  // Viewed from +Y with the bow at the top, page right points along -X.
  const mark = new Group();
  mark.position.y = 29.99;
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
  block(deck, 'black', 0, 30.08, 78, 7, .37, 36);
  loft(deck, 'slate', [
    [60.4,0,30.15,2.9,.45,.35], [62,0,30.52,3.32,.76,.51],
    [93.8,0,30.52,3.32,.76,.51], [95.6,0,30.15,2.9,.45,.35],
  ]);
  loft(deck, 'cream', [
    [62,0,31.25,2.5,.41,.33], [63.2,0,31.42,2.93,.86,.61],
    [82,0,31.42,2.93,.86,.61], [83,0,31.22,2.65,.58,.44],
    [92,0,31.22,2.65,.58,.44], [94,0,31.08,2.37,.38,.31],
  ]);
  for (const z of [64, 70, 76, 81.3, 84, 91]) {
    const aft = z < 82;
    block(deck, 'steel', 0, aft ? 32.28 : 31.8, z, aft ? 4.6 : 4.35, .14, .21);
    for (const side of sides) {
      block(deck, 'steel', side * (aft ? 2.93 : 2.65), 31.45, z, .2, .38, .42);
    }
  }
  block(deck, 'slate', 0, 31.8, 87.5, 3.1, .16, 4.2);
  for (let i = -2; i <= 2; i++) block(deck, 'edge', 0, 31.9, 87.5 + i * .74, 2.7, .16, .32);
  for (const side of sides) {
    drum(deck, 'steel', side * 4.5, 30.34, 77, .42, 31, 10);
    for (const z of [63, 72, 81, 90]) block(deck, 'slate', side * 4.5, 30.34, z, 1.24, .91, .58);
  }
}

function cheekPanels(deck, side) {
  // Keep the longitudinal trim between the tapers at stations 54 and 178.
  block(deck, 'black', side * 14.03, 16.94, 116, .24, 3.76, 123.6);
  block(deck, 'oxide', side * 14.19, 18.45, 116, .16, .45, 122);
  for (let z = 61; z <= 171; z += 11) {
    block(deck, 'steel', side * 14.27, 16.8, z, .35, 2.3, 9.8);
    block(deck, 'edge', side * 14.47, 16.8, z, .09, .9, .18);
  }
  const cheek = new Group();
  deck.add(cheek);
  cheek.position.set(11 * side, 24.5, 0);
  cheek.rotation.z = Math.atan2(-11 * side, 6);
  for (const z of [56, 58, 148, 176]) {
    const length = z === 176 ? 3 : 1.1;
    block(cheek, 'oxide', 0, .075, z, 12.46, .2, length);
    block(deck, 'oxide', side * 6.86, 30.07, z, 2.24, .19, length);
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

  block(deck, 'slate', side * 6.75, 30.04, 103, .56, .13, 86);
  for (const z of [66, 84, 98, 110, 122, 134, 144]) {
    block(deck, 'edge', side * 6.75, 30.11, z, .81, .13, .35);
  }
  for (const z of [155, 163, 171]) {
    block(deck, 'steel', side * 5.24, 30.04, z, 4, .15, 7.64);
    block(deck, 'slate', side * 5.24, 30.11, z, 2.55, .12, 4.42);
    block(deck, 'plate', side * 5.24, 30.18, z, 2.23, .11, 4.1);
  }
}

export function addSpine(ship) {
  const deck = new Group();
  deck.name = 'Dorsal command spine';
  ship.add(deck);

  // Lower the aft skirt to meet the sloping engine bulkhead.
  const crown = (z, w, h, r, base = 15) => [
    [-w,base,z], [w,base,z], [w,19,z], [r,h,z], [-r,h,z], [-w,19,z],
  ];
  const aft = crown(47, 10, 27, 6, 11.8);
  const brow = crown(190, 12, 29, 6);
  shell(deck, [
    aft, crown(54,14,30,8,13), crown(59,14,30,8,14.95),
    crown(178,14,30,8,14.95), crown(186,13,30,7), brow,
  ], ['black','slate','plate','plate','plate','slate'], .8);
  strip(deck, 'slate', aft[1], aft[0], aft[5], aft[2], [0,0,-.8]);
  strip(deck, 'steel', aft[2], aft[5], aft[4], aft[3], [0,0,-.8]);
  loft(deck, 'slate', [[46,0,19.4,7,5.6,2],[48,0,19.4,8.2,6,2.9]]);

  // The leading knuckle sweeps back over the launcher recess. Return each
  // edge aft as well as inward so it stays behind the sloping end plates.
  const lip = [[-6,16,200],[6,16,200],[9,19,198],[4,24,194],[-4,24,194],[-9,19,198]];
  const returns = [[0,-.8], [.7,-.3], [.68,.42], [0,.8], [-.68,.42], [-.7,-.3]];
  for (let i = 0; i < lip.length; i++) {
    const j = (i + 1) % lip.length;
    strip(deck, i === 0 ? 'black' : 'oxide', brow[i], brow[j], lip[j], lip[i], [...returns[i], .8]);
  }
  strip(deck, 'slate', lip[0], lip[1], lip[2], lip[5], [0,0,.7]);
  strip(deck, 'steel', lip[5], lip[2], lip[3], lip[4], [0,0,.7]);

  for (const side of sides) cheekPanels(deck, side);
  utilityBox(deck);
  insignia(deck);
}
