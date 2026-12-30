import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { course, strip } from './courses.mjs';
import { addKeelHarness } from './harness.mjs';
import { belt, fit, hoop, mixed, mount, outfit, seat } from './machinery.mjs';
import { form, insignia, lettering, mark, prism, slab } from './plating.mjs';
import { smallGun } from './pointDefense.mjs';
import { bowTubes, forwardZ } from './stations.mjs';

const sides = [-1, 1];

// Faces: 0 soffit edge, 1 side wall, 2 glacis, 3 deck. A broad upper jaw, 100 m
// across, that runs in one long curve from the gun deck to a thin lip. The
// glacis keeps one slope from end to end, so flat plates lie true on it.
const slope = .5;
const jaw = form([
  [335, 24, 28.4, 8.6, 29, 12.6, 24.2], [344, 44.6, 49.5, 8.6, 50, 13, 29.5], [372, 44.6, 49.5, 8.6, 50, 13, 29.5],
  [392, 44.6, 49.5, 8.6, 50, 13, 28.4], [404, 44.6, 49.5, 8.6, 50, 13, 26.9], [418, 43, 47.8, 8.5, 48.2, 12.5, 24.3],
  [434, 39.8, 44.8, 8.4, 45.2, 11.8, 20.4], [448, 36, 40.6, 8, 40.9, 10.5, 15.9], [461.4, 31.6, 35.4, 7.5, 35.6, 8.7, 10.6],
].map(([z, soffit, x0, y0, x1, y1, crown]) => [z, [[soffit,6.3], [x0,y0], [x1,y1], [x1-(crown-y1)/slope,crown]]]));

// A red orange hoop crosses the jaw at its load frame.
const loadFrame = [398, 401, 404];
const paint = z => z > 397 && z < 400 ? 'oxide' : 'plate';
// Plates break at every change of section, so none has to twist far.
const courses = [404, 418, 434, 448, 461.2];

const stations = (from, to, count) => Array.from({ length: count+1 }, (_, i) => from + i*(to-from)/count);

// The deck ahead of the forward mount is built up in layers over the magazines
// and the tubes. A sunken trench down the middle leads crews to the launch gear.
const trench = 3.4;
function foredeck(upper) {
  const deck = z => jaw.sample(z)[3][1], wide = z => jaw.sample(z)[3][0] - .1;
  const cuts = [forwardZ + 11, 372, 392, ...loadFrame, ...courses.slice(1)];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i-1]+.11, b = cuts[i]-.11, inner = a > 448 ? .1 : trench;
    for (const s of sides) {
      slab(upper, paint(a), [
        [s*inner, deck(a), a], [s*wide(a), deck(a), a], [s*wide(b), deck(b), b], [s*inner, deck(b), b],
      ], [0, 1, 0], .3, .1);
    }
    if (a > 448) continue;
    slab(upper, 'black', [[-trench, deck(a), a], [trench, deck(a), a], [trench, deck(b), b], [-trench, deck(b), b]], [0, 1, 0], .05, .02, .1);
    const tilt = -Math.atan((deck(b)-deck(a))/(b-a)), count = Math.max(1, Math.round((b-a)/4.6));
    for (let j = 0; j < count; j++) {
      const z = a + (j+.5)*(b-a)/count;
      const bay = new Group();
      bay.position.set(0, deck(z)-.35, z);
      bay.rotation.x = tilt;
      upper.add(bay);
      fit(bay, (i+j) % 4 === 1 ? 'hatch' : 'cables', 5.2, (b-a)/count-.8, i+j);
      block(upper, 'steel', 0, deck(z)+.1, z + (b-a)/count/2, 2*trench-.2, .7, .4);
    }
  }

  // A second layer, and a third over the magazine and the tubes. Points are [x, z].
  const lay = (level, ...points) => jaw.plate(upper, 'plate', 3,
    points.map(([x, z]) => [.5 - x/(2*jaw.sample(z)[3][0]), z, .3 + level*.26]), .26, .13, sides, .12);
  lay(0, [4.4,373], [11,373], [15.4,380], [15.4,391.2], [4.4,391.2]);
  lay(1, [5.4,376], [8.6,376], [12.4,382.4], [12.4,391.2], [5.4,391.2]);
  lay(0, [4.4,404.8], [16.4,404.8], [20.4,410], [20.4,417.4], [7.4,417.4], [4.4,412.4]);
  lay(0, [4.4,418.6], [12.6,418.6], [18.8,433.4], [4.4,433.4]);
  lay(0, [13.4,418.6], [22.8,418.6], [25.8,426], [25.8,433.4], [19.6,433.4]);
  lay(1, [5.4,424.2], [13.2,424.2], [16.6,432.6], [5.4,432.6]);
  lay(0, [4.4,434.6], [19.2,434.6], [16.2,447.4], [4.4,447.4]);
  lay(1, [5.4,435.4], [16.6,435.4], [14.6,443.4], [11,446.4], [5.4,446.4]);
  lay(0, [20,434.6], [26.6,434.6], [27.8,441], [24,447.4], [17,447.4]);
  lay(0, [.4,448.8], [12.6,448.8], [16.6,460.2], [.4,460.2]);
  lay(1, [1.4,452], [10.6,452], [12.8,459.2], [1.4,459.2]);
  lay(0, [13.4,448.8], [27.4,448.8], [30,453.4], [30,460.2], [17.4,460.2]);
}

