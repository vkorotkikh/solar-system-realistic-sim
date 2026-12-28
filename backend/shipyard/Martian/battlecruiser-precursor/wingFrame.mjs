import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';
import { fit } from './machinery.mjs';
import { prism, slab } from './plating.mjs';
import { dock, wingEdge } from './stations.mjs';
import { armor, beam, girder, height, plate, sides, tier } from './wingParts.mjs';

// From the transfer hull aft to the engine collars each wing is an open frame at
// full width. Closed modules hang in it. Its floors stack along the thrust, as
// in the hull, so a deck is seen edge on from above and from the beam.

// Half width of the wing at a station, from the outline.
const edge = z => {
  const i = Math.max(1, wingEdge.findIndex(([at]) => at >= z));
  const [[z0, x0], [z1, x1]] = [wingEdge[i-1], wingEdge[i]];
  return x0 + (x1-x0)*(z-z0)/(z1-z0);
};

// Transverse frames line up with every second frame of the hull, so the thrust
// runs straight across. The last one stands against the transfer hull.
const [[stern], [bend, full]] = wingEdge;
const frames = [stern+.55, 129.5, 141, 152.5, 164, 175.5, 187, 198.5, 209.6];
const wall = dock.aft + .1;
const bay = (i, gap = .9) => [frames[i]+gap, frames[i+1]-gap];

// Longerons, as distances outboard and heights. The slope from the knee to the
// rim carries the line of the armored front aft.
const deep = height.frame - .8;
const slant = 6.6; // Width of the slopes, from above.
const shoulder = 33.4, spar = 46, knee = full-slant, rim = full-armor-.65, shelf = 6.5, low = 7;
const lane = 59.5, post = 55.6; // The cargo lift runs aft beside this post.

// Bays from aft to fore, by the frame behind each.
const [B, C, D, E, F, G, H] = [1, 2, 3, 4, 5, 6, 7];

// A place for a fitting, with +Y out of the face that it sits on.
const lean = Math.atan2(deep-low, rim-knee);
const flat = s => s > 0 ? 0 : Math.PI, slope = s => s > 0 ? -lean : Math.PI+lean;
function seat(wing, x, y, z, turn) {
  const cell = new Group();
  cell.position.set(x, y, z);
  cell.rotation.z = turn;
  wing.add(cell);
  return cell;
}

// Plate across the thrust, between corners of [x, y] in the order of a turn.
function web(wing, finish, s, z, depth, corners) {
  const ring = at => corners.map(([x, y]) => [x, s*y, at]);
  const rings = [ring(z-depth/2), ring(z+depth/2)];
  prism(wing, finish, s > 0 ? rings : rings.map(points => points.reverse()));
}

// Plate over a joint, to spread the load. Its outline is given across and along
// the frame.
const crossing = [[-1.25,-1.4], [-.75,-1.9], [.75,-1.9], [1.25,-1.4], [1.25,1.4], [.75,1.9], [-.75,1.9], [-1.25,1.4]];
const arrow = [[-1.7,-1.9], [1.7,-1.9], [.85,.75], [-.85,.75]];
function gusset(wing, x, y, z, out, outline) {
  slab(wing, 'steel', outline.map(([n, d]) => out[0] ? [x,y+n,z+d] : [x+n,y,z+d]), out, .12, .06, .1);
}

