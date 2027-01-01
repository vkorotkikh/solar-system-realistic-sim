import type { Station } from './deck';

const black = 0x091016, coal = 0x1c2832, slate = 0x384957, steel = 0x637989;
const ash = 0xa6b7bf, oxide = 0xaf3729;
const ice = 0xc4edfc, mint = 0x84f7ce, amber = 0xff853e;
const sides = [-1, 1], right = Math.PI / 2;
export const pods = [
  { name: 'GUNNERY', front: 12.55, back: 17.55, y: -6.35 },
  { name: 'GNC', front: 19.65, back: 23.6, y: 3.05 },
] as const;
type Pod = typeof pods[number];

function portal({ box, wall, light, panel, rail, sign }: Station, { front, y, name }: Pod) {
  // The threshold meets the far edge of the crossing, flush with the open guard.
  const x = front + .25;
  wall(x, y, .5, 2, 2.34);
  box(x, y, .022, .5, 2, .044, steel);
  box(x, y, 2.395, .48, 1.66, .11, ash);
  light(x, y, 2.349, .18, 1.15, .018, ice);
  panel(x, y, 2.63, .488, 2.63, .38, black);
  sign(name, name === 'GNC' ? .79 : 1.76, .345, front, y, 2.63, -1);
  sign('WALKWAY', 1.76, .345, front + .5, y, 2.63, 1);
  panel(x, y, 2.98, .44, 2.51, .25, slate);
  panel(x - .184, y, 2.98, .09, 2.13, .209, oxide);
  for (let i = -12; i <= 12; i++) box(x - .231, y + i * .077, 2.98, .026, .035, .157, black, -.38);
  for (const s of sides) {
    wall(x, y + s * 1.9, .5, 1.8);
    wall(x, y + s * .81, .5, .38, 2.02);
    box(x, y + s * 1.87, 1.19, .28, 1.716, 2.38, ash);
    box(x, y + s * 1.105, 1.12, .475, .21, 2.24, steel);
    box(x, y + s * .875, 2.225, .48, .544, .152, steel, -s * .76);
    light(x, y + s * 1.029, 1.092, .49, .027, 1.908, ice);
    panel(x, y + s * 1.294, 1.36, .46, .154, .374, black);
    for (const t of sides) light(x, y + s * 1.294, 1.36 + t * .075, .47, .093, .035, t < 0 ? ice : amber);

    // Keep a handhold within reach as crew turn back through the hatch.
    const grip = y + s * 1.829;
    panel(x + .152, grip, 1.22, .059, 1.107, 1.884, slate);
    panel(x + .175, grip, 1.54, .04, .884, .884, coal);
    for (let i = 0; i < 5; i++) box(x + .198, grip, 1.44 + i * .085, .029, .625, .032, steel);
    rail(x + .224, grip, 1.04, .046, .991, .046, ash);
    for (const t of sides) box(x + .195, grip + t * .469, 1.04, .108, .067, .065, black);

    // Recessed web, crossed gussets and a strip lamp beside the corner vents.
    const cy = y + s * 1.91;
    panel(x - .148, cy, 1.235, .042, 1.087, 2.142, black);
    for (const t of sides) box(x - .18 + .004 * t, cy, 1.235, .095, .098, 2.291, ash, t * .464);
    box(x - .182, cy, 1.235, .084, 1.075, .086, ash);
    panel(x - .207, cy, 1.235, .068, .342, .264, steel);
    box(x - .16, y + s * 2.53, 1.19, .135, .164, 2.38, slate);
    light(x - .23, y + s * 2.53, 1.19, .027, .084, 1.986, ice);
    panel(x - .111, y + s * 1.719, 2.738, .062, .825, .361, steel);
    for (let i = -1; i <= 1; i++) box(x - .148, y + s * 1.719, 2.738 + i * .074, .026, .661, .038, black);
    for (let i = 0; i < 16; i++) box(x - .173, y + s * 2.68, .481 + i * .094, .107, .097, .058, oxide, -.35);
  }
}

