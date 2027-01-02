import { roomShell } from './cic';
import { sideWall } from './cicWalks';
import { pods, roomHalfWidth, roomLength } from './commandRooms';
import type { Station } from './deck';

const black = 0x091016, coal = 0x1c2832, slate = 0x384957, steel = 0x637989;
const ash = 0xa6b7bf, oxide = 0xaf3729;
const ice = 0xc4edfc, mint = 0x84f7ce, amber = 0xff853e;
const sides = [-1, 1], right = Math.PI / 2;
export { pods };
type Pod = typeof pods[number];

function floor({ box, light }: Station, centre: number, y: number, accent: number) {
  // Keep both undersides flush. They pass just above the CIC roof.
  box(centre, y, -.08, roomLength, 2 * roomHalfWidth, .16, coal);
  const bays = 10, pitch = roomLength / bays;
  for (let i = 0; i < bays; i++) {
    const x = centre + (i + .5 - bays / 2) * pitch;
    box(x, y, .007, pitch - .025, 1.59, .014, slate);
    for (const s of sides) {
      box(x, y + s * .844, .008, pitch - .025, .036, .016, ash);
      if (i % 2 === 0) light(x, y + s * .844, .017, .52, .027, .006, ice);
      box(x, y + s * 1.72, .005, pitch - .025, 1.66, .01, black);
      box(x, y + s * 2.55, .008, pitch - .025, .052, .016, accent);
      box(x, y + s * 3.53, .005, pitch - .025, 1.85, .01, slate);
    }
  }
}

// Each floor ties directly into the nearest side of the hall. Keep the
// crossed stays outside the room, between the end crossings.
function supports({ box }: Station, centre: number, y: number) {
  const side = Math.sign(y), edge = Math.abs(y) + roomHalfWidth;
  const reach = sideWall - edge, mid = side * (edge + reach / 2);
  for (const s of sides) {
    const x = centre + s * roomLength / 3;
    for (const t of sides) {
      box(x, mid + t * (reach - .07) / 2, 1.12, .5, .07, 2.54, steel);
      box(x, mid, 1.12 + t * 1.16, .33, reach, .22, slate);
      box(x + t * .066, mid, 1.12, .129, Math.hypot(reach - .14, 2.32),
        .13, steel, t * Math.atan2(2.32, reach - .14));
    }
  }
}

// Stowage and local equipment racks leave a service aisle behind the desks.
function rack({ box, wall, panel, light }: Station, x: number, y: number, side: number, accent: number) {
  const at = (offset: number) => y + side * offset;
  wall(x, at(4.275), 1.92, .55);
  box(x, at(4.32), 1.13, 1.92, .46, 2.24, coal);
  for (const s of sides) {
    const u = x + s * .47;
    panel(u, at(4.07), 1.15, .09, .89, 2.05, slate, 0, right);
    for (let i = 0; i < 4; i++) box(u, at(4.021), 1.73 + .066 * i, .63, .02, .03, black);
    box(u, at(4.015), 1.52, .64, .034, .068, accent);
    light(u + .2, at(4.015), 1.37, .142, .03, .028, ice);
    box(u - s * .315, at(4.012), 1.12, .065, .04, .26, black);
  }
}

// Bolted swivel base, segmented back, shoulder straps and paired hand controls.
function seat({ box, panel, rail, wall }: Station, x: number, y: number, s: number) {
  wall(x, y + s * 1.32, .88, .83);
  box(x, y + s * 1.35, .042, .86, .78, .072, slate);
  rail(x, y + s * 1.35, .179, .37, .223, .37, steel, right);
  box(x, y + s * 1.35, .315, .731, .633, .125, coal);
  box(x, y + s * 1.386, .421, .602, .579, .127, slate);
  panel(x, y + s * 1.057, .843, .147, .666, 1.053, coal, 0, right);
  panel(x, y + s * .975, .87, .047, .492, .716, steel, 0, right);
  for (let i = 0; i < 4; i++) {
    box(x, y + s * .949, 1.062 - i * .049, .312, .023, .026, coal);
    box(x, y + s * (1.221 - i * .022), .568 + i * .161, .559, .187, .152, slate, s * .133);
  }
  panel(x, y + s * 1.083, 1.293, .232, .451, .247, slate, 0, right);
  for (const t of sides) {
    box(x + t * .179, y + s * 1.283, .818, .058, .033, .72, oxide, s * .133);
    box(x + t * .364, y + s * 1.305, .494, .085, .436, .31, steel, -s * .32);
    box(x + t * .364, y + s * 1.385, .664, .132, .549, .063, black);
    rail(x + t * .364, y + s * 1.601, .763, .054, .164, .054, coal, right);
    box(x + t * .364, y + s * 1.601, .85, .048, .051, .021, oxide);
  }
}