// Transverse frames are deep webs around a clear middle. Each is also a deck:
// what stands on it presses straight down on it under thrust.
function ring(wing, i) {
  const z = frames[i], up = [0, 0, 1];
  const line = (finish, a, b, w, h = w) => beam(wing, finish, [...a, z], [...b, z], w, h, up);
  if (!i) {
    // The aft end only carries the corner.
    for (const s of sides) girder(wing, [spar,s*deep,z], [50.05,s*deep,z], 1.1, 1.4);
    line('steel', [spar,-deep], [spar,deep], 1.1);
    return;
  }
  // One red orange hoop, where the wing meets the load frame of the hull.
  const rib = i === D ? 'oxide' : 'steel';
  for (const s of sides) {
    // The root cranks down under the engine strut and lands on the flank.
    girder(wing, [28.4,s*7.8,z], [shoulder,s*deep,z], 1.1, 1.3);
    girder(wing, [shoulder,s*deep,z], [knee,s*deep,z], 1.1, 1.4);
    web(wing, 'slate', s, z, .3, [[spar,shelf], [knee,shelf], [knee,deep], [spar,deep]]);
    line('steel', [spar,s*shelf], [knee,s*shelf], .9, .8);
    for (let k = 1; k < 5; k++) block(wing, 'steel', spar+k*(knee-spar)/5, s*(shelf+deep)/2, z, .3, deep-shelf-1, .8);
    if (i === B) continue;
    web(wing, 'slate', s, z, .3, [[knee,shelf], [rim,low-.4], [rim,low], [knee,deep]]);
    line(rib, [knee,s*(deep-.1)], [rim,s*low], 1.1, 1.2);
    gusset(wing, knee, s*(deep+.7), z, [0,s,0], crossing);
    gusset(wing, spar, s*(deep+.68), z, [0,s,0], crossing);
  }
  line('steel', [spar,-deep], [spar,deep], 1.1, 1.3);
  line('steel', [post,-shelf], [post,shelf], .8);
  // Work lights under the deck.
  if (i > C) for (const s of sides) block(wing, 'lamp', 51, s*(shelf-.5), z-.3, 3, .3, .4);
  line('steel', [knee,-shelf], [knee,shelf], 1, 1.2);
  if (i > B) line(rib, [rim,-low], [rim,low], 1.1, 1.3);
  // The deck of the inner cell, for its modules.
  block(wing, 'slate', (31.6+spar)/2, 0, z, spar-31.6, 2*deep-2.4, .24);
}

function longerons(wing) {
  const aft = frames[B];
  // Passage for the crew from the hull to the transfer hull and the modules on
  // the way. It also joins the wing to the keel along its whole length.
  loft(wing, 'slate', [[aft-.5,29.4,0,2.4,3.4,.7], [wall,29.4,0,2.4,3.4,.7]]);
  for (let z = aft+2.9, i = 0; z < wall; z += 5.75, i++) {
    loft(wing, 'steel', [[z-.3,29.4,0,2.65,3.65,.8], [z+.3,29.4,0,2.65,3.65,.8]]);
    if (i % 3 === 1) block(wing, 'lamp', 31.85, 1.3, z+2.9, .1, .3, 1.8);
  }
  for (const s of sides) {
    girder(wing, [shoulder,s*deep,aft], [shoulder,s*deep,wall], 1.1, 1.3);
    girder(wing, [spar,s*deep,frames[0]], [spar,s*deep,wall], 1.4, 1.3);
    girder(wing, [knee,s*deep,aft], [knee,s*deep,wall], 1.5, 1.4);
    // The end bay is raked, to stay clear of the ship's name.
    girder(wing, [28.6,s*7.8,aft], [spar-.4,s*deep,frames[0]+.2], 1, 1.1);
    for (const x of [spar, knee]) beam(wing, 'steel', [x,s*shelf,aft], [x,s*shelf,wall], .7, .9);
    // The rim is the likeliest part to be hit, so it is a box under flush armor.
    beam(wing, 'slate', [rim,s*low,aft], [rim,s*low,wall], 1.3, 1.7);
    for (let i = B; i < frames.length-1; i++) {
      const [a, b] = [i === B ? frames[i]+.7 : frames[i]+.1, i === H ? wall-.4 : frames[i+1]-.1];
      slab(wing, 'plate', [[rim+.65,s*(low-.8),a], [rim+.65,s*(low+.8),a], [rim+.65,s*(low+.8),b], [rim+.65,s*(low-.8),b]], [1,0,0], armor, .1, .1);
      slab(wing, 'plate', [[rim-.6,s*(low+.85),a], [rim+.6,s*(low+.85),a], [rim+.6,s*(low+.85),b], [rim-.6,s*(low+.85),b]], [0,s,0], armor, .1, .1);
    }
  }
}

