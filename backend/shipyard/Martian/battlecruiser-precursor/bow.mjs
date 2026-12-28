import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { addHarness } from './harness.mjs';
import { belt, mount } from './machinery.mjs';
import { form, insignia, lettering, mark, prism, slab } from './plating.mjs';

const sides = [-1, 1];
export const shutterTravel = 3.2;

// Hollow, chamfered sleeves leave a continuous opening through the bow armour.
function sleeve(parent, finish, z, length, width, height, bore) {
  function outline(path, w, h, cut) {
    path.moveTo(-w + cut, -h);
    path.lineTo(w - cut, -h);
    path.lineTo(w, -h + cut);
    path.lineTo(w, h - cut);
    path.lineTo(w - cut, h);
    path.lineTo(-w + cut, h);
    path.lineTo(-w, h - cut);
    path.lineTo(-w, -h + cut);
    path.closePath();
    return path;
  }
  const rim = outline(new Shape(), width, height, 1);
  rim.holes.push(outline(new Path(), bore, bore, .76));
  const mesh = new Mesh(new ExtrudeGeometry(rim, { depth: length, bevelEnabled: false }), material(finish));
  mesh.position.set(0, 8, z);
  parent.add(mesh);
}

// Both doors ride in front of the lip, between the two fixed side guides.
// The upper door's projecting dark seal covers the joint when shut.
function shutters(root, x, upper, lower) {
  for (const s of sides) {
    block(root, 'black', x, 8+s*5.24, 448.98, 8.16, 3.38, 1.94);
    for (const d of sides) block(root, 'steel', x+d*1.9, 8+s*5.16, 450, .27, 2.85, .18);
    block(root, 'black', x+s*3.52, 8, 450.45, .92, 13.28, 1.06);
    block(root, 'steel', x+s*3.51, 8, 451, .61, 12.96, .38);
    const door = s > 0 ? upper : lower;
    block(door, 'slate', x, 8+s*1.53, 450.6, 5.96, 3.02, .4);
    loft(door, 'plate', [
      [450.73, x, 8+s*1.51, 2.94, 1.43, .4],
      [451.04, x, 8+s*1.51, 2.69, 1.18, .32],
    ]);
    block(door, 'oxide', x, 8+s*2.09, 451.08, 5.28, .94, .15);
    for (const d of sides) block(door, 'cream', x+d*1.72, 8+s*.88, 451.09, .76, .32, .14);
  }
  block(upper, 'black', x, 8.06, 450.91, 5.85, .32, .18);
}

function addRail(root, side, upper, lower) {
  const rail = new Group();
  rail.name = side === -1 ? 'Port rail' : 'Starboard rail';
  rail.position.x = side * 10;
  root.add(rail);

  // The breech, bus bars and ribs are visible through the cutaway.
  block(rail, 'black', 0, 8, 370, 7.6, 7.6, 2);
  sleeve(rail, 'steel', 370.5, 6, 3.9, 3.9, 2.7);
  block(rail, 'slate', 0, 4.55, 407, 7.6, 1.05, 73);
  for (const sign of sides) {
    block(rail, 'steel', sign*2.2, 8, 410, 1.3, 4.3, 76);
    block(rail, 'edge', sign*1.5, 8, 410, .32, 1.67, 76);
    block(rail, 'oxide', sign*2.38, 10.22, 410, .62, .38, 76);
    for (let z = 380; z < 436; z += 3.5) {
      block(rail, 'plate', sign*3.22, 8, z, 1.66, 6.55, 1);
    }
    block(rail, 'hot', sign*2.18, 8, 448.06, .26, 1.56, .22);
  }
  sleeve(rail, 'slate', 438, 10, 3.94, 3.86, 2.68);
  sleeve(rail, 'black', 448, 2, 4, 4, 2.6);
  sleeve(rail, 'edge', 450, .28, 3, 3, 2.6);
  shutters(root, rail.position.x, upper, lower);
}

// Faces: 0 cheek below the knuckle, 1 sloped roof, 2 crown.
const brow = form([
  [366, [[25.6,11.6], [26.2,20], [9,27.4]]],
  [373, [[25.6,11.6], [26.4,20.4], [9,28.4]]],
  [446, [[17.6,11.6], [18.2,15.6], [5.2,19.2]]],
]);
const nose = form([
  [446, [[17.6,14.9], [18.2,15.6], [5.2,19.2]]],
  [456.5, [[16,14.9], [16.4,15.2], [4,17.4]]],
]);

