import { Group } from 'three';
import { border, clipped, course, facet, lay, lozenge } from './courses.mjs';
import { block, drum } from './forms.mjs';
import { belt, hoop, laserHead, mixed, mixedTiles, mount, outfit, raceway, sensorPod, tiles } from './machinery.mjs';
import { form, lettering, slab } from './plating.mjs';
import { collarZ, dock, lockY, lockZ, smallTurrets } from './stations.mjs';

const sides = [-1, 1];
// Keep the name between the drive casings, aft of the wing roots.
const nameplateZ = 85;

// The pressure hull. Faces: 0 lower chamfer, 1 flank, 2 upper chamfer, 3 deck.
const amidships = [[19.2,-25], [28.6,-15.6], [28.6,15.6], [19.2,25]];
const pressureHull = form([
  [36, [[18,-21], [25,-14], [25,14], [18,21]]],
  [41, [[20,-24], [28,-16], [28,16], [20,24]]],
  [128, [[20,-24], [28,-16], [28,16], [20,24]]],
  [150, amidships], [335, amidships],
]);

// One tapering casemate runs from the machinery between the drives to the
// bow. Faces: 0 wall, 1 glacis, 2 crown.
const crest = form([
  [36, [[16,18], [16,25], [13,30]]],
  [42, [[20.4,18], [20.4,30], [14.5,42]]],
  [92, [[20.4,18], [20.4,30], [14.5,42]]],
  [150, [[17,18], [17,27.2], [10.8,33.5]]],
  [236, [[15.5,18], [15.5,26.1], [9.4,29.6]]],
  [320, [[13.4,18], [13.4,26.1], [8,27.6]]],
  [334, [[12,18], [12,25.2], [8,26]]],
]);
const crown = z => crest.sample(z)[2][1];

// A walkway for suited crews runs down the spine between raked coamings,
// under ribs that they can clip a line to.
function walkway(parent, from, to, half, ribs) {
  const line = z => crown(from) + (crown(to)-crown(from))*(z-from)/(to-from);
  const angle = -Math.atan((crown(to)-crown(from))/(to-from));
  const z = (from+to)/2, length = Math.hypot(to-from, crown(to)-crown(from));
  block(parent, 'black', 0, line(z)+.12, z, 2*half, .5, length).rotation.x = angle;
  const treads = Math.round(length/4.2);
  for (let i = 0; i < treads; i++) {
    const at = from + (i+.5)*(to-from)/treads;
    block(parent, i%3 ? 'slate' : 'steel', 0, line(at)+.3, at, half*1.5, .2, 3.7).rotation.x = angle;
  }
  for (const s of sides) {
    block(parent, 'edge', s*half*.88, line(z)+1.02, z, .16, .16, length).rotation.x = angle;
    const wall = at => [
      [s*(half-.2), line(at)+.75, at], [s*(half+.9), line(at)+.75, at],
      [s*(half+1.7), line(at)+.1, at], [s*(half-.2), line(at)+.1, at],
    ];
    const [a, b] = [wall(from), wall(to)];
    slab(parent, 'plate', [a[1], a[2], b[2], b[1]], [s, 1, 0], .2, .08, .6);
    slab(parent, 'steel', [a[0], a[1], b[1], b[0]], [0, 1, 0], .3, .1, .7);
  }
  for (let i = 0; i < ribs; i++) {
    const at = from + (i+.5)*(to-from)/ribs;
    slab(parent, i === 1 ? 'oxide' : 'steel', [
      [-half, line(at)+.75, at-.6], [half, line(at)+.75, at-.6],
      [half, line(at)+.75, at+.6], [-half, line(at)+.75, at+.6],
    ], [0, 1, 0], .3, .1, .6);
  }
}

// Over the reactor and the crew decks, plates close the crown from side to side.
function lids(parent, from, to, count, heavy) {
  const pitch = (to-from) / count;
  const half = z => Math.min(8.4, crest.sample(z)[2][0] - .1);
  for (let i = 0; i < count; i++) {
    const a = from + i*pitch + .11, b = a + pitch - .22;
    slab(parent, 'plate', [
      [-half(a), crown(a), a], [half(a), crown(a), a], [half(b), crown(b), b], [-half(b), crown(b), b],
    ], [0, 1, 0], .3, .1, .3);
    if (!heavy) continue;
    // A narrower second layer, clipped at the forward corners.
    const at = (x, f) => { const z = a + (b-a)*f; return [x*half(z), crown(z)+.3, z]; };
    slab(parent, 'pale', [at(-.84,.08), at(.84,.08), at(.84,.7), at(.5,.92), at(-.5,.92), at(-.84,.7)], [0, 1, 0], .26, .13, .1);
  }
}

