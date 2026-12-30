import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';
import { block, drum, material } from './forms.mjs';
import { slab } from './plating.mjs';

// The light hull, everywhere the ships carry no armor. Frames stand on a thin
// pressure wall. Removable shield panels close most bays between them, and the
// rest hold equipment that has to work in, or be reached from, the open.

const sides = [-1, 1];

function quads(parent, finish, list) {
  const vertices = [];
  for (const [a, b, c, d, out] of list) {
    const u = b.map((n, i) => n-a[i]), v = c.map((n, i) => n-a[i]);
    const facing = (u[1]*v[2]-u[2]*v[1])*out[0] + (u[2]*v[0]-u[0]*v[2])*out[1] + (u[0]*v[1]-u[1]*v[0])*out[2];
    vertices.push(...(facing > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material(finish));
  parent.add(mesh);
  return mesh;
}

// A T-section frame. It follows the outline of a form from one [face, u] to
// another and is mitred at every knuckle. `lean` sweeps the far end forward.
export function hoop(hull, parent, z, [f0, u0], [f1, u1], options = {}) {
  const { high = 1.05, web = .45, cap = 1, flange = .3, lean = 0, finish = 'steel', edges = sides } = options;
  const route = [[f0, u0]];
  for (let f = f0+1; f <= f1; f++) route.push([f, 0]);
  route.push([f1, u1]);
  const normals = route.map(([f], i) => {
    const b = hull.normal(f, z);
    if (i === 0 || i === route.length-1) return b;
    const a = hull.normal(f-1, z), k = 1 + a[0]*b[0] + a[1]*b[1];
    return [(a[0]+b[0])/k, (a[1]+b[1])/k, 0];
  });
  const flat = route.map(([f, u]) => hull.at(f, u, z));
  const run = flat.map((p, i) => i ? Math.hypot(p[0]-flat[i-1][0], p[1]-flat[i-1][1]) : 0);
  const total = run.reduce((sum, n) => sum+n, 0);
  let gone = 0;
  const nodes = route.map(([f, u], i) => {
    gone += run[i];
    const at = z + lean*gone/total;
    return { at, base: hull.at(f, u, at), n: normals[i] };
  });
  for (const s of edges) {
    const point = (node, rise, dz) =>
      [s*(node.base[0]+node.n[0]*rise), node.base[1]+node.n[1]*rise, node.at+dz];
    for (const [paint, width, from, to] of [
      ['slate', web, -.5, high-flange+.05], [finish, cap, high-flange, high],
    ]) {
      const list = [];
      for (let i = 1; i < nodes.length; i++) {
        const [a, b] = [nodes[i-1], nodes[i]];
        const out = [s*(a.n[0]+b.n[0]), a.n[1]+b.n[1], 0];
        const h = width/2;
        list.push([point(a,to,-h), point(b,to,-h), point(b,to,h), point(a,to,h), out]);
        for (const d of sides) {
          list.push([point(a,from,d*h), point(b,from,d*h), point(b,to,d*h), point(a,to,d*h), [0,0,d]]);
        }
        if (paint !== 'slate') {
          list.push([point(a,from,-h), point(b,from,-h), point(b,from,h), point(a,from,h), out.map(n => -n)]);
        }
      }
      for (const [end, next] of [[nodes[0], nodes[1]], [nodes.at(-1), nodes.at(-2)]]) {
        const away = [s*(end.base[0]-next.base[0]), end.base[1]-next.base[1], 0];
        list.push([point(end,from,-width/2), point(end,to,-width/2), point(end,to,width/2), point(end,from,width/2), away]);
      }
      quads(parent, paint, list);
    }
  }
}

export function pipe(parent, finish, a, b, radius, facets = 6) {
  const d = b.map((n, i) => n-a[i]), length = Math.hypot(...d);
  const run = drum(parent, finish, ...a.map((n, i) => (n+b[i])/2), radius, length, facets);
  run.rotation.set(-Math.asin(d[1]/length), Math.atan2(d[0], d[2]), 0, 'YXZ');
  return run;
}

// Coolant mains, power and jet feeds never run bare. An armored raceway
// covers them, in lengths that lift off between frames.
export function raceway(hull, parent, face, [u0, u1], [z0, z1], count, options = {}) {
  const { rise = .75, edges = sides } = options;
  const pitch = (z1-z0)/count;
  for (let i = 0; i < count; i++) {
    const a = z0 + i*pitch + .15, b = a + pitch - .3;
    hull.plate(parent, 'plate', face, [[u0,a,rise], [u1,a,rise], [u1,b,rise], [u0,b,rise]], .3, .1, edges, rise);
  }
}

// Set up a local frame on a face: +X across it, +Y out of the hull, +Z fore.
export function seat(hull, parent, face, u, z, s) {
  const [nx, ny] = hull.normal(face, z);
  const a = hull.at(face, u, z-1), b = hull.at(face, u, z+1);
  const slope = ((b[0]-a[0])*nx + (b[1]-a[1])*ny) / 2;
  const [x, y] = hull.at(face, u, z);
  const mount = new Group(), bed = new Group();
  mount.position.set(s*x, y, z);
  mount.rotation.z = Math.atan2(-s*nx, ny);
  bed.rotation.x = -Math.atan(slope);
  mount.add(bed);
  parent.add(mount);
  return bed;
}

// Each fitting fills a bay `w` across and `l` along. `s` is the side of the ship.
const plate = (bay, finish, w, l, y, depth, bevel = .3) => slab(bay, finish,
  [[-w/2,y,-l/2], [w/2,y,-l/2], [w/2,y,l/2], [-w/2,y,l/2]], [0,1,0], depth, bevel, .1);

function rail(bay, x, z, length) {
  block(bay, 'edge', x, 1.05, z, .16, .16, length);
  for (const d of sides) block(bay, 'edge', x, .75, z+d*length*.45, .16, .7, .16);
}

// Round fittings on a bay face straight out of the hull.
const disc = (bay, finish, x, y, z, r, h, top = r, facets = 12, open = false) => {
  const part = drum(bay, finish, x, y, z, r, h, facets, top, open);
  part.rotation.x = -Math.PI/2;
  return part;
};

const fittings = {
  // Micrometeorite shield, 40 cm deep over the pressure wall. The thin outer
  // sheets stand off a blanket of ceramic fabric and Kevlar, which shows along
  // the joints. Each panel lifts out between two frames.
  panel(bay, w, l, k) {
    block(bay, 'weave', 0, .2, 0, w*.97, .3, l*.97);
    plate(bay, k%3 ? 'slate' : 'steel', w*.93, l*.93, .28, .24, .2);
    if (k%2) plate(bay, k%3 ? 'steel' : 'slate', w*.6, l*.5, .5, .12, .1);
  },
  // The same shield with its outer sheet built up in two thin layers and a
  // cut corner. The blanket shows along the joints, as on the plain one.
  shield(bay, w, l, k) {
    const [base, top] = [['steel','pale'], ['slate','plate'], ['pale','slate'], ['plate','steel']][(k%4+4)%4];
    block(bay, 'weave', 0, .2, 0, w*.97, .3, l*.97);
    plate(bay, base, w*.94, l*.94, .28, .28, .16);
    const f = k%2 ? 1 : -1, x = w*.36, z = l*.36, c = Math.min(w, l)*.2;
    if (k%3) slab(bay, top, [[-x,.54,-z*f], [x*.3,.54,-z*f], [x*.3,.54,(z-c)*f], [x*.3-c,.54,z*f], [-x,.54,z*f]], [0,1,0], .18, .1, .1);
    else block(bay, 'black', 0, .58, 0, w*.72, .06, .22);
    if (k%3) block(bay, 'slate', w*.3, .62, 0, w*.16, .2, l*.5);
  },
  // Cable runs in an open tray: data and lighting, which the ship can spare.
  cables(bay, w, l, k) {
    block(bay, 'black', 0, .15, 0, w*.96, .3, l+1.4);
    const count = Math.max(4, Math.round(w/.62));
    for (let i = 0; i < count; i++) {
      const r = [.13,.2,.13,.16,.24][(i+k)%5], x = ((i+.5)/count-.5)*w*.84;
      drum(bay, ['steel','edge','slate','weave','edge','oxide','steel'][(i*2+k)%7], x, .3+r, 0, r, l+1.5, 6);
    }
    for (const z of [-.3, .3]) block(bay, 'slate', 0, .62, z*l, w*.92, .3, .34);
    if (k%2) {
      block(bay, 'steel', w*.18, .8, 0, w*.36, .7, l*.3);
      block(bay, 'lamp', w*.18, 1.17, l*.08, w*.12, .06, .2);
    }
  },
  // Air, water and fire gas between compartments, each with a valve inboard.
  // Coolant and propellant never come outside.
  pipes(bay, w, l, k) {
    block(bay, 'slate', 0, .15, 0, w*.96, .3, l+1.4);
    const lines = w > 4.6 ? [[-.3,.42,'steel'], [-.04,.3,'edge'], [.2,.3,'plate'], [.37,.22,'steel']] : [[-.24,.38,'steel'], [.08,.28,'edge'], [.31,.22,'plate']];
    lines.forEach(([u, r, paint], i) => {
      drum(bay, paint, u*w, .42+r, 0, r, l+1.5, 8);
      const z = ((i+k)%3-1)*l*.26;
      drum(bay, 'slate', u*w, .42+r, z, r*1.35, .5, 8);
      drum(bay, 'slate', u*w, .42+r, -z+l*.1, r*1.3, .3, 8);
    });
    if (k%2) {
      const [u, r] = lines[1];
      block(bay, 'steel', u*w, .6, 0, w*.26, 1.1, l*.22);
      disc(bay, 'oxide', u*w, 1.25, 0, Math.max(.3, r), .16, undefined, 8);
    }
  },
  // Equipment panel: a louvre, a cover plate and a junction box.
  unit(bay, w, l, k) {
    block(bay, 'black', 0, .2, 0, w*.98, .3, l*.98);
    const f = k%2 ? 1 : -1;
    const cover = new Group();
    cover.position.set(0, 0, f*l*.22);
    bay.add(cover);
    plate(cover, 'pale', w*.92, l*.46, .28, .32, .14);
    plate(cover, 'plate', w*.5, l*.26, .58, .16, .1);
    for (let i = 0; i < 4; i++) block(bay, 'steel', -w*.2, .5, f*(-l*.09-i*l*.095), w*.48, .34, l*.05).rotation.x = .5;
    block(bay, 'steel', w*.27, .55, -f*l*.24, w*.32, .7, l*.32);
    block(bay, 'black', w*.27, .92, -f*l*.24, w*.2, .06, l*.16);
  },
  // The same shield with its outer sheet in the fleet's red orange.
  tile(bay, w, l) {
    block(bay, 'black', 0, .2, 0, w*.99, .3, l*.99);
    plate(bay, 'oxide', w*.95, l*.95, .28, .28, .2);
  },
  // Crew access from outside, with handrails for suited work.
  hatch(bay, w, l, k) {
    fittings.panel(bay, w, l, k);
    const r = Math.min(w, l)*.27;
    for (const [finish, q, y] of [['black',r*1.22,.6], ['edge',r,.72], ['steel',r*.72,.84]]) disc(bay, finish, 0, y, 0, q, .22);
    for (const d of sides) rail(bay, d*w*.4, 0, l*.7);
  },
  // Capped couplings for CO₂, water and deuterium. The tanks are inside.
  port(bay, w, l, k) {
    fittings.panel(bay, w, l, k);
    block(bay, 'black', 0, .56, 0, w*.8, .14, l*.62);
    for (const x of [-.27, 0, .27]) {
      disc(bay, 'edge', x*w, .75, 0, Math.min(w*.12, l*.2), .5, undefined, 10);
      disc(bay, 'oxide', x*w, 1.05, 0, Math.min(w*.08, l*.14), .2, undefined, 10);
    }
  },
  // Emergency coolant dump, aimed clear of the hull.
  dump(bay, w, l, k) {
    fittings.panel(bay, w, l, k);
    const r = Math.min(w, l)*.2;
    for (const d of sides) {
      disc(bay, 'steel', 0, .9, d*l*.22, r, .9, r*1.3, 10, true);
      disc(bay, 'black', 0, .7, d*l*.22, r, .3, undefined, 10);
    }
    block(bay, 'oxide', 0, .58, 0, w*.8, .14, .28);
  },
  // Armored cover over an escape pod, one to each cabin deck.
  pod(bay, w, l) {
    plate(bay, 'oxide', w, l*.92, .1, .95, .15);
    const r = Math.min(w, l)*.4;
    disc(bay, 'black', 0, 1.05, 0, r*1.1, .06, undefined, 14);
    disc(bay, 'edge', 0, 1.07, 0, r, .08, undefined, 14);
    disc(bay, 'steel', 0, 1.09, 0, r*.84, .1, undefined, 14);
    for (const d of sides) block(bay, 'edge', d*w*.36, 1.07, 0, w*.09, .1, l*.5);
  },
  // Decoy tubes under blow-off caps, in an armored block.
  decoys(bay, w, l) {
    plate(bay, 'steel', w, l, .4, .5, .1);
    const across = Math.max(2, Math.round(w/1.7)), along = Math.max(2, Math.round(l/1.7));
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < along; j++) {
        const x = ((i+.5)/across-.5)*w*.84, z = ((j+.5)/along-.5)*l*.84;
        block(bay, 'black', x, .92, z, w*.84/across*.8, .1, l*.84/along*.8);
        block(bay, 'edge', x, .98, z, w*.84/across*.46, .1, l*.84/along*.46);
      }
    }
  },
  // Flat radiator, fed from behind the wall.
  radiator(bay, w, l) {
    block(bay, 'steel', 0, .4, 0, w*.94, .8, l*.94);
    block(bay, 'black', 0, .82, 0, w*.84, .1, l*.86);
    const fins = Math.max(5, Math.round(l/.62));
    for (let i = 0; i < fins; i++) block(bay, 'edge', 0, 1.02, ((i+.5)/fins-.5)*l*.84, w*.82, .42, .16);
  },
  // Loading door for a torpedo tube, split along its hinge line.
  door(bay, w, l) {
    block(bay, 'black', 0, .2, 0, w, .4, l);
    for (const d of sides) {
      const leaf = new Group();
      leaf.position.set(d*w*.245, 0, 0);
      bay.add(leaf);
      plate(leaf, 'plate', w*.46, l*.9, .3, .6, .3);
      plate(leaf, 'pale', w*.3, l*.62, .85, .35, .2);
    }
  },
  // Slots that let the launch gas out to the side.
  vents(bay, w, l) {
    block(bay, 'black', 0, .3, 0, w*.94, .6, l*.92);
    for (let i = 0; i < 7; i++) {
      block(bay, 'steel', 0, .9, ((i+.5)/7-.5)*l*.88, w*.88, .9, l*.055).rotation.x = .5;
    }
    for (const d of sides) block(bay, 'plate', d*w*.45, .7, 0, w*.06, 1.4, l*.94);
  },
  // Flat radio array for the second comms set, steered electronically.
  array(bay, w, l) {
    block(bay, 'steel', 0, .4, 0, w*.98, .8, l*.98);
    block(bay, 'black', 0, .82, 0, w*.92, .1, l*.92);
    const across = Math.max(2, Math.round(w/2.2)), along = Math.max(2, Math.round(l/2.2));
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < along; j++) {
        block(bay, 'slate', ((i+.5)/across-.5)*w*.9, .95, ((j+.5)/along-.5)*l*.9, w*.9/across-.24, .22, l*.9/along-.24);
      }
    }
  },
  // Four steering jets in an armored box.
  jets(bay, w, l) {
    plate(bay, 'steel', w, l, 0, .36, .1);
    block(bay, 'black', 0, .36, 0, w*.84, .16, l*.84);
    const r = Math.min(w, l)*.19;
    for (const x of sides) {
      for (const z of sides) {
        const at = [x*w*.21, .5, z*l*.21];
        drum(bay, 'edge', ...at, r*.8, .5, 12, r, true).rotation.x = -Math.PI/2;
        drum(bay, 'black', at[0], .48, at[2], r*.9, .1, 12).rotation.x = -Math.PI/2;
      }
    }
    block(bay, 'oxide', 0, .42, 0, w*.84, .08, .3);
  },
};
export const fit = (bay, kind, w, l, k = 0, s = 1) => fittings[kind](bay, w, l, k, s);

