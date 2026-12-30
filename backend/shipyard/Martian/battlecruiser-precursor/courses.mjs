import { slab } from './plating.mjs';

// The plating along the corners of both keels, a system that Hyperion took over.
// One red orange course runs along each chamfer. Its plates are 30 cm
// thick. The joints between their tiles are part of the surface maps.
//
// How they are held: the hull's frames come up through the joints and end in a
// dark flange, the strap. Plates slide in along the hull until their edges sit
// under two straps, and the clipped plate at each end of a run locks the row.
// To change one, a yard draws the end plate. Nothing that holds them shows.

const sides = [-1, 1];
const gap = .22;

const line = 1.05; // Faces of all plates, over the pressure hull.
const proud = .34; // Straps, and the lozenges between them, stand this much higher.

// One flat of a hull, from the edge at `a` to the edge at `b`, both [x, y]. Outlines
// on it are [across, station], measured from the middle of the flat towards `b`.
export function facet([x0, y0], [x1, y1]) {
  const span = Math.hypot(x1-x0, y1-y0), along = [(x1-x0)/span, (y1-y0)/span];
  const middle = [(x0+x1)/2, (y0+y1)/2];
  const turn = Math.sign(along[1]*middle[0] - along[0]*middle[1]);
  return { middle, along, out: [turn*along[1], -turn*along[0]], turn, half: span/2 };
}

// The strip of a tapering form between two edges `u`, as a facet for each station.
// It is `width` wide on paper and narrows with the hull. `top` is the height of
// the plates over the form.
export function strip(hull, face, [u0, u1], width, top = .3) {
  return z => {
    const flat = facet(hull.at(face, u0, z).slice(0, 2), hull.at(face, u1, z).slice(0, 2));
    return {
      ...flat, middle: flat.middle.map((n, i) => n + flat.out[i]*(top-line)),
      along: flat.along.map(n => n*2*flat.half/width),
    };
  };
}

const area = ring => ring.reduce((sum, [a, z], i) => {
  const [b, y] = ring[(i+1) % ring.length];
  return sum + (a*y - b*z)/2;
}, 0);

// A plate with its face at `top`. It is cut as a fan from its first corner, so an
// outline with one inward corner starts there.
export function lay(parent, finish, face, outline, options = {}) {
  const { top = line, depth = .3, bevel = .09, sink = .15, edges = sides } = options;
  const at = typeof face === 'function' ? face : () => face, rise = top-depth;
  const { out, turn } = at(outline[0][1]), ccw = Math.sign(area(outline))*turn;
  for (const s of edges) {
    const ring = outline.map(([a, z]) => {
      const { middle: [x, y], along: [ax, ay], out: [nx, ny] } = at(z);
      return [s*(x + ax*a + nx*rise), y + ay*a + ny*rise, z];
    });
    slab(parent, finish, ccw*s > 0 ? ring : [ring[0], ...ring.slice(1).reverse()], [s*out[0], out[1], 0], depth, bevel, sink);
  }
}

// Rectangle with corners clipped by `cut`: aft near, aft far, fore far, fore near.
export function clipped([a0, a1], [z0, z1], cut = 0) {
  const [c0, c1, c2, c3] = Array.isArray(cut) ? cut : [cut, cut, cut, cut];
  return [
    ...c0 ? [[a0,z0+c0], [a0+c0,z0]] : [[a0,z0]], ...c1 ? [[a1-c1,z0], [a1,z0+c1]] : [[a1,z0]],
    ...c2 ? [[a1,z1-c2], [a1-c2,z1]] : [[a1,z1]], ...c3 ? [[a0+c3,z1], [a0,z1-c3]] : [[a0,z1]],
  ];
}

// One run of a course. `straps` are the stations of the frames. `fittings` sets a
// hatch or a vent into the bays it lists, counted from aft. A bay marked open has
// no plates and stays free for other equipment.
export function course(parent, face, half, [aft, fore], straps, fittings = {}, c = 2.5) {
  for (const z of straps) {
    lay(parent, 'slate', face, clipped([-half-.28, half+.28], [z-.4, z+.4], .16), { top: line+proud, depth: proud+.04, sink: line });
  }
  for (const [end, z] of [[aft, straps[0]], [fore, straps.at(-1)]]) {
    if (end === z) continue;
    const cut = end < z ? [c,c,0,0] : [0,0,c,c];
    lay(parent, 'oxide', face, clipped([-half, half], [Math.min(end, z)+.02, Math.max(end, z)-.02], cut), { sink: line });
  }
  straps.slice(1).forEach((z, i) => {
    const fitting = fittings[i], a = straps[i];
    if (fitting === 'open') return;
    lay(parent, 'oxide', face, clipped([-half, half], [a+.02, z-.02]));
    const off = Math.min(2, half-1.6);
    if (fitting) cover(parent, face, i % 2 ? off : -off, (a+z)/2, fitting);
  });
}

