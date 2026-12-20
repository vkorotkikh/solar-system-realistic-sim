import { approachY } from './commandLayout';
import type { Station } from './deck';

const black = 0x0b131c, coal = 0x1c2834, slate = 0x344453, blue = 0x556b7b;
const steel = 0x899eab, silver = 0xc4d5da, ice = 0x9fe5fb, white = 0xe4f7ff;
const sides = [-1, 1], right = Math.PI / 2;
const pitch = 6.1, front = 2.25, hall = 6.34;
const lobby = (front + hall) / 2;

// A single lift lobby serves the hall, two long wings and five transverse rooms.
// Keep arrival points in the same coordinates as the corresponding hatch.
export function roomSpawn(i: number) {
  if (i === 0) return { x: 3.85, y: 0, yaw: 0 };
  if (i === 1 || i === 7) return { x: 3.85, y: i === 1 ? 13.5 : -13.5, yaw: 0 };
  return { x: 4.85, y: (4 - i) * pitch, yaw: Math.PI };
}

function tiles(p: Station, roof: Station, x: number, y: number, dx: number, dy: number, nx: number, ny: number) {
  const w = dx / nx, h = dy / ny;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const cx = x + (i + .5) * w, cy = y + (j + .5) * h;
      p.box(cx, cy, -.08, w, h, .16, (i + j) % 2 ? 0x414e5a : 0x455361);
      roof.box(cx, cy, 3.31, w, h, .06, blue);
    }
  }
}

function bulkhead(
  { box, light, panel, rail, sign, wall }: Station, x: number, y: number,
  span: number, alongX: boolean, accent: number, face = 0, label = '',
) {
  const turn = alongX ? right : 0;
  const depth = face ? .4 : .28;
  wall(x + (alongX ? 0 : face * .06), y + (alongX ? face * .06 : 0), alongX ? span : depth, alongX ? depth : span);
  box(x, y, 1.67, .18, span, 3.34, coal, 0, turn);
  const n = Math.max(1, Math.round(span / 1.5)), step = span / n;
  for (let j = 0; j < n; j++) {
    const offset = (j + .5) * step - span / 2;
    const cx = x + (alongX ? offset : 0), cy = y + (alongX ? 0 : offset);
    panel(cx, cy, 1.64, .224, step - .027, 2.91, blue, 0, turn);
    box(cx, cy, .49, .249, step - .04, .24, slate, 0, turn);
    box(cx, cy, 2.71, .25, step - .04, .093, accent, 0, turn);
    box(cx, cy, 2.93, .255, step - .19, .11, coal, 0, turn);
    if (!face || step < 1) continue;

    // Continuous holds along the clear side of each aisle. Alternate the
    // direction signs with louvred covers for the service runs.
    const nx = alongX ? 0 : face, ny = alongX ? face : 0;
    rail(cx + nx * .226, cy + ny * .226, .99, .056, step - .04, .056, silver, 0, turn);
    for (const s of sides) {
      const d = s * (step / 2 - .109);
      box(cx + nx * .17 + ny * d, cy + ny * .17 + nx * d, .99, .136, .076, .082, coal, 0, turn);
    }
    const px = cx + nx * .13, py = cy + ny * .13;
    panel(px, py, 1.78, .063, step - .14, .766, slate, 0, turn);
    if (j % 3 === 1) {
      panel(px, py, 1.813, .089, step - .245, .483, black, 0, turn);
      sign(label, Math.min(step - .32, label.length * .121), .283,
        cx + nx * .18, cy + ny * .18, 1.813, alongX ? 1 + face : face);
      light(px, py, 1.503, .088, step * .58, .035, ice, 0, turn);
    } else {
      for (let k = 0; k < 4; k++) box(px, py, 1.59 + k * .121, .086, step - .47, .057, coal, 0, turn);
    }
  }
}

