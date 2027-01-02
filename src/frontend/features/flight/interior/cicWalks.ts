import {
  landingStart, pods, returnStart, roomFront as front, roomHalfWidth as inner, roomRear as rear, vestibuleFront,
} from './commandRooms';
import { approachY, bridgeLandingHalfWidth, bridgeStart, hallStart, hallEnd, hallHalfWidth } from './commandLayout';
import type { Station } from './deck';

const coal = 0x182129, slate = 0x303f4b, blue = 0x556876, grey = 0x8da3af;
const pale = 0xb8cbd2, white = 0xe2f7ff, ice = 0xaddcee, red = 0xa52a21;
const sides = [-1, 1], right = Math.PI / 2;
// Leave 100 mm between the end guards and the armoured wall for its lining.
export const sideWall = hallHalfWidth - .15;
const end = sideWall - .1, halfWidth = .95, approach = 1.05, foot = .1;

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

function guard({ wall, box, panel, rail }: Walk, x: number, from: number, to: number,
  mirror = false, railFrom = from, railTo = to) {
  const mid = (from + to) / 2, length = to - from;
  wall(x, mid, foot, length);
  box(x, mid, .052, foot, length, .104, blue);
  // At corners the round rails meet on their axes, above flush toe boards.
  const centre = (railFrom + railTo) / 2, span = railTo - railFrom;
  rail(x, centre, .545, .026, span, .026, pale);
  rail(x, centre, 1.035, .042, span, .042, white);

  const bays = Math.round(length / .7), pitch = (length - .08) / bays;
  for (let i = 0; i <= bays; i++) {
    const y = mirror ? to - .04 - i * pitch : from + .04 + i * pitch;
    rail(x, y, .56, .036, .95, .036, white, right);
    box(x, y, .143, .076, .075, .113, i === 0 || i === bays ? red : slate);
    // Two chamfered shields followed by three open bays. Short end rails
    // stay open so crew on the balcony can look down over the crossing.
    if (bays < 4 || i % 5 >= 2 || i - i % 5 + 2 > bays) continue;
    const center = y + (mirror ? -.5 : .5) * pitch;
    panel(x, center, .47, .052, pitch - .038, .62, white);
    box(x, center, .697, .055, pitch * .38, .032, slate);
    box(x, center, .224, .055, pitch - .114, .022, grey);
    box(x, center + (i % 5 ? -1 : 1) * (center - y) * .62, .697, .056, .036, .046, red);
  }
}

// The first and last bearing ties sit 50 mm in from each end, with at
// most a metre between them. Match the yard's _grating_ties and sump feet.
export function gratingTies(length: number) {
  const count = Math.ceil(length);
  return Array.from({ length: count + 1 }, (_, i) => (i / count - .5) * (length - .1));
}

function grating({ box, rail, light }: Walk, x: number, from: number, to: number, half: number, overWell = false) {
  const mid = (from + to) / 2, length = to - from, bays = Math.round(length / 1.14);
  const pitch = length / bays, mesh = half - .16;
  const width = overWell ? .016 : .024, depth = overWell ? .016 : .032;
  for (let i = -9; i <= 9; i++) {
    const bar = x + i * (mesh - width / 2) / 9;
    box(bar, mid, -depth / 2, width, length, depth, pale);
    if (overWell) light(bar, mid, 0, .009, length, .002, 0x8fc5d8);
  }
  const ties = overWell ? Math.round(length * 9 / mesh) : bays * 11;
  for (let i = 0; i < ties; i++) {
    const at = from + (i + .5) * length / ties;
    if (overWell) light(x, at, -.008, mesh * 2, .013, .014, 0x8fc5d8);
    else box(x, at, -.023, mesh * 2, .018, .037, grey);
  }

  for (const s of sides) {
    const edge = x + s * (half - .08);
    box(edge, mid, -.027, .16, length, .054, blue);
    box(edge, mid, -.114, .066, length, .12, slate);
    box(edge, mid, -.184, .145, length, .025, grey);
    // Route power inside the edge beams over the well.
    if (!overWell) {
      rail(x + s * (half - .29), mid, -.163, .066, length, .066, coal);
      rail(x + s * (half - .38), mid, -.163, .05, length, .05, s > 0 ? red : blue);
    }
    for (let i = 0; i < bays; i++) {
      const y = from + (i + .5) * pitch;
      light(x + s * (half - .133), y, .002, overWell ? .032 : .018, pitch - .14, .005, overWell ? white : ice);
      if (!overWell) box(x + s * (half - .335), y, -.157, .203, .061, .074, slate);
    }
  }
  for (const offset of gratingTies(length)) {
    const y = mid + offset;
    box(x, y, overWell ? -.073 : -.081, 2 * half - .2, .047, overWell ? .117 : .104, slate);
    box(x, y, -.132, 2 * half - .2, .096, .016, blue);
  }
}

