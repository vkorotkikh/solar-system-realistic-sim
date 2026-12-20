import { approachY } from './commandLayout';
import type { Station } from './deck';

const coal = 0x182129, slate = 0x303f4b, blue = 0x556876, grey = 0x8da3af;
const pale = 0xb8cbd2, silver = 0xd3e2e6, ice = 0xaddcee, red = 0xa52a21;
const sides = [-1, 1], right = Math.PI / 2;
const hatch = 6.34, end = 11.4, halfWidth = .95, approach = 1.05, foot = .1;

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
    // Two chamfered shields followed by three open bays. Keep any short tail open.
    if (i % 5 >= 2 || i - i % 5 + 2 > bays) continue;
    const center = y + pitch / 2;
    panel(x, center, .495, .062, pitch - .033, .729, pale);
    box(x, center, .76, .066, pitch * .38, .039, slate);
    box(x, center, .207, .066, pitch - .093, .03, grey);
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

export function addWalks(p: Station, deck: number) {
  if (deck !== 14 && deck !== 15) return;
  const crossing = deck === 14 ? 12.85 : 18.78;
  const door = deck === 14 ? -6.35 : 3.05;
  const near = crossing - halfWidth, far = crossing + halfWidth;
  const stem = alongX(p), y = approachY(deck);
  grating(p, crossing, -end, end, halfWidth);
  grating(stem, -y, hatch, near, approach);

  const entry = approach - foot / 2;
  for (const s of sides) {
    guard(stem, -y + s * entry, hatch, near, foot);
    guard(stem, s * (end - foot / 2), near + foot, far - foot, foot);
  }
  guard(p, near + foot / 2, -end, y - entry);
  guard(p, near + foot / 2, y + entry, end);
  guard(p, far - foot / 2, -end, door - 1);
  guard(p, far - foot / 2, door + 1, end);
}