function upperBow(upper) {
  jaw.draw(upper, 'slate');
  // The flat seat runs unbroken across the joint with the armored shoulders.
  loft(upper, 'steel', [
    [326, 0, 24.5, 16, 1.5, 1], [334, 0, 26, 18.4, 4, 2],
    [365, 0, 26, 18.4, 4, 2], [373, 0, 25.4, 18, 3, 2],
  ]);
  foredeck(upper);

  // The glacis faces forward and up, in three courses of thin flush armor.
  const low = .24, mid = .62;
  const bands = [[344.3,358], [358,372], [372,392], [392,398], [398,401], [401,404], ...courses.slice(1).map((z, i) => [courses[i], z])];
  belt(jaw, upper, 2, bands.flatMap(([a, b]) => {
    const step = a === 398 ? 'oxide' : 'plate';
    // Leave the jets clear, and lay one smooth plate under the painted markings.
    const middle = b < 360 ? -1 : a >= 404 && b <= 434 ? 4 : undefined;
    const base = b < 360 || a === 398 ? [[0,low,a,b,step]] : [];
    return [...base, [low,mid,a,b,step,middle], [mid,1,a,b,step]];
  }));
  // The lowest is Hyperion's bow course, in the same plates and straps as the keel's.
  const waist = strip(jaw, 2, [.01,low-.01], 7.6);
  course(upper, waist, 3.8, [358.2, 397.8], stations(361, 395.2, 6), { 1: 'hatch', 4: 'vent' });
  course(upper, waist, 3.8, [401.2, 461], stations(404, 456, 9), { 1: 'hatch' });
  // The side wall is the likeliest place to be hit from the beam.
  belt(jaw, upper, 1, bands.map(([a, b]) => [0,1,a,b]));
  // The aft faces of the overhang look back at the wings.
  for (const s of sides) {
    slab(upper, 'plate', [[s*30.4,8.4,336.2], [s*47.6,8.8,343.6], [s*47.8,12.6,343.6], [s*30.8,12.4,336.2]], [s*.3,0,-1], .3, .1);
  }
  mount(jaw, upper, 2, .43, 351.2, 'jets', 7.6, 11, { rise: .3 });
  soffit(upper);

  mark(upper, jaw, 2, .43, 411, .62, 0, flat => insignia(flat, .12, true).scale.set(.58, .58, 1));
  mark(upper, jaw, 2, .43, 425.6, .62, 0, flat => lettering(flat, '02', 7));

  // Four of the eight small guns stand on the shoulders of the jaw.
  for (const s of sides) {
    for (const [u, z] of [[.43,378], [.46,441]]) smallGun(seat(jaw, upper, 2, u, z, s), s*.3);
  }

  // The lip: a narrow band of armor over the tubes, facing dead ahead.
  prism(upper, 'steel', [
    [[-34.4,6.5,461.4], [34.4,6.5,461.4], [35.2,8.5,461.4], [31.4,10.4,461.4], [-31.4,10.4,461.4], [-35.2,8.5,461.4]],
    [[-32.4,6.9,462.7], [32.4,6.9,462.7], [33,8,462.7], [29.6,9.6,462.7], [-29.6,9.6,462.7], [-33,8,462.7]],
  ]);
  for (const s of sides) {
    for (const [x0, x1] of [[.3,14.6], [14.9,29.2]]) slab(upper, 'plate', [[s*x0,7.1,462.7], [s*x1,7.1,462.7], [s*x1,9.4,462.7], [s*x0,9.4,462.7]], [0,0,1], .3, .1);
    block(upper, 'lamp', s*31, 7.8, 462.75, 2.4, .4, .2);
  }
}