const spaced = (from, to, count) => Array.from({ length: count+1 }, (_, i) => from + i*(to-from)/count);

// Between the drives the hull is all plant. Frames carry the thrust into the
// keel. Slabs cover the reactor, and the two exchanger banks ahead of it can
// be serviced from outside.
function plantDeck(deck, base, layers) {
  const inner = z => {
    // Stop at the coaming of the center trench.
    const half = crest.sample(z)[2][0];
    return Math.max(.03, (half-8.6)/(2*half));
  };
  const cuts = spaced(93, 149, 9);
  for (const z of cuts) hoop(crest, deck, z, [0,.5], [2,inner(z)], { high: .8, lean: 2 });
  outfit(crest, deck, 1, [[.05,.48], [.55,.95]], cuts, [
    { radiator: [96, 108, 120], hatch: [114, 133] },
    { radiator: [102, 114, 126], hatch: [139] },
  ], { lean: 1, base });
  outfit(crest, deck, 2, [[.02, inner(120)-.01]], cuts, [{ hatch: [102, 126] }], { lean: 1.6, base });
  raceway(crest, deck, 1, [.485,.545], [94, 149], 5, { rise: .5 });

  // Plates stop at each change of taper, so that none has to twist.
  belt(crest, deck, 1, [[0,.5,42,66], [0,.5,66,92], [.5,1,42,71], [.5,1,71,92]], { layers });
  belt(crest, deck, 0, [[.45,1,42,66], [.45,1,66,92]], { layers });
  belt(crest, deck, 2, [[0,inner(66),42,64], [0,inner(66),64,92]], { layers });
}

// The spine is armored over the crew and command decks, where the frames
// and the service trench both pass out of sight.
function spine(deck, from, cuts, plan, base, layers) {
  outfit(crest, deck, 1, [[.06,.94]], cuts, [plan], { margin: 1.3, base });
  for (const z of cuts.slice(1)) hoop(crest, deck, z, [0,.7], [1,.97], { high: .8 });
  const runs = from < 236 ? [[from,236], [236,277], [277,320]] : [[from,288], [288,320]];
  // The raised trunk wears a red orange rim, as Hyperion's docking trunks do.
  belt(crest, deck, 1, runs.flatMap(([a, b]) => [[0,.46,a,b], [.46,1,a,b,'oxide']]), { layers });
}

function casemate(core, side, heavy) {
  const deck = new Group();
  if (side < 0) deck.rotation.z = Math.PI;
  core.add(deck);
  crest.draw(deck, 'slate');

  const base = heavy ? mixed : 'panel';
  plantDeck(deck, base, heavy);
  if (heavy) spine(deck, 236, spaced(151, 236, 12), { hatch: [163, 214], radiator: [side > 0 ? 226 : 198] }, base, true);
  else spine(deck, 256, [151, 158, 165, 179, 186, 193, 207, 214, 221, 235, 242, 249, 256], { hatch: [158, 207], radiator: [186, 214, 242] }, base, false);

  for (let i = 0; i < 3; i++) lids(deck, 42+i*50/3, 42+(i+1)*50/3, 1, heavy);
  const z = collarZ(heavy);
  const collar = side > 0;
  const stop = collar && heavy ? 139 : 148;
  walkway(deck, 94, 111, 5.2, 2);
  walkway(deck, 130, stop, 5.2, collar && heavy ? 1 : 2);
  commsPad(deck, 120.5);
  if (!collar && heavy) {
    walkway(deck, 153, 234, 4.6, 9);
    lids(deck, 236, 320, 4, heavy);
  } else if (!collar) {
    walkway(deck, 153, 253, 4.6, 11);
    lids(deck, 256, 320, 3, heavy);
  } else if (heavy) {
    walkway(deck, 175, 206, 4.4, 4);
  } else {
    walkway(deck, 153, 169, 4.8, 2);
    walkway(deck, 205, 253, 4.5, 6);
    lids(deck, 256, 320, 3, heavy);
  }
  if (collar) dockingCollar(deck, z);
  if (!heavy) {
    // Armored drum under the small turret, sunk through the plates of the crown.
    const { y, z: at } = smallTurrets;
    for (const [finish, r, top, low, h] of [['slate',6.4,y-.7,6.9,2.2], ['plate',5.6,y,6.1,1]]) {
      drum(deck, finish, 0, top-h/2, at, low, h, 16, r).rotation.x = -Math.PI/2;
    }
  }
  if (heavy) {
    // Aft watch: between the upper engines the view astern is clear, above
    // the hull and again below it.
    block(deck, 'steel', 0, 42.6, 41, 5, 1, 9);
    block(deck, 'slate', 0, 43.3, 41, 2.6, 1.2, 6.4);
    for (const s of sides) sensorPod(deck, s*2.1, 45, 41, 1.6, 8);
  }

  // The stern leads on a braking burn, so slabs close the bulkhead too.
  for (const s of sides) {
    slab(deck, 'plate', [[s*.4,20.6,36], [s*12.4,20.6,36], [s*15.2,24,36], [s*12.2,29.2,36], [s*.4,29.2,36]], [0,0,-1], .4, .12);
  }
}

