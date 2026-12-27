import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const cloth = new MeshStandardMaterial({ name: 'Sea green blanket', color: 0x3c6a69, roughness: .94 });
const liner = new MeshStandardMaterial({ name: 'Cabin liner', color: 0xb7c2c3, roughness: .84 });
const webbing = new MeshStandardMaterial({ name: 'Woven webbing', color: 0x1d2128, roughness: .94 });
const graphite = new MeshStandardMaterial({ name: 'Graphite bucket', color: 0x202631, metalness: .32, roughness: .31 });
const leather = new MeshStandardMaterial({ name: 'Seat bolsters', color: 0x485462, roughness: .78 });
const copper = new MeshStandardMaterial({ name: 'Copper trim', color: 0xe58343, metalness: .32, roughness: .43 });
const readout = new MeshStandardMaterial({ name: 'Rack display', color: 0x123746,
  emissive: 0x0a535d, emissiveIntensity:.66, roughness:.42 });

// Share a clipped, tapered cushion profile across hundreds of seats
// and pillows. Its unit bounds also preserve collision measurements.
const cushion = loft(new Group(), 'cream', [
  [-.5, 0, 0, .47, .46, .075], [.17, 0, 0, .5, .5, .085], [.5, 0, 0, .39, .40, .12],
]).geometry;
const casing = loft(new Group(), 'slate', [
  [-.5, 0, 0, .5, .5, .08], [.5, 0, 0, .47, .47, .08],
]).geometry;

// Room plans use metres from the entrance. Reflect the furniture along
// with its room and keep each solid available to the walking simulator.
function room(g, x, y, z, side, face, transverse = false) {
  return (paint, u, v, h, w, d, t) => {
    const a = x + side * (transverse ? v : u);
    const b = y + face * (transverse ? u : v);
    const mesh = block(g, paint.isMaterial ? 'plate' : paint, a, b, z + h,
      transverse ? d : w, transverse ? w : d, t);
    if (paint.isMaterial) mesh.material = paint;
    return mesh;
  };
}

// Recessed wet head, 2 m square. The shower and drain share the open
// standing space between the vacuum toilet and the washbasin.
function head(fit) {
  fit('slate', 0, 1, .07, 2, 2, .14);
  fit('edge', 0, .88, .15, .32, .32, .02);
  for (const u of [-.085, 0, .085]) fit('black', u, .88, .163, .035, .24, .008);
  for (const s of sides) fit(liner, s * .96, 1, 1.49, .08, 2, 2.98);
  fit(liner, 0, 1.96, 1.49, 1.84, .08, 2.98);
  fit('steel', 0, .05, 2.65, 1.84, .1, .66);
  fit('lamp', 0, -.015, 2.42, .8, .04, .055);
  fit('plate', -.59, .06, 1.23, .66, .12, 2.18);
  fit(cloth, -.58, -.015, 1.46, .54, .035, 1.22);
  fit('edge', -.31, -.04, 1.1, .045, .06, .4);
  fit('steel', -.52, 1.74, .69, .58, .36, 1.1);
  fit(liner, -.52, 1.44, .35, .43, .54, .42).geometry = casing;
  fit('cream', -.52, 1.4, .59, .48, .56, .08).geometry = cushion;
  fit('black', -.52, 1.4, .636, .29, .38, .016).geometry = cushion;
  fit('edge', -.52, 1.54, 1.04, .22, .047, .064);
  fit('plate', .7, .62, .5, .44, .78, .72);
  fit('cream', .66, .62, .9, .52, .84, .08).geometry = casing;
  fit('steel', .64, .62, .945, .32, .6, .018).geometry = cushion;
  fit('black', .64, .62, .957, .054, .054, .009);
  fit('edge', .455, .62, .796, .07, .43, .024);
  fit('edge', .83, .62, 1.04, .06, .06, .21);
  fit('edge', .77, .62, 1.16, .18, .06, .055);
  fit('edge', .89, .62, 1.59, .06, .8, .65);
  fit(readout, .851, .62, 1.59, .019, .71, .57);
  fit('lamp', .847, .62, 1.881, .057, .61, .024);
  fit('steel', .33, 1.85, 1.69, .07, .1, 1.34);
  fit('edge', .33, 1.61, 2.34, .24, .53, .08);
  fit('slate', .33, 1.48, 2.293, .18, .216, .027);
  fit('steel', .33, 1.844, 1.13, .43, .11, .248);
  fit('oxide', .33, 1.78, 1.13, .19, .09, .14);
  for (const s of sides) fit('edge', .33+s*.148, 1.773, 1.13, .054, .098, .127);
}