// The room name faces arriving crew. The inner face points back to the lifts.
function hatch(p: Station, x: number, y: number, half: number, id: string, name: string, accent: number) {
  const { box, light, panel, rail, sign, wall } = p;
  const gap = .95, width = half - gap;
  wall(x, y, .5, gap * 2, 2.26);
  box(x, y, 2.8, .206, gap * 2, 1.08, coal);
  box(x, y, 2.312, .469, gap * 2, .105, steel);
  light(x, y, 2.257, .183, 1.21, .018, white);
  panel(x, y, 2.59, .384, 2.45, .562, accent);
  panel(x, y, 2.545, .403, 2.234, .403, black);
  box(x, y, .012, .6, gap * 2, .024, steel);
  for (const s of sides) {
    const label = (x === front ? s > 0 : s < 0) ? name : 'LIFTS';
    sign(label, Math.min(2.05, label.length * .145), .289, x + s * .207, y, 2.545, s);
    box(x + s * .17, y, .026, .043, gap * 2, .012, coal);
    const cy = y + s * (gap + width / 2);
    wall(x, cy, .52, width);
    box(x, cy, 1.67, .19, width, 3.34, coal);
    panel(x, cy, 1.69, .219, width - .027, 3.06, blue);
    box(x, cy, .49, .246, width - .035, .24, accent);

    // Lit jambs, diagonal upper seals and a recessed station number plate.
    const edge = y + s * gap;
    wall(x, edge - s * .16, .5, .32, 1.97);
    box(x, edge + s * .108, 1.28, .436, .226, 2.56, steel);
    box(x, edge + s * .073, 1.17, .455, .105, 2.34, coal);
    light(x, edge + s * .075, 1.21, .47, .035, 1.72, ice);
    box(x, edge - s * .105, 2.142, .466, .47, .132, steel, -s * Math.PI / 4);
    box(x, edge + s * .117, .176, .486, .246, .352, accent);
    const center = cy + s * .104;
    panel(x, center, 1.731, .277, width - .347, .809, slate);
    panel(x, center, 1.765, .296, width - .409, .559, black);
    light(x, center, 1.391, .302, (width - .45) * .63, .025, ice);
    for (const face of sides) {
      sign(id, Math.min(.83, width - .455), .382, x + face * .153, center, 1.76, face);
      rail(x + face * .204, center, .989, .056, width - .36, .056, silver);
      for (const t of sides) box(x + face * .163, center + t * (width / 2 - .225), .989, .108, .07, .078, coal);
    }
  }
}

function lift({ box, light, panel, sign, wall }: Station, side: number, accent: number) {
  const y = (d: number) => side * d;
  wall(lobby, y(14.98), 3.13, .38);
  box(lobby, y(15.075), 1.494, 3.12, .166, 2.988, coal);
  box(lobby, y(14.972), 2.749, 2.96, .139, .453, accent);
  sign(side > 0 ? 'LIFT A' : 'LIFT B', 1.29, .407, lobby, y(14.893), 2.748, side > 0 ? 0 : 2);
  box(lobby, y(14.799), .016, 2.336, .445, .032, steel);
  for (const s of sides) {
    const x = lobby + s * .527;
    box(x, y(14.993), 1.193, 1.042, .11, 2.386, steel);
    panel(x, y(14.932), 1.187, .05, .857, 2.165, blue, 0, right);
    box(lobby + s * .107, y(14.891), 1.19, .052, .044, 2.228, accent);
    box(lobby + s * 1.134, y(14.943), 1.247, .141, .195, 2.494, steel);
    light(lobby + s * 1.134, y(14.838), 1.238, .055, .029, 2.211, white);
  }
  panel(lobby + 1.352, y(14.944), 1.33, .128, .229, .528, black, 0, right);
  light(lobby + 1.352, y(14.869), 1.486, .164, .028, .064, ice);
  for (const z of [1.206, 1.335]) box(lobby + 1.352, y(14.858), z, .108, .052, .079, silver);
}

