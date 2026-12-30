import { forwardY, forwardZ, raisedY, raisedZ, ventralY, ventralZ } from './stations.mjs';
import { Group } from 'three';
import { block, drum, loft } from './forms.mjs';
import { fit } from './machinery.mjs';
import { beam, prism, slab } from './plating.mjs';

const sides = [-1, 1];

export const gunHeight = 5.2;
export const gunSpacing = 9;
export const muzzleZ = 26;

// A gun of Hyperion's pattern, about two fifths of the size. Two swept rails
// frame an open slot, and the ribs along it clamp the conductors apart.
// Station, inner and outer height of a rail, and half its width.
const sweep = [[1.6,.78,3.2,1.8], [9,.72,2.9,1.72], [17.5,.66,2.42,1.46], [24.5,.62,2.06,1.24]];
function profile(z) {
  let i = 1;
  while (i < sweep.length-1 && sweep[i][0] < z) i++;
  const [a, b] = [sweep[i-1], sweep[i]], t = (z-a[0]) / (b[0]-a[0]);
  return a.map((n, k) => n + (b[k]-n)*t).slice(1);
}

// A length of armored shroud over one rail. The joints rake forward toward
// the slot and wrap around both beveled edges.
function shroud(gun, finish, s, from, to, grow = 0, rake = .55) {
  const cuts = [from, ...sweep.map(([z]) => z).filter(z => z > from+1 && z < to-1), to];
  prism(gun, finish, cuts.map(z => {
    const [inner, outer, w] = profile(z), c = .42;
    const ring = [
      [-w-grow, inner], [w+grow, inner], [w+grow, outer-c+grow], [w-c+grow, outer+grow], [-w+c-grow, outer+grow], [-w-grow, outer-c+grow],
    ].map(([x, y]) => [x, s*y, z + (z === from && from < 2 || z === to && to > 24 ? 0 : rake*(outer-y))]);
    return s > 0 ? ring : ring.reverse();
  }));
}

export function railgun(gun) {
  // Breech and receiver, with the trunnion block at the pivot.
  loft(gun, 'slate', [
    [-7.2, 0, 0, 1.3, 1.5, .4], [-6.2, 0, 0, 1.75, 2.6, .6], [-2.6, 0, 0, 1.85, 3.1, .7],
    [1.8, 0, 0, 1.85, 3.2, .7],
  ]);
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      for (const t of sides) block(gun, 'black', s*1.86, t*1.5, -5.6+i*.95, .16, 1, .42);
    }
    slab(gun, 'plate', [[s*1.85,-2.2,-2], [s*1.85,-2.2,1.4], [s*1.85,2.2,1.4], [s*1.85,2.2,-2]], [s,0,0], .22, .1, .1);
  }

  // The rails carry the current. Their armor stands clear of the slot.
  loft(gun, 'black', [[1.6, 0, 0, 1.15, 1.3, .1], [24.4, 0, 0, .95, 1.1, .1]]);
  for (const s of sides) {
    for (const [from, to] of [[1.6,13.4], [13.62,17.9], [18.12,24.5]]) shroud(gun, 'plate', s, from, to);
    // Bright rims down both outer edges, and vents over the hot end.
    for (const t of sides) {
      for (let i = 1; i < sweep.length; i++) {
        const [a, b] = [sweep[i-1][0], sweep[i][0]], [p, q] = [profile(a), profile(b)];
        const edge = ([, outer, w], z) => [[w-.3,outer+.02], [w+.05,outer-.4], [w-.06,outer-.52], [w-.42,outer-.08]].map(([x, y]) => [t*x, s*y, z]);
        const rings = [edge(p, a+.05), edge(q, b-.05)];
        prism(gun, 'edge', s*t > 0 ? rings.map(r => [...r].reverse()) : rings);
      }
      for (const z of [4.1, 6.6]) {
        block(gun, 'black', t*1.73, s*1.32, z, .14, .72, 2.1);
        for (let i = 0; i < 5; i++) block(gun, 'steel', t*1.79, s*1.32, z-.84+i*.42, .12, .7, .16);
      }
    }
    // Conductor faces inside the slot.
    block(gun, 'edge', 0, s*.7, 13.2, 1.9, .16, 22.4);
  }
  for (let i = 0; i < 21; i++) {
    const z = 3.4 + i*1.02, w = profile(z)[2];
    block(gun, 'steel', 0, 0, z, 2*w-.5, 1.16, .34);
    for (const s of sides) block(gun, 'edge', s*(w-.25), 0, z, .1, 1, .2);
  }

  // Squared tips with bright lips at the corners. The bore between is open.
  for (const s of sides) {
    loft(gun, 'slate', [[24.4,0,s*1.36,1.32,.84,.16], [25.7,0,s*1.36,1.32,.84,.16], [muzzleZ,0,s*1.36,1.18,.7,.12]]);
    for (const t of sides) {
      for (const y of [.92, 1.8]) block(gun, 'edge', t*1.36, s*y, 25.1, .24, .5, 1.1);
    }
  }
  // Clamped cover over the feed, on the outboard side of the breech.
  for (const s of sides) {
    drum(gun, 'steel', s*1.75, 0, 3.4, .5, 2.6, 8, .3);
    for (const z of [2.3, 3.4]) block(gun, 'edge', s*1.9, 0, z, .5, 1.5, .3);
  }
}

