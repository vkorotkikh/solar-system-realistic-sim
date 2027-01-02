import { lowerRoom } from './commandRooms';
import type { Station } from './deck';

const { front, rear, halfWidth, skin, ceiling, doorY, doorWidth, doorHeight, wellStart } = lowerRoom;
const sides = [-1, 1], right = Math.PI / 2;
const black = 0x091118, coal = 0x1d2a33, slate = 0x354755, steel = 0x68808d;
const pale = 0xc6d5d9, silver = 0xe1edef, teal = 0x307e80, mint = 0x83eadc;
const signal = 0xff5326, ice = 0xd6f4ff;

// The folded leaves face the approach on the shared pier and turn into
// pockets along the two side walls. Keep the braces within the leaf depth.
function leaf({ panel, box }: Station, x: number, y: number, z: number, width: number, height: number, turn = 0) {
  const run = width - (width < .6 ? .12 : .2), rise = height - .2;
  const c = Math.cos(turn), t = Math.sin(turn);
  panel(x, y, z, .044, width, height, black, 0, turn);
  for (const s of sides) {
    box(x - .023 * c, y - .023 * t, z + s * rise / 2, .014, width - .07, .038, slate, 0, turn);
    const d = .031 + s * .001;
    box(x - d * c, y - d * t, z, .02, Math.hypot(run, rise),
      width < .6 ? .058 : .077, silver, s * Math.atan2(rise, run), turn);
  }
  box(x - .041 * c, y - .041 * t, z, .006, .088, .088, steel, right / 2, turn);
}

function hatches(p: Station, roof: Station) {
  const { wall, box, panel, light, sign } = p;
  const inner = doorY - doorWidth / 2, outer = doorY + doorWidth / 2;
  const x = front + skin / 2;
  wall(x, 0, skin, 2 * inner);
  box(front + .06, 0, ceiling / 2, .04, 2 * inner, ceiling, slate);
  panel(x, 0, 2.49, .092, 2 * inner - .06, .44, black);
  sign('RECEIVING', 1.04, .25, front, 0, 2.49, -1);
  sign('LIFT B', .85, .25, front + skin, 0, 2.49, 1);
  panel(front + .08, 0, 1.39, .028, .93, 1.68, steel);
  for (let i = 0; i < 6; i++) box(front + .092, 0, 1.29 + i * .074, .016, .64, .04, coal);

  for (const s of sides) {
    const y = s * doorY, post = s * (outer + halfWidth) / 2;
    wall(x, post, skin, halfWidth - outer);
    box(x, post, ceiling / 2, skin - .014, halfWidth - outer, ceiling, slate);
    panel(x, post, 1.42, .096, .181, .91, black);
    light(x, post, 1.57, skin, .094, .37, signal);
    light(x, post, 1.18, skin, .098, .032, ice);
    leaf(p, front + .045, s * .275, doorHeight / 2, .5, doorHeight - .14);

    const pocket = front + skin + doorWidth / 2;
    wall(pocket, s * (halfWidth - skin - .05), doorWidth, .1);
    box(pocket, s * (halfWidth - skin - .03), doorHeight / 2, doorWidth, .06, doorHeight, slate);
    leaf(p, pocket, s * (halfWidth - skin - .055), doorHeight / 2, doorWidth, doorHeight - .14, s * right);

    for (const edge of sides) {
      const jamb = y + edge * (doorWidth / 2 + .029);
      box(x, jamb, doorHeight / 2, skin - .004, .058, doorHeight, steel);
      light(x, jamb + edge * .006, doorHeight / 2, skin, .019, doorHeight - .36, ice);
    }
    // Lift away the entire lintel in plan so both openings remain legible.
    roof.wall(x, y, skin, doorWidth, doorHeight);
    roof.box(front + .068, y, (doorHeight + ceiling) / 2, .052, doorWidth, ceiling - doorHeight, slate);
    leaf(roof, front + .045, y, 2.54, doorWidth - .04, .46);
    roof.light(front + .025, y, doorHeight + .07, .05, 1.2, .055, signal);
    roof.light(front + .085, y, doorHeight + .044, .03, 1.2, .03, ice);
  }
}

