import { CylinderGeometry } from 'three';
import { iron, ochre, pitch, sides, silver, slate, steel, type Section } from './kiteSection';

// The foot of one flight sits above the stairwell of the flight below.
// Keep the cut, walking path and tread centres on the same pitch line.
export const stair = { foot: -.72, lip: .8, y: -2.96, start: -.85, halfOpening: .6, rises: 12 } as const;
const { foot, lip, y, start, halfOpening, rises } = stair;
const run = lip - foot;
const along = (h: number) => foot + run * h / pitch;

function tread(section: Section, x: number, z: number) {
  // Brake-formed nosing and heel. Keep the toe edge shallow for headroom
  // on the adjacent flight. The grating is open even on the distant model.
  if (section.near) {
    section.box(steel, x - .069, y, z - .016, .022, .86, .024);
    // Three raised anti-slip ribs span the full tread.
    for (const offset of [-.077, -.069, -.061]) {
      section.box(ochre, x + offset, y, z - .002, .006, .86, .004);
    }
  } else section.box(ochre, x - .069, y, z - .014, .022, .86, .028);
  section.box(steel, x + .059, y, z - .014, .022, .86, .028);
  const count = section.near ? 8 : 1;
  const gap = .86 / (2 * count + 1);
  for (let n = -count; n <= count; n++) {
    section.box(silver, x - .005, y + n * gap, z - .008, .106, gap * .6, .016);
  }
  if (section.near) {
    for (const side of sides) {
      section.box(iron, x - .005, y + side * .414, z - .038, .15, .034, .02);
    }
  }
}

function rails(section: Section, side: number, z: number) {
  const edge = y + side * .456, guard = y + side * (halfOpening + .05);
  function tube(offset: number, x: number, h: number, end: number, top: number, radius = .021) {
    if (!section.near) return section.beam(silver, [x, offset, z + h], [end, offset, z + top], 2 * radius);
    const dx = end - x, dz = top - h;
    section.add(silver, new CylinderGeometry(radius, radius, Math.hypot(dx, dz), 12)
      .rotateX(Math.PI / 2).rotateY(Math.atan2(dx, dz))
      .translate(x + dx / 2, offset, z + h + dz / 2));
  }

  // A shoe bridges back onto the port plate, and a socket bolts onto the
  // vertical face of the starboard lip. Neither crosses the open passage.
  section.box(slate, foot - .054, edge, z + .016, .25, .092, .032);
  section.box(slate, lip - .019, edge, z + pitch - .11, .038, .092, .2);
  section.beam(iron, [foot, edge, z + .046], [lip - .054, edge, z + pitch - .115], .118, .056);
  const grip = (h: number) => along(h - .96);
  const top = pitch + 1.04;
  tube(edge, grip(.96), .96, grip(top), top);
  for (const h of [.96, 2.04, 3.12]) tube(edge, along(h), h, grip(h), h, .016);
  tube(edge, grip(top), top, grip(top), pitch);

  // Protect only the long sides of the cut. Both approaches stay open
  // so the next ascending flight can share this landing.
  const left = start + .06, right = lip - .06;
  for (const x of [left, right]) tube(guard, x, pitch, x, top);
  tube(guard, left, top, right, top);
  tube(guard, left, pitch + .52, right, pitch + .52, .014);
  if (!section.near) return;
  section.drum(slate, grip(top), edge, z + pitch + .016, .031, .032);
  for (let i = 1; i < rises; i++) {
    const h = i * pitch / rises;
    section.add(steel, new CylinderGeometry(.014, .014, .014, 6)
      .translate(along(h), edge + side * .032, z + h - .027));
  }
  for (const x of [left, right]) {
    section.drum(slate, x, guard, z + pitch + .017, .036, .034);
    section.drum(ochre, x, guard, z + top - .13, .023, .092);
  }
}

export function stairFlight(section: Section, z: number, index: number) {
  for (const side of sides) rails(section, side, z);
  for (let i = 1; i < rises; i++) {
    const h = i * pitch / rises;
    tread(section, along(h), z + h);
  }
  if (section.near) {
    // Read the lower deck from the aisle and the upper one on the way up.
    const guard = y + halfOpening + .05, h = z + pitch + .52;
    const deck = (n: number) => 'D' + String(n).padStart(2, '0');
    section.box(iron, 0, guard, h, .39, .034, .14);
    section.label('↓ ' + deck(index + 1), 0, guard + .019, h, .33, .102, Math.PI);
    section.label(deck(index) + ' ↑', 0, guard - .019, h, .33, .102);
  }
}