// Under the overhang the jaw is light: shield panels between frames, slots for
// the launch gas, and radiators that hang in its shadow.
function soffit(upper) {
  const cuts = [346, 356, 366, 376, 386, 396, 406, 416, 426, 436, 446, 456];
  const plan = ['panel', 'radiator', 'radiator', 'hatch', 'panel', 'vents', 'vents', 'panel', 'hatch', 'panel', 'panel'];
  for (const s of sides) {
    cuts.forEach((z, i) => {
      const reach = jaw.sample(z)[0][0]-.4;
      block(upper, 'steel', s*(reach+25)/2, 5.9, z, reach-25, .9, .7);
      if (i === cuts.length-1) return;
      const end = Math.min(reach, jaw.sample(cuts[i+1])[0][0]-.4);
      const rows = end > 40 ? 2 : 1, w = (end-25.4)/rows;
      for (let j = 0; j < rows; j++) {
        const bay = new Group();
        bay.position.set(s*(25.4 + (j+.5)*w), 6.5, z+5);
        bay.rotation.z = Math.PI;
        upper.add(bay);
        const kind = j && plan[i] === 'vents' ? 'panel' : plan[i];
        fit(bay, kind === 'panel' ? mixed(i, j+1) : kind, w-.5, 8.8, i+j);
      }
    });
  }
}

// Faces: 0 keel bevel, 1 flank, 2 upper lip. The lower half is narrower and
// ends 30 m short of the upper one.
const chin = form([
  [335, [[19,-27], [28,-20.5], [29.2,-17.6], [28,-13.6]]],
  [347, [[20,-31.6], [28.6,-25], [30.4,-17.6], [28.4,-13.6]]],
  [418, [[20,-31.6], [28.6,-25], [30.4,-17.6], [28.4,-13.6]]],
  [427, [[18.4,-25], [24.8,-21], [26.4,-16.8], [25,-13.6]]],
  [434.6, [[16.6,-15.2], [21,-14.8], [21.6,-14.3], [21,-13.6]]],
]);

function lowerBow(lower) {
  chin.draw(lower, 'slate');
  addKeelHarness(lower);
  loft(lower, 'steel', [
    [331, 0, -26, 15, 2, 1], [341, 0, -28.5, 17, 3.5, 1.5],
    [366, 0, -28.5, 17, 3.5, 1.5], [371, 0, -28.5, 16, 3.4, 1],
  ]);
  // A second course tops the lower half, with a hoop at its heel.
  belt(chin, lower, 1, [
    [0,1,358,383], [0,1,383,385.4,'oxide'],
    [0,.46,385.4,402], [0,.46,402,418], [0,.46,418,427], [0,1,427,434.4],
  ]);
  course(lower, strip(chin, 1, [.47,.99], 4), 2, [385.6, 417.9], stations(388.4, 415.2, 5), { 1: 'hatch' }, 1);
  course(lower, strip(chin, 1, [.47,.99], 4), 2, [418.1, 426.9], [420.5, 424.5], {}, 1);
  mount(chin, lower, 1, .5, 352.4, 'jets', 6.8, 11);
  belt(chin, lower, 0, [[0,1,347.4,365], [0,1,365,383], [0,1,383,385.4,'oxide'], [0,1,385.4,402], [0,1,402,418], [0,1,418,427], [0,1,427,434.4]]);
  // The snub front faces forward and down, so it is armored from side to side.
  for (const [a, b] of [[418,427], [427,434.4]]) {
    const at = z => { const [x, y] = chin.sample(z)[0]; return [x, y]; };
    const [[x0, y0], [x1, y1]] = [at(a+.1), at(b-.1)];
    for (const s of sides) {
      slab(lower, 'plate', [[s*.12,y0,a+.1], [s*(x0-.1),y0,a+.1], [s*(x1-.1),y1,b-.1], [s*.12,y1,b-.1]], [0,-1,.6], .3, .1);
      const at2 = (x, t) => [s*x, y0+(y1-y0)*t-.27, a+.1+(b-a-.2)*t+.14];
      slab(lower, 'plate', [at2(1,.14), at2(x0*.5,.14), at2(x0*.68,.5), at2(x0*.68,.86), at2(1,.86)], [0,-1,.6], .26, .13, .1);
    }
  }
  for (const s of sides) block(lower, 'lamp', s*13, -14.6, 434.8, 3.4, .4, .3);
  // The other four small guns hang from the bevels, clear of the belly turret.
  for (const s of sides) {
    for (const z of [390, 412]) smallGun(seat(chin, lower, 0, .5, z, s), -s*.3);
  }
}