// Acheron's fixed load spreaders stay with the hull when the mount turns.
// The feet key into the deck, and a single flat cap carries the whole bearing.
export function turretPedestal(deck, deckY, seatY, z) {
  const section = (y, x, d, cut) => [
    [-x+cut,y,z+d], [x-cut,y,z+d], [x,y,z+d-cut], [x,y,z-d+cut],
    [x-cut,y,z-d], [-x+cut,y,z-d], [-x,y,z-d+cut], [-x,y,z+d-cut],
  ];
  const foot = section(deckY+.1, 12.2, 10.5, 4.8);
  const crown = section(seatY-.5, 9.5, 9.4, 3.8);
  prism(deck, 'slate', [section(deckY-.25, 12.2, 10.5, 4.8), foot, crown]);
  slab(deck, 'steel', crown, [0,1,0], .5, .22, .12);

  // Separate armor sheets on the rake, with a red orange rib amidships
  // on each broad cheek and a lighter plate over each clipped corner.
  for (let i = 0; i < foot.length; i++) {
    const j = (i+1) % foot.length;
    const at = (rim, u) => rim[i].map((a, k) => a + (rim[j][k]-a)*u);
    const out = [foot[i][2]-foot[j][2], 0, foot[j][0]-foot[i][0]];
    const sheet = (finish, a, b) => slab(deck, finish, [
      at(foot,a), at(foot,b), at(crown,b), at(crown,a),
    ], out, .28, .1, .12);
    if (i % 4 === 2) {
      sheet('plate', .02, .45);
      sheet('oxide', .47, .53);
      sheet('plate', .55, .98);
    } else sheet(i % 2 ? 'pale' : 'plate', .02, .98);
  }
}

export function barbette(turret) {
  // The lower flange beds into the deck. A dark race leaves a shadow
  // line under the rotating armor even when the sun is low.
  function ring(finish, y, radius, height, top = radius) {
    drum(turret, finish, 0, y, 0, radius, height, 24, top).rotation.x = -Math.PI / 2;
  }
  ring('steel', .3, 8, .85, 7.65);
  ring('oxide', .75, 7.68, .29, 7.58);
  ring('black', 1.2, 7.1, .78);
  ring('plate', 1.65, 7.46, .5, 7.8);
}

// The guns elevate on one shaft, between a center frame and two cheeks.
function cradle(turret) {
  loft(turret, 'steel', [[-7.4,0,2.05,7.5,.35,.2], [4.4,0,2.05,7.5,.35,.2], [6.4,0,2.05,5.6,.35,.2]]);
  loft(turret, 'slate', [[-7.4,0,4.7,2.35,2.9,.7], [1.6,0,4.7,2.35,2.9,.7], [4.8,0,3.4,2.1,1.6,.6]]);
  slab(turret, 'plate', [[-2.2,7.6,-7], [2.2,7.6,-7], [2.2,7.6,1.4], [-2.2,7.6,1.4]], [0,1,0], .3, .1);
  slab(turret, 'plate', [[-2,7.4,1.9], [2,7.4,1.9], [1.8,5,4.7], [-1.8,5,4.7]], [0,.7,1], .3, .1);
  // Gunnery sight, between the rails and below them.
  block(turret, 'steel', 0, 8.3, -1.6, 2.4, .9, 3);
  block(turret, 'black', 0, 8.35, -.05, 1.9, .6, .14);
  block(turret, 'lamp', -.4, 8.35, .05, .7, .28, .06);
  block(turret, 'hot', .55, 8.35, .05, .24, .28, .06);
  for (const s of sides) {
    slab(turret, 'plate', [[s*6.75,2.2,-5.4], [s*6.75,2.2,3.6], [s*6.75,5.6,3.2], [s*6.75,7.6,1.4], [s*6.75,7.6,-5.4]], [s,0,0], .5, .16, .25);
    for (const [finish, x, r] of [['steel',7.3,1.95], ['oxide',7.55,1.6], ['edge',7.8,1.15]]) {
      drum(turret, finish, s*x, gunHeight, 0, r, .42, 14).rotation.y = s*Math.PI/2;
    }
  }
}

