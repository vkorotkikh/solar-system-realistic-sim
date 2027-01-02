import { lowerRoom, pods, roomHalfWidth } from './commandRooms';
import { gratingTies, trussFootprints, walkFootprints } from './cicWalks';
import { approachY, commandOffset, hallStart, hallEnd, hallHalfWidth } from './commandLayout';
import { liftDoorX, liftWidth } from './lifts';
import type { Station } from './deck';

// Local coordinates, looking from lift B along +X into the command hall.
// The overhead, both crossings, both pods and the CIC share this one volume.
const sides = [-1, 1];
const coal = 0x111a23, black = 0x080e14, navy = 0x1a252e, slate = 0x334654;
const steel = 0x63808c, ice = 0xa7e0ee, oxide = 0xad3927;

const mid = (hallStart + hallEnd) / 2, length = hallEnd - hallStart, depth = 2 * hallHalfWidth;

// Each landing runs across the ship from the hatch to its corresponding
// lift. The wall opposite the hatch stops at the two sides of the car.
export function crossLanding(p: Station, roof: Station, deck: number, face: number) {
  const { box, wall, light, rail, panel, sign } = p;
  const x = face < 0 ? hallStart : hallEnd, entry = approachY(deck);
  const door = face * liftDoorX - commandOffset;
  const centre = (x + door) / 2, span = Math.abs(door - x);
  const accent = deck === 14 ? 0x328c91 : deck === 15 ? 0xc17d3b : oxide;
  box(centre, 0, -.08, span, depth, .16, coal);
  wall(centre, 0, span, depth, 3.21);
  roof.box(centre, 0, 3.31, span, depth, .06, slate);
  roof.box(door, 0, 3.21, .12, liftWidth, .14, navy);
  const tiles = Math.round(depth / 1.6), tilePitch = depth / tiles;
  for (let i = 0; i < tiles; i++) {
    const y = (i + .5) * tilePitch - hallHalfWidth;
    box(centre, y, .005, span - .1, tilePitch - .016, .01, slate);
    roof.box(centre, y, 3.252, .51, 1.5, .068, black);
    roof.light(centre, y, 3.218, .218, 1.326, .016, ice);
  }
  for (const side of sides) {
    const end = side * (hallHalfWidth - .13);
    wall(centre, end, span, .25);
    box(centre, end, 1.67, span, .225, 3.34, coal);
    panel(centre, end, 1.68, .23, span - .23, 2.96, steel, 0, Math.PI / 2);
    box(centre, end, .72, span - .23, .25, .25, accent);
    box(centre + side * .754, 0, .015, .056, depth - .25, .01, accent);

    // A continuous pressure wall meets the full height of the hatch frame.
    const width = hallHalfWidth - side * entry - 2.63;
    const start = entry + side * 2.63;
    wall(x, start + side * width / 2, .32, width);
    box(x, start + side * width / 2, 1.67, .21, width, 3.34, coal);
    const bays = Math.max(1, Math.round(width / 1.8)), pitch = width / bays;
    for (let i = 0; i < bays; i++) {
      const y = start + side * (i + .5) * pitch;
      panel(x, y, 1.64, .251, pitch - .052, 3.08, slate);
      panel(x, y, 1.64, .284, pitch - .22, 2.53, navy);
      box(x, y, 2.65, .302, pitch - .28, .15, black);
      if (i % 2 === 0) light(x, y, 2.65, .315, pitch * .46, .042, ice);
      box(x, y, .544, .298, pitch - .29, .13, accent);
    }

    const outer = hallHalfWidth - liftWidth / 2;
    const edge = door - face * .09;
    // A standing crew member touches the rail before the wall behind it.
    const grip = edge - face * .224, diameter = .059, inside = grip - face * diameter / 2;
    wall((door + inside) / 2, side * (liftWidth + outer) / 2, Math.abs(door - inside), outer);
    box(edge, side * (liftWidth + outer) / 2, 1.67, .18, outer, 3.34, coal);
    const panels = Math.round(outer / 1.68), panelPitch = outer / panels;
    for (let i = 0; i < panels; i++) {
      const y = side * (liftWidth / 2 + (i + .5) * panelPitch);
      panel(edge, y, 1.64, .21, panelPitch - .04, 3.03, steel);
      box(edge, y, .53, .226, panelPitch - .04, .201, accent);
      rail(grip, y, 1.04, diameter, panelPitch, diameter, ice);
      for (const t of sides) box(edge - face * .163, y + t * .72, 1.04, .155, .081, .072, black);
      panel(edge, y, 1.78, .246, 1.46, .96, slate);
      if (i % 3 === 1) {
        panel(edge, y, 1.78, .266, 1.32, .483, black);
        const name = face > 0 ? 'LIFT A' : 'LIFT B';
        sign(face * side > 0 ? name + '  →' : '←  ' + name, 1.14, .263, edge - face * .14, y, 1.78, -face);
      } else {
        for (let j = -2; j <= 2; j++) box(edge, y, 1.78 + j * .114, .26, 1.12, .058, coal);
      }
    }
  }
}