// The equipment deck props up the tubes and shields them from below. Faces:
// 0 lower bevel, 1 flank, 2 upper bevel.
const shelf = form([
  [338, [[24.4,-13.8], [25.4,-12.4], [25.4,-7.8], [24.4,-6.2]]],
  [446, [[24.4,-13.8], [25.4,-12.4], [25.4,-7.8], [24.4,-6.2]]],
]);

function equipmentDeck(bank) {
  shelf.draw(bank, 'black');
  // Its flanks open between frames. The launch gear's power and coolant sit
  // behind them, and every bay lifts out.
  const cuts = [342, 352, 362, 372, 382, 392, 402, 412, 422, 432, 442];
  for (const z of cuts) hoop(shelf, bank, z, [0,.3], [2,.7], { high: .85 });
  outfit(shelf, bank, 1, [[.04,.96]], cuts, [
    { radiator: [342, 372, 402], hatch: [352, 392, 422], port: [362], dump: [432] },
  ], { base: mixed });
  // Ahead of the lower half the underside is exposed, so it carries armor.
  for (const s of sides) {
    slab(bank, 'plate', [[s*.12,-13.8,434.8], [s*24.2,-13.8,434.8], [s*24.2,-13.8,445.8], [s*.12,-13.8,445.8]], [0,-1,0], .3, .1);
  }

  // Front armor, with an opening for each piece of equipment behind it.
  loft(bank, 'steel', [[445.6,0,-10,25.2,3.7,1.2], [449.4,0,-10,24.6,3.4,1.2]]);
  const face = (finish, x0, x1, y0, y1, z, depth = .3) =>
    slab(bank, finish, [[x0,y0,z], [x1,y0,z], [x1,y1,z], [x0,y1,z]], [0,0,1], depth, .1);
  // Main sensors: two telescopes and a ranging laser behind a common visor.
  face('plate', -8, 8, -13, -12.3, 449.4, .7);
  face('plate', -8, 8, -7.7, -7, 449.4, .7);
  face('black', -7.6, 7.6, -12.2, -7.8, 449.4, .12);
  for (const [x, r, glow] of [[-4.4,1.9,'ion'], [4.4,1.9,'ion'], [0,1.15,'hot']]) {
    drum(bank, 'plate', x, -10, 450, r, 1.4, 18);
    drum(bank, 'edge', x, -10, 450.8, r*.92, .3, 18);
    drum(bank, 'black', x, -10, 450.95, r*.78, .16, 18);
    drum(bank, glow, x, -10, 451.05, r*.3, .1, 12);
  }
  for (const s of sides) {
    // Launch gear: the catapult's power units, behind two armored doors.
    for (const x of [10.9, 15.3]) {
      face('plate', s*(x-2), s*(x+2), -12.8, -7.2, 449.4, .5);
      face('steel', s*(x-1.3), s*(x+1.3), -11.6, -10.3, 449.9, .22);
      block(bank, 'edge', s*x, -8.6, 450, 2.2, .24, .3);
    }
    face('oxide', s*17.6, s*18.2, -13, -7, 449.4, .5);
    // Steering jets for the bow, one above the other.
    face('steel', s*18.6, s*23.6, -12.8, -7.2, 449.2, .5);
    for (const y of [-8.7, -11.3]) {
      drum(bank, 'edge', s*21.1, y, 450.1, .95, .8, 14, 1.2, true);
      drum(bank, 'black', s*21.1, y, 449.8, 1.05, .2, 14);
    }
  }
}