function addBrow(root) {
  // One raked roof bridges both rail beds, then hoods the open muzzles.
  brow.draw(root, 'slate');
  nose.draw(root, 'slate');
  nose.plate(root, 'plate', 1, [[.06,447], [.94,447], [.94,456], [.06,456]], .3, .1);
  slab(root, 'steel', [[-4.6,19,447], [4.6,19,447], [3.6,17.5,456], [-3.6,17.5,456]], [0,1,0], .3, .1);
  // Flat, facing forward and over the breeches: four thick slabs to a side.
  belt(brow, root, 1, [
    [0,.5,373,391], [0,.5,391,409], [0,.5,409,427.5], [0,.5,427.5,446],
    [.5,1,373,382], [.5,1,382,400], [.5,1,400,418], [.5,1,418,436], [.5,1,436,446],
  ]);
  // Rust-red cheat line below the roof, no wider than a man is tall.
  for (const s of sides) {
    const line = z => {
      const [x, y] = brow.sample(z)[1];
      return [[x+.05,y-1.5], [x+.5,y-1.5], [x+.5,y-.5], [x+.05,y-.5]].map(([dx, dy]) => [s*dx, dy, z]);
    };
    const rings = [374, 446].map(z => s > 0 ? line(z) : line(z).reverse());
    prism(root, 'oxide', rings);
  }
  // Recessed sighting deck between the two roof slopes.
  const top = z => brow.sample(z)[2][1];
  for (let i = 0; i < 3; i++) {
    const aft = 373.1 + i*24.35, fore = aft + 24.1, w = z => brow.sample(z)[2][0] - .1;
    slab(root, 'plate', [
      [-w(aft), top(aft), aft], [w(aft), top(aft), aft], [w(fore), top(fore), fore], [-w(fore), top(fore), fore],
    ], [0, 1, 0], .3, .1);
    // Raised blocks either side of a clear line of sight down the middle.
    for (const s of sides) {
      const at = (f, t) => { const z = aft + (fore-aft)*t; return [s*(1.1 + f*(w(z)-2)), top(z)+.3, z]; };
      slab(root, 'pale', [at(0,.05), at(1,.05), at(1,.7), at(.4,.95), at(0,.95)], [0, 1, 0], .26, .13, .1);
      slab(root, 'plate', [at(.18,.14), at(.76,.14), at(.76,.5), at(.42,.66), at(.18,.66)].map(([x, y, z]) => [x, y+.26, z]), [0, 1, 0], .24, .12, .1);
    }
  }
}

// Faces: 0 under-cut, 1 flank below the chine, 2 flank above it, 3 shelf.
const cheek = form([
  [364, [[20,-4.2], [26.6,-3.4], [28.6,4], [26.4,13.6]]],
  [424, [[19.5,-4.2], [24.6,-3.4], [26.6,4], [23.2,13.2]]],
  [445, [[17.5,-3.8], [20.4,-3], [21.6,4], [19.4,12.6]]],
  [459, [[15.2,-1], [15.6,-.6], [16,4], [15.4,9]]],
]);

function addCheeks(root, number) {
  // Two hollow-sided blades carry the chine past the muzzles. Their inner
  // faces run parallel to the rails, leaving both channels open ahead.
  for (const s of sides) {
    const blade = z => {
      const [, low, chine, high] = cheek.sample(z);
      return [[14.7,low[1]], low, chine, high, [14.7,high[1]]].map(([x, y]) => [s*x, y, z]);
    };
    const rings = [364, 424, 445, 459].map(z => s > 0 ? blade(z) : blade(z).reverse());
    prism(root, 'slate', rings);
  }
  // The slabs break at each change of section, so none has to twist.
  belt(cheek, root, 2, [[0,1,364.4,388,'plate',4], [0,1,388,412,'plate',4], [0,1,412,424], [0,1,424,445], [0,1,445,458.6]]);
  belt(cheek, root, 1, [[0,1,364.4,388], [0,1,388,412], [0,1,412,424], [0,1,424,445], [0,1,445,458.6]].map((strip, i) => i ? [...strip, 'oxide'] : strip));
  for (const s of sides) {
    const lamp = cheek.at(2, .4, 457.4, .2);
    block(root, 'lamp', s*lamp[0], lamp[1], 457.4, .3, 2.2, .5);
  }
  // Insignia and hull number on the broad plates behind the chine.
  mark(root, cheek, 2, .5, 376.6, .62, 0, flat => insignia(flat, .12, true).scale.set(.44, .44, 1));
  mark(root, cheek, 2, .5, 400, .62, 0, flat => lettering(flat, number, 5.4));
}

// The keel drops into a raked forefoot, ending aft of the instrument tray.
const forefoot = form([
  [366, [[13,-26.6], [25.4,-17], [28,-5], [27,-3]]],
  [378.8, [[11,-27.4], [24.6,-18], [27.4,-6], [26.4,-3.6]]],
  [400.2, [[7,-24], [19.4,-16.6], [23.6,-7], [22.8,-3.9]]],
  [413.2, [[9,-21], [17.6,-16.2], [19,-7], [18.4,-3.9]]],
]);