// Acheron's skin between the frames. Shield panels share it with
// equipment, and cable and pipe runs cross three bays at a time so that they lead somewhere.
export const mixed = (i, j = 0) => {
  const group = Math.floor(i/3) + 2*j, n = i % 3;
  return [n === 2 ? 'unit' : 'shield', 'cables', n === 1 ? 'panel' : 'shield', 'pipes'][group % 4];
};
// With every third bay still in red orange.
export const mixedTiles = (i, j = 0) => (i+j) % 3 === 0 ? 'tile' : mixed(i, j);

// Fit one item on a face of the hull and its twin on the opposite side.
export function mount(hull, parent, face, u, z, kind, w, l, { edges = sides, rise = 0, k = 1 } = {}) {
  for (const s of edges) {
    const bed = new Group();
    bed.position.y = rise;
    seat(hull, parent, face, u, z, s).add(bed);
    fit(bed, kind, w, l, k, s);
  }
}

// Fill the bays between frames, in one or two rows across a face. `plan`
// lists equipment by row and station. Shield panels close everything else.
export function outfit(hull, parent, face, rows, cuts, plan = [], options = {}) {
  const { lean = 0, edges = sides, rise = 0, margin = 1.3, skip = () => false, base = 'panel' } = options;
  for (let i = 1; i < cuts.length; i++) {
    const [aft, fore] = [cuts[i-1], cuts[i]];
    rows.forEach(([u0, u1], j) => {
      const z = (aft+fore)/2 + lean*(j+.5)/rows.length;
      if (skip(z)) return;
      const [kind = typeof base === 'function' ? base(i, j) : base] = Object.entries(plan[j] ?? {}).find(([, at]) =>
        at.some(n => n >= aft && n < fore)) ?? [];
      const w = Math.abs(u1-u0)*hull.span(face, z);
      for (const s of edges) fit(seat(hull, parent, face, (u0+u1)/2, z, s).translateY(rise), kind, w, fore-aft-margin, i+j, s);
    });
  }
}