// Flush fittings in the course: a crew hatch with its lever, or a vent that lets
// gas out from behind the plates.
function cover(parent, face, a, z, kind) {
  const put = (finish, w, l, top, cut, dz = 0) =>
    lay(parent, finish, face, clipped([a-w/2, a+w/2], [z+dz-l/2, z+dz+l/2], cut), { top: line+top, depth: .12, bevel: .04, sink: .05 });
  if (kind === 'hatch') {
    put('black', 2.7, 2.2, .03, .5);
    put('oxide', 2.3, 1.8, .1, .42);
    put('black', .9, .3, .13, 0, .4);
  } else {
    put('black', 2, 1.7, .03, .4);
    for (const dz of [-.45, 0, .45]) put('oxide', 1.5, .24, .1, 0, dz);
  }
}

// A second layer over the decks where people live and work. The covers of the
// escape pods have the same shape, with a hatch in the middle and marks where a
// rescue crew pulls the cover off.
export function lozenge(parent, face, half, z, width, pod = false) {
  const put = (finish, a, w, l, top, cut) =>
    lay(parent, finish, face, clipped([a-w, a+w], [z-l, z+l], cut), { top: line+top, depth: .3, sink: .1 });
  const l = width/2;
  if (pod) put('black', 0, half-.32, l+.16, .1, .9);
  put('pale', 0, half-.45, l, proud, .8);
  if (!pod) return;
  put('black', 0, .92, .92, proud+.05, .54);
  put('steel', 0, .7, .7, proud+.1, .41);
  for (const t of sides) put('oxide', t*(half-1.7), .5, .16, proud+.05, 0);
}

// Gray plates above and below the course. Each is folded over the edge of the
// chamfer: one half reaches in to the casemate, whose foot is `inner` from the
// centerline, the other down to the wing. `clip` cuts the outer corners. A sheet
// with a lower `top` runs behind them, so the joints are only as deep as a plate.
export function border(parent, { chamfer, deck, flank, shift, half }, [aft, fore], inner, { finish = 'plate', clip = 0, top = line } = {}) {
  const [z0, z1] = [aft+gap/2, fore-gap/2], meet = top*Math.tan(Math.PI/8), c = chamfer.half + meet;
  const back = (line-top)/4, edge = t => shift + t*(half + gap + back), low = flank.half - back;
  const put = (face, ring) => lay(parent, finish, face, ring, { top });
  for (const t of sides) put(chamfer, clipped([edge(t), t*c], [z0, z1]));
  const foot = z => deck.middle[0] - inner(z) - back, start = -deck.half - meet;
  const inboard = clip ? [[foot(z1)-clip,z1], [foot(z1-clip),z1-clip], [foot(z0+clip),z0+clip], [foot(z0)-clip,z0]] : [[foot(z1),z1], [foot(z0),z0]];
  put(deck, [[start,z0], [start,z1], ...inboard]);
  put(flank, clipped([-flank.half-meet, low], [z0, z1], [0, clip, clip, 0]));
}

// The long band on an engine casing. Under it runs the header that feeds the
// radiators on the next flat. Slots let a leak out. Collars hold the ends.
export function band(parent, face, [a0, a1], joints) {
  const options = { top: .92, sink: .4, edges: [1] }, last = joints.length-1;
  for (const [i, z] of joints.entries()) {
    lay(parent, 'slate', face, clipped([a0-.25, a1+.25], [z-.45, z+.45], .16), { ...options, top: 1.2, depth: .34, sink: .7 });
    if (i === last) continue;
    const fore = joints[i+1], l = fore-z;
    lay(parent, 'oxide', face, clipped([a0, a1], [z+gap/2, fore-gap/2]), options);
    for (const at of [.27, .73]) {
      for (let k = 0; k < 4; k++) {
        const s = z + l*at + (k-1.5)*.62;
        lay(parent, 'black', face, clipped([(a0+a1)/2-.7, (a0+a1)/2+.7], [s-.12, s+.12]), { ...options, top: .97, depth: .1, bevel: .02, sink: .02 });
      }
    }
  }
}
