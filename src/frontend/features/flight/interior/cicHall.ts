import { pods } from './cicPods';
import { trussFootprints, walkFootprints } from './cicWalks';
import { approachY } from './commandLayout';
import type { Station } from './deck';

// Local coordinates, looking from the lobby along +X into the command hall.
// The overhead, both crossings, both pods and the CIC share this one volume.
const sides = [-1, 1];
const coal = 0x111a23, black = 0x080e14, navy = 0x1a252e, slate = 0x334654;
const steel = 0x63808c, ice = 0xa7e0ee, oxide = 0xad3927;

export function endWalls({ box, panel, rail, light }: Station) {
  // The three hatches are built separately at their respective floor heights.
  box(6.34, 0, -.25, .2, 23.3, .5, coal);
  for (const deck of [14, 15, 16]) {
    const z = (16 - deck) * 3.5, entry = approachY(deck);
    if (z) box(6.34, 0, z - .08, .21, 23.3, .16, slate);
    for (const s of sides) {
      const width = 11.65 - s * entry - 2.63;
      box(6.34, entry + s * (2.63 + width / 2), z + 1.67, .2, width, 3.34, coal);
      const count = Math.floor(width / 1.8);
      for (let i = 0; i < count; i++) {
        const y = entry + s * (2.63 + (i + .5) * width / count);
        panel(6.45, y, z + 1.66, .068, 1.72, 2.94, navy);
        panel(6.49, y, z + 1.68, .04, 1.46, 2.38, coal);
        box(6.52, y, z + 2.62, .048, 1.18, .042, steel);
        if (i % 2 === 0) light(6.55, y, z + .61, .032, .37, .043, oxide);
      }
    }
  }

  box(24, 0, 4.92, .18, 23.3, 10.84, black);
  for (let i = -5; i <= 5; i++) {
    const y = i * 2.06;
    for (let j = 0; j < 3; j++) {
      const z = j * 3.5;
      panel(23.89, y, z + 1.39, .072, 2.018, 3.23, navy);
      panel(23.85, y, z + 1.42, .036, 1.76, 2.46, coal);
      box(23.83, y, z + 2.75, .074, 1.87, .18, black);
      if ((i + j) % 3 === 0) light(23.78, y, z + 2.76, .035, .93, .041, ice);
      if (i % 2) box(23.82, y + .79, z + 1.44, .05, .056, .31, oxide);
    }
    rail(23.82, y + .985, 4.89, .081, 10.5, .081, slate, Math.PI / 2);
  }
}

// A low service space under the entrance grating. Leave the drop visible
// between the beams, with unobtrusive guides along either side of the bridge.
export function serviceFloor({ box, rail, light }: Station) {
  box(15.17, 0, -.58, 17.66, 23.3, .16, black);
  for (let i = 0; i < 10; i++) {
    const x = 7.223 + 1.766 * i;
    for (let j = -6; j <= 6; j++) {
      box(x, j * 1.78, -.506, 1.74, 1.76, .02, (i + j) % 3 ? coal : navy);
    }
    for (const s of sides) {
      box(x, s * 2.86, -.409, .15, 1, .182, slate);
      light(x, s * 2.86, -.305, .075, .186, .026, i % 3 ? ice : oxide);
    }
  }
  // Short bolted pedestals support the loop over the pressure floor.
  for (const { x, y, dx, dy } of walkFootprints(16)) {
    const bays = Math.ceil(Math.max(dx, dy) / 3.5);
    for (let i = 0; i <= bays; i++) for (const side of sides) {
      const t = i / bays - .5;
      const px = x + (dx > dy ? t * (dx - .4) : side * (dx / 2 - .1));
      const py = y + (dx > dy ? side * (dy / 2 - .1) : t * (dy - .4));
      box(px, py, -.33, .122, .122, .29, steel);
      box(px, py, -.47, .216, .216, .06, slate);
    }
  }
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      rail(15.15, s * (2.56 + .19 * j), -.402, .162, 17.45, .162, j === 1 ? steel : slate, 0, Math.PI / 2);
    }
  }
}

export function overheadClearance({ wall }: Station, deck: number) {
  // Local eye height is relative to the selected level. The occupied parts of
  // the gallery above constrain upward motion, the open space beside it does not.
  if (deck === 14) {
    wall(15.17, 0, 17.66, 23, 2.78);
    for (const side of sides) wall(15.17, 10.75 * side, 17.66, 1.7, 2.1);
  } else {
    for (const { x, y, dx, dy } of walkFootprints(deck - 1)) wall(x, y, dx, dy, 3.3);
    for (const { x, y, dx, dy } of trussFootprints(deck - 1)) wall(x, y, dx, dy, 3);
    if (deck === 16) for (const { front, back, y } of pods) {
      wall((front + back) / 2, y, back - front, 5.6, 3.34);
    }
  }
  const entry = approachY(deck);
  for (const s of sides) {
    const width = 11.65 - s * entry - 2.63;
    wall(6.34, entry + s * (2.63 + width / 2), .22, width);
  }
}