// One laser head above the spine and one below cover the whole sky between
// them. Star trackers and work lights share the pad.
function commsPad(deck, z) {
  const y = crown(z)+.4;
  slab(deck, 'steel', [[-7.6,y,z-8.6], [7.6,y,z-8.6], [8.6,y,z-5], [8.6,y,z+5], [7.6,y,z+8.6], [-7.6,y,z+8.6], [-8.6,y,z+5], [-8.6,y,z-5]], [0,1,0], .5, .15, 1);
  laserHead(deck, y+.5, z);
  for (const s of sides) {
    drum(deck, 'black', s*6.2, y+1, z+5.6, .8, 1.2, 8, .6).rotation.x = -.9;
    block(deck, 'lamp', s*6.4, y+.7, z-6.4, 1.4, .4, .4);
  }
}

function dockingCollar(deck, z) {
  const y = crown(z) + .3;
  slab(deck, 'steel', [
    [-9, y, z-13], [9, y, z-13], [10.4, y, z-8], [10.4, y, z+8], [6, y, z+14], [-6, y, z+14], [-10.4, y, z+8], [-10.4, y, z-8],
  ], [0, 1, 0], .8, .4, 2.6);
  for (const [dy, r, finish] of [[1.2,8.6,'slate'], [1.8,7.8,'oxide'], [2.2,7.4,'steel'], [2.5,6.3,'black'], [2.6,5,'plate']]) {
    drum(deck, finish, 0, y+dy, z, r, 1.1).rotation.x = -Math.PI/2;
  }
  for (const t of sides) block(deck, 'lamp', 0, y+.85, z+t*10.4, 4, .2, .4);
}

// The recess between the two drive struts carries the ship's name.
function nameplate(core, s, word) {
  const skin = (name, x, y, z, w, h, l) => block(core, name, x*s, y, z, w, h, l);
  skin('steel', 28.6, 0, nameplateZ, 1.2, 22.6, 80);
  skin('black', 29.2, 0, nameplateZ, .9, 21, 77);
  for (let i = 0; i < 6; i++) skin('slate', 29.7, 0, nameplateZ + (i-2.5)*12.6, .3, 19.6, 12.2);
  for (const t of sides) {
    // Canted hoods shade the letters without hiding them from the wing.
    for (let i = 0; i < 5; i++) {
      const aft = nameplateZ - 39 + i*15.8, fore = aft + 15;
      slab(core, i % 2 ? 'steel' : 'plate', [
        [s*28, t*15.6, aft], [s*30, t*10.6, aft+1.6], [s*30, t*10.6, fore], [s*28, t*15.6, fore-1.6],
      ], [s, t*.3, 0], .3, .1, .3);
    }
    skin('oxide', 30.15, t*9.6, nameplateZ, .28, .5, 74);
  }
  const name = new Group();
  name.position.set(29.86*s, 0, nameplateZ);
  name.rotation.y = s*Math.PI/2;
  core.add(name);
  // Keep the first and last letter centres 56.4 m apart on both ships.
  lettering(name, word, 10, 56.4/(word.length-1));
  rakedFrames(core, s);
}