// Flush medical lockers and a single illuminated trace across the closed end.
function receivingWalls({ wall, box, panel, light, sign }: Station) {
  const span = rear - front - 2 * skin, mid = (front + rear) / 2;
  const end = rear - skin / 2, width = 2 * halfWidth;
  wall(end, 0, skin, width);
  box(end + .008, 0, ceiling / 2, .06, width, ceiling, slate);
  panel(end + .03, 0, 1.62, .034, 2.85, .64, black);
  sign('←  LIFT B  →', 2.44, .38, rear, 0, 1.62, 1);
  panel(end - .03, 0, 1.48, .027, 2.21, 1.31, black);
  sign('MEDICAL RECEIVING', 2.08, .33, rear - skin, 0, 2.44, -1);
  const trace = [0, 0, .04, 0, 0, -.11, .36, -.22, 0, 0, .074, .074, 0, 0];
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1], b = trace[i];
    light(end - .04, (7 - i) * .14, 1.48 + (a + b) / 2, .02, Math.hypot(.14, a - b), .022, mint, Math.atan2(a - b, .14));
  }
  for (const s of sides) {
    const y = s * (halfWidth - skin / 2);
    wall(mid, y, span, skin);
    // Overlap the recessed end sheets behind the bevels to close the corners.
    box(mid, y, ceiling / 2, span + skin, .068, ceiling, slate);
    const pitch = span / 8;
    for (let i = 0; i < 8; i++) {
      const x = front + skin + (i + .5) * pitch;
      panel(x, y, 1.38, .083, pitch - .03, 2.35, pale, 0, right);
      box(x, y, .75, pitch - .033, .094, .144, teal);
      box(x, y, 2.35, pitch - .12, .092, .092, coal);
      light(x, y, 2.35, pitch - .21, skin, .039, ice);
    }
    for (const offset of [1.48, 2.11]) {
      const cy = s * offset;
      panel(end - .03, cy, 1.74, .028, .61, 1.47, pale);
      box(end - .04, cy, 1.17, .018, .28, .046, coal);
      box(end - .04, cy, 1.96, .014, .24, .076, teal);
      box(end - .04, cy, 1.96, .016, .076, .24, teal);
      for (let i = 0; i < 3; i++) {
        const z = .25 + i * .284;
        box(end - .03, cy, z, .026, .61, .26, steel);
        box(end - .04, cy, z + .065, .018, .24, .021, coal);
      }
    }
  }
}

export function addReceivingRoom(p: Station, roof: Station) {
  hatches(p, roof);
  receivingWalls(p);
  // Continue the dark floor below the sight well, under the lift B catwalk.
  p.box((wellStart + rear) / 2, 0, .001, rear - wellStart, 2 * halfWidth, .002, black);
  const span = rear - front - 2 * skin, pitch = span / 9;
  for (let i = 0; i < 9; i++) {
    const x = front + skin + (i + .5) * pitch;
    p.box(x, 0, .006, pitch - .015, 2 * (halfWidth - skin), .01, slate);
    for (const s of sides) p.box(x, s * doorY, .012, pitch - .016, .068, .004, teal);
  }
  p.box(0, 0, .012, 1.04, .34, .004, teal);
  p.box(0, 0, .013, .34, 1.04, .004, teal);
  for (const s of sides) {
    const y = s * doorY;
    p.box(front - .15, y, .008, .3, doorWidth, .012, steel);
    p.light(front - .275, y, .017, .039, doorWidth - .16, .006, signal);
    for (let i = 0; i < 4; i++) {
      const x = front - .8 - i;
      p.box(x, s * 1.81, .005, .98, 1.33, .006, coal);
      p.light(x, s * 2.17, .011, .62, .032, .006, ice);
    }
  }
}

// In the command hall the complete room, including its lintels, belongs to
// one non-colliding station on the D17 pressure deck below the sight well.
export function addReceivingView(p: Station) {
  addReceivingRoom(p, p);
}
