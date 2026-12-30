import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { turretPedestal } from './battery.mjs';
import { clipped } from './courses.mjs';
import { block, drum, loft, material } from './forms.mjs';
import { addKeelHarness } from './harness.mjs';
import { belt, fit, hoop, mixed, mount, outfit, seat } from './machinery.mjs';
import { form, insignia, lettering, mark, prism, slab } from './plating.mjs';
import { smallGun } from './pointDefense.mjs';
import { bowTubes, chinPdcs, deckhousePdcElevation, forwardY, forwardZ, underbowRiseZ } from './stations.mjs';

const sides = [-1, 1];

// Faces: 0 soffit edge, 1 side wall, 2 glacis, 3 deck. A broad upper jaw, 100 m
// across, that runs in one long curve from the gun deck to a reinforced lip. The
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

  // Second layer in pale plate, third over the magazine. Points are [x, z].
  const lay = (finish, level, ...points) => jaw.plate(upper, finish, 3,
    points.map(([x, z]) => [.5 - x/(2*jaw.sample(z)[3][0]), z, .3 + level*.26]), .26, .13, sides, .12);
  lay('pale', 0, [4.4,373], [11,373], [15.4,380], [15.4,391.2], [4.4,391.2]);
  lay('plate', 1, [5.4,376], [8.6,376], [12.4,382.4], [12.4,391.2], [5.4,391.2]);
  lay('pale', 0, [4.4,404.8], [16.4,404.8], [20.4,410], [20.4,417.4], [7.4,417.4], [4.4,412.4]);
  lay('plate', 0, [4.4,418.6], [12.6,418.6], [18.8,433.4], [4.4,433.4]);
  lay('pale', 0, [13.4,418.6], [22.8,418.6], [25.8,426], [25.8,433.4], [19.6,433.4]);
  lay('pale', 1, [5.4,424.2], [13.2,424.2], [16.6,432.6], [5.4,432.6]);
  lay('plate', 0, [4.4,434.6], [19.2,434.6], [16.2,447.4], [4.4,447.4]);
  lay('pale', 1, [5.4,435.4], [16.6,435.4], [14.6,443.4], [11,446.4], [5.4,446.4]);
  lay('pale', 0, [20,434.6], [26.6,434.6], [27.8,441], [24,447.4], [17,447.4]);
  lay('pale', 0, [.4,448.8], [12.6,448.8], [16.6,460.2], [.4,460.2]);
  lay('plate', 1, [1.4,452], [10.6,452], [12.8,459.2], [1.4,459.2]);
  lay('plate', 0, [13.4,448.8], [27.4,448.8], [30,453.4], [30,460.2], [17.4,460.2]);
}

function upperBow(upper) {
  jaw.draw(upper, 'slate');
  // The flat deck runs unbroken across the joint with the armored shoulders.
  loft(upper, 'steel', [
    [326, 0, 24.5, 16, 1.5, 1], [334, 0, 26, 18.4, 4, 2],
    [365, 0, 26, 18.4, 4, 2], [373, 0, 25.4, 18, 3, 2],
  ]);
  turretPedestal(upper, 30, forwardY, forwardZ);
  foredeck(upper);

  // The glacis faces forward and up, in three courses of thin flush armor.
  // The lowest is Hyperion's bow course.
  const low = .24, mid = .62;
  const bands = [[344.3,358], [358,372], [372,392], [392,398], [398,401], [401,404], ...courses.slice(1).map((z, i) => [courses[i], z])];
  belt(jaw, upper, 2, bands.flatMap(([a, b]) => {
    const step = a === 398 ? 'oxide' : 'plate';
    // Leave the jets clear, and lay one smooth plate under the painted markings.
    const middle = b < 360 ? -1 : a >= 404 && b <= 434 ? 4 : undefined;
    return [[0,low,a,b,b < 360 ? 'plate' : 'oxide'], [low,mid,a,b,step,middle], [mid,1,a,b,step]];
  }));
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

  // The two outer positions stay on the glacis. A second pair stands
  // inboard on the sloping foredeck, just abaft the reinforced brow.
  for (const s of sides) {
    smallGun(seat(jaw, upper, 2, .43, 378, s), s*.3);
    for (const inner of [true, false]) {
      const gun = new Group();
      gun.name = (s < 0 ? 'Port' : 'Starboard') + (inner ? ' inboard' : ' outboard') + ' bow PDC';
      const z = inner ? 442 : 441;
      const u = inner ? .5 - 12/(2*jaw.sample(z)[3][0]) : .46;
      const bed = seat(jaw, upper, inner ? 3 : 2, u, z, s);
      bed.add(gun);
      gun.position.y = inner ? .76 : .36;
      gun.rotation.y = s * (inner ? .1 : .3);
      smallGun(gun, 0, inner ? .52 : .36, inner ? .3 : .45);
      upper.parent.attach(gun);
    }
  }
  armoredBrow(upper);
}

