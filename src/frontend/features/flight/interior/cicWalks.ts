import { lobby, landing, front, rear } from './cic';
import { pods } from './cicPods';
import { approachY } from './commandLayout';
import type { Station } from './deck';

const coal = 0x182129, slate = 0x303f4b, blue = 0x556876, grey = 0x8da3af;
const pale = 0xb8cbd2, silver = 0xd3e2e6, ice = 0xaddcee, red = 0xa52a21;
const sides = [-1, 1], right = Math.PI / 2;
const end = 11.4, halfWidth = .95, approach = 1.05, foot = .1;

type Walk = Pick<Station, 'box' | 'panel' | 'rail' | 'light' | 'wall'>;

// The crossing runs along Y. Rotate its fittings and collision rectangles together
// for the approach and the two short end guards, which run along X.
function alongX(p: Station): Walk {
  function rotate(draw: Station['box']): Station['box'] {
    return (x, y, z, dx, dy, dz, tint, tilt) => draw(y, -x, z, dx, dy, dz, tint, tilt, -right);
  }
  return {
    box: rotate(p.box), panel: rotate(p.panel), rail: rotate(p.rail), light: rotate(p.light),
    wall: (x, y, dx, dy) => p.wall(y, -x, dy, dx),
  };
}

function guard({ wall, box, panel, rail }: Walk, x: number, from: number, to: number, overlap = 0) {
  const mid = (from + to) / 2, length = to - from;
  wall(x, mid, foot, length);
  box(x, mid, .052, foot, length, .104, blue);
  // At corners the round rails meet on their axes, above flush toe boards.
  rail(x, mid, .545, .032, length + overlap, .032, grey);
  rail(x, mid, 1.035, .049, length + overlap, .049, silver);

  const bays = Math.round(length / .7), pitch = (length - .08) / bays;
  for (let i = 0; i <= bays; i++) {
    const y = from + .04 + i * pitch;
    rail(x, y, .56, .043, .95, .043, pale, right);
    box(x, y, .143, .076, .075, .113, i === 0 || i === bays ? red : slate);
    // Two chamfered shields followed by three open bays. Short end rails
    // stay open so crew on the balcony can look down over the crossing.
    if (bays < 4 || i % 5 >= 2 || i - i % 5 + 2 > bays) continue;
    const center = y + pitch / 2;
    panel(x, center, .495, .062, pitch - .033, .729, pale);
    box(x, center, .76, .066, pitch * .38, .039, slate);
    box(x, center, .207, .066, pitch - .093, .03, grey);
    box(x, center + (i % 5 ? -1 : 1) * pitch * .31, .76, .067, .036, .05, red);
  }
}

function grating({ box, rail, light }: Walk, x: number, from: number, to: number, half: number) {
  const mid = (from + to) / 2, length = to - from;
  const bays = Math.round(length / 1.14), pitch = length / bays;
  // Open mesh at finished floor height. The narrow bars run continuously
  // across the panel joints so the void remains visible from both sides.
  const mesh = half - .16;
  for (let i = -9; i <= 9; i++) box(x + i * (mesh - .012) / 9, mid, -.016, .024, length, .032, pale);
  for (let i = 0; i < bays * 11; i++) {
    box(x, from + (i + .5) * pitch / 11, -.023, mesh * 2, .018, .037, grey);
  }

  for (const s of sides) {
    const edge = x + s * (half - .08);
    box(edge, mid, -.027, .16, length, .054, blue);
    box(edge, mid, -.114, .066, length, .12, slate);
    box(edge, mid, -.184, .145, length, .025, grey);
    // Insulated power lines pass below the cross-members.
    rail(x + s * (half - .29), mid, -.163, .066, length, .066, coal);
    rail(x + s * (half - .38), mid, -.163, .05, length, .05, s > 0 ? red : blue);
    for (let i = 0; i < bays; i++) {
      const y = from + (i + .5) * pitch;
      light(x + s * (half - .133), y, .002, .018, pitch - .14, .005, ice);
      box(x + s * (half - .335), y, -.157, .203, .061, .074, slate);
    }
  }
  for (let i = 0; i < bays; i++) {
    const y = from + (i + .5) * pitch;
    box(x, y, -.081, 2 * half - .2, .047, .104, slate);
    box(x, y, -.132, 2 * half - .2, .096, .016, blue);
  }
}

export const balcony = 11.95, overlook = -3;
const [gunnery, gnc] = pods;
const near = gunnery.front - halfWidth, far = gnc.front - halfWidth;
const aft = 23.75;
const inner = 4.6, outer = 6.9, entry = 1.1;

// The simplified stack, detailed walk view and overhead collision model use
// the same rectangles. Width and length are full dimensions in hall axes.
function longitudinal(y: number, from: number, to: number, width = foot) {
  return { x: (from + to) / 2, y, dx: to - from, dy: width };
}
function transverse(x: number, from: number, to: number, width = foot) {
  return { x, y: (from + to) / 2, dx: width, dy: to - from };
}