// Armor, 30 cm thick and flush with whatever is next to it. `top` is the
// height of its face over the hull form. Plates butt edge to edge and hang on
// rails behind them, so nothing that holds them shows on the outside.
// Red orange tiles in a row, each about 6 m long, with a dark strap between.
export const tiles = (ua, ub, za, zb, gap = .3) => {
  const count = Math.max(1, Math.round((zb-za)/6)), pitch = (zb-za)/count;
  return Array.from({ length: count }, (_, i) => [ua, ub, za+i*pitch+gap, za+(i+1)*pitch-gap, 'oxide']);
};

export function belt(hull, parent, face, strips, options = {}) {
  const { top = .3, edges = sides, layers = true } = options;
  strips.forEach(([ua, ub, za, zb, finish = 'plate', style], i) => {
    const turn = Math.sign(ub-ua), span = hull.span(face, (za+zb)/2);
    const a = ua + .11/span*turn, b = ub - .11/span*turn, z0 = za+.11, z1 = zb-.11;
    hull.plate(parent, finish, face, [[a, z0, top-.3], [b, z0, top-.3], [b, z1, top-.3], [a, z1, top-.3]],
      .3, .1, edges, top+.1);
    if (layers) develop(hull, parent, face, [ua, ub, za, zb, finish], style ?? i+face, { top, edges });
  });
}