// Step the armor up above the tube mouths. Keep the lower edge above
// the turning plates along the full width of each bank.
function armoredBrow(upper) {
  prism(upper, 'steel', [
    [[-35,6.36,455], [35,6.36,455], [37,9.5,455], [31,14.8,455], [-31,14.8,455], [-37,9.5,455]],
    [[-33,6.36,461.4], [33,6.36,461.4], [35.2,9,461.4], [30.5,13.45,461.4], [-30.5,13.45,461.4], [-35.2,9,461.4]],
    [[-32.4,6.55,462.4], [32.4,6.55,462.4], [34,9,462.4], [30,12.8,462.4], [-30,12.8,462.4], [-34,9,462.4]],
  ]);
  for (const s of sides) {
    // Mitred cheeks and overlapping backing plates follow the sweep
    // of the hull. Keep the two running lights outside the launch slot.
    slab(upper, 'plate', [[s*37,9.5,455],[s*31,14.8,455],[s*30.5,13.45,461.4],[s*35.2,9,461.4]], [s,1,0], .49,.16,.28);
    slab(upper, 'oxide', [[s*35.2,9,461.4],[s*30.5,13.45,461.4],[s*30,12.8,462.4],[s*34,9,462.4]], [s,1,1], .27,.08,.25);
    for (const [a,b] of [[.12,9.1],[9.32,20.72],[20.94,29.58]]) {
      const face = [[a,7.5],[a+.86,6.72],[b,6.72],[b,10.88],[b-1.6,12.5],[a,12.5]];
      slab(upper, a > 20 ? 'slate' : 'plate', face.map(([x,y]) => [s*x,y,462.4]), [0,0,1], .6,.18);
      slab(upper, 'pale', [[s*a,14.7,454],[s*b,14.7,454],[s*b,13.5,461.32],[s*a,13.5,461.32]], [0,1,0], .47,.14,.48);
      // A short return cap ties the top course into the thicker face.
      slab(upper, 'plate', [[s*a,13.49,461.32],[s*b,13.49,461.32],[s*b,12.8,462.4],[s*a,12.8,462.4]], [0,1,1], .32,.11,.24);
    }
    block(upper, 'black', s*31.18, 8.34, 462.5, 2.85, 1.2, .28);
    block(upper, 'lamp', s*31.18, 8.34, 462.72, 2.24, .4, .26);
  }
}