// The D16 pressure floor and D17 liner meet around the same opening.
// Bounds are [x0, x1, y0, y1] in ship coordinates.
const sumpStart = hallStart + commandOffset, sumpEnd = hallEnd + commandOffset;
const { wellStart, front, halfWidth } = lowerRoom;
export const sumpFootprints = [
  [sumpStart, sumpEnd, -hallHalfWidth, -halfWidth],
  [sumpStart, sumpEnd, halfWidth, hallHalfWidth],
  [sumpStart, wellStart, -halfWidth, halfWidth],
  [front, sumpEnd, -halfWidth, halfWidth],
] as const;

export function serviceFloor({ box, rail, light }: Station) {
  for (const [x0, x1, y0, y1] of sumpFootprints) {
    const left = x0 - commandOffset;
    const dx = x1 - x0, dy = y1 - y0;
    // The 20 mm plates and 140 mm backing together make D17's 160 mm liner.
    box(left + dx / 2, (y0 + y1) / 2, -.59, dx, dy, .14, black);
    const nx = Math.round(dx / 1.8), ny = Math.round(dy / 1.8);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      box(left + (i + .5) * dx / nx, y0 + (j + .5) * dy / ny, -.51,
        dx / nx - .026, dy / ny - .026, .02, (i + j) % 3 ? coal : navy);
    }
  }
  for (const x of [hallStart, hallEnd]) box(x, 0, -.33, .21, depth, .34, coal);

  // Support both ends and at least every third tie. The first approach tie
  // and the far edge of the return landing already sit on the end rims.
  function bearings(ties: number[]) {
    const last = ties.length - 1, bays = Math.ceil(last / 3);
    if (last < 1) return ties;
    return Array.from({ length: bays + 1 }, (_, i) => ties[Math.round(i * last / bays)]);
  }
  const start = wellStart - commandOffset, end = front - commandOffset, foot = .216;
  function pedestal(x: number, y: number) {
    box(x, y, -.305, .122, .122, .33, steel);
    box(x, y, -.47, foot, foot, .06, slate);
  }
  for (const { x, y, dx, dy, alongX } of walkFootprints(16)) {
    if (alongX) {
      const ties = gratingTies(dx).map(t => x + t);
      const rows = y === 0 ? bearings(ties.filter(u => u + foot / 2 <= start)).slice(1) : bearings(ties);
      for (const u of rows) for (const s of sides) pedestal(u, y + s * (dy / 2 - .1));
    } else {
      // Keep both sightlines through the landing and every foot on solid plate.
      const rows = bearings(gratingTies(dy).filter(v => v - foot / 2 >= halfWidth));
      const left = x - dx / 2 + .2, right = x + dx / 2 - .2;
      if (x > end) pedestal(left, 0);
      for (const v of rows) for (const s of sides) {
        pedestal(left, s * v);
        if (x < end) pedestal(right, s * v);
      }
    }
  }
  // B-side service lines pass between the first two rows of landing feet.
  const span = end - hallStart;
  for (const s of sides) {
    const y = s * (halfWidth + 1.15);
    box(end - .085, y, -.34, .17, .74, .32, slate);
    for (let j = 0; j < 4; j++) {
      rail((hallStart + end) / 2, y + s * (j - 1.5) * .18, -.402,
        .162, span - .2, .162, j === 1 ? steel : slate, 0, Math.PI / 2);
    }
    for (let i = 0; i < 6; i++) {
      const x = hallStart + (i + .5) * span / 6;
      box(x, y, -.409, .15, .74, .182, slate);
      light(x, y, -.305, .075, .186, .026, i % 3 ? ice : oxide);
    }
  }
}

export function overheadClearance({ wall }: Station, deck: number) {
  // Local eye height is relative to the selected level. The occupied parts of
  // the gallery above constrain upward motion, the open space beside it does not.
  if (deck === 14) {
    wall(mid, 0, length, depth, 2.78);
    for (const side of sides) wall(mid, (hallHalfWidth - .9) * side, length, 1.7, 2.1);
  } else {
    for (const { x, y, dx, dy } of walkFootprints(deck - 1)) wall(x, y, dx, dy, 3.3);
    for (const { x, y, dx, dy } of trussFootprints(deck - 1)) wall(x, y, dx, dy, 3);
    if (deck === 16) for (const { front, back, y } of pods) {
      wall((front + back) / 2, y, back - front, 2 * roomHalfWidth, 3.34);
    }
  }
}