// One more plate on top of a face, with corners clipped by `cut` metres in the
// order aft-near, aft-far, fore-far, fore-near. "Near" is the side of `ua`.
export function overlay(hull, parent, face, [ua, ub, za, zb], options = {}) {
  const { top = .3, depth = .26, finish = 'plate', edges = sides, cut = [0,0,0,0] } = options;
  const turn = Math.sign(ub-ua), across = (n, z) => turn*n/hull.span(face, z);
  const [c0, c1, c2, c3] = cut;
  const outline = [
    ...c0 ? [[ua, za+c0], [ua+across(c0,za), za]] : [[ua, za]],
    ...c1 ? [[ub-across(c1,za), za], [ub, za+c1]] : [[ub, za]],
    ...c2 ? [[ub, zb-c2], [ub-across(c2,zb), zb]] : [[ub, zb]],
    ...c3 ? [[ua+across(c3,zb), zb], [ua, zb-c3]] : [[ua, zb]],
  ];
  hull.plate(parent, finish, face, outline.map(([u, z]) => [u, z, top]), depth, .13, edges, .12);
}

// Second and third layers over the big plates. Each stands a step in from the
// joints below, so the seams never line up and a hit has to cross two of them.
// Style 0 to 3 varies the cut, 4 is one smooth plate to paint on, -1 adds none.
export function develop(hull, parent, face, [ua, ub, za, zb, finish], k, { top = .3, edges = sides } = {}) {
  const span = hull.span(face, (za+zb)/2), width = Math.abs(ub-ua)*span, length = zb-za;
  if (k < 0 || width < 2.8 || length < 7) return;
  const m = Math.min(.85, width*.14), at = f => ua + (ub-ua)*(m + f*(width-2*m))/width;
  const zAt = f => za + m + f*(length-2*m);
  const c = Math.min(width*.34, length*.26, 3.2), second = finish === 'oxide' ? 'oxide' : 'pale';
  const put = (u0, u1, f0, f1, cut, paint, level = 0) => overlay(hull, parent, face,
    [at(u0), at(u1), zAt(f0), zAt(f1)], { top: top+level*.26, finish: paint, edges, cut });
  const gap = .4/(length-2*m), slot = .4/(width-2*m);
  if (k === 4) {
    put(0, 1, 0, 1, [c*.5,0,c*.5,0], finish);
  } else if (k % 4 === 0) {
    put(0, 1, 0, .62-gap, [c*.4,0,0,0], finish);
    put(0, 1, .62, 1, [0,0,c,c*.4], second);
  } else if (k % 4 === 1) {
    put(0, 1, 0, 1, [0,c,c,0], second);
    if (width > 4) put(.14, .72, .16, .7, [c*.5,0,c*.7,0], finish, 1);
  } else if (k % 4 === 2) {
    put(0, .6-slot, 0, 1, [0,0,c*.4,c*.7], finish);
    put(.6, 1, 0, .78, [0,0,c*.7,0], second);
  } else {
    put(0, 1, 0, .3-gap, [0,c*.6,0,0], second);
    put(0, 1, .3, 1, [0,0,0,c], finish);
    if (width > 4) put(.34, .9, .42, .9, [c*.5,0,0,c*.5], finish, 1);
  }
}