// With an outboard engine on a pylon there, the name moves out to its casing.
// The strips above and below the pylon are light hull.
function pylonBays(core) {
  const cuts = spaced(44, 124, 10);
  for (const [u0, u1] of [[.76,.97], [.03,.24]]) {
    for (const z of cuts) hoop(pressureHull, core, z, [1,u0], [1,u1], { high: .8 });
  }
  outfit(pressureHull, core, 1, [[.76,.97], [.24,.03]], cuts, [
    { hatch: [60, 108], dump: [84] }, { hatch: [68, 100], port: [84] },
  ], { base: mixed });
}

function rakedFrames(core, s) {
  // Raked frames close the recess where the hull begins to widen.
  for (let i = 0; i < 3; i++) {
    const z = 128.5 + i*3.6;
    slab(core, i === 1 ? 'oxide' : 'steel', [
      [s*28.2, -13, z-3], [s*28.2, 13, z-3], [s*28.2, 13, z-1], [s*28.2, 0, z+2], [s*28.2, -13, z-1],
    ], [s, 0, 0], 1.5, .3, 1);
  }
}

// Acheron has two rows of bays on each chamfer. The raceway between them carries
// coolant supply and return, gun power and the CO₂ feed to the forward jets.
const upper = [[.03,.42], [.58,.97]], lower = [[.97,.58], [.42,.03]];
const equipment = {
  aft: [
    { radiator: [164, 199], hatch: [176, 217] },
    { radiator: [170, 205], hatch: [193, 228] },
  ],
  jets: [{ hatch: [322] }, { hatch: [328] }],
};

function lightHull(parent, [from, to], plan) {
  const cuts = spaced(from, to, Math.round((to-from)/5.8));
  const locked = (z, t) => t > 0 && Math.abs(z-lockZ(true)) < 12.5;
  for (const t of sides) {
    const high = t > 0;
    for (const z of cuts) {
      // Frames run from the wing root over the chine and up to the casemate.
      if (high) hoop(pressureHull, parent, z, locked(z, t) ? [2,.04] : [1,.755], [3,.05], { lean: 3 });
      else hoop(pressureHull, parent, z+3, [0,.02], [1,.245], { lean: -3 });
    }
    outfit(pressureHull, parent, high ? 2 : 0, high ? upper : lower, cuts, plan, { lean: 2, base: mixedTiles });
    raceway(pressureHull, parent, high ? 2 : 0, [.44,.56], [from-2, to+3], Math.max(1, Math.round((to-from)/14)));
    // Crew hatches and refuelling ports along the wing root. Ahead of the
    // bulkhead the thick wing covers all but a strip, which is armored.
    if (from > 233) {
      belt(pressureHull, parent, 1, [[high ? .935 : .065, high ? 1 : 0, from+.6, to-.6]]);
      continue;
    }
    outfit(pressureHull, parent, 1, [high ? [.765,.965] : [.235,.035]], cuts, [
      t > 0 ? { hatch: [167, 187, 230, 241], port: [195, 224] } : { hatch: [167, 187, 230, 241] },
    ], { lean: .6, skip: z => locked(z, t), base: mixed });
  }
}

// Belt armor covers Acheron's six crew decks and the command decks ahead of them.
// Each cabin deck has an escape pod in every corner of the hull. They leave
// at 45°, clear of the wings and their guns.
const cabins = [259.5, 282.5];
// The mould line stands off the pressure hull by the depth of the frames.
// Neighbouring faces run past the knuckle to meet at that height.
const flush = 1.05, meet = flush*Math.tan(Math.PI/8);
function crewBelt(parent, [from, to]) {
  const past = meet/pressureHull.span(2, 300), rim = meet/pressureHull.span(1, 300);
  const joint = Math.max(cabins[1], from + (to-from)*.56);
  for (const t of sides) {
    const at = u => t > 0 ? u : 1-u, face = t > 0 ? 2 : 0;
    const strips = [
      [at(.5), at(1+past), from, joint-8], [at(.5), at(1+past), joint-8, to-15], [at(.5), at(1+past), to-15, to, 'plate', -1],
      ...tiles(at(-past), at(.5), cabins[1], to), ...tiles(at(-past), at(.5), from, cabins[0]),
    ];
    belt(pressureHull, parent, face, strips, { top: flush });
    const pitch = (cabins[1]-cabins[0])/6;
    for (let i = 0; i < 6; i++) {
      mount(pressureHull, parent, face, at(.25-past/2), cabins[0]+(i+.5)*pitch, 'pod', 6.9, pitch-.1);
    }
    mount(pressureHull, parent, face, at(.75), to-9, 'decoys', 4.4, 10, { rise: .25 });
    belt(pressureHull, parent, 1, [[at(.755), at(1+rim), from, joint], [at(.755), at(1+rim), joint, to]], { top: flush });
    // Armor fills the notch ahead of the wing roots.
    belt(pressureHull, parent, 1, [[at(.5), at(.755), 308.2, to, 'plate', -1]], { top: flush });
    // A closing strip carries the same line across to the casemate.
    for (const s of sides) {
      slab(parent, 'plate', [
        [s*14.6,t*25,from+.11], [s*19.7,t*25,from+.11], [s*19.7,t*25,to-.11], [s*13.6,t*25,to-.11],
      ], [0,t,0], flush, .1, .2);
    }
  }
}