// Shear webs stand in the spar. Diagonals close the other faces. Along the rim
// they come together at each frame, so every bay is an arrow toward the bow.
function bracing(wing) {
  for (let i = B; i <= H; i++) {
    const [a, b] = [frames[i], frames[i+1]], [p, q] = i % 2 ? [a, b] : [b, a];
    for (const s of sides) {
      if (i !== C) beam(wing, 'steel', [rim,s*(low-.4),a], [rim,s*.3,b], .9, .9);
      if (i > C) {
        slab(wing, 'slate', [[spar-.2,s*(shelf+.3),a+.7], [spar-.2,s*(deep-.5),a+.7], [spar-.2,s*(deep-.5),b-.7], [spar-.2,s*(shelf+.3),b-.7]], [1,0,0], .3, .1, .1);
        for (const d of [.33, .67]) block(wing, 'steel', spar, s*(shelf+deep)/2, a+(b-a)*d, .7, deep-shelf-1, .3);
      }
      beam(wing, 'slate', [shoulder,s*deep,p], [spar,s*deep,q], .55, .55);
      if (![C, D, G].includes(i)) beam(wing, 'steel', [knee+.4,s*(deep-.3),p], [rim-.3,s*(low+.2),q], .75, .75);
      if ([B, G, H].includes(i)) beam(wing, 'slate', [spar,s*deep,q], [knee,s*deep,p], .6, .6);
    }
    if (i < H && i !== C) gusset(wing, rim+.6, 0, b, [1,0,0], arrow);
  }
}

// ---- The after corner ----

// A solid box closes the turn-in. It ties the outer longerons together, and
// takes the first knock when another ship swings against the wing.
function corner(wing) {
  const fore = frames[B]+.65, back = stern+armor, top = deep+.45, y0 = 7.7;
  // The body lies inside the outline by the depth of its armor.
  const run = full-edge(stern), rise = bend-stern, inside = armor*Math.hypot(run, rise)/rise;
  const b = [edge(back)-inside, back], c = [full-armor, bend+(inside-armor)*rise/run];
  const low = [[50,back], b, c, [c[0],fore], [56,fore]];
  const high = low.map(([x, z], i) => [i%4 ? x-slant : x, z]);
  for (const s of sides) {
    tier(wing, 'slate', s, 0, low, y0);
    tier(wing, 'slate', s, y0, low, top, high);
    const at = ([x, z], y) => [x, s*y, z];
    const d = low[3], [h0, h1, h2, h3, h4] = high;
    const inset = ([x, z], dx, dz) => [x+dx, z+dz];
    // Armor on the faces that look outboard, in the pattern of the front.
    plate(wing, 'plate', [at(inset(b,.1,.05),y0), at(inset(c,-.05,-.1),y0), at(inset(h2,0,-.1),top), at(inset(h1,.05,.05),top)], [.5,s,-.6]);
    plate(wing, 'plate', [at(inset(c,0,.1),y0), at(inset(d,0,-.1),y0), at(inset(h3,0,-.1),top), at(inset(h2,0,.1),top)], [1,s,0]);
    plate(wing, 'plate', [at(inset(b,.1,.05),1.5), at(inset(c,-.05,-.1),1.5), at(inset(c,-.05,-.1),y0-.1), at(inset(b,.1,.05),y0-.1)], [.6,0,-.8]);
    slab(wing, 'plate', [at(inset(h0,.1,.1),top), at(inset(h1,-.05,.1),top), at(inset(h2,-.1,-.05),top), at(inset(h3,-.1,-.05),top), at(inset(h4,.1,-.05),top)], [0,s,0], armor, .1, .1);
    // Rubbing pads on the side that faces a ship at the dock.
    slab(wing, 'oxide', [at(inset(c,0,.1),.05), at(inset(d,0,-.1),.05), at(inset(d,0,-.1),y0-.1), at(inset(c,0,.1),y0-.1)], [1,0,0], .12, .05, .1);
    for (const h of [1.35, 3.85, 6.35]) block(wing, 'black', 69.92, s*h, (c[1]+fore)/2, .5, 2.1, 3.2);
    // The cover of a locker for mooring lines closes the end, with armor outboard.
    const aft = (finish, ...points) => slab(wing, finish, points.map(([x, y]) => [x,s*y,back]), [0,0,-1], armor, .1, .1);
    aft('slate', [50.1,.1], [54.4,.1], [54.4,top-1.2], [h1[0]-.1,top], [50.1,top]);
    aft('plate', [54.6,.1], [b[0]-.1,.1], [b[0]-.1,y0], [54.6,top-1.4]);
  }
  // Running lights lie in a dark channel, as at the front, beside a camera that
  // looks astern along the engines and any ship alongside.
  const face = new Group();
  face.position.set((b[0]+c[0])/2, 0, (b[1]+c[1])/2);
  face.rotation.y = Math.atan2(rise, -run);
  wing.add(face);
  block(face, 'black', 0, 0, 0, 12.2, 2.8, .1);
  for (const x of [-4, 4]) block(face, 'lamp', x, 0, .1, 3, .4, .14);
  for (const [finish, r, z] of [['edge',1.05,.1], ['black',.85,.2], ['ion',.36,.24]]) drum(face, finish, 0, 0, z, r, .3, 12);
}