// Under the overhang the jaw is light: shield panels between frames, slots for
// the launch gas, and radiators that hang in its shadow.
function soffit(upper) {
  // Leave the ceiling of the door recess flush above the swinging armor.
  const cuts = [346, 356, 366, 376, 386, 396, 406, 416, 426, 436, 444];
  const plan = ['panel', 'radiator', 'radiator', 'hatch', 'panel', 'vents', 'vents', 'panel', 'hatch', 'panel'];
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
// cups the sensor deck just behind the upper one.
const chin = form([
  [335, [[19,-27], [28,-20.5], [29.2,-17.6], [28,-13.6]]],
  [347, [[20,-31.6], [28.6,-25], [30.4,-17.6], [28.4,-13.6]]],
  [underbowRiseZ, [[20,-31.6], [28.6,-25], [30.4,-17.6], [28.4,-13.6]]],
  [430, [[20,-26.4], [28.6,-22.2], [30.4,-17.6], [28.4,-14.7]]],
  [442, [[20.8,-22.4], [28.4,-20.3], [30,-18.4], [28.2,-17.6]]],
  [454.6, [[22,-20.2], [27.2,-19.5], [28.8,-18.94], [27.4,-18.04]]],
]);

// Only the side armor projects beyond the chin. Each cheek turns down
// around a sensor cassette and continues inboard as a short lower ledge.
function mandible(lower, s) {
  const sections = [
    [420, 26.4, 29.6, -14.1, -18.4],
    [434, 25.5, 31.2, -9.4, -18.4],
    [445, 25.6, 31.6, -6.7, -18.6],
    [454.6, 26.9, 31.7, -6.65, -19.9],
    [460.4, 27.3, 30.8, -8.1, -19.2],
  ];
  prism(lower, 'slate', sections.map(([z, x0, x1, top, keel]) => {
    const ring = [[x0,keel], [x1,keel], [x1,top-1.2], [x1-1.4,top], [x0,top]]
      .map(([x, y]) => [s*x, y, z]);
    return s < 0 ? ring.reverse() : ring;
  }));
  for (let i = 1; i < sections.length; i++) {
    const [a, innerA, xA, yA, kA] = sections[i-1], [b, innerB, xB, yB, kB] = sections[i];
    slab(lower, 'plate', [[s*xA,kA,a], [s*xB,kB,b], [s*xB,yB-1.3,b], [s*xA,yA-1.3,a]], [s,0,0], .45, .15);
    slab(lower, i === 2 ? 'oxide' : 'pale', [
      [s*innerA,yA,a], [s*innerB,yB,b], [s*(xB-1.4),yB,b], [s*(xA-1.4),yA,a],
    ], [0,1,0], .26, .12);
  }

  // The ledges clear the bottom rims of the two instruments in the wings.
  // Their inboard mitres stop short of the higher central rangefinder.
  prism(lower, 'steel', [[446,8,30,-20.9], [454.6,9.25,30.7,-20.5], [460.4,11.2,30.8,-20.2]]
    .map(([z, a, b, bottom]) => {
      const ring = [[a,bottom+.9],[a+1.4,bottom],[b-2.4,bottom],[b,bottom+1.5],[b,-17.95],[a,-17.95]]
        .map(([x,y]) => [s*x,y,z]);
      return s < 0 ? ring.reverse() : ring;
    }));
  const face = (finish, outline, depth = .58) => slab(lower, finish,
    outline.map(([x,y]) => [s*x,y,460.4]), [0,0,1], depth, .15, .2);
  face('plate', [[27.35,-16.8],[30.8,-15.2],[30.8,-9.3],[29.4,-8.12],[27.35,-8.12]]);
  face('pale', [[24.1,-20.2],[28.35,-20.2],[30.8,-18.7],[30.8,-15.45],[27.3,-17.06],[24.1,-18.1]]);
  face('plate', [[11.25,-19.3],[12.65,-20.2],[23.9,-20.2],[23.9,-18.06],[11.25,-18.06]]);
  block(lower, 'oxide', s*29.02, -13.55, 461.01, 3.24, .97, .15);
  block(lower, 'black', s*29.02, -10.65, 461, 2.44, 1.12, .18);
  block(lower, 'lamp', s*29.02, -10.65, 461.12, 1.65, .32, .15);
  block(lower, 'black', s*18.18, -19.09, 461, 7.6, .99, .16);
  block(lower, 'lamp', s*18.18, -19.09, 461.12, 3.3, .29, .16);
  slab(lower, 'pale', [[s*12,-17.96,459.9],[s*25,-17.96,459.9],[s*25,-17.96,454.9],[s*10,-17.96,454.9]],
    [0,1,0], .23,.1);
}

function lowerBow(lower) {
  chin.draw(lower, 'slate');
  addKeelHarness(lower);
  loft(lower, 'steel', [
    [331, 0, -26, 15, 2, 1], [341, 0, -28.5, 17, 3.5, 1.5],
    [366, 0, -28.5, 17, 3.5, 1.5], [371, 0, -28.5, 16, 3.4, 1],
  ]);
  const nose = [[underbowRiseZ,430], [430,442], [442,454.6]];
  // A second course tops the lower half, with a hoop at its heel.
  belt(chin, lower, 1, [
    [0,1,358,383], [0,1,383,385.4,'oxide'],
    ...[[385.4,402], [402,underbowRiseZ], ...nose].flatMap(([a, b]) => [[0,.46,a,b], [.46,1,a,b,'oxide']]),
  ]);
  mount(chin, lower, 1, .5, 352.4, 'jets', 6.8, 11);
  belt(chin, lower, 0, [[0,1,347.4,365], [0,1,365,383], [0,1,383,385.4,'oxide'], [0,1,385.4,402], [0,1,402,underbowRiseZ], ...nose.map(([a,b]) => [0,1,a,b])]);
  // The snub front faces forward and down, so it is armored from side to side.
  for (const [a, b] of nose) {
    const at = z => { const [x, y] = chin.sample(z)[0]; return [x, y]; };
    const [[x0, y0], [x1, y1]] = [at(a+.1), at(b-.1)];
    for (const s of sides) {
      slab(lower, 'plate', [[s*.12,y0,a+.1], [s*(x0-.1),y0,a+.1], [s*(x1-.1),y1,b-.1], [s*.12,y1,b-.1]], [0,-1,.6], .3, .1);
      const at2 = (x, t) => [s*x, y0+(y1-y0)*t-.27, a+.1+(b-a-.2)*t+.14];
      slab(lower, 'pale', [at2(1,.14), at2(x0*.5,.14), at2(x0*.68,.5), at2(x0*.68,.86), at2(1,.86)], [0,-1,.6], .26, .13, .1);
    }
  }
  // A short central step rises between the two projecting mandibles.
  loft(lower, 'slate', [[445,0,-16.64,9.6,2.7,.75], [455.4,0,-16.58,8.9,2.64,.6]]);
  for (const s of sides) {
    mandible(lower, s);
    slab(lower, 'plate', [[.12,-19.16],[8.1,-19.16],[8.78,-18.44],[8.78,-14.88],[7.96,-14.06],[.12,-14.06]]
      .map(([x,y]) => [s*x,y,455.4]), [0,0,1], .42,.16);
    block(lower, 'steel', s*4.5,-14.36,455.87,8.4,.38,.24);
  }

  for (const s of sides) {
    smallGun(seat(chin, lower, 0, .5, 390, s), -s*.3);
    for (const station of chinPdcs) chinGun(lower, s, station);
  }
}

// Set each mounting pad at the local pitch of its armor course.
function chinGun(lower, s, { row, x, z, yaw }) {
  const half = 2.8;
  const aft = chin.sample(z-half)[0][1], fore = chin.sample(z+half)[0][1];
  const rise = (fore-aft)/(2*half);
  const depth = z < underbowRiseZ ? .36 : .78;
  const pad = clipped([-half,half], [-half,half], .8);
  slab(lower, 'steel', pad.map(([dx,dz]) => [s*x+dx, (aft+fore)/2+dz*rise, z+dz]),
    [0,-1,0], depth, .14);

  const gun = new Group();
  gun.name = (s < 0 ? 'Port ' : 'Starboard ') + row + ' underbow PDC';
  // Overlap the plinth and the pad slightly, including on the flat rack.
  gun.position.set(s*x, (aft+fore)/2 - depth + .04, z);
  // The aft bays sit directly above the ventral railgun's firing plane.
  gun.scale.setScalar(z < underbowRiseZ ? .63 : .7);
  gun.rotation.set(-Math.atan(rise), 0, Math.PI);
  gun.rotateY(-s*yaw);
  smallGun(gun, 0, deckhousePdcElevation);
  lower.parent.add(gun);
}

// The equipment deck props up the tubes and shields them from below. Faces:
// 0 lower bevel, 1 flank, 2 upper bevel.
const shelf = form([
  [338, [[24.4,-13.8], [25.4,-12.4], [25.4,-7.8], [24.4,-6.2]]],
  [418, [[24.4,-13.8], [25.4,-12.4], [25.4,-7.8], [24.4,-6.2]]],
  [430, [[24.4,-14.9], [25.4,-13.5], [25.4,-7.8], [24.4,-6.2]]],
  [442, [[24.4,-15.7], [25.4,-14.3], [25.4,-7.8], [24.4,-6.2]]],
  [446, [[24.4,-15.7], [25.4,-14.3], [25.4,-7.8], [24.4,-6.2]]],
]);

// Each annulus has a reflective inner wall and a narrow illuminated edge.
// Looking past the spider reveals the dark gaps between the mirror shells.
function xRayTelescope(bank, x) {
  const scope = new Group();
  scope.position.set(x, 0, 0);
  scope.scale.setScalar(.745);
  bank.add(scope);
  const turn = (finish, points) => {
    const shape = new LatheGeometry(points.map(([r, z]) => new Vector2(r, z)), 36);
    scope.add(new Mesh(shape.rotateX(Math.PI/2), material(finish)));
  };
  drum(scope, 'black', 0, 0, 0.1, 3.56, .6, 36);
  turn('plate', [[3.7,-0.2], [3.7,2.2], [3.56,2.6], [3.45,2.6]]);
  turn('cream', [[3.45,2.6], [3.45,3.1], [3.24,3.33], [3.08,3.33]]);
  turn('black', [[3.08,3.33], [3.08,0.35]]);
  for (let i = 0; i < 6; i++) {
    const r = 2.9 - i*.41, z = 2.92 - i*.095;
    turn(i % 2 ? 'edge' : 'cream', [[r,0.3], [r,z], [r-.105,z], [r-.19,0.3]]);
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI*i/3 + Math.PI/6, c = Math.cos(a), s = Math.sin(a);
    block(scope, 'steel', c*1.75, s*1.75, 3.24, 2.9, .13, .27, a);
    block(scope, 'oxide', c*3.35, s*3.35, 3.19, .54, .44, .52, a);
  }
  drum(scope, 'steel', 0, 0, 3.09, .55, .72, 12);
  drum(scope, 'black', 0, 0, 3.48, .38, .1, 12);
}

// Stepped baffles leave the glass recessed behind its protective bezel.
function camera(bank, x, y, radius, glass) {
  const lens = new Group();
  lens.position.set(x, y, -.05);
  lens.scale.setScalar(radius);
  bank.add(lens);
  drum(lens, 'steel', 0, 0, .3, 1, .76, 20, .88);
  drum(lens, 'edge', 0, 0, .83, .88, .33, 20);
  drum(lens, 'black', 0, 0, 1, .78, .08, 20);
  drum(lens, 'oxide', 0, 0, 1.045, .58, .04, 20);
  drum(lens, 'black', 0, 0, 1.07, .51, .04, 20);
  drum(lens, glass, 0, 0, 1.1, .36, .04, 20, .29);
  drum(lens, 'plate', 0, 0, 1.11, .86, .24, 20, .91, true);
}

function equipmentDeck(bank) {
  shelf.draw(bank, 'black');
  const cuts = [342, 352, 362, 372, 382, 392, 402, 412, 422];
  for (const z of cuts) hoop(shelf, bank, z, [0,.3], [2,.7], { high: .85 });
  outfit(shelf, bank, 1, [[.04,.96]], cuts, [
    { radiator: [342, 372, 402], hatch: [352, 392], port: [362], dump: [412] },
  ], { base: mixed });

  // The structural shelf ends behind the instruments. Three separate
  // sockets connect the independently selectable banks to this frame.
  loft(bank,'slate',[[445.6,0,-10.92,24.55,4.36,.76],[448.5,0,-10.92,24.55,4.36,.76]]);
  loft(bank,'steel',[[448,0,-10.2,8.2,3.25,.65],[452,0,-10.2,7.9,3.16,.65]]);
  for (const s of sides) {
    loft(bank,'steel',[[448,s*17.82,-11.8,7.65,4.34,.8],[452,s*17.82,-11.8,7.55,4.24,.8]]);
  }
}

function sensorHousing(bank, width, height, cut) {
  loft(bank, 'slate', [[-2.6,0,0,width-.45,height-.25,cut],[-.74,0,0,width,height,cut],
    [-.12,0,0,width-.18,height-.14,cut]]);
  loft(bank, 'black', [[-.2,0,0,width-.52,height-.47,cut*.85],[0,0,0,width-.52,height-.47,cut*.85]]);
  // A separate chamfered ring on each module leaves deep seams between
  // the three outlines, even in a straight-on view.
  for (const t of sides) {
    block(bank, 'steel', 0,t*(height-.31),.19,2*(width-cut),.39,.8);
    block(bank, 'steel', t*(width-.34),0,.17,.43,2*(height-cut),.8);
    for (const u of sides) {
      const reach = cut-.31;
      block(bank,'pale', t*(width-.31-reach/2),u*(height-.31-reach/2),.18,
        reach*Math.SQRT2+.15,.4,.82,-t*u*Math.PI/4);
    }
  }
}

function centerBank(bank) {
  bank.position.set(0,-10.2,455.35);
  sensorHousing(bank,8.65,3.65,1.16);
  for (const s of sides) xRayTelescope(bank, s*5.05);
  // Transmit and receive apertures between the nested X-ray mirrors.
  camera(bank,0,.78,1.73,'hot');
  camera(bank,0,-1.87,.87,'ion');
}

function sideBank(bank, s) {
  bank.position.set(s*18.05,-12,454.62);
  bank.rotation.y = s*.225;
  sensorHousing(bank,8.6,5.33,1.55);
  // Mirror the instrument layout. One guide camera works in visible light
  // and its opposite number in the thermal band.
  camera(bank,-s*5.04,1.26,2.68,s < 0 ? 'ion' : 'hot');
  for (const dx of [-6.25,-3.73]) camera(bank,s*dx,-3.04,1.04,'lamp');
  camera(bank,-s*.73,2.7,1.36,'hot');
  camera(bank,-s*.73,-.17,1.03,'ion');
  camera(bank,-s*.73,-2.96,1.17,'lamp');
  // Canted receiver tiles sit alongside the outer pair of steering jets.
  block(bank,'steel',s*2.54,0,.37,3.39,8.35,1.05);
  for (let j = -3; j <= 3; j++) {
    for (const col of [-1,1]) {
      const x = s*(2.54 + col*.77), y = j*1.14;
      block(bank,'black',x,y,.94,1.38,1.03,.28);
      block(bank,'edge',x,y,1.1,1.03,.67,.14);
      block(bank,'cream',x,y,1.19,.65,.15,.08);
    }
  }
  block(bank,'plate',s*6.05,0,.43,3.18,7.54,1.15);
  for (const y of [-1.88,1.88]) {
    const bell = new LatheGeometry([[1.09,.98],[1.41,1.98],[1.25,1.98],[.74,1.07]]
      .map(([r,z]) => new Vector2(r,z)),16);
    const jet = new Mesh(bell.rotateX(Math.PI/2), material('edge'));
    jet.position.set(s*6.05,y,0);
    bank.add(jet);
    drum(bank,'black',s*6.05,y,1.12,.8,.2,16);
  }
}


// The dark equipment belt ties the halves together and holds the two packs.
function missileBank(bank) {
  loft(bank, 'black', [
    [335, 0, 0, 28, 15, 1], [345, 0, 0, 22, 7, 1],
    [444.85, 0, 0, 22, 6.6, 1],
  ]);
  for (const s of sides) {
    gallery(bank, s);
    shoulder(bank, s);
    pack(bank, s);
  }
  // A blast wall between the packs keeps one hit from taking both.
  loft(bank, 'slate', [[447, 0, 0, 4.4, 6.2, .4], [452.4, 0, 0, 4.4, 6.2, .4], [454, 0, 0, 3.4, 5.4, .4]]);
  for (const t of sides) slab(bank, 'plate', [[-3.2,t*.2,454], [3.2,t*.2,454], [3.2,t*5.2,454], [-3.2,t*5.2,454]], [0,0,1], .3, .1);
  equipmentDeck(bank);
}

// Four tubes, two over two, in an armored frame. Every barrel is turned back
// down its bore to leave a real opening to the shut breech.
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
  // The collars end just behind the closed shields.
  const lip = bowTubes.seatZ;
  sleeve('plate', [[2.82,454.1], [2.69,454.4], [2.69,lip-.82]]);
  sleeve('oxide', [[2.69,lip-.82], [2.69,lip-.49], [2.52,lip-.29]]);
  sleeve('edge', [[2.52,lip-.29], [2.38,lip], [2.31,lip]]);
  sleeve('black', [[2.31,lip], [2.31,lip-.44], [2.1,lip-.8], [2.1,447.9]]);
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
}