// Pavonis's corners. The course runs over the frames from under the engine
// struts to the forward load frame and breaks only where another load frame
// carries the wings. The coolant raceway passes below it, out of reach.
const half = 4.6, backing = .72;
const corners = sides.map(t => ({
  t,
  chamfer: facet([28.6,t*15.6], [19.2,t*25]),
  deck: facet([19.2,t*25], [13.2,t*25]),
  flank: facet([28.6,t*15.6], [28.6,t*14.1]),
}));
const casemateFoot = z => crest.sample(z)[0][0] + .1;

function aftCourse(core) {
  const cuts = [139, 148.4, ...spaced(152.5, dock.aft-1, 10)];
  for (const corner of corners) {
    const { t, chamfer } = corner, at = u => t > 0 ? u : 1-u;
    raceway(pressureHull, core, t > 0 ? 2 : 0, [.44,.56], [151.5, 234], 6, { rise: .25 });
    course(core, chamfer, half, [181, 233], spaced(184, 229.9, 8), { 3: 'hatch', 5: 'vent', 7: 'hatch' });
    // The struts shade the corner aft of that, so gray sheets will do there.
    for (const [a, b] of [[152,166.4], [166.4,180.8]]) lay(core, 'slate', chamfer, clipped([-half, half], [a+.1, b-.1]));
    for (const [a, b] of [[152,166], [166,180], [180,193], [193,207], [207,221], [221,233]]) border(core, corner, half, [a, b], casemateFoot);
    border(core, corner, half, [151.8, 233.3], casemateFoot, { finish: 'slate', top: backing });

    // Crew hatches and refuelling ports along the wing root, over the open
    // frame. The transfer hull covers the rest.
    for (const z of cuts) hoop(pressureHull, core, z, [1, Math.min(at(.755), at(.92))], [1, Math.max(at(.755), at(.92))], { high: .8 });
    outfit(pressureHull, core, 1, [[at(.765), at(.91)]], cuts, [t > 0 ? { hatch: [167, 187], port: [195, 206] } : { hatch: [167, 187, 206] }], {
      skip: z => Math.abs(z-150) < 2,
    });
  }
}

// The six cabin decks have an escape pod in every corner of the hull. They
// leave at 45°, clear of the wings and their guns. Lozenges armor the command
// decks ahead of them, and a block of decoy tubes fills one bay.
function foreCourse(mantles) {
  const pitch = (cabins[1]-cabins[0])/6, decoys = 308.4;
  const straps = [...spaced(240.1, cabins[0], 3), ...spaced(cabins[0], cabins[1], 3).slice(1), ...spaced(cabins[1], 328.5, 8).slice(1)];
  const bay = straps.findLastIndex(z => z < decoys);
  for (const corner of corners) {
    const { t, chamfer } = corner, face = t > 0 ? 2 : 0, at = u => t > 0 ? u : 1-u;
    raceway(pressureHull, mantles, face, [.44,.56], [236, 333], 7, { rise: .25 });
    course(mantles, chamfer, half, [237, 331.5], straps, { 0: 'vent', 2: 'hatch', [bay]: 'open', [bay+2]: 'hatch', [bay+3]: 'vent' });
    for (let i = 0; i < 6; i++) lozenge(mantles, chamfer, half, cabins[0]+(i+.5)*pitch, 2.4, true);
    for (let i = 0; i < 4; i++) lozenge(mantles, chamfer, half, cabins[1]+(i+.5)*5.75, 3.1);
    lay(mantles, 'black', chamfer, clipped([-half, half], [straps[bay], straps[bay+1]]), { top: .6 });
    mount(pressureHull, mantles, face, .5, decoys, 'decoys', 8.7, 4.6, { rise: .25 });
    const joints = [237, 248, 262, 281, 290, 302, 313, 322, 331.5];
    joints.slice(1).forEach((z, i) => border(mantles, corner, half, [joints[i]+.3, z-.3], casemateFoot, { finish: 'pale', clip: 1.2 }));
    border(mantles, corner, half, [237, 331.5], casemateFoot, { finish: 'slate', top: backing });
    // Armor fills the notch ahead of the wing roots.
    belt(pressureHull, mantles, 1, [[at(.5), at(.755), 308.2, 311.5, 'plate', -1], [at(.755), at(.94), 290, 311.5, 'plate', -1]], { top: flush });
  }
}