export const balcony = 8.9, overlook = -3;
const [gunnery, gnc] = pods;
export { halfWidth as crossingHalfWidth };
const nearCrossing = gnc.front - halfWidth, farCrossing = gunnery.back + halfWidth;
const spur = gunnery.front - halfWidth;
const outer = 6.9, entry = 1.1;

// The stack, walk view and collision model share these spans in hall axes.
function longitudinal(y: number, from: number, to: number, width = foot) {
  return { x: (from + to) / 2, y, dx: to - from, dy: width, alongX: true };
}
function transverse(x: number, from: number, to: number, width = foot) {
  return { x, y: (from + to) / 2, dx: width, dy: to - from, alongX: false };
}

export const bridgeLanding = longitudinal(0, hallStart, bridgeStart, 2 * bridgeLandingHalfWidth);

function addBridgeLanding({ box, light }: Station) {
  const { x, dx, dy } = bridgeLanding, tread = 2 * entry - .4;
  box(x, 0, -.08, dx, dy, .16, coal);
  // The hall rim carries the hatch end. The other rim steps up under the
  // first bearing tie, between the two deeper edge beams of the grating.
  box(bridgeStart - .1, 0, -.33, .2, dy - .2, .34, slate);
  box(bridgeStart + .05, 0, -.32, .1, tread, .36, blue);

  // Lift-out tread plates between the pressure sill and the bridge threshold.
  const start = hallStart + .29, pitch = (bridgeStart - foot - start) / 4;
  const shoulder = bridgeLandingHalfWidth - foot - entry;
  for (let i = 0; i < 4; i++) {
    const u = start + (i + .5) * pitch;
    box(u, 0, .0015, pitch - .018, tread, .003, blue);
    for (const s of sides) {
      box(u, s * (entry + shoulder / 2), .0015, pitch - .018, shoulder - .018, .003, slate);
      box(u, s * (entry + .13), .004, .19, .045, .002, coal);
      box(u, s * (entry - .06), .002, pitch - .018, .06, .004, red);
      light(u, s * (entry - .133), .002, pitch - .14, .032, .004, ice);
    }
  }
  box(bridgeStart - foot / 2, 0, .002, foot, 2 * (entry - foot), .004, grey);
  for (const u of [.41, .75]) for (const s of sides) {
    box(bridgeStart - u, s * .2, .004, .46, .075, .002, pale, 0, -s * right / 2);
  }
}

export function walkFootprints(deck: number) {
  const y = approachY(deck);
  if (deck === 14) return [
    longitudinal(y, hallStart, balcony - 1.1, 2 * approach),
    longitudinal(y, balcony + 1.1, hallEnd, 2 * approach),
    transverse(balcony, -end, overlook, 2.2),
  ];
  if (deck === 15) return [
    longitudinal(y, hallStart, nearCrossing - halfWidth, 2 * approach),
    longitudinal(0, gnc.front, gunnery.back, 2 * approach),
    longitudinal(y, farCrossing + halfWidth, hallEnd, 2 * approach),
    transverse(nearCrossing, -end, end, 2 * halfWidth),
    transverse(spur, -end, -approach, 2 * halfWidth),
    transverse(farCrossing, -end, end, 2 * halfWidth),
  ];
  if (deck === 16) return [
    longitudinal(0, bridgeStart, landingStart, 2 * entry),
    transverse((landingStart + vestibuleFront) / 2, -outer, outer, vestibuleFront - landingStart),
    ...sides.map(s => longitudinal(s * (inner + outer) / 2, vestibuleFront, returnStart, outer - inner)),
    transverse((returnStart + hallEnd) / 2, -outer, outer, hallEnd - returnStart),
  ];
  return [];
}

// Only shallow grating fits above a room crown. The deeper spans also
// determine headroom on the level below, including under the Gunnery spur.
export function trussFootprints(deck: number) {
  if (deck === 16) return [];
  const trim = .06;
  return walkFootprints(deck).flatMap(rect => {
    const { x, y, dx, dy, alongX } = rect;
    if (deck === 14 && x > balcony) {
      return [
        longitudinal(y, x - dx / 2, gunnery.front - trim, dy),
        longitudinal(y, gunnery.back + trim, hallEnd, dy),
      ];
    }
    if (deck === 15 && alongX && y === 0) return [longitudinal(y, rear + trim, gunnery.back, dy)];
    if (!alongX) {
      // Only the supporting trusses continue through the lining to the wall.
      if (deck === 14) return [transverse(x, -sideWall, overlook, dx)];
      if (x > rear) return [transverse(x, -sideWall, sideWall, dx)];
      const spans = [transverse(x, -sideWall, -inner - trim, dx)];
      if (y + dy / 2 > inner) spans.push(transverse(x, inner + trim, sideWall, dx));
      return spans;
    }
    return [rect];
  });
}

