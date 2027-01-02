import { Matrix4, PlaneGeometry } from 'three';
import { type Section, sides, inlays, carbon, iron, slate, steel, silver, ice, ochre } from './kiteSection';
import { stair } from './kiteStairs';

// The outer faces of the three nested rectangles, shared by the floor,
// pressure shell and overhead. The console banks mount 30 mm inboard.
export const opsPlan = {
  coreX: 4, coreY: 1.386, bankX: 3.75, bankY: 2.22, endX: 1.93, endY: 4.10, skin: .03,
} as const;

// Three 900 mm grating panels across, six between the stairwell and the
// forward landing. The light trays sit above a continuous pressure plate.
function lightDeck(decks: Section, z: number) {
  const { near } = decks;
  const recess = near ? .06 : .004;
  decks.box(iron, 0, .52, z - (.22 + recess) / 2, 2.7, 5.4, .22 - recess);
  if (near) {
    const trays: number[][] = [], diffusers: number[][] = [], lights: number[][] = [];
    for (let row = 0; row < 6; row++) for (const x of [-.9, 0, .9]) {
      const y = -1.73 + .9 * row;
      trays.push([x, y, .79, .79]);
      diffusers.push([x, y, .63, .63]);
      for (const side of sides) lights.push([x + side * .24, y, .016, .57]);
    }
    inlays(decks, steel, trays, 'xy', z - .056);
    inlays(decks, silver, diffusers, 'xy', z - .053);
    inlays(decks, ice, lights, 'xy', z - .05);

    // Continuous flat bars carry the load. Sink the lighter cross ties
    // below their crowns so each crossing presents just one wearing face.
    const pitch = .9 / 24;
    for (let i = -35; i <= 35; i++) {
      if (Math.abs(i % 24) !== 12) decks.box(steel, i * pitch, .52, z - .013, .008, 5.36, .018);
    }
    for (let i = -71; i <= 71; i++) {
      if (i % 24) decks.box(steel, 0, .52 + i * pitch, z - .011, 2.66, .007, .01);
    }
  }
  for (const s of sides) {
    decks.box(steel, s * .45, .52, z - .031, .042, 5.36, .058);
    decks.box(steel, s * 1.34, .52, z - .031, .02, 5.36, .058);
    decks.box(steel, 0, .52 + s * 2.69, z - .03, 2.7, .02, .06);
  }
  for (let i = -2; i <= 2; i++) {
    decks.box(steel, 0, .52 + i * .9, z - .0305, 2.7, .042, .059);
  }
  // Solid shoes for the two inclined ladder stringers and the plot pedestal.
  for (const s of sides) decks.box(slate, s * .43, -.25, z - .03, .1, .28, .06);
  decks.box(slate, 0, 2.25, z - .03, .56, .47, .06);
}

// Unlit mats serve the stair landing and the space between seats.
function mat(decks: Section, x: number, y: number, base: number, width: number, depth = .68) {
  const ribs: number[][] = [], ties: number[][] = [];
  inlays(decks, steel, [[x, y, width + .06, depth + .06]], 'xy', base);
  inlays(decks, carbon, [[x, y, width, depth]], 'xy', base + .002);
  const cols = Math.floor(width / .08), rows = Math.floor(depth / .08);
  for (let i = -cols; i <= cols; i++) ribs.push([x + i * .04, y, .008, depth]);
  for (let i = -rows; i <= rows; i++) ties.push([x, y + i * .04, width, .008]);
  inlays(decks, slate, ribs, 'xy', base + .005);
  inlays(decks, slate, ties, 'xy', base + .007);
}

export function opsFloor(decks: Section, z: number) {
  const { coreX, coreY, bankX, bankY, endX, endY, skin } = opsPlan;
  lightDeck(decks, z);
  // Full-depth plates carry both lines of guard posts. Leave the opening
  // clear all the way to the top step, including its offset from centre.
  const rear = stair.y - stair.halfOpening, front = stair.y + stair.halfOpening;
  decks.box(iron, 0, (rear - endY) / 2, z - .11, 2.7, rear + endY, .22);
  decks.box(iron, 0, (front - 2.18) / 2, z - .11, 2.7, -2.18 - front, .22);
  decks.box(slate, 0, (3.22 + endY) / 2, z - .11, 2.7, endY - 3.22, .22);
  for (const s of sides) {
    const edge = s < 0 ? stair.start : stair.lip;
    const width = 1.35 - Math.abs(edge), x = edge + s * width / 2;
    decks.box(iron, x, stair.y, z - .11, width, front - rear, .22);
    decks.box(ochre, edge + s * .02, stair.y, z + .002, .04, front - rear, .004);
    if (decks.near) mat(decks, x + s * .02, stair.y, z + .001, width - .16, front - rear - .12);
    // Continuous edge lights separate the central grating from the seats.
    decks.box(carbon, s * 1.425, 0, z - .112, .15, 2 * (endY - skin), .216);
    decks.box(ice, s * 1.39, 0, z - .002, .055, 2 * (endY - .16), .004);
    decks.box(iron, s * 2.18, 0, z - .116, 1.36, 2 * (bankY - skin), .208);
    decks.box(iron, s * (bankX + 2.86) / 2, 0, z - .11, bankX - 2.86, 2 * bankY, .22);
    decks.box(iron, s * (coreX + bankX) / 2, 0, z - .11, coreX - bankX, 2 * coreY, .22);
    for (const end of sides) {
      // End the recessed plates on full-height sills under each bulkhead.
      decks.box(iron, s * 1.425, end * (endY - skin / 2), z - .11, .15, skin, .22);
      decks.box(iron, s * 2.18, end * (bankY - skin / 2), z - .11, 1.36, skin, .22);
      decks.box(iron, s * (1.5 + endX) / 2, end * (bankY + endY) / 2, z - .11,
        endX - 1.5, endY - bankY, .22);
      const y = end * 1.18;
      decks.box(carbon, s * 2.18, y, z - .009, 1.32, 1.36, .006);
      for (const d of sides) {
        const rail = y + d * .315;
        decks.box(steel, s * 2.2, rail, z - .003, 1.2, .132, .006);
        if (decks.near) decks.box(iron, s * 2.18, y + d * .56, z - .004, 1.26, .12, .004);
      }
    }
    if (!decks.near) continue;
    mat(decks, s * 2.18, 0, z - .01, 1.26);
    const stripe = new PlaneGeometry(.044, .056).applyMatrix4(new Matrix4().makeShear(-s, 0, 0, 0, 0, 0));
    for (let i = -32; i <= 32; i++) {
      decks.add(0xe7c965, stripe.clone().translate(s * 1.459, i * .112, z));
    }
  }
}