// Doors to the holds in the keel. Pavonis's open into the transfer hulls.
function cargoLock(core, s, heavy) {
  const [y0, z0] = [lockY(heavy), lockZ(heavy)];
  const lock = (name, x, y, z, w, h, l) => block(core, name, x*s, y0+y, z0+z, w, h, l);
  lock('steel', 29, 0, 0, 1.5, 6.6, 20.4);
  lock('black', 29.7, 0, 0, .5, 4.9, 15.6);
  for (const t of sides) {
    lock('slate', 30, 0, t*3.8, .4, 4.5, 7.1);
    lock('lamp', 30.15, 1.9, t*3.8, .2, .25, 3);
    lock('oxide', 30.1, 0, t*7.8, .4, 4.9, .4);
  }
}

// Ahead of the wings the flank has a clear view, so it carries the arrays.
function arrays(parent) {
  const cuts = spaced(312, 332, 2);
  for (const z of cuts) hoop(pressureHull, parent, z, [1,.05], [1,.95], {});
  outfit(pressureHull, parent, 1, [[.06,.34], [.36,.64], [.66,.94]], cuts, [
    { array: [313, 323] }, { array: [313], hatch: [323] }, { array: [313, 323] },
  ]);
}

export function addHull(root, heavy = false) {
  const core = new Group();
  core.name = 'Armored keel';
  root.add(core);
  pressureHull.draw(core, 'black');
  // Transverse frames stand level with the plating at each change of course.
  const frame = (z, length, rise, finish) => form([[z-length/2, amidships], [z+length/2, amidships]]
    .map(([at, half]) => [at, half.map(([x, y]) => [x+rise, y+Math.sign(y)*rise])])).draw(core, finish);
  frame(150, 2.4, 1.05, 'steel');
  frame(235, 3, 1.05, 'steel');
  frame(235, 1.5, 1.12, 'oxide');
  frame(334, 5, 1.05, 'steel');

  // Pressure plug on the centerline of the stern, well forward of the four bells.
  for (const [z, r, paint] of [[35,19,'steel'],[34,16,'black'],[33.5,15,'plate'],[33,12,'slate']]) {
    drum(core,paint,0,0,z,r,2,24);
  }
  for (let i = 0; i < 8; i++) {
    const at = (r, da) => [r*Math.cos((i+.5)*Math.PI/4 + da), r*Math.sin((i+.5)*Math.PI/4 + da), 32.4];
    slab(core, i % 2 ? 'steel' : 'plate', [at(5,-.34), at(17.6,-.37), at(17.6,.37), at(5,.34)], [0,0,-1], .5, .15, 1);
  }
  drum(core, 'oxide', 0, 0, 31.9, 4.4, .8, 16);
  for (const s of sides) {
    slab(core, 'steel', [[s*19.4,-9,36], [s*24.4,-13,36], [s*24.4,13,36], [s*19.4,9,36]], [0,0,-1], .4, .12);
  }
  for (const s of sides) {
    if (heavy) rakedFrames(core, s);
    else nameplate(core, s, root.name.toUpperCase());
    cargoLock(core, s, heavy);
    casemate(core, s, heavy);
  }
  if (heavy) pylonBays(core);
  if (heavy) lightHull(core, [152.5, 233], equipment.aft);
  else aftCourse(core);
  const mantles = new Group();
  mantles.name = 'Forward shoulders';
  root.add(mantles);
  if (heavy) {
    crewBelt(mantles, [236.5, 313]);
    lightHull(mantles, [315, 331], equipment.jets);
  } else foreCourse(mantles);
  arrays(mantles);
}