function truss({ box, light }: Walk, x: number, from: number, to: number, half: number) {
  const length = to - from, bays = Math.round(length / .63), pitch = length / bays;
  // Inset the sloping ends so the web stays inside its clearance rectangle.
  const rise = .244, run = pitch - .03;
  for (const s of sides) {
    const edge = x + s * (half - .08);
    box(edge, (to + from) / 2, -.166, .061, length, .058, slate);
    box(edge, (to + from) / 2, -.456, .126, length, .078, slate);
    for (let i = 0; i < bays; i++) {
      const y = from + (i + .5) * pitch;
      box(edge, y, -.311, .06, Math.hypot(run, rise), .05, blue, (i % 2 ? 1 : -1) * Math.atan2(rise, run));
      if (i % 3 === 1) light(edge, y, -.4955, .047, pitch * .67, .009, ice);
    }
    for (const y of [from + .061, to - .061]) box(edge, y, -.318, .117, .12, .276, blue);
  }
}

export function guardFootprints(deck: number) {
  const inset = foot / 2;
  if (deck === 16) return [
    ...sides.map(s => longitudinal(s * (bridgeLandingHalfWidth - inset), hallStart + .15, bridgeStart - foot)),
    transverse(bridgeStart - inset, -bridgeLandingHalfWidth, -entry + inset),
    transverse(bridgeStart - inset, entry - inset, bridgeLandingHalfWidth),
    ...sides.map(s => longitudinal(s * (entry - inset), bridgeStart, landingStart)),
    transverse(landingStart + inset, -outer, -entry + inset),
    transverse(landingStart + inset, entry - inset, outer),
    transverse(vestibuleFront - inset, -inner - inset, -entry),
    transverse(vestibuleFront - inset, entry, inner + inset),
    // The room walls guard the middle of each side walk. Both ends
    // face an open drop, including the entire gap behind the sealed CIC.
    ...sides.flatMap(s => [
      longitudinal(s * (outer - inset), landingStart + foot, hallEnd - .15),
      longitudinal(s * (inner + inset), vestibuleFront, front),
      longitudinal(s * (inner + inset), rear, returnStart),
    ]),
    transverse(returnStart + inset, -inner - inset, inner + inset),
  ];
  if (deck !== 14 && deck !== 15) return [];
  const offset = approach - inset;
  const guards = walkFootprints(deck).filter(rect => rect.alongX && rect.y !== 0).flatMap(({ x, y, dx }) =>
    sides.map(s => longitudinal(y + s * offset, x - dx / 2, x + dx / 2)));

  // Gaps are ordered from -Y to +Y on each edge of a crossing.
  type Gap = [centre: number, half: number];
  const lift: Gap = [approachY(deck), offset], bridge: Gap = [0, offset];
  function crossing(x: number, half: number, to: number, left: Gap[], right: Gap[]) {
    const low = x - half, high = x + half;
    guards.push(longitudinal(-end + inset, low + foot, high - foot));
    // The spur is open at its junction with the centre bridge.
    if (to !== -offset) guards.push(longitudinal(to - inset, low + foot, high - foot));
    function edge(at: number, gaps: Gap[]) {
      let from = -end;
      for (const [centre, half] of gaps) {
        guards.push(transverse(at, from, centre - half));
        from = centre + half;
      }
      guards.push(transverse(at, from, to));
    }
    edge(low + inset, left);
    edge(high - inset, right);
  }
  if (deck === 14) crossing(balcony, 1.1, overlook, [lift], [lift]);
  else {
    const jamb = 1.11;
    crossing(nearCrossing, halfWidth, end, [lift], [bridge, [gnc.y, jamb]]);
    crossing(spur, halfWidth, -offset, [], [[gunnery.y, jamb]]);
    crossing(farCrossing, halfWidth, end, [bridge], [lift]);
    guards.push(
      longitudinal(offset, gnc.front, gunnery.back),
      longitudinal(-offset, gnc.front, spur - halfWidth),
      longitudinal(-offset, gunnery.front, gunnery.back),
    );
  }
  return guards;
}

export function addWalks(p: Station, deck: number) {
  const stem = alongX(p);
  function span({ x, y, dx, dy, alongX }: ReturnType<typeof longitudinal>, draw: typeof grating) {
    const overWell = deck === 16 && x < vestibuleFront;
    if (alongX) draw(stem, -y, x - dx / 2, x + dx / 2, dy / 2, overWell);
    else draw(p, x, y - dy / 2, y + dy / 2, dx / 2, overWell);
  }
  if (deck === 16) addBridgeLanding(p);
  for (const rect of walkFootprints(deck)) span(rect, grating);
  for (const rect of trussFootprints(deck)) span(rect, truss);
  for (const { x, y, dx, dy, alongX } of guardFootprints(deck)) {
    if (alongX) {
      // Extend to the axis of each cross rail, but stop flush at the CIC.
      const atRoom = deck === 16 && Math.abs(y) === inner + foot / 2;
      const from = x - dx / 2, to = x + dx / 2;
      guard(stem, -y, from, to, false,
        atRoom && x > rear ? rear : from - foot / 2, atRoom && x < front ? front : to + foot / 2);
    } else {
      // Start both landing panel runs outboard, clear of the hatches below.
      guard(p, x, y - dy / 2, y + dy / 2, deck === 16 && y > 0);
    }
  }
}