function addKeel(root) {
  forefoot.draw(root, 'slate');
  const runs = [[366.4,378.8], [378.8,389.5], [389.5,400.2], [400.2,413]];
  for (const face of [0, 1, 2]) {
    belt(forefoot, root, face, [[0,1,366.4,376.6], [0,1,376.6,378.8,'oxide'], ...runs.slice(1).map(([a, b]) => [0, 1, a, b])]);
  }
}

// The stem parts the two rail mouths and carries the forward sensor slit.
function addStem(root) {
  const ring = (z, w, low, high) => [[w,low], [w,high], [-w,high], [-w,low]].map(([x, y]) => [x, y, z]);
  prism(root, 'slate', [ring(369,5.2,0,16), ring(446,5.2,0,16), ring(453,4.6,-.6,15.5), ring(463,.55,1.6,12.4)]);
  for (const s of sides) {
    slab(root, 'plate', [[s*4.7,10.8,452.7], [s*4.7,14.4,452.7], [s*.95,11.8,462], [s*.95,9.4,462]], [s,0,.4], .3, .12);
    slab(root, 'plate', [[s*4.7,.4,452.7], [s*4.7,5.4,452.7], [s*.95,5.4,462], [s*.95,2.4,462]], [s,0,.4], .3, .12);
    slab(root, 'lamp', [[s*3.8,7.6,455], [s*3.8,8.6,455], [s*1.4,8.3,460.9], [s*1.4,7.6,460.9]], [s,0,.4], .12, .03);
  }
  slab(root, 'steel', [[-4.4,15.45,453.4], [4.4,15.45,453.4], [.5,12.45,462.8], [-.5,12.45,462.8]], [0,1,.2], .25, .1);
}

// A stepped collar takes the thrust of the rails into the pressure hull.
const collar = form([
  [335, [[19.2,-25.4], [29,-15.6], [29,15.6], [19.2,25.4]]],
  [340, [[18,-26.6], [30,-15], [30,15], [18,26.6]]],
  [361, [[17.6,-26.6], [29.6,-15], [29.6,15], [17.6,26.6]]],
  [369, [[16,-24], [27,-14], [27,14], [16,24]]],
]);

export function addBow(root, upper, lower) {
  collar.draw(root, 'slate');
  // The forward steering jets sit in the four corners, between slabs.
  for (const [face, at] of [[2, u => u], [0, u => 1-u]]) {
    belt(collar, root, face, [[at(0),at(.21),340,361], [at(.79),at(1),340,361]]);
    mount(collar, root, face, .5, 350.7, 'jets', 9.4, 12);
  }
  for (const [u0, u1] of [[0,.5], [.5,1]]) {
    belt(collar, root, 1, [[u0, u1, 340, 361]]);
  }
  form([336.4, 337.4].map(z => [z, [[18.1,-26], [29.75,-14.8], [29.75,14.8], [18.1,26]]])).draw(root, 'oxide');
  for (const s of sides) {
    for (const t of sides) {
      const y = t*26.6;
      slab(root, 'plate', [[s*.12,y,340.2], [s*17.4,y,340.2], [s*17.4,y,360.8], [s*.12,y,360.8]], [0,t,0], .3, .1);
      const up = (x, z, n) => [s*x, y+t*n, z];
      slab(root, 'pale', [up(1.2,341.6,.3), up(16.2,341.6,.3), up(16.2,353,.3), up(10,359.4,.3), up(1.2,359.4,.3)], [0,t,0], .26, .13, .1);
      slab(root, 'plate', [up(2.4,344,.56), up(13.4,344,.56), up(13.4,351.4,.56), up(8.2,356.8,.56), up(2.4,356.8,.56)], [0,t,0], .24, .12, .1);
    }
    addRail(root, s, upper, lower);
  }
  addCheeks(root, '01');
  addKeel(root);
  addBrow(root);
  addStem(root);

  // The forecastle projects ahead of the forefoot, sheltering the instrument rack.
  loft(root, 'slate', [
    [366, 0, -1, 24, 3, 1.5], [424, 0, -1, 22, 3, 1.5],
    [445, 0, -1, 19, 3, 1.5], [451, 0, -1, 17, 3, 1.5],
  ]);
  block(root, 'slate', 0, 2.86, 409, 30, 3.04, 80);
  addHarness(root);
  block(root, 'black', 0, -1, 450.9, 30, 3.4, .95);
  // Four probes sit back from the stem, below the two muzzles.
  for (const x of [-11, -7, 7, 11]) {
    const length = 7 - Math.abs(Math.abs(x) - 7) * .5;
    drum(root, 'steel', x, -1, 452, 1.2, 2, 10, .7);
    drum(root, 'edge', x, -1, 453 + length/2, .26, length, 8, .16);
  }
}
