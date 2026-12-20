import type { Station } from './deck';

const black = 0x091016, coal = 0x1c2832, slate = 0x384957, steel = 0x637989;
const ash = 0xa6b7bf, silver = 0xc9d6d8, oxide = 0xaf3729, rust = 0x6c271e;
const ice = 0xc4edfc, mint = 0x84f7ce, amber = 0xff853e;
const sides = [-1, 1], right = Math.PI / 2;

function portal({ box, wall, light, panel, sign }: Station, x: number, y: number, triage: boolean) {
  wall(x, y, .5, 2, 2.34);
  box(x, y, .022, .5, 2, .044, steel);
  box(x, y, 2.395, .48, 1.66, .11, ash);
  light(x, y, 2.337, .18, 1.15, .018, ice);
  const nameZ = triage ? 2.522 : 2.63, ventZ = triage ? 2.687 : 2.98;
  const h = triage ? .192 : .345, ventH = triage ? .134 : .209;
  panel(x, y, nameZ, .488, 2.63, h + .035, black);
  sign(triage ? 'TRIAGE' : 'REFUGE CONTROL', triage ? .932 : 2.211, h, x - .25, y, nameZ, -1);
  panel(x, y, ventZ, .44, 2.51, ventH + .042, slate);
  panel(x - .184, y, ventZ, .09, 2.13, ventH, oxide);
  for (let i = -12; i <= 12; i++) box(x - .231, y + i * .077, ventZ, .026, .035, ventH * .75, black, -.38);
  for (const s of sides) {
    wall(x, y + s * 2.1, .5, 2.2);
    wall(x, y + s * .81, .5, .38, 2.02);
    box(x, y + s * 2.07, 1.19, .28, 2.14, 2.38, ash);
    box(x, y + s * 1.105, 1.12, .475, .21, 2.24, steel);
    box(x, y + s * .875, 2.225, .48, .544, .152, steel, -s * .76);
    light(x, y + s * 1.029, 1.092, .49, .027, 1.908, ice);
    panel(x, y + s * 1.294, 1.36, .46, .154, .374, black);
    for (const t of sides) light(x, y + s * 1.294, 1.36 + t * .075, .47, .093, .035, t < 0 ? ice : amber);

    // Slotted armour and gussets over the dark pockets either side of the throat.
    const cy = y + s * 2.08;
    panel(x - .148, cy, 1.235, .042, 1.424, 2.142, black);
    for (const t of sides) box(x - .18, cy, 1.235, .095, .098, 2.447, ash, t * .588);
    box(x - .182, cy, 1.235, .084, 1.48, .086, ash);
    panel(x - .207, cy, 1.235, .068, .342, .264, steel);
    box(x - .16, y + s * 2.92, 1.19, .135, .218, 2.38, slate);
    light(x - .23, y + s * 2.92, 1.19, .027, .115, 1.986, ice);
    if (!triage) {
      panel(x - .111, y + s * 1.819, 2.738, .062, .825, .361, steel);
      for (let i = -1; i <= 1; i++) box(x - .148, y + s * 1.819, 2.738 + i * .074, .026, .661, .038, black);
    }
    for (let i = 0; i < 16; i++) box(x - .173, y + s * 3.08, .481 + i * .094, .107, .097, .058, oxide, -.35);
  }
}

