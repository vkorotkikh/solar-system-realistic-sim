import { balcony, overlook } from './cicWalks';
import type { Station } from './deck';

const black = 0x0a1118, coal = 0x18232e, slate = 0x334454, blue = 0x526777;
const steel = 0x8196a3, oxide = 0xa43829, white = 0xe1f7ff, ice = 0x9ecbdd;
const sides = [-1, 1], right = Math.PI / 2;
const start = 6.34, end = 24, length = end - start, mid = (start + end) / 2;
const bays = 5, pitch = (length - .36) / bays, slope = .48;

// The same recessed fitting sits on the flat overhead and the sloping shoulders.
// Depth is measured down from the mounting plate, along its inward normal.
function lamp({ box, light }: Station, x: number, y: number, z: number, tilt = 0, triple = false) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const width = triple ? .72 : .54;
  box(x, y, z, 3.02, width, .18, blue, tilt);
  box(x, y + s * .09, z - c * .09, 2.89, width - .076, .077, black, tilt);
  for (const offset of triple ? [-.17, 0, .17] : [-.089, .089]) {
    light(x, y + c * offset + s * .14, z + s * offset - c * .14, 2.73, .096, .035, white, tilt);
  }
  for (const t of sides) box(x + t * 1.42, y + s * .127, z - c * .127, .092, width, .065, steel, tilt);
}

// Cross frames wrap from one upright to the other. The lower flange follows
// the chamfer into the column, keeping the centre clear above the top gallery.
function frame({ box }: Station, x: number) {
  box(x, 0, 10.105, .35, 20.39, .195, slate);
  box(x, 0, 9.936, .17, 20.28, .19, coal);
  box(x, 0, 9.833, .31, 20.16, .078, blue);
  for (const s of sides) {
    box(x, s * 10.7, 9.67, .35, 1.64, .27, slate, -s * slope);
    box(x, s * 10.625, 9.538, .31, 1.47, .067, blue, -s * slope);
    box(x, s * 11.437, 4.5, .35, .166, 10, slate);
    box(x, s * 11.331, 4.45, .17, .12, 9.9, coal);
    box(x, s * 11.28, 4.41, .31, .065, 9.82, blue);
    for (const z of [0, 3.5, 7]) box(x, s * 11.375, z, .36, .26, .53, steel);
  }
}

function lining({ panel, box, light, rail }: Station, x: number, s: number, z: number, h: number, service: boolean) {
  panel(x, s * 11.474, z, .086, 3.03, h, slate, 0, right);
  panel(x, s * 11.421, z, .047, 2.79, h - .22, coal, 0, right);
  if (service) {
    // Recessed risers and their clamps continue from deck to deck.
    for (const t of sides) {
      for (const d of [.94, 1.16]) rail(x + t * d, s * 11.374, z, .144, h - .27, .144, d < 1 ? blue : slate, right);
      for (const u of sides) box(x + t * 1.05, s * 11.347, z + u * h * .25, .45, .119, .079, steel);
    }
    panel(x, s * 11.392, z, .067, 1.5, h - .35, slate, 0, right);
    for (let j = -3; j <= 3; j++) box(x, s * 11.344, z + j * .123, 1.17, .084, .093, black, -.35 * s);
    return;
  }
  // Paired access plates with a narrow ventilated service strip above them.
  for (const t of sides) {
    panel(x + t * .656, s * 11.389, z - .136, .054, 1.27, h - .64, blue, 0, right);
    box(x + t * .17, s * 11.35, z - .136, .083, .033, .307, black);
  }
  const header = z + h / 2 - .313;
  for (let j = -1; j <= 1; j++) box(x + .36, s * 11.377, header + j * .07, 1.7, .06, .038, black);
  box(x - .751, s * 11.36, z - h / 2 + .329, .698, .019, .071, oxide);
  light(x - .884, s * 11.381, header, .57, .045, .046, ice);
}

export function addVault(p: Station) {
  const { box, rail } = p;
  box(mid, 0, 10.26, length, 23, .16, black);
  // Suspend the free corners of the Intelligence balcony from two ribs.
  const hangerY = overlook - .05;
  box(start + .18 + 1.5 * pitch, hangerY, 9.892, pitch, .171, .139, slate);
  for (const s of sides) {
    const x = balcony + s * 1.05;
    rail(x, hangerY, 8.375, .064, 2.95, .064, steel, right);
    for (const z of [6.97, 9.738]) box(x, hangerY, z, .159, .158, .189, blue);
    rail(x, hangerY, 9.486, .088, .307, .088, oxide, right);
  }
  for (const s of sides) {
    box(mid, s * 11.575, 4.92, length, .15, 10.84, coal);
    box(mid, s * 10.76, 9.82, length, 1.8, .22, slate, -s * slope);
    // Longitudinal power runs pass through the webs of the transverse frames.
    for (const y of [.12, .31, 3.59, 3.78, 3.97]) {
      rail(mid, y * s, 10.038, .131, length, .131, y === 3.78 ? steel : slate, 0, right);
    }
    for (const z of [0, 3.5, 7]) {
      box(mid, s * 11.433, z - .116, length, .155, .35, black);
      rail(mid, s * 11.345, z - .179, .106, length, .106, blue, 0, right);
      box(mid, s * 11.368, z, length, .093, .078, steel);
    }
  }
  for (let i = 0; i <= bays; i++) frame(p, start + .18 + i * pitch);
  for (let i = 0; i < bays; i++) {
    const x = start + .18 + (i + .5) * pitch;
    box(x, 0, 9.988, .092, .88, .104, blue);
    for (const s of sides) {
      for (const [y, width] of [[.98, 1.12], [2.87, 1.14], [4.59, 1.04], [6.42, 1.43], [7.82, 1.32], [9.51, .96]]) {
        for (const t of sides) box(x + t * .777, s * y, 10.124, 1.52, width, .13, slate);
      }
      lamp(p, x, s * 1.92, 10.09, 0, true);
      lamp(p, x, s * 5.41, 10.09);
      lamp(p, x, s * 8.753, 10.09);
      lamp(p, x, s * 10.69, 9.706, -s * slope);
      box(x, s * 3.78, 9.988, .092, .67, .104, blue);

      box(x, s * 11.466, -.415, 3.03, .1, .17, slate);
      for (const [z, h] of [[1.64, 2.99], [5.14, 2.99], [8.21, 2.11]]) {
        lining(p, x, s, z, h, i % 2 === 1);
      }
    }
  }
}