// The dark equipment belt ties the halves together and holds the two packs.
function missileBank(bank) {
  loft(bank, 'black', [
    [335, 0, 0, 28, 15, 1], [345, 0, 0, 22, 7, 1],
    [448, 0, 0, 22, 6.6, 1],
  ]);
  for (const s of sides) {
    gallery(bank, s);
    pack(bank, s);
  }
  // A blast wall between the packs keeps one hit from taking both.
  loft(bank, 'slate', [[447, 0, 0, 4.4, 6.2, .4], [452.4, 0, 0, 4.4, 6.2, .4], [454, 0, 0, 3.4, 5.4, .4]]);
  for (const t of sides) slab(bank, 'plate', [[-3.2,t*.2,454], [3.2,t*.2,454], [3.2,t*5.2,454], [-3.2,t*5.2,454]], [0,0,1], .3, .1);
  equipmentDeck(bank);
}

// Four tubes, two over two, in an armored frame. Every barrel is turned back
// down its bore to leave a real opening, seven metres deep to the shut breech.
function pack(bank, s) {
  const x = s*11.25;
  const columns = bowTubes.columns.filter(n => n*s > 0);
  const sleeve = (finish, profile) => {
    const shape = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 20, Math.PI/20);
    shape.rotateX(Math.PI/2);
    for (const cx of columns) for (const cy of bowTubes.rows) {
      const mesh = new Mesh(shape, material(finish));
      mesh.position.set(cx, cy, 0);
      bank.add(mesh);
    }
  };
  sleeve('plate', [[2.78, 447], [2.78, 452.2], [2.6, 452.5], [2.6, 453.4]]);
  sleeve('oxide', [[2.6, 453], [2.82, 453.3], [2.82, 454.1]]);
  sleeve('edge', [[2.82, 454.1], [2.62, 455], [2.22, 455]]);
  sleeve('black', [[2.22, 455], [2.1, 454.5], [2.1, 447.9]]);
  for (const t of sides) {
    slab(bank, 'plate', [[x-6.4,t*6.1,447], [x+6.4,t*6.1,447], [x+6.4,t*6.1,453.4], [x-6.4,t*6.1,453.4]], [0,t,0], .3, .1, .5);
    slab(bank, 'plate', [[x+t*6.1,-5.9,447], [x+t*6.1,5.9,447], [x+t*6.1,5.9,453.4], [x+t*6.1,-5.9,453.4]], [t,0,0], .35, .1, .4);
    block(bank, 'steel', x+t*4.9, 0, 450, .8, .5, 6);
  }
  // The core between the four barrels links the rounds to fire control.
  block(bank, 'steel', x, 0, 450.4, 1.3, 1.3, 6.4);
  block(bank, 'black', x, 0, 453.7, 1, 1, .3);
  block(bank, 'lamp', x, .22, 453.9, .6, .2, .1);
  block(bank, 'hot', x, -.22, 453.9, .6, .2, .1);
  loft(bank, 'plate', [[447, s*20.2, 0, 1.9, 6.1, .6], [454, s*20.2, 0, 1.9, 5.8, .6]]);
}

// The sides of the bank are light and in shadow. One 20 m bay a side loads
// every tube in the pack through a carousel inside.
function gallery(bank, s) {
  for (const t of sides) block(bank, 'steel', s*24, t*5.7, 396, 4, 1.1, 104);
  const bays = [['door',350,370], ['hatch',371.6,383.6], ['radiator',385,397], ['vents',398.4,410.4], ['pipes',411.8,423.8], ['shield',425.2,437.2]];
  bays.forEach(([kind, a, b], i) => {
    const cell = new Group();
    cell.position.set(s*22, 0, (a+b)/2);
    cell.rotation.z = -s*Math.PI/2;
    bank.add(cell);
    fit(cell, kind, 10, b-a, i+1, s);
    // Pointed guards step the frames out past the bay.
    for (const t of sides) {
      slab(bank, 'steel', [
        [s*27.6,0,a-1.2], [s*27.6,0,a+.6], [s*27.6,t*6.2,a-1.5], [s*27.6,t*6.2,a-3.3],
      ], [s,0,0], .7, .2, 5.6);
    }
  });
  // Marker lights show the lighter where to dock.
  for (const z of [350, 370]) for (const t of sides) block(bank, 'lamp', s*26, t*5, z, .4, .4, 1.2);
}

export function addHeavyBow(root) {
  for (const [name, build] of [['Upper bow', upperBow], ['Lower bow', lowerBow], ['Missile bank', missileBank]]) {
    const group = new Group();
    group.name = name;
    root.add(group);
    build(group);
  }
}