export function walkFootprints(deck: number) {
  const y = approachY(deck);
  if (deck === 14) return [
    longitudinal(y, lobby, balcony - 1.1, 2 * approach),
    transverse(balcony, -end, overlook, 2.2),
  ];
  if (deck === 15) return [
    longitudinal(y, lobby, near - halfWidth, 2 * approach),
    longitudinal(y, near + halfWidth, far - halfWidth, 2 * approach),
    ...[near, far].map(x => transverse(x, -end, end, 2 * halfWidth)),
  ];
  if (deck === 16) return [
    longitudinal(0, lobby, front, 2 * entry),
    transverse((front + landing) / 2, -inner, -entry, front - landing),
    transverse((front + landing) / 2, entry, inner, front - landing),
    transverse((rear + aft) / 2, -inner, inner, aft - rear),
    ...sides.map(s => longitudinal(s * (inner + outer) / 2, landing, aft, outer - inner)),
  ];
  return [];
}

// The CIC and Gunnery crowns sit just under the grating. Draw the deeper
// trusses outside those footprints and use these same spans for headroom.
export function trussFootprints(deck: number) {
  if (deck === 16) return [];
  return walkFootprints(deck).flatMap(rect => {
    const { x, y, dx, dy } = rect;
    if (deck === 15 && y === 0) return [
      transverse(x, -end, -inner, dx), transverse(x, inner, end, dx),
    ];
    if (deck === 14 && dy > dx) {
      const limit = gunnery.front - .06, start = x - dx / 2;
      return [{ ...rect, x: (limit + start) / 2, dx: limit - start }];
    }
    return [rect];
  });
}

function truss({ box, light }: Walk, x: number, from: number, to: number, half: number) {
  const length = to - from, bays = Math.round(length / .63), pitch = length / bays;
  for (const s of sides) {
    const edge = x + s * (half - .08);
    box(edge, (to + from) / 2, -.166, .061, length, .058, slate);
    box(edge, (to + from) / 2, -.461, .126, length, .078, slate);
    for (let i = 0; i < bays; i++) {
      const y = from + (i + .5) * pitch;
      box(edge, y, -.311, .06, Math.hypot(pitch, .244), .05, blue, (i % 2 ? 1 : -1) * Math.atan2(.244, pitch));
      if (i % 3 === 1) light(edge, y, -.501, .047, pitch * .67, .009, ice);
    }
    for (const y of [from + .061, to - .061]) box(edge, y, -.318, .117, .12, .276, blue);
  }
}

export function guardFootprints(deck: number) {
  const inset = foot / 2;
  if (deck === 16) return [
    ...sides.map(s => longitudinal(s * (entry - inset), lobby + .23, landing)),
    transverse(landing + inset, -outer, -entry + inset),
    transverse(landing + inset, entry - inset, outer),
    transverse(aft - inset, -outer, outer),
    ...sides.map(s => longitudinal(s * (outer - inset), landing + foot, aft - foot)),
  ];
  if (deck !== 14 && deck !== 15) return [];
  const y = approachY(deck), offset = approach - inset;
  const start = deck === 14 ? balcony - 1.1 : near - halfWidth;
  const guards = sides.map(s => longitudinal(y + s * offset, lobby, start));
  // Keep the entire door width clear. At a T junction the walk's guard
  // turns out onto the crossing on each side of the connecting passage.
  function crossing(x: number, half: number, to: number, door?: number) {
    const left = x - half + inset, right = x + half - inset;
    guards.push(
      longitudinal(-end + inset, left + inset, right - inset),
      longitudinal(to - inset, left + inset, right - inset),
      transverse(left, -end, y - offset),
      transverse(left, y + offset, to),
    );
    if (door === undefined) {
      guards.push(transverse(right, -end, to));
      return;
    }
    guards.push(transverse(right, -end, door - 1));
    if (x === near) {
      guards.push(transverse(right, door + 1, y - offset), transverse(right, y + offset, to));
    } else guards.push(transverse(right, door + 1, to));
  }
  if (deck === 14) crossing(balcony, 1.1, overlook);
  else {
    for (const s of sides) guards.push(longitudinal(y + s * offset, near + halfWidth, far - halfWidth));
    crossing(near, halfWidth, end, gunnery.y);
    crossing(far, halfWidth, end, gnc.y);
  }
  return guards;
}

export function addWalks(p: Station, deck: number) {
  const stem = alongX(p);
  function span({ x, y, dx, dy }: ReturnType<typeof longitudinal>, draw: typeof grating) {
    if (dx > dy) draw(stem, -y, x - dx / 2, x + dx / 2, dy / 2);
    else draw(p, x, y - dy / 2, y + dy / 2, dx / 2);
  }
  for (const rect of walkFootprints(deck)) span(rect, grating);
  for (const rect of trussFootprints(deck)) span(rect, truss);
  for (const { x, y, dx, dy } of guardFootprints(deck)) {
    if (dx > dy) guard(stem, -y, x - dx / 2, x + dx / 2, foot);
    else guard(p, x, y - dy / 2, y + dy / 2);
  }
}