// Soft goods have rounded corners and pinched seams. The same two
// profiles fit all the bunks. Keep both inside the collision envelope.
function bedding(tuck) {
  const shape = new RoundedBoxGeometry(1,1,1,2,tuck);
  const p = shape.getAttribute('position');
  for (let i=0; i<p.count; i++) {
    const edge = Math.max(Math.abs(p.getX(i)),Math.abs(p.getY(i)));
    p.setZ(i,p.getZ(i)*(1-tuck*(2*edge)**4));
  }
  shape.computeVertexNormals();
  return shape;
}
const duvet = bedding(.13), pillow = bedding(.31);

// Individual sleep pods share a telescoping ladder, never a mattress.
// A shallow restraint folds over the bag to keep its occupant in place
// during free fall. High-thrust restraints are in the separate crash seats.
function bunks(fit, triple = false) {
  const stations = triple ? [.32, 1.4, 2.48] : [.46, 1.74];
  const roof = triple ? 3.55 : 2.96;
  const base = stations[0];
  fit('slate', 0, .5, base/2, 2.21, .98, base);
  for (const s of sides) {
    fit('steel', s * 1.12, .5, roof/2, .08, 1, roof);
    fit('plate', s * .54, -.012, base/2, 1.02, .05, base - .08);
    fit('black', s * .54, -.05, base/2, .24, .04, .06);
    fit('edge', s * .54, -.074, base/2, .16, .017, .018);
  }
  fit('plate', 0, .98, (base+roof)/2, 2.16, .06, roof-base);
  fit('steel', 0, .46, roof-.05, 2.18, .97, .1);
  for (const [tier, h] of stations.entries()) {
    fit('steel', 0, .45, h, 2.18, 1, .1);
    fit('edge', 0, -.061, h+.018, 2.14, .038, .031);
    fit('cream', 0, .46, h + .12, 2.12, .96, .14);
    fit(cloth, -.25, .46, h + .235, 1.58, .985, .13).geometry = duvet;
    for (const u of [-.93,-.83]) fit(liner,u,.46,h+.298,.034,.894,.009);
    for (const u of [-.82,-.25,.405]) fit(cloth,u,-.027,h+.182,.36,.046,.099).geometry = cushion;
    fit(leather, .405, .46, h + .289, .185, .92, .04);
    fit(liner, .803, .47, h + .255, .47, .71, .158).geometry = pillow;
    for (const u of [-.54,.15]) {
      fit(webbing, u, .46, h + .31, .078, .966, .025);
      fit(webbing, u, -.023, h + .18, .078, .036, .263);
      fit('edge', u, -.05, h + .16, .104, .03, .068);
    }
    // Recessed night console, privacy curtain folded into the head end.
    fit('black', .51, .9, h+.605, .77, .1, .32);
    fit(readout, .405, .842, h+.61, .42, .021, .197);
    fit('ion', .335, .826, h+.655, .206, .012, .018);
    for (let i=0;i<7;i++) fit(i===6?'oxide':'edge',.265+i*.047,.826,h+.579,.036,.012,.043);
    for (let i=0;i<3;i++) fit(i===0?'hot':'black',.506+i*.03,.826,h+.655,.016,.013,.021);
    fit('oxide', .76, .837, h+.61, .078, .038, .128);
    fit('lamp', .61, .907, h+.85, .54, .065, .028);
    const drop = (stations[tier+1] ?? roof) - h - .07;
    fit('slate', .981, -.035, h+.05+drop/2, .174, .093, drop);
    for (const u of [.93, 1, 1.065]) fit(cloth, u, -.087, h+.05+drop/2, .043, .06, drop-.02);
    fit(copper,.986,-.127,h+.445,.204,.024,.046);
    if (h > base) {
      fit('oxide', .43, -.087, h+.388, 1.166, .043, .061);
      for (const u of [-.14,.86]) fit('steel',u,-.08,h+.23,.038,.042,.364);
    }
  }
  const top = stations.at(-1) + .42;
  for (const x of [-1.1, -.68]) fit('steel', x, -.084, top/2, .05, .06, top);
  for (let h = .33; h < top-.25; h += .33) fit('edge', -.89, -.1, h, .42, .076, .04);
}