// The ready rounds ride behind the guns, as on a battle tank. A wall splits the
// bay so that each gun has its own rounds and capacitors behind blast doors.
// A hit vents through the roof, which always faces away from the hull.
const bustle = { fore: -7.5, waist: -15.4, aft: -19.4 };
function ammunition(turret) {
  const { fore, waist, aft } = bustle;
  loft(turret, 'slate', [[aft,0,5.5,5.9,1.8,.7], [waist,0,5.3,7.4,2.9,.9], [fore,0,5.2,7.4,3.15,.9]]);
  const roof = z => z < waist ? 7.3 + .9*(z-aft)/(waist-aft) : 8.2 + .15*(z-waist)/(fore-waist);
  const wide = z => (z < waist ? 5.9 + 1.5*(z-aft)/(waist-aft) : 7.4) - .9;
  for (const s of sides) {
    // Armored flanks, in two layers like the hull's.
    slab(turret, 'plate', [[s*7.4,3.4,waist+.1], [s*7.4,3.2,fore-.1], [s*7.4,7.3,fore-.1], [s*7.4,7.2,waist+.1]], [s,0,0], .3, .1);
    slab(turret, 'plate', [[s*5.9,4.6,aft+.1], [s*7.4,3.5,waist-.1], [s*7.4,7.1,waist-.1], [s*5.9,6.5,aft+.1]], [s,0,-.4], .3, .1);
    slab(turret, 'pale', [[s*7.7,3.9,waist+.8], [s*7.7,3.8,-11], [s*7.7,4.8,-9], [s*7.7,6.8,-9], [s*7.7,6.7,waist+.8]], [s,0,0], .2, .1, .1);
    // Blow-off panels: two to a side, a step below the red orange rib.
    for (const [a, b] of [[aft+.4, waist-.25], [waist+.35, fore-.9]]) {
      const at = (x, z, up = 0) => [s*x, roof(z)+up, z];
      slab(turret, 'black', [at(.35,a-.15), at(wide(a)+.1,a-.15), at(wide(b)+.1,b+.15), at(.35,b+.15)], [0,1,0], .12, .04, .1);
      slab(turret, 'steel', [at(.55,a), at(wide(a)-.1,a), at(wide(b)-.1,b), at(.55,b)], [0,1,0], .36, .12, .1);
      if (b > waist) slab(turret, 'slate', [at(1.5,a+1.2,.36), at(5.2,a+1.2,.36), at(5.2,b-2.4,.36), at(3.8,b-.9,.36), at(1.5,b-.9,.36)], [0,1,0], .16, .08, .1);
    }
    // The blast doors stand just behind each breech.
    block(turret, 'black', s*4.5, gunHeight, fore+.12, 4.2, 4.6, .3);
    block(turret, 'oxide', s*2.55, gunHeight, fore+.2, .3, 4.4, .3);
  }
  // The dividing wall shows on the roof as a red orange rib.
  prism(turret, 'oxide', [aft, waist, fore].map(z => [[-.28,roof(z)-.2,z], [.28,roof(z)-.2,z], [.28,roof(z)+.45,z], [-.28,roof(z)+.45,z]]));
  // Capacitor cooling on the stern face.
  for (const s of sides) {
    const bay = new Group();
    bay.position.set(s*2.8, 5.5, aft+.1);
    bay.rotation.x = -Math.PI/2;
    turret.add(bay);
    fit(bay, 'radiator', 4.8, 2.8);
  }
}

// The traverse ring turns with the mount, above the fixed pedestal. A pair
// of exposed teeth sits under each shoe, with index marks at the quarters.
function traverseRing(turret) {
  const pitch = Math.PI/8;
  const segment = (finish, a, r, y, w, h, d) => {
    block(turret, finish, r*Math.sin(a), y, r*Math.cos(a), w, h, d).rotation.y = a;
  };
  for (let i = 0; i < 16; i++) {
    const angle = i*pitch;
    segment('steel', angle, 7.86, 1.61, 2.76, .4, 1.24);
    for (const s of sides) segment('edge', angle+s*pitch/4, 7.8, 1.15, .86, .46, 1.68);
    if (i % 4 === 0) segment('oxide', angle, 8.18, 1.63, .58, .48, .78);
  }
}