function shell(p: Station, roof: Station, front: number, back: number, y: number, triage: boolean) {
  const { box, wall, panel, light } = p;
  const bays = triage ? 5 : 3;
  const mid = (front + back) / 2, length = back - front, pitch = length / bays;
  box(mid, y, -.052, length, 6.4, .104, coal);
  wall(back - .16, y, .32, 6.4);
  box(back - .105, y, 1.19, .21, 6.28, 2.38, steel);
  // D14 sits directly under the vault trusses. Move the crown down and out
  // along the same 45-degree slope to keep the side cladding interchangeable.
  const drop = triage ? .51 : 0, span = 4.606 + 2 * drop;
  const shoulder = (0.8 - drop) * Math.SQRT2;
  for (const x of [front + .25, back - .105]) {
    box(x, y, 2.747 - drop / 2, .201, span, .814 - drop, ash);
    for (const s of sides) box(x, y + s * span / 2, 2.34, .194, shoulder, shoulder, ash, right / 2);
  }
  wall(mid, y, length, 6.4, 2.98 - drop);
  roof.box(mid + .073, y, 3.15 - drop, length - .146, span, .12, slate);
  for (const s of sides) {
    wall(mid, y + s * 3.031, length, .338);
    wall(mid, y + s * 2.72, length, .96, 2.34);
    box(mid, y + s * 3.018, 1.19, length - .16, .195, 2.38, black);
    for (const z of [.123, 2.283]) box(mid, y + s * 3.061, z, length, .26, .246, ash);
    roof.box(mid, y + s * (2.68 + drop / 2), 2.77 - drop / 2, length,
      1.26 - drop * Math.SQRT2, .18, ash, -s * right / 2);
    box(mid, y + s * .894, .011, length - .46, .036, .018, ash);
    box(mid, y + s * 2.46, -.123, length, .39, .073, steel);
    for (let i = 0; i < bays; i++) {
      const x = front + (i + .5) * pitch;
      panel(x, y + s * 2.919, 1.24, .098, pitch - .049, 2.242, slate, 0, right);
      box(x, y + s * 2.86, 2.135, pitch - .092, .04, .073, oxide);
      // The local Y axis turns towards -X, so the diagonals run along the hull.
      box(x, y + s * 3.14, 1.2, .104, Math.hypot(pitch - .13, 2.07), .124, steel,
        (i % 2 ? -1 : 1) * Math.atan2(2.07, pitch - .13), right);
      box(x, y + s * 3.132, 1.2, pitch, .084, .075, steel);
      box(x, y + s * 3.13, .191, .426, .135, .228, slate);
      light(x, y + s * 3.189, .192, .268, .021, .047, ice);
      box(x, y + s * 1.997, .003, pitch - .025, 2.04, .015, slate);
      roof.box(x, y + s * 1.06, 3.047 - drop, pitch, .316, .101, black);
      roof.light(x, y + s * 1.06, 2.992 - drop, pitch - .187, .173, .023, ice);
    }
  }
  for (let i = 0; i < bays; i++) {
    const x = front + (i + .5) * pitch;
    box(x, y, .004, pitch - .025, 1.685, .014, slate);
    box(x, y, -.119, .134, 6.34, .057, steel);
    light(x, y, -.151, .078, 1.314, .017, ice);
    const inset = i === 0 ? .174 : 0;
    roof.box(x + inset / 2, y, 3.237 - drop, pitch - .038 - inset, span - .022, .092, ash);
    roof.box(x + inset / 2, y, 3.057 - drop, pitch - .039 - inset, 1.45, .081, coal);
  }

  // Box girders land on the aft bulkhead. The longer cantilever has two braced webs.
  const reach = 24 - back;
  for (const s of sides) {
    const cy = y + s * 2.46;
    box(23.922, cy, 1.253, .156, .54, 2.768, steel);
    for (const z of [.022, 2.474]) box(back + reach / 2, cy, z, reach, .343, .268, slate);
    if (reach > 1) {
      for (const t of sides) box(back + reach / 2, cy, 1.248, .202, Math.hypot(reach - .14, 2.452), .194,
        steel, t * Math.atan2(2.452, reach - .14), right);
      p.rail(back + reach / 2, cy - s * .343, .146, .132, reach, .132, rust, 0, right);
    }
  }
}

// Restraint belts, segmented pads and a raised head end on a locking stretcher.
function stretcher({ box, wall, rail }: Station, x: number, y: number) {
  wall(x, y, 2.24, 1.02);
  box(x, y, .068, 2.2, .925, .136, steel);
  box(x, y, .373, 1.27, .663, .58, coal);
  box(x, y, .671, 2.22, .966, .161, ash);
  for (let i = 0; i < 3; i++) box(x - .809 + .539 * i, y, .799, .531, .809, .139, slate);
  box(x + .799, y, .91, .805, .574, .149, steel, -.38, right);
  box(x + .93, y, 1.042, .52, .202, .118, silver, -.38, right);
  for (const s of sides) {
    box(x - .106 + s * .481, y, .824, .117, .841, .112, oxide);
    rail(x, y + s * .47, .916, .047, 1.594, .047, silver, 0, right);
    for (const t of sides) rail(x + t * .782, y + s * .47, .828, .04, .189, .04, steel, right);
  }
}