// Coolant and power run through one armored duct, in lengths that lift off
// between frames.
function duct(wing) {
  const x = spar-3.4;
  for (let i = C; i <= H; i++) {
    const [a, b] = i === H ? [frames[i]+.2, wall] : bay(i, .2);
    loft(wing, 'slate', [[a,x,0,1.8,1.3,.1], [b,x,0,1.8,1.3,.1]]);
    for (const s of sides) {
      slab(wing, 'plate', [[x-1.7,s*1.3,a+.1], [x+1.7,s*1.3,a+.1], [x+1.7,s*1.3,b-.1], [x-1.7,s*1.3,b-.1]], [0,s,0], armor, .1, .1);
      slab(wing, 'pale', [[x-1,s*1.6,a+1.4], [x+1,s*1.6,a+1.4], [x+1,s*1.6,b-1.4], [x-1,s*1.6,b-1.4]], [0,s,0], .16, .08, .1);
    }
  }
}

// A closed module in the inner cell of bay `i`, off the crew passage. `face`
// says what looks out of the wing, as rows of fittings from inboard to outboard,
// each listed aft to fore.
function pod(wing, i, s, face = [], { reach = 44.6, base = 'slate', trim = 'steel' } = {}) {
  const [z0, z1] = bay(i), y = s*6.3, h = 3.7, x0 = 33.6;
  const x = (x0+reach)/2, w = (reach-x0)/2, c = Math.min(w, h)*.24;
  loft(wing, base, [[z0,x,y,w-c,h-c,c*.6], [z0+c,x,y,w,h,c], [z1-c,x,y,w,h,c], [z1,x,y,w-c,h-c,c*.6]]);
  block(wing, 'steel', 32.7, s*3.6, (z0+z1)/2, 2.4, 1.8, 2.4);
  const l = (z1-z0)/2-c;
  for (const d of [-1, 0, 1]) {
    const z = (z0+z1)/2 + d*(l-.35);
    loft(wing, trim, [[z-.25,x,y,w+.2,h+.2,c], [z+.25,x,y,w+.2,h+.2,c]]);
  }
  // Shield panels on both flanks between the bands.
  for (const d of sides) for (const k of [0, 1]) {
    const z = (z0+z1)/2 + (k-1)*(l-.35), [a, b] = [z+.35, z+l-.7], at = (t, n) => [x+d*w,y+t*(h-c-.2),n];
    slab(wing, (k+(d>0)) % 2 ? 'steel' : 'slate', [at(-1,a), at(1,a), at(1,b), at(-1,b)], [d,0,0], .14, .06, .1);
  }
  face.forEach((row, j) => row.forEach((kind, k) => {
    const wide = 2*(w-c)/face.length;
    fit(seat(wing, x+(j-(face.length-1)/2)*wide, y+s*(h-.1), z0+c+(k+.5)*2*l/row.length, flat(s)), kind, wide-.3, 2*l/row.length-.9, j+k);
  }));
}