function shell(p: Station, roof: Station, { front, back, y }: Pod) {
  const { box, wall, panel, light } = p;
  const bays = Math.round(back - front);
  const mid = (front + back) / 2, length = back - front, pitch = length / bays;
  // A shallow ribbed underside keeps the deck clear of the CIC crown below.
  box(mid, y, -.052, length, 5.6, .104, coal);
  wall(back - .19, y, .38, 5.6);
  box(back - .105, y, 1.19, .21, 5.48, 2.38, steel);
  for (const x of [front + .25, back - .105]) {
    box(x, y, 2.76, .201, 3.808, .84, ash);
    for (const s of sides) box(x, y + s * 1.904, 2.34, .194, .84 * Math.SQRT2, .84 * Math.SQRT2, ash, right / 2);
  }
  wall(mid, y, length, 5.6, 2.98);
  roof.box(mid + .073, y, 3.15, length - .146, 3.808, .12, slate);
  roof.box(mid, y, 3.014, length - .74, .43, .068, steel);
  for (const s of sides) {
    wall(mid, y + s * 2.631, length, .338);
    wall(mid, y + s * 2.32, length, .96, 2.34);
    box(mid, y + s * 2.618, 1.19, length - .16, .195, 2.38, black);
    for (const z of [.123, 2.283]) box(mid, y + s * 2.661, z, length, .26, .246, ash);
    roof.box(mid, y + s * 2.28, 2.77, length, 1.26, .18, ash, -s * right / 2);
    box(mid, y + s * .844, .011, length - .46, .036, .018, ash);
    box(mid, y + s * 2.06, -.123, length, .39, .073, steel);
    for (let i = 0; i < bays; i++) {
      const x = front + (i + .5) * pitch;
      panel(x, y + s * 2.519, 1.24, .098, pitch - .049, 2.242, slate, 0, right);
      box(x, y + s * 2.46, 2.135, pitch - .092, .04, .073, oxide);
      box(x, y + s * 2.74, 1.2, .104, Math.hypot(pitch - .13, 2.07), .124, steel,
        (i % 2 ? -1 : 1) * Math.atan2(2.07, pitch - .13), right);
      box(x, y + s * 2.732, 1.2, pitch, .084, .075, steel);
      box(x, y + s * 2.73, .191, .426, .135, .228, slate);
      light(x, y + s * 2.789, .192, .268, .021, .047, ice);
      box(x, y + s * 1.657, .003, pitch - .025, 1.54, .015, slate);
      roof.box(x, y + s * 1.06, 3.047, pitch, .316, .101, black);
      roof.light(x, y + s * 1.06, 2.992, pitch - .187, .173, .023, ice);
    }
  }
  for (let i = 0; i < bays; i++) {
    const x = front + (i + .5) * pitch;
    box(x, y, .004, pitch - .025, 1.59, .014, slate);
    box(x, y, -.119, .134, 5.54, .057, steel);
    light(x, y, -.151, .078, 1.314, .017, ice);
    const inset = i === 0 ? .174 : 0;
    roof.box(x + inset / 2, y, 3.237, pitch - .038 - inset, 3.786, .092, ash);
    roof.box(x + inset / 2, y, 3.057, pitch - .039 - inset, 1.45, .081, coal);
  }
}

// Brace the nearer room to the side wall, leaving the second crossing clear.
function supports({ box, rail }: Station, { front, back, y, name }: Pod) {
  for (const s of sides) {
    if (name === 'GNC') {
      const cy = y + s * 2.06;
      box(back + .2, cy, 1.22, .4, .27, 2.51, slate);
      for (const z of [.022, 2.403]) box(back + .2, cy, z, .4, .56, .268, steel);
    } else {
      const x = (front + back) / 2 + s * 1.68;
      const end = -11.55, edge = y - 2.7, reach = edge - end, mid = (edge + end) / 2;
      box(x, end + .088, 1.187, .56, .176, 2.66, steel);
      for (const z of [.022, 2.352]) box(x, mid, z, .33, reach, .268, slate);
      for (const t of sides) box(x + t * .066, mid, 1.187, .129, Math.hypot(reach - .14, 2.33),
        .152, steel, t * Math.atan2(2.33, reach - .14));
      rail(x + s * .209, mid, .111, .103, reach, .103, oxide);
    }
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

function consoleBank(p: Station, x: number, y: number, s: number, gunnery: boolean) {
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
  panel(x, y + s * 2.352, 1.583, .264, 1.939, 1.073, black, 0, right);
  box(x, y + s * 2.217, 1.583, 1.764, .029, .863, 0x102433);
  const trace = (i: number) => s * Math.sin(i * .54) * .26;
  for (let i = -5; i <= 5; i++) {
    const u = x + i * .146;
    box(u, y + s * 1.981, .95, .119, .298, .078, slate, s * .151);
    light(u, y + s * 2.056, 1.008, .088, .041, .022, i % 4 ? ice : amber, s * .151);
    if (gunnery) {
      const level = [4, 3, 4, 5, 3, 2][(i + 5) % 6];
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
function plot({ panel, box, light, sign }: Station, { back, y, name }: Pod) {
  const x = back - .36, z = 1.62, gunnery = name === 'GUNNERY';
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
    shell(p, roof, pod);
    portal(p, pod);
    supports(p, pod);
    plot(p, pod);
    for (const s of sides) consoleBank(p, (pod.front + pod.back) / 2, pod.y, s, pod.name === 'GUNNERY');
  }
}