function consoleBank(p: Station, x: number, y: number, s: number, triage: boolean) {
  const { wall, box, panel, light } = p;
  wall(x, y + s * 2.321, 2.137, 1.158);
  box(x, y + s * 2.49, .447, 1.887, .736, .879, steel);
  for (const t of sides) {
    panel(x + .454 * t, y + s * 2.12, .413, .067, .847, .62, slate, 0, right);
    box(x + .454 * t, y + s * 2.086, .57, .243, .026, .057, black);
  }
  box(x, y + s * 2.286, .928, 2.115, 1.068, .165, coal, s * .151);
  panel(x, y + s * 2.752, 1.628, .296, 2.02, 1.056, black, 0, right);
  box(x, y + s * 2.602, 1.63, .029, 1.828, .829, 0x102433, 0, right);
  for (let i = -5; i <= 5; i++) {
    const u = x + i * .154;
    box(u, y + s * 2.128, 1.012, .128, .374, .075, slate, s * .151);
    light(u, y + s * 2.237, 1.058, .091, .047, .031, i % 4 ? ice : amber, s * .151);
    if (triage) {
      const h = [.069, .073, .338, .576, .093, .123][(i + 5) % 6];
      light(u, y + s * 2.577, 1.694, .043, .033, h, mint);
    } else {
      const level = [4, 3, 4, 5, 3, 2][(i + 5) % 6];
      for (let j = 0; j < level; j++) light(u, y + s * 2.577, 1.43 + j * .111, .096, .033, .056,
        j === level - 1 ? amber : ice);
    }
  }
  light(x, y + s * 2.577, triage ? 1.694 : 1.318, 1.627, .032, .014, triage ? mint : steel);
}

export function addPod(p: Station, roof: Station, deck: number) {
  if (deck !== 14 && deck !== 15) return;
  const triage = deck === 14;
  const front = triage ? 13.8 : 19.73, back = triage ? 20.5 : 23.85, y = triage ? -6.35 : 3.05;
  shell(p, roof, front, back, y, triage);
  portal(p, front + .25, y, triage);
  if (triage) {
    // Project the armoured brow far enough to mark Triage from the bridge below.
    const x = front - 1.61;
    p.wall(front - .8, y, 1.61, 5.58, 2.24);
    roof.box(front - .8, y, 2.555, 1.6, 5.54, .4, slate);
    roof.panel(x, y, 2.51, .13, 5.56, .52, ash);
    roof.panel(x - .078, y, 2.5, .054, 2.48, .27, coal);
    roof.light(x - .115, y, 2.51, .029, 1.54, .092, oxide);
    for (const side of sides) {
      roof.box(x + .64, y + 2.79 * side, 2.516, 1.45, .55, .16, ash, -side * .78);
      roof.box(x + .56, y + 1.54 * side, 2.323, 1.11, 2.18, .133, steel);
      roof.light(x + .266, y + 1.54 * side, 2.25, .067, 1.93, .02, ice);
    }
  }
  for (const s of sides) {
    if (triage) stretcher(p, front + 2.148, y + s * 1.842);
    consoleBank(p, back - 1.827, y, s, triage);
    for (let i = 0; i < 3; i++) {
      const cy = y + s * (1.013 + .711 * i);
      p.panel(back - .218, cy, 1.25, .169, .694, 2.271, ash);
      p.panel(back - .287, cy, 1.221, .084, .536, 1.517, slate);
      p.box(back - .332, cy, 1.731, .035, .246, .053, black);
    }
  }
  p.panel(back - .226, y, 1.488, .152, 1.276, 1.77, coal);
  if (triage) {
    p.light(back - .306, y, 1.726, .029, .566, .172, mint);
    p.light(back - .306, y, 1.726, .029, .172, .566, mint);
  } else {
    for (let i = -2; i <= 2; i++) p.light(back - .306, y + i * .158, 1.726, .029, .086, .462, ice);
  }
  p.sign(triage ? 'MEDICAL' : 'AIR SUPPLY', 1.058, .242, back - .312, y, 1.15, -1);
}