function lights({ box, light }: Station, x: number, y: number, count: number, step: number, alongY = false) {
  const turn = alongY ? right : 0;
  for (let i = 0; i < count; i++) {
    const cx = alongY ? x : x + i * step, cy = alongY ? y + i * step : y;
    box(cx, cy, 3.26, step - .072, .383, .069, coal, 0, turn);
    light(cx, cy, 3.224, step - .238, .187, .026, white, 0, turn);
  }
}

// The upper gallery hatches share their pressure frames with the hall. Mark
// their lobby faces with the medical cross or the refuge life ring.
function gallerySign({ box, light, panel, rail }: Station, y: number, medical: boolean, accent: number) {
  panel(6.181, y, 1.67, .14, 1.166, 3.185, blue);
  panel(6.112, y, 1.794, .063, 1.028, 1.13, coal);
  if (medical) {
    panel(6.081, y, 1.794, .029, .804, .847, accent);
    light(6.061, y, 1.794, .017, .613, .194, white);
    light(6.061, y, 1.794, .017, .194, .613, white);
  } else {
    rail(6.076, y, 1.794, .713, .034, .713, accent, 0, right);
    for (const s of sides) box(6.055, y, 1.794, .016, .676, .122, silver, s * right / 2);
    rail(6.043, y, 1.794, .376, .027, .376, coal, 0, right);
  }
  box(6.102, y, .479, .046, 1.123, .241, accent);
  light(6.107, y, 2.717, .042, .831, .055, ice);
}

export function addRooms(p: Station, roof: Station, deck: number, rooms: readonly string[]) {
  const accent = deck === 14 ? 0x328c91 : deck === 15 ? 0xc17d3b : 0xa93b2e;
  const destination = deck === 14 ? '14A  TRIAGE' : deck === 15 ? '15A  REFUGE' : '16A  CIC';
  const entry = approachY(deck);
  tiles(p, roof, -6.7, -15.4, 13.04, 30.8, 10, 22);
  bulkhead(p, -6.56, 0, 30.8, false, accent);
  for (const s of sides) {
    const toward = (name: string) => s > 0 ? name + '  →' : '←  ' + name;
    tiles(p, roof, hall, s > 0 ? 11.65 : -15.4, 17.76, 3.75, 12, 3);
    bulkhead(p, 8.7, s * 15.26, 30.8, true, accent);
    bulkhead(p, 23.96, s * 13.525, 3.75, false, accent);
    bulkhead(p, 15.22, s * 11.79, 17.76, true, accent, s, toward('LIFTS'));
    const width = 11.65 - 2.63 - s * entry;
    bulkhead(p, 6.16, entry + s * (2.63 + width / 2), width, false, accent, -1, toward(destination));
    if (deck !== 16) gallerySign(p, entry + s * 1.979, deck === 14, accent);
    for (const y of [.5, 1.5]) bulkhead(p, -2.225, s * y * pitch, 8.95, true, accent);
    lift(p, s, accent);
    lights(roof, lobby + s * 1.04, -13.65, 14, 2.1, true);
    p.box(lobby + s * 1.1, 0, .004, .084, 29, .008, accent);
    for (let j = -6; j <= 6; j++) p.light(lobby + s * 1.1, j * 2.1, .012, .045, .39, .009, ice);
  }
  for (let i = 1; i < 8; i++) {
    const { y } = roomSpawn(i);
    const wing = i === 1 || i === 7;
    const id = deck + 'ABCDEFGH'[i];
    hatch(p, wing ? hall : front, y, wing ? 1.85 : pitch / 2, id, rooms[i]?.toUpperCase() ?? id, accent);
    if (wing) {
      lights(roof, 7.56, y - Math.sign(y) * .88, 8, 2.14);
    } else {
      for (const s of sides) lights(roof, -5.325, y + s * 1.145, 4, 2.03);
    }
  }
}