// Laser head for the main comms set. It trains all round and stays stowed
// facing aft, so the telescope never looks along the ship's own guns.
export function laserHead(parent, y, z) {
  const base = new Group();
  base.position.set(0, y, z);
  parent.add(base);
  disc(base, 'steel', 0, .5, 0, 5, 1.6, 4.4, 16);
  disc(base, 'oxide', 0, 1.4, 0, 4.5, .3, undefined, 16);
  disc(base, 'slate', 0, 1.9, 0, 3.8, .9, 3.4, 16);
  for (const s of sides) slab(base, 'plate', [[s*2.6,2,-2.4], [s*2.6,2,2.2], [s*2.6,6,1.2], [s*2.6,6,-1.4]], [s,0,0], .8, .25, .4);
  block(base, 'steel', 0, 4.6, .2, 4.6, 3.6, 3.6);
  drum(base, 'plate', 0, 4.8, -2.2, 2, 2.8, 16, 1.8);
  drum(base, 'edge', 0, 4.8, -3.7, 2.1, .3, 16);
  drum(base, 'black', 0, 4.8, -3.9, 1.8, .2, 16);
  drum(base, 'ion', 0, 4.8, -4.02, .55, .12, 12);
}

// Sensor pod with one window aft and one forward.
export function sensorPod(parent, x, y, z, radius, length) {
  drum(parent, 'steel', x, y, z, radius, length, 10);
  for (const d of sides) {
    drum(parent, 'edge', x, y, z+d*length*.47, radius*1.04, length*.05, 10);
    drum(parent, 'black', x, y, z+d*length*.5, radius*.8, .16, 10);
    drum(parent, 'ion', x, y, z+d*(length*.5+.06), radius*.28, .12, 8);
  }
}