// The last gallery frame widens into a shoulder under the brow. The two
// open slots flank a raked landing pad for the back of the numbered door.
function shoulder(bank, s) {
  const ring = (z, inner, outer, height, bevel) => {
    const points = [[inner,-height], [outer-bevel,-height], [outer,-height+bevel],
      [outer,height-bevel], [outer-bevel,height], [inner,height]].map(([x,y]) => [s*x,y,z]);
    return s < 0 ? points.reverse() : points;
  };
  prism(bank, 'slate', [
    ring(432.4, 21, 27.65, 5.9, .65), ring(438.6, 21, 31.7, 6.15, 1),
    ring(444.85, 18, 32.25, 6.15, 1),
  ]);
  // Carry the arrow-shaped ribs forward from the lighter access bays.
  for (const t of sides) {
    const rib = (finish, x, z, width, rise) => slab(bank, finish, [
      [s*x,0,z], [s*x,0,z+width], [s*x,t*5.2,z+width-2.05], [s*x,t*5.2,z-2.05],
    ], [s,0,0], rise, .14, 1.3);
    rib('steel', 31.55, 440.55, 1.36, .64);
    rib('oxide', 31.94, 442.1, .65, .42);
    rib('plate', 32.22, 443.04, 2.25, .56);
    slab(bank, 'plate', [[s*27.65,0,432.4],[s*31.7,0,438.6],
      [s*31.7,t*5.1,438.6],[s*27.65,t*5.1,432.4]], [s,0,-.6], .38, .14);
    block(bank, 'steel', s*25.4, t*4.19, 445.03, 11.85, 2.34, .5);
    block(bank, 'black', s*25.45, t*4.19, 445.31, 11.6, 2.1, .12);
    // A short fixed shelf carries the pin bosses above and below each arm.
    block(bank, 'plate', s*20, t*5.56, 445.69, 3.3, .88, 2.84);
    block(bank, 'slate', s*26.35, t*5.76, 445.56, 9.7, .67, 2.11);
  }

  // Recessed backing between the arms. Facets follow the parked plate.
  const face = (x, y) => [s*x, y, 453.62 - (x-18)*.59];
  const corners = [[18,-2.96],[31.6,-2.96],[31.6,2.96],[18,2.96]];
  const front = corners.map(([x,y]) => face(x,y));
  const back = front.map(([x,y]) => [x,y,444.45]);
  prism(bank, 'steel', s < 0 ? [back.reverse(), front.reverse()] : [back, front]);
  for (const [a,b] of [[18.1,21.2],[21.4,26.8],[27,31.42]]) {
    const outline = [[a,-2.8],[b-.7,-2.8],[b,-2.1],[b,2.1],[b-.7,2.8],[a,2.8]];
    slab(bank, a > 26 ? 'slate' : 'plate', outline.map(([x,y]) => face(x,y)), [s*.59,0,1], .45,.12);
  }
  for (const t of sides) {
    slab(bank, 'slate', [face(21.95, t*.13), face(26.43,t*.13), face(25.78,t*2.32),
      face(21.95,t*2.32)], [s*.59,0,1], .56,.12);
    slab(bank, 'oxide', [face(28.7,0),face(29.55,0),face(28.2,t*2.43),face(27.35,t*2.43)],
      [s*.59,0,1], .61,.08);
  }
}

// The sides of the bank are light and in shadow. One 20 m bay a side loads
// every tube in the pack through a carousel inside.
function gallery(bank, s) {
  for (const t of sides) block(bank, 'steel', s*24, t*5.7, 394, 4, 1.1, 100);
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
  for (const [name, build] of [
    ['Upper bow', upperBow], ['Lower bow', lowerBow], ['Missile bank', missileBank],
    ['Center sensor bank', centerBank], ['Port sensor bank', bank => sideBank(bank,-1)],
    ['Starboard sensor bank', bank => sideBank(bank,1)],
  ]) {
    const group = new Group();
    group.name = name;
    root.add(group);
    build(group);
  }
}