function pods(wing) {
  // Shelter for the work party beside the racks, and control room for the lift.
  pod(wing, H, 1, [['hatch','panel'], ['panel','unit']]);
  pod(wing, H, -1, [['panel','hatch'], ['unit','panel']]);
  // Drones that repair the frame and the hull leave through round doors. Their
  // fuel and gas are filled from outside.
  pod(wing, G, 1, [['hatch','hatch']], { reach: 41, base: 'steel', trim: 'oxide' });
  pod(wing, G, -1, [['panel','port']], { reach: 41 });
  // Spare parts for the frame.
  pod(wing, F, 1, [], { base: 'steel' });
  // Pumps for the radiators. Each face has its own, so one hit can't stop both.
  for (const s of sides) pod(wing, E, s);
  // Batteries keep the jets and the lift working if the duct is cut.
  pod(wing, D, -1, [], { base: 'steel' });
}

// One floor is closed from the spar to the rim, and stiffens the frame against
// twisting. It is the workshop at the foot of the lift. Missiles, drones and
// jets are checked and mended here out of the vacuum.
function workshop(wing) {
  const [a, b] = bay(C, .5), x0 = spar-.2, y = 10.8, out = 69.1, y1 = 6.5;
  const section = [[x0,-y], [62.9,-y], [out,-y1], [out,y1], [62.9,y], [x0,y]];
  prism(wing, 'slate', [a, b].map(z => section.map(([x, y]) => [x, y, z])));
  const l = (b-a)/2-.35, at = k => (a+b)/2 + (k-.5)*(l+.3);
  for (const k of [0, 1]) {
    for (const s of sides) {
      for (const [j, kind] of [k ? 'shield' : 'unit', k ? 'hatch' : 'panel', 'shield'].entries()) {
        fit(seat(wing, 49.4+j*5.2, s*y, at(k), flat(s)), kind, 5, l, j+k);
      }
      fit(seat(wing, 66.1, s*(y+y1)/2, at(k), slope(s)), 'shield', 5.6, l, k+(s>0));
    }
  }
  // A side door takes in what is too big for the lift.
  fit(seat(wing, out-.25, 0, (a+b)/2, -Math.PI/2), 'door', 11.8, b-a-.3);
}

// Radiators lie flush in both faces and look at open space, ahead of the engines
// and outboard of their struts. Covered headers join the panels into one bank.
function radiators(wing) {
  const [x0, x1] = [spar+.9, knee-.9], mid = (x0+x1)/2;
  for (const s of sides) {
    for (const i of [D, E, F]) {
      const [a, b] = bay(i, .7);
      for (const [p, q] of [[x0,mid-.3], [mid+.3,x1]]) {
        fit(seat(wing, (p+q)/2, s*(height.frame-1.35), (a+b)/2, flat(s)), 'radiator', q-p, b-a);
      }
    }
    beam(wing, 'plate', [mid,s*(deep+.3),frames[D]+.4], [mid,s*(deep+.3),frames[G]-.4], 1, .9);
    // Covered trunk from the pumps.
    beam(wing, 'plate', [44,s*9.95,169.75], [mid+.5,s*9.95,169.75], 1.8, 2.1);
  }
}

// ---- Cargo ----

// Standard container, 3.2 m square. It stands on one deck and locks under the
// next. Red orange ends mean ammunition.
const box = { half: 1.6, long: 9.4 };
function container(parent, x, y, z, finish, ends = 'edge') {
  const { half: r, long } = box, band = (paint, at, l, d) =>
    loft(parent, paint, [[at-l/2,x,y,r+d,r+d,.14], [at+l/2,x,y,r+d,r+d,.14]]);
  band(finish, z, long, 0);
  for (const s of sides) band(ends, z+s*(long/2-.2), .5, .06);
  for (let i = -2; i <= 2; i++) band(finish, z+i*1.6, .7, .09);
  for (const s of sides) block(parent, 'cream', x-.5, y+s*(r+.06), z+3.2, 1.3, .12, .7);
}

