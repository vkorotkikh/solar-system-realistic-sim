import { balcony, overlook, sideWall } from './cicWalks';
import { hallStart as start, hallEnd as end, hallHalfWidth } from './commandLayout';
import type { Station } from './deck';

const black = 0x0b0e12, coal = 0x1a2026, slate = 0x313941, blue = 0x475561;
const steel = 0x778793, oxide = 0xa43829, white = 0xe1f7ff, ice = 0x9ecbdd;
const sides = [-1, 1], right = Math.PI / 2;
const length = end - start, mid = (start + end) / 2;
const bays = 12, pitch = (length - .36) / bays, slope = .48;
const powerRuns = [3.78, 10.29];

// The brightest banks follow the chamfers. Offsets run across the sloping
// plate and depths along its inward normal, keeping the diffusers parallel.
function lamp({ box, light }: Station, x: number, y: number, z: number, tilt = 0) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const width = tilt ? .83 : .54;
  box(x, y, z, 3.02, width, .18, blue, tilt);
  box(x, y + s * .09, z - c * .09, 2.89, width - .076, .077, black, tilt);
  for (const offset of tilt ? [-.218, 0, .218] : [-.089, .089]) {
    light(x, y + c * offset + s * .14, z + s * offset - c * .14,
      2.73, tilt ? .123 : .075, .035, tilt ? white : 0xc0dce8, tilt);
  }
  for (const t of sides) box(x + t * 1.42, y + s * .127, z - c * .127, .092, width, .065, steel, tilt);
}

// Cross frames wrap from one upright to the other. The lower flange follows
// the chamfer into the column, keeping the centre clear above the top gallery.
function frame({ box }: Station, x: number) {
  const span = 2 * sideWall - 2.72;
  box(x, 0, 10.105, .35, span + .11, .195, slate);
  box(x, 0, 9.936, .17, span, .19, coal);
  box(x, 0, 9.833, .31, span - .12, .078, blue);
  for (const s of sides) {
    box(x, s * (sideWall - .8), 9.67, .35, 1.64, .27, slate, -s * slope);
    box(x, s * (sideWall - .82), 9.522, .31, 1.6, .067, blue, -s * slope);
  }
}

function lining({ panel, box, light, rail }: Station, x: number, s: number, z: number, h: number, service: boolean) {
  // Recess all the hardware into the 100 mm slot behind the end guards.
  const at = (depth: number) => s * (sideWall - depth);
  panel(x, at(.009), z, .056, 3.03, h, slate, 0, right);
  panel(x, at(.041), z, .026, 2.79, h - .22, coal, 0, right);
  if (service) {
    // Recessed risers and their clamps continue from deck to deck.
    for (const t of sides) {
      for (const d of [.94, 1.16]) rail(x + t * d, at(.063), z, .062, h - .27, .062, d < 1 ? blue : slate, right);
      for (const u of sides) box(x + t * 1.05, at(.073), z + u * h * .25, .45, .05, .079, steel);
    }
    panel(x, at(.061), z, .026, 1.5, h - .35, slate, 0, right);
    for (let j = -3; j <= 3; j++) box(x, at(.071), z + j * .123, 1.17, .018, .093, black, -.35 * s);
    return;
  }
  // Paired access plates with a narrow ventilated service strip above them.
  for (const t of sides) {
    panel(x + t * .656, at(.065), z - .136, .031, 1.27, h - .64, blue, 0, right);
    box(x + t * .17, at(.088), z - .136, .083, .016, .307, black);
  }
  const header = z + h / 2 - .313;
  for (let j = -1; j <= 1; j++) box(x + .36, at(.063), header + j * .07, 1.7, .02, .038, black);
  box(x - .751, at(.085), z - h / 2 + .329, .698, .01, .071, oxide);
  light(x - .884, at(.063), header, .57, .024, .046, ice);
}

// A deck plan cuts the vault away but keeps the armoured side walls.
// Adjacent slices meet at the undersides of the three landing floors.
export function addHallSides(p: Station, deck: number) {
  const { box, rail } = p;
  const base = deck === 16 ? -.5 : -.16, top = deck === 14;
  for (const s of sides) {
    const at = (depth: number) => s * (sideWall - depth);
    box(mid, s * (hallHalfWidth + sideWall) / 2, (3.34 + base) / 2, length, hallHalfWidth - sideWall, 3.34 - base, coal);
    box(mid, at(.029), -.116, length, .086, .35, black);
    rail(mid, at(.069), -.179, .056, length, .056, blue, 0, right);
    box(mid, at(.082), 0, length, .032, .078, steel);
    for (let i = 0; i <= bays; i++) {
      const x = start + .18 + i * pitch;
      const post = (y: number, width: number, depth: number, limit: number, tint: number) => {
        const z = top ? limit : 3.34;
        box(x, at(y), (base + z) / 2, width, depth, z - base, tint);
      };
      // The end guards at the balcony and Gunnery spur pass these posts.
      // Recess the flanges behind the rail and the feet behind the toe board.
      post(.01, .35, .132, 2.5, slate);
      post(.068, .17, .044, 2.4, coal);
      post(.088, .31, .02, 2.32, blue);
      box(x, at(.012), 0, .36, .17, .53, steel);
      if (i === bays) break;
      const cx = x + pitch / 2;
      if (deck === 16) box(cx, at(.034), -.415, 3.03, .1, .17, slate);
      lining(p, cx, s, top ? 1.21 : 1.64, top ? 2.11 : 2.99, i % 2 === 1);
    }
  }
}

export function addVault(p: Station) {
  const { box, rail } = p;
  box(mid, 0, 10.26, length, 2 * sideWall, .16, black);
  // Tie the free corners of the Intelligence balcony into the nearest frame.
  const hangerY = overlook - .05;
  box(balcony, hangerY, 9.892, 2.34, .171, .139, slate);
  for (const s of sides) {
    const x = balcony + s * 1.05;
    rail(x, hangerY, 8.375, .064, 2.95, .064, steel, right);
    for (const z of [6.97, 9.738]) box(x, hangerY, z, .159, .158, .189, blue);
    rail(x, hangerY, 9.486, .088, .307, .088, oxide, right);
  }
  for (const s of sides) {
    box(mid, s * (sideWall - .74), 9.82, length, 1.8, .22, slate, -s * slope);
    // Longitudinal power runs pass through the webs of the transverse frames.
    for (const y of [.12, .31]) rail(mid, y * s, 10.038, .131, length, .131, slate, 0, right);
    for (const y of powerRuns) for (const offset of [-.19, 0, .19]) {
      rail(mid, (y + offset) * s, 10.038, .131, length, .131, offset ? slate : steel, 0, right);
    }
  }
  for (let i = 0; i <= bays; i++) frame(p, start + .18 + i * pitch);
  for (let i = 0; i < bays; i++) {
    const x = start + .18 + (i + .5) * pitch;
    box(x, 0, 9.988, .092, .88, .104, blue);
    for (const s of sides) {
      for (const [y, width] of [
        [.98, 1.12], [2.87, 1.14], [4.59, 1.04], [6.42, 1.43],
        [7.82, 1.32], [9.51, .96], [11.185, 1.25], [12.86, .96],
      ]) {
        for (const t of sides) box(x + t * .777, s * y, 10.124, 1.52, width, .13, slate);
      }
      for (const y of [1.92, 5.41, 8.753, 12.1]) lamp(p, x, s * y, 10.09);
      lamp(p, x, s * (sideWall - .81), 9.706, -s * slope);
      for (const y of powerRuns) box(x, s * y, 9.988, .092, .67, .104, blue);
    }
  }
}
