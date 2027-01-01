import { roomHalfWidth, roomLength, roomSkin, vestibuleFront } from './commandRooms';
import type { Station } from './deck';

const black = 0x0a1117, coal = 0x18232c, slate = 0x364856, steel = 0x758c98;
const ash = 0xb4c6cd, white = 0xe1edf0, ice = 0xe5f9ff;
const sides = [-1, 1], right = Math.PI / 2;

// Two staggered rows of hot cells sit behind the lip of the grille. Rotate
// the whole cassette to wrap the same fitting around the sides of the pod.
function vent({ panel, box, hex }: Station, x: number, y: number, z: number, columns: number, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), pitch = .124, width = pitch * columns;
  panel(x - c * .012, y - s * .012, z, .024, width + .16, .305, slate, 0, turn);
  panel(x - c * .025, y - s * .025, z, .012, width + .06, .263, black, 0, turn);
  for (const side of sides) {
    const edge = side * (width / 2 + .037);
    box(x - c * .034 - s * edge, y - s * .034 + c * edge, z, .02, .046, .202, ash, 0, turn);
    const count = side > 0 ? columns : columns - 1;
    for (let i = 0; i < count; i++) {
      const u = (i - (count - 1) / 2) * pitch;
      const px = x - s * u, py = y + c * u, pz = z + side * pitch * Math.sqrt(3) / 4;
      hex(px - c * .032, py - s * .032, pz, .006, .128, .128, 0xe33a24, 0, turn);
      hex(px - c * .036, py - s * .036, pz, .005, .085, .085, 0x5e1511, 0, turn);
    }
  }
}

// The roof skin ends at 3.25 m. Raise only the coaming and shoulder plates
// to 3.30 m so the inset stays below the crossings and lifts off in plan.
function crown({ box }: Station, frontX: number, y: number) {
  const x = frontX + roomLength / 2, length = roomLength - roomSkin * 2;
  const half = 2.8, edge = roomHalfWidth - roomSkin, pitch = length / 8;
  box(x, y, 3.255, length, half * 2, .01, black);
  for (const s of sides) {
    box(x + s * (length / 2 - .22), y, 3.28, .44, half * 2, .04, steel);
    box(x, y + s * (half - .1), 3.28, length - .88, .2, .04, ash);
    box(x, y + s * (half - .32), 3.27, length - .88, .053, .02, slate);
    for (let i = 0; i < 8; i++) {
      const u = x + (i - 3.5) * pitch;
      box(u, y + s * (edge + half) / 2, 3.273, pitch - .021, edge - half, .046, ash);
      box(u, y + s * (edge - .25), 3.298, pitch - .14, .083, .004, steel);
    }
  }
  for (let i = -3; i <= 3; i++) box(x + i * pitch, y, 3.267, .045, 4.79, .014, coal);
}

function cheek(p: Station, x: number, y: number, s: number) {
  const { box, panel, light } = p;
  const at = (d: number) => y + s * d;

  // Keep the lower cheek flush behind the upper-deck guard rails. A pale
  // diagonal splits the deep graphite panel into two triangular fields.
  panel(x - .004, at(3.57), 1.19, .008, 1.36, 1.86, black);
  panel(x - .009, at(3.57), 1.19, .006, 1.234, 1.724, coal);
  const brace = -s * Math.atan2(1.55, 1.14);
  box(x - .013, at(3.57), 1.19, .006, 1.96, .194, steel, brace);
  box(x - .017, at(3.57), 1.19, .005, 1.88, .114, white, brace);
  for (const t of sides) {
    box(x - .014, at(3.57 + t * .545), 1.19 - t * .742, .009, .194, .155, ash);
    box(x - .018, at(3.57 + t * .545), 1.19 - t * .742, .004, .068, .069, slate);
  }

  // Recessed running lights and two removable access plates by the jamb.
  panel(x - .006, at(1.747), 1.31, .012, .321, 1.972, coal);
  light(x - .015, at(1.747), 1.31, .006, .089, 1.681, ice);
  for (const t of sides) {
    box(x - .013, at(1.747), 1.31 + t * .858, .012, .218, .072, steel);
    const z = 1.274 + t * .494;
    panel(x - .006, at(2.336), z, .012, .743, .944, ash);
    box(x - .013, at(2.336), z - .262, .006, .475, .062, slate);
  }
  for (let i = 0; i < 4; i++) box(x - .01, at(3.994), 1.55 + i * .074, .008, .302, .039, slate);

  // The sloping cap runs out into the dark upper corners of the sheet.
  const slope = -s * Math.atan2(.85, 1.38);
  box(x - .008, at(4.493), 1.251, .016, .155, 2.059, ash);
  box(x - .014, at(2.128), 3.094, .028, 2.034, .296, ash);
  box(x - .015, at(3.8), 2.668, .03, 1.646, .31, ash, slope);
  box(x - .031, at(3.8), 2.668, .012, 1.49, .162, white, slope);
  box(x - .03, at(2.123), 3.094, .01, 1.822, .161, white);
  vent(p, x, at(2.218), 2.595, 8);
  vent(p, x + 1.16, at(roomHalfWidth), 3.059, 10, -s * right);
}

export function addPodFacade(p: Station, roof: Station, frontX: number, y: number) {
  crown(roof, frontX, y);
  for (const s of sides) cheek(p, frontX, y, s);
  vent(p, frontX, y, 3.063, 15);
  if (y === 0) vent(p, vestibuleFront, y, 3.063, 15);
}