// The cage folds in at both ends, following the bustle and the raked
// cheeks. Each station gives z, half-width, sill, shoulder and roof x/y.
function turretCage(turret) {
  const { fore, waist, aft } = bustle;
  const tail = aft-1.36, crown = 9.5, lip = fore-.22;
  const frames = [
    [tail, 6.6, 3.9, 7.25, 5.95, 8.55],
    [waist, 9, 3.3, 7.9, 7.3, crown],
    [lip, 9, 3.3, 7.9, 7.3, crown],
    [1.5, 9, 3.3, 7.9, 7.3, crown],
    [3.8, 8.65, 3.3, 5.9, 7.3, 6.6],
  ];
  const bar = (a, b, size = .22, finish = 'steel') =>
    beam(turret, finish, a, b, size, size, a[0] === b[0] && a[2] === b[2] ? [0,0,1] : [0,1,0]);
  const across = (z, x, y, size) => bar([-x,y,z], [x,y,z], size, 'edge');

  // Each wide side screen has three fine horizontal slats between heavier
  // rails. The posts wrap up onto the chamfer and sit on short orange feet.
  for (const s of sides) {
    const panel = ([z, x, low, high, rim, roof]) => [
      ...[0,.25,.5,.75,1].map(t => [s*x, low+(high-low)*t, z]), [s*rim,roof,z],
    ];
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i-1], b = frames[i], from = panel(a), to = panel(b);
      from.forEach((p, j) => {
        if (j > 0 && j < 4) bar(p, to[j], .13, 'edge');
        else bar(p, to[j], .23);
      });
      const steps = Math.round((b[0]-a[0])/2.6);
      for (let n = i === 1 ? 0 : 1; n <= steps; n++) {
        const [p,,,, q, r] = panel(a.map((v, j) => v + (b[j]-v)*n/steps));
        bar(p, q, .18);
        bar(q, r, .18);
        if (n === steps || n === 0) {
          // Turn the end feet back onto the nearest cheek.
          const foot = n === 0 ? [s*5.7,4.9,aft+.6] : i === frames.length-1
            ? [s*7,4,2.45] : [s*6.9,4,p[2]];
          bar(p, foot, .32, 'oxide');
          block(turret, 'oxide', ...q, .34, .5, .34);
        }
      }
    }
  }

  // The radiator is recessed behind a matching screen on the transom.
  for (let i = 0; i <= 4; i++) across(tail, 6.6, 3.9+3.35*i/4, i === 0 || i === 4 ? .23 : .13);
  for (let i = -2; i <= 2; i++) bar([i*2.2,3.9,tail], [i*2.2,7.25,tail], .18);

  // Four open frames outline the individual blow-off panels. The center
  // member follows the dividing wall and the crossbar fits the roof seam.
  across(tail, 5.95, 8.55);
  across(waist, 7.3, crown);
  across(lip, 7.3, crown);
  bar([0,8.55,tail], [0,crown,waist], .24, 'oxide');
  bar([0,crown,waist], [0,crown,lip], .24, 'oxide');
  for (const z of [waist, lip]) bar([0,8.5,z], [0,crown,z]);

  // The canopy forks behind the gun pivots. A central hood covers the
  // sight while leaving both elevation slots and the sight itself open.
  const fork = -3.7;
  across(fork, 7.3, crown);
  for (const z of [-6.4, -5.05]) across(z, 7.3, crown, .14);
  for (const z of [-2.4, -1.1, .2, 1.5]) across(z, 2, crown, z === 1.5 ? .22 : .14);
  for (const s of sides) {
    for (const x of [1, 3.75, 5.55]) bar([s*x,crown,lip], [s*x,crown,x === 1 ? 1.5 : fork], .14);
    bar([s*2,crown,lip], [s*2,crown,1.5]);
    for (const z of [fork, 1.5]) bar([s*2,7.1,z], [s*2,crown,z], .2, 'oxide');
  }
}

export function addBattery(root) {
  const mount = new Group();
  barbette(mount);
  cradle(mount);
  ammunition(mount);
  for (const s of sides) {
    const gun = new Group();
    gun.position.set(s*gunSpacing/2, gunHeight, 0);
    mount.add(gun);
    railgun(gun);
  }

  const dorsal = mount.clone();
  traverseRing(dorsal);
  turretCage(dorsal);
  const stations = [['Dorsal 1', forwardY, forwardZ], ['Dorsal 2', raisedY, raisedZ], ['Ventral 1', ventralY, ventralZ]];
  for (const [name, y, z] of stations) {
    const turret = y > 0 ? dorsal.clone() : mount;
    turret.name = name;
    turret.position.set(0, y, z);
    if (y < 0) turret.rotation.z = Math.PI;
    root.add(turret);
  }
}