function consoleBank(p: Station, x: number, y: number, s: number, gunnery: boolean, channel: number) {
  const { wall, box, panel, light } = p;
  wall(x, y + s * 2.096, 1.94, .802);
  // The wings carry the desk, with knee room under the sloping key bed.
  for (const t of sides) {
    const u = x + t * .743;
    box(u, y + s * 2.151, .446, .362, .683, .874, steel);
    panel(u, y + s * 1.822, .413, .067, .294, .62, slate, 0, right);
    for (let i = 0; i < 4; i++) box(u, y + s * 1.783, .51 + i * .046, .211, .023, .021, black);
  }
  box(x, y + s * 2.08, .871, 1.932, .752, .147, coal, s * .151);
  box(x, y + s * 2.349, 1.01, .72, .135, .26, steel);
  panel(x, y + s * 2.352, 1.583, .264, 1.939, 1.073, black, 0, right);
  box(x, y + s * 2.217, 1.583, 1.764, .029, .863, 0x102433);
  const trace = (i: number) => s * Math.sin(i * .54 + channel) * .26;
  for (let i = -5; i <= 5; i++) {
    const u = x + i * .146;
    box(u, y + s * 1.981, .95, .119, .298, .078, slate, s * .151);
    light(u, y + s * 2.056, 1.008, .088, .041, .022, i % 4 ? ice : amber, s * .151);
    if (gunnery) {
      const level = [4, 3, 4, 5, 3, 2][(i + 5 + channel) % 6];
      for (let j = 0; j < level; j++) light(u, y + s * 2.191, 1.35 + j * .117, .096, .032, .062,
        j === level - 1 ? amber : ice);
    } else {
      const a = trace(i - .5), b = trace(i + .5);
      light(u, y + s * 2.191, 1.58 + (a + b) / 2, .018, Math.hypot(.146, b - a), .02, mint,
        Math.atan2(a - b, .146), right);
      light(u, y + s * 2.197, 1.58, .018, .018, .07, steel);
      if (i % 3 === 0) light(u, y + s * 2.183, 1.58 + (a + b) / 2, .052, .028, .052, ice);
    }
  }
  light(x, y + s * 2.19, gunnery ? 1.248 : 1.58, 1.627, .032, .012, steel);
  seat(p, x, y, s);
}

// The shared plot faces the door. Draw the scope or the orbital plane with
// short chords in the deck's existing instanced light batch.
function plot({ panel, box, light, sign, wall }: Station, { back, y, name }: Pod) {
  const x = back - .36, z = 1.62, gunnery = name === 'GUNNERY';
  // Include the three contact indicators standing proud of the display.
  wall(back - .187, y, .374, 4.88);
  box(back - .104, y, 1.235, .142, 4.88, 2.41, coal);
  panel(back - .238, y, 1.438, .164, 2.42, 2.003, steel);
  panel(back - .312, y, 1.438, .058, 2.273, 1.843, black);
  sign(gunnery ? 'FIRE CONTROL' : 'TRAJECTORY', 1.444, .249, x, y, .788, -1);
  function ring(ry: number, rz: number, tint: number) {
    const count = 32;
    for (let i = 0; i < count; i++) {
      const a = (i + .5) * Math.PI * 2 / count;
      const dy = -ry * Math.sin(a), dz = rz * Math.cos(a);
      light(x, y + ry * Math.cos(a), z + rz * Math.sin(a),
        .012, Math.hypot(dy, dz) * 2 * Math.sin(Math.PI / count), .012, tint, Math.atan2(dz, dy));
    }
  }
  if (gunnery) {
    for (const r of [.26, .554]) ring(r, r, steel);
    light(x, y, z, .012, 1.813, .009, steel);
    light(x, y, z, .012, .009, 1.256, steel);
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      light(x, y + .592 * Math.cos(a), z + .592 * Math.sin(a), .012, .056, .011, ice, a);
    }
    for (const [u, v] of [[-.337, .122], [.169, -.331], [.28, .153]]) {
      light(x - .008, y + u, z + v, .012, .071, .071, amber, right / 2);
    }
  } else {
    ring(.86, .471, mint);
    ring(.282, .282, amber);
    ring(.141, .282, amber);
    ring(.282, .113, amber);
    light(x, y, z, .012, .56, .012, amber);
    light(x, y, z, .012, .012, .56, amber);
    light(x - .008, y - .86, z, .012, .084, .084, ice, right / 2);
    light(x - .008, y + .86, z, .012, .084, .084, amber);
  }
  for (const s of sides) {
    for (let i = 0; i < 2; i++) {
      const cy = y + s * (1.526 + .609 * i);
      panel(back - .218, cy, 1.25, .169, .594, 2.218, ash);
      panel(back - .287, cy, 1.221, .084, .461, 1.583, slate);
      box(back - .332, cy, 1.731, .035, .246, .053, black);
      light(back - .332, cy, .603, .022, .123, .035, ice);
    }
  }
}

export function addPod(p: Station, roof: Station, deck: number) {
  if (deck !== 15) return;
  for (const pod of pods) {
    const gunnery = pod.name === 'GUNNERY', accent = gunnery ? oxide : 0x328c91;
    const centre = (pod.front + pod.back) / 2;
    roomShell(p, roof, pod.y, pod.name, accent, pod.front);
    p.sign('WALKWAY', 1.274, .255, pod.front + .043, pod.y, 2.68, 1);
    floor(p, centre, pod.y, accent);
    supports(p, centre, pod.y);
    plot(p, pod);
    for (const s of sides) for (let i = 0; i < 3; i++) {
      const x = centre + (i - 1) * 2.55;
      consoleBank(p, x, pod.y, s, gunnery, s > 0 ? i : i + 3);
      rack(p, x, pod.y, s, accent);
    }
  }
}