// Racks beside the transfer hull hold what waits to go aboard or across.
function racks(wing) {
  const paint = ['pale','weave','steel','plate'];
  for (const [i, s, load] of [[H,1,'1111'], [H,-1,'1121'], [G,1,'1200'], [G,-1,'1110']]) {
    const [a, b] = bay(i, .55), z = (a+b)/2;
    for (const d of [-2.4, 2.4]) beam(wing, 'steel', [spar+.3,s*6.95,z+d], [knee-.3,s*6.95,z+d], .5, .5);
    [...load].forEach((full, j) => {
      const x = 49.2 + j*3.8, y = s*8.95;
      if (!+full) return;
      container(wing, x, y, z, paint[(j+i+(s>0))%4], full === '2' ? 'oxide' : 'edge');
      // Straps to the cradle.
      for (const d of [-2.4, 2.4]) loft(wing, 'black', [[z+d-.16,x,y,1.78,1.78,.14], [z+d+.16,x,y,1.78,1.78,.14]]);
    });
  }
}

// The lift runs from a door in the transfer hull past the racks to the workshop.
// Under thrust it climbs and descends like any lift in the ship.
function lift(wing) {
  const from = frames[D]-.4, half = 2.5;
  for (const s of sides) {
    beam(wing, 'edge', [lane+s*half,0,from], [lane+s*half,0,wall], .45, .8);
    for (let i = D; i < frames.length; i++) {
      const x = s > 0 ? knee : post;
      beam(wing, 'steel', [x,0,frames[i]], [lane+s*half,0,frames[i]], .7, 1.1, [0,0,1]);
    }
  }
  const z = 186.2;
  block(wing, 'steel', lane, 0, z-.3, 4.4, 4.2, .6);
  for (const s of sides) block(wing, 'edge', lane+s*2, 0, z+1.6, .4, 1.8, 3.2);
  container(wing, lane, 0, z+box.long/2, 'pale');
  // A door at each end, into the workshop and the transfer hull.
  for (const [at, out] of [[from-.1, 1], [dock.aft, -1]]) for (const s of sides) {
    block(wing, 'steel', lane+s*2.8, 0, at+out*.3, .6, 6.2, .9);
    block(wing, 'steel', lane, s*2.8, at+out*.3, 5, .6, .9);
    block(wing, 'plate', lane+s*1.25, 0, at+out*.1, 2.4, 5, .4);
  }
}

// ---- Along the rim ----

// Jets at the rim roll the ship with the longest arm she has. They fire square
// to the wing, far enough ahead of the engine struts to miss them widely. Each
// housing holds its own tank, so no feed crosses the frame.
function rollJets(wing) {
  const [a, b] = bay(G, 1.1), x = 66.9, z = (a+b)/2;
  for (const s of sides) {
    loft(wing, 'slate', [[a,x,s*8.8,2,2,.6], [a+.8,x,s*8.8,2.7,2.45,.6], [b-.8,x,s*8.8,2.7,2.45,.6], [b,x,s*8.8,2,2,.6]]);
    fit(seat(wing, x, s*11.1, z, flat(s)), 'jets', 5.2, 8);
  }
}

// Decoys leave at a slant, clear of the engines that they protect.
function decoys(wing) {
  const [a, b] = bay(D, .8);
  for (const s of sides) {
    const tray = seat(wing, (knee+rim)/2, s*(deep+low)/2, (a+b)/2, slope(s));
    block(tray, 'slate', 0, -.3, 0, 5.4, 1.4, b-a);
    fit(tray, 'decoys', 5.2, b-a-.3);
  }
}

export function addFrame(wing) {
  for (let i = 0; i < frames.length; i++) ring(wing, i);
  longerons(wing);
  bracing(wing);
  corner(wing);
  duct(wing);
  pods(wing);
  workshop(wing);
  radiators(wing);
  racks(wing);
  lift(wing);
  rollJets(wing);
  decoys(wing);
}