// Build the seat as a series of upholstered cross-sections. Coordinates
// are width, distance to the head and height from the deck respectively.
function surface(g, paint, rows, open = () => false) {
  const points = [], indices = [], n = rows[0].length;
  rows.forEach((row, j) => row.forEach(([x,y,z], i) => {
    points.push(x,y,z);
    if (!i || !j || open(i,j)) return;
    const k = j*n + i;
    indices.push(k-n-1, k-n, k, k-n-1, k, k-1);
  }));
  const shape = new BufferGeometry();
  shape.setAttribute('position',new Float32BufferAttribute(points,3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  g.add(new Mesh(shape,paint));
}

function seatAssembly() {
  const g = new Group();
  const fit = room(g, 0, 0, 0, 1, 1);
  // Rising edges cradle the legs, ribs and neck. The open shoulders
  // receive the harness reels, as on the screen-used Martian seat.
  const profile = [
    [-.628,.77,.308,.082],[-.53,.816,.338,.098],[-.35,.754,.343,.112],
    [-.12,.695,.333,.156],[.015,.689,.315,.185],[.14,.734,.314,.195],
    [.332,.861,.33,.157],[.521,.973,.37,.093],[.591,1.015,.382,.072],
    [.717,1.097,.356,.065],[.776,1.139,.302,.062],[.819,1.17,.208,.072],
    [.989,1.296,.186,.082],[1.066,1.353,.144,.054],[1.093,1.371,.093,.014]
  ];
  const cross = [-1,-.74,-.22,.22,.74,1];
  surface(g,graphite,profile.map(([v,h,w,lip]) => cross.map(t => {
    const rise = lip * Math.abs(t)**4;
    return [w*t,v-rise*.54,h+rise*.84];
  })),(i,j) => j === 9 && (i === 2 || i === 4));
  const tilt = .58;
  function back(paint,u,v,h,w,d,t) {
    const mesh = fit(paint,u,v,h,w,d,t);
    mesh.rotation.x = tilt;
    mesh.geometry = cushion;
    return mesh;
  }
  back(leather,0,.188,.821,.57,.31,.093);
  back(leather,0,.427,.971,.598,.233,.078);
  back('oxide',0,.932,1.312,.327,.294,.122);
  fit(leather,0,-.089,.737,.56,.295,.09).geometry = cushion;
  fit(leather,0,-.434,.81,.56,.398,.083).geometry = cushion;
  // Rail and cartridge carriage under the pivot.
  for (const s of sides) {
    fit('black',s*.337,0,.3,.071,1.79,.044);
    fit('edge',s*.337,0,.329,.021,1.77,.024);
    for (const y of [-.264,.182]) {
      drum(g,'steel',s*.254,y,.408,.057,.231,6);
      drum(g,'edge',s*.254,y,.551,.034,.111,6,.034,true);
    }
    fit('steel',s*.292,-.06,.558,.121,.78,.063);
    fit('edge',s*.304,.094,.642,.047,.212,.286).rotation.x = -.48;
    // Heel stops and a split shin plate leave room for the suited knees.
    fit('steel',s*.212,-.76,.533,.056,.628,.058).rotation.x = .838;
    fit('edge',s*.212,-.981,.337,.248,.238,.05).rotation.x = .28;
    fit('black',s*.212,-.982,.37,.22,.18,.024).rotation.x = .28;
    fit('plate',s*.212,-.692,.676,.21,.046,.274).rotation.x = -.245;
    for (const dz of [-.068,0,.068]) fit('black',s*.212,-.721+dz*.25,.676+dz,.132,.014,.017);
    // Armrests with integrated release/status controls.
    fit('steel',s*.382,-.038,.826,.054,.327,.302).rotation.x = -.36;
    fit(graphite,s*.401,-.183,.998,.165,.692,.094).geometry = casing;
    fit(leather,s*.401,-.1,1.051,.141,.41,.063).geometry = casing;
    fit('oxide',s*.401,-.404,1.051,.099,.087,.04);
    fit('ion',s*.401,-.472,1.052,.088,.023,.017);
    // Contoured shoulder tapes converge at the cam. The lap webbing
    // wraps down the outside of the tray instead of floating above it.
    const shoulder = [[.027,.014,.879],[.091,.167,.963],[.152,.371,1.034],
      [.185,.546,1.086],[.191,.623,1.07],[.191,.669,.999]];
    surface(g,webbing,shoulder.map(([u,v,h]) => sides.map(k => [s*u+k*.034,v,h])));
    surface(g,copper,shoulder.slice(0,5).map(([u,v,h]) => [.019,.025].map(k => [s*(u+k),v,h+.003])));
    surface(g,webbing,[[.03,.871],[.226,.862],[.312,.881],[.381,.8],[.394,.674]]
      .map(([u,h]) => sides.map(k => [s*u,.006+k*.039,h])));
    fit('edge',s*.164,.431,1.059,.092,.049,.019).rotation.x = .26;
    back('oxide',s*.292,.474,1.049,.073,.35,.063).geometry = casing;
    fit('steel',s*.183,.663,1.039,.146,.061,.051).rotation.x = tilt;
  }
  fit('black',0,-.032,.586,.67,.666,.107).geometry = casing;
  surface(g,webbing,[[.014,.88],[-.139,.817],[-.284,.797],[-.349,.755]]
    .map(([v,h]) => sides.map(s => [s*.037,v,h])));
  drum(g,'edge',0,.006,.877,.083,.044,8);
  drum(g,'oxide',0,.006,.903,.062,.023,8);
  fit('cream',0,.006,.92,.079,.015,.014);
  batch(g);
  return g.children;
}

let seat;
function couch(g, x, y, z, face) {
  // The ventral runners are wider for the boarding squads' equipment.
  block(g,'steel',x,y,z+.17,face > 0 ? 1 : 1.37,1.86,.22);
  seat ??= seatAssembly();
  for (const part of seat) {
    const copy = new Mesh(part.geometry,part.material);
    copy.position.set(x,y,z);
    if (face < 0) copy.rotation.z = Math.PI;
    g.add(copy);
  }
}

// Cabin and combat lockers share recessed latches and air returns.
// The inboard face is +u in both mirrored plans.
function locker(fit, u, v, h, width, height, stripe) {
  fit('plate', u, v, h, .09, width, height);
  fit('oxide', u+.058, v, h+stripe, .04, width, .13);
  const latch = v - width*.31;
  fit('black', u+.053, latch, h, .036, .115, .36);
  fit('edge', u+.089, latch, h, .05, .037, .24);
  fit('ion', u+.074, latch, h+.147, .018, .048, .016);
  for (const offset of [.17,.214,.258]) {
    fit('slate', u+.049, v, h-height/2+offset, .018, width*.52, .022);
  }
}

export function marines(g) {
  for (const z of layout.troopDecks) {
    for (const side of sides) for (const face of sides) {
      const fit = room(g, 0, 0, z, side, face);
      fit('slate', 9.22, 7.34, .032, 12.84, 10.6, .064);
      fit('oxide', 9.22, 2.18, .071, 12.82, .13, .014);
      for (const x of [6, 8.65, 11.3, 13.95]) {
        fit('black', x, 7.4, .08, 1.59, 8.4, .032);
        for (const y of [4.5, 7.4, 10.3]) couch(g, side * x, face * y, z, face);
        fit('edge', x, 3.21, .103, 1.59, .09, .014);
      }
      // Place strips over the aisles to keep the couches visible in plan.
      for (const x of [4.68, 7.32, 9.97, 12.62, 15.27]) {
        fit('black', x, 7.4, 3.57, .21, 9.35, .36);
        fit('lamp', x, 7.4, 3.38, .098, 8.83, .04);
      }

      // Twelve kit lockers in two tiers on the inboard wall.
      fit('black', 3.54, 8.22, 1.4, .75, 4.56, 2.8);
      for (let i = 0; i < 6; i++) {
        const y = 6.35 + i * .75;
        for (const h of [.78, 2.1]) locker(fit, 3.94, y, h, .71, 1.27, .41);
        const x = 3.28 + i * 2.33;
        bunks(room(g, side * x, face * 13.19, z, side, face));
      }
      // Two heads open inboard. Keep the ventral flank clear for the
      // breaching pod lock, which meets the pressure wall near y = -5 m.
      for (const y of face > 0 ? [4.5, 6.6] : [10.9, 13]) {
        head(room(g, side * 17.23, face * y, z, side, face, true));
      }
    }
  }
}

function cabin(g, x, y, z, side, face) {
  const fit = room(g, x, y, z, side, face);
  fit('plate', 0, 2.1, .03, 4.4, 4.2, .06);
  fit('slate', -.36, 1.82, .067, 1.94, 3.48, .014);
  for (const s of sides) fit(liner, s * 2.16, 2.1, 1.87, .08, 4.2, 3.74);
  fit('plate', 0, 4.14, 1.87, 4.24, .12, 3.74);
  // Sliding door stowed in its pocket beside the racks.
  fit(liner, -1.64, .06, 1.87, .96, .12, 3.74);
  fit('steel', 1.26, .06, 1.87, 1.72, .12, 3.74);
  fit('steel', -.38, .06, 3.08, 1.56, .12, 1.32);
  fit('oxide', 0, -.012, 2.62, 4.4, .036, .19);
  fit('lamp', -.38, -.029, 2.47, 1.52, .065, .06);
  fit('black', .42, -.034, 1.43, .27, .07, .46);
  fit('ion', .42, -.074, 1.55, .16, .02, .065);
  fit('edge', 1.49, -.03, 1.36, .92, .06, 1.98);
  fit('oxide', 1.49, -.07, .64, .89, .028, .18);

  // Watch cabins use the same footprint with a third tier and narrower lockers.
  const watch = layout.watchDecks.includes(z);
  const roof = watch ? 3.55 : 2.96;
  fit('slate', 1.89, 1.32, roof/2, .46, 2.32, roof);
  bunks(room(g, x + side * .64, y + face * 1.32, z, side, face, true), watch);
  const doors = watch ? 3 : 2, pitch = 1.8 / doors;
  fit('slate', -1.82, 1.09, 1.41, .6, 1.8, 2.82);
  for (let i = 0; i < doors; i++) {
    locker(fit, -1.5, .19 + (i+.5)*pitch, 1.39, watch ? .56 : .86, 2.55, .8);
  }
  fit('steel', -.43, 2.03, 3.66, .53, 3.88, .16);
  fit('lamp', -.43, 2.03, 3.566, .14, 3.52, .033);
  head(room(g, x - side * 1.11, y + face * 2.07, z, side, face));

  // A narrow desk faces the rear bulkhead. The stool bolts to the deck.
  fit('slate', 1.77, 3.75, .44, .64, .63, .88);
  for (const h of [.28,.63]) {
    fit('plate', 1.77, 3.416, h, .59, .065, .327);
    fit('edge', 1.77, 3.36, h+.089, .27, .063, .037);
  }
  fit('cream', 1, 3.72, .9, 2.12, .72, .1).geometry = casing;
  fit('steel', .79, 3.86, 1.15, .12, .09, .46);
  fit('black', .79, 3.78, 1.48, 1.18, .09, .66);
  fit(readout, .79, 3.72, 1.48, 1.06, .04, .56);
  for (const [h, length] of [[1.64, .63], [1.52, .81], [1.41, .54], [1.32, .68]]) {
    fit(h > 1.6 ? 'ion' : liner, .34 + length / 2, 3.694, h, length, .019, .033);
  }
  fit('slate', .73, 3.53, .98, .64, .24, .05).geometry = casing;
  for (const v of [3.47,3.52,3.57,3.62]) {
    fit('edge', .665, v, 1.008, .439, .028, .012);
    fit('black', .975, v, 1.008, .077, .028, .012);
  }
  fit('black', .61, 2.99, .093, .62, .48, .076).geometry = casing;
  fit('steel', .61, 2.99, .313, .14, .14, .404);
  fit('oxide', .61, 2.99, .55, .58, .48, .11).geometry = cushion;
  fit('steel', .61, 2.77, .79, .08, .09, .58);
  fit(leather, .61, 2.812, .96, .56, .1, .362).geometry = cushion;
  fit('steel', 1, 3.83, 2.21, 2.12, .49, .1);
  fit('lamp', .8, 3.58, 2.17, 1.42, .07, .055);
  for (const [i, paint] of ['oxide', 'black', 'cream', cloth].entries()) {
    fit(paint, 1.48 + .13 * i, 3.84, 2.44, .11, .32, .36);
  }
  fit(webbing, 1.679, 3.66, 2.437, .622, .045, .055);
  for (const u of [1.368, 1.99]) fit('edge', u, 3.756, 2.395, .039, .267, .26);
}

export function quarters(g) {
  for (const z of [...layout.crewDecks, ...layout.watchDecks]) {
    for (const side of sides) for (const face of sides) {
      // Opposing rows open onto a through passage, aligned with the lift.
      const fit = room(g, 0, 0, z, side, face);
      fit('black', 9.65, 8.1, .04, 13.2, 3.15, .08);
      for (const s of sides) {
        fit('oxide', 9.65, 8.1 + s * 1.33, .09, 13.2, .08, .02);
        for (const x of [5.25, 9.65, 14.05]) {
          cabin(g, side * x, face * (8.1 - s * 1.68), z, side, -face * s);
        }
      }
    }
  }
}
