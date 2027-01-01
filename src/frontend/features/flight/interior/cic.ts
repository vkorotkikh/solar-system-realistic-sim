import { commandLevels } from './commandLayout';
import {
  roomFront as front, roomHalfWidth as cheek, roomLength as length, roomRear as rear, roomSkin, vestibuleFront,
} from './commandRooms';
import type { Station } from './deck';
import { addPodFacade } from './podFacade';

const black = 0x0a1015, coal = 0x182129, slate = 0x303f4b, blue = 0x556876;
const grey = 0x8da3af, silver = 0xb8cbd2, white = 0xe2f7ff, ice = 0xaddcee, red = 0xa52a21;
const sides = [-1, 1], right = Math.PI / 2;
export { front, rear, cheek };
const centre = (front + rear) / 2, inside = length - 2 * roomSkin;
const height = 3.3, gap = 1, lintel = 2.34, ceiling = 3.04;

// Only the two pressure doors in the armoured hall use heavy stepped frames.
export function hatch(
  { box, panel, light, wall, sign }: Station, x: number, id: string, face: number, lift: string,
) {
  const width = 2.63, depth = .54, height = 3.34;
  wall(x, 0, depth, 2 * gap, 2.34);
  box(x, 0, (height + 2.353) / 2, .21, gap * 2 + .04, height - 2.353, coal);
  box(x, 0, 2.395, .492, gap * 2 - .42, .102, grey);
  light(x, 0, 2.349, .216, gap * 2 - .88, .018, white);
  box(x, 0, .0225, .56, gap * 2, .045, blue);
  panel(x, 0, 2.658, depth - .008, 2.09, .375, black);
  for (const s of sides) {
    const y = s * (width + gap) / 2;
    wall(x, y, depth, width - gap);
    wall(x, s * (gap - .19), depth, .38, 2.02);
    // Recess the structural backing behind the bright inner face of the jamb.
    box(x, y + s * .01, height / 2, .21, width - gap - .02, height, coal);
    box(x, s * (gap + .019), 2.33, .212, .031, .12, coal);
    box(x, s * (gap + .09), 1.145, .46, .18, 2.29, blue);
    box(x, s * (gap - .135), 2.245, .47, .52, .14, blue, -s * .72);
    light(x, s * (gap + .02), 1.138, .48, .028, 1.92, ice);
    panel(x, s * (gap + .239), 1.44, .52, .169, .341, black);
    light(x, s * (gap + .239), 1.56, .54, .079, .023, red);
    light(x, s * (gap + .239), 1.39, .54, .098, .057, ice);
    panel(x, s * 1.96, 1.67, .282, 1.27, 3.18, blue);
    panel(x, s * 1.96, 1.76, .316, 1.09, 1.49, slate);
    for (let i = 0; i < 5; i++) box(x, s * 1.96, 1.34 + .094 * i, .34, .83, .043, coal);
    box(x, s * 1.96, 2.24, .346, .994, .171, red);
    light(x, s * 1.96, 2.17, .362, .721, .033, ice);
  }
  sign(id, 1.94, .286, x + face * .271, 0, 2.662, face);
  sign('LIFT ' + lift, 1.31, .286, x - face * .271, 0, 2.662, -face);
}

// The pod rests on two transverse saddles above the bottom of the hall.
function foundation({ box, light }: Station) {
  box(centre, 0, -.08, length, 2 * cheek, .16, slate);
  for (const s of sides) {
    for (const y of [1.43, 4.21]) box(centre, s * y, -.246, length, .129, .174, coal);
    const x = centre + s * 3.3;
    box(x, 0, -.37, .409, 8.745, .128, blue);
    for (const t of sides) {
      box(x, t * 3.773, -.46, .693, .779, .08, slate);
      box(x, t * 4.044, -.25, .143, .42, .082, grey, t * .65);
    }
  }
  const step = length / 10;
  for (let i = 0; i < 10; i++) {
    const x = front + (i + .5) * step;
    box(x, 0, -.205, .079, 9.137, .112, blue);
    if (i % 2 === 1) light(x, 0, -.267, .058, 2.09, .021, ice);
    box(x, 0, .007, step - .024, 1.549, .014, blue);
    for (const s of sides) {
      box(x, s * 2.647, .007, step - .024, 3.51, .014, coal);
      box(x, s * .823, .008, step - .03, .047, .016, grey);
      if (i % 2 === 0) light(x, s * .823, .017, .578, .029, .006, ice);
    }
  }
}

// The joints and coloured stripe are flush with the sheet on both faces.
// A single unbroken collider spans each run of full-height panels.
function skin({ box, wall }: Station, x: number, y: number, span: number, alongX: boolean, accent: number, shoulder = 0) {
  const bays = Math.round(span / 1.2), pitch = span / bays, joint = .016;
  wall(x, y, alongX ? span : roomSkin, alongX ? roomSkin : span);
  // Lap only the internal edges so rounding instance transforms to Float32
  // cannot open a hairline sightline through a joint.
  const lap = .00001;
  function strip(offset: number, width: number, low: number, high: number, color: number) {
    const top = high < height ? high + lap : high;
    box(x + (alongX ? offset : 0), y + (alongX ? 0 : offset), (low + top) / 2,
      roomSkin, width, top - low, color, 0, alongX ? right : 0);
  }
  for (const s of sides) strip(s * (span / 2 - joint / 4), joint / 2, 0, height, coal);
  for (let i = 0; i < bays; i++) {
    const mid = (i + .5) * pitch - span / 2;
    const width = pitch - joint + lap;
    strip(mid, width, 0, .21, slate);
    strip(mid, width, .21, 2.25, grey);
    strip(mid, width, 2.25, 2.31, accent);
    const outer = shoulder < 0 ? i === 0 : shoulder > 0 && i === bays - 1;
    strip(mid, width, 2.31, height, outer ? 0x0e161e : blue);
    if (i > 0) strip(mid - pitch / 2, joint, 0, height, coal);
  }
}

function doorway(p: Station, x: number, y: number, name: string, accent: number) {
  const { wall, box, light, sign } = p;
  const depth = .08, trim = .11, end = x + roomSkin / 2;
  wall(x, y, depth, gap * 2, lintel);
  box(end, y, (lintel + trim + height) / 2, roomSkin, 2 * gap, height - lintel - trim, blue);
  // Set the backing a few millimetres above the light's lower face.
  box(x, y, lintel + trim / 2 + .002, depth, 2 * (gap + trim), trim - .004, coal);
  light(x, y, lintel + .014, depth + .004, 1.32, .028, white);
  box(x, y, 2.68, depth, 1.98, .39, black);
  // The CIC nameplate sits at the outer mouth of its vestibule.
  if (y !== 0) sign(name, 1.79, .28, x - .043, y, 2.68, -1);
  for (const s of sides) {
    skin(p, end, y + s * (cheek + gap) / 2, cheek - gap, false, accent, s);
    const jamb = y + s * (gap + trim / 2);
    wall(x, jamb, depth, trim);
    box(x, jamb, lintel / 2, depth, trim, lintel, coal);
    light(x, jamb, 1.185, depth + .004, .023, 1.94, ice);
    const keypad = y + s * 1.24;
    box(x, keypad, 1.42, depth, .174, .33, slate);
    light(x, keypad, 1.51, depth + .004, .09, .019, accent);
    light(x, keypad, 1.37, depth + .004, .104, .057, ice);
  }
}

// Each pod has a single forward entrance and a continuous rear skin.
export function roomShell(p: Station, roof: Station, y: number, name: string, accent: number, frontX = front) {
  const mid = frontX + length / 2;
  doorway(p, frontX, y, name, accent);
  skin(p, frontX + length - roomSkin / 2, y, 2 * cheek, false, accent);
  addPodFacade(p, roof, frontX, y);
  for (const s of sides) {
    skin(p, mid, y + s * (cheek - roomSkin / 2), inside, true, accent);
    for (const end of sides) {
      const x = mid + end * inside / 4;
      p.sign(name, 1.53, .28, x, y + s * (cheek + .003), 2.67, 1 + s);
    }
  }

  // The suspended lights and roof lift away together in the deck plan.
  const width = 2 * (cheek - roomSkin), bay = inside / 11;
  const panelZ = ceiling + roomSkin / 2 + (y === 0 ? .01 : 0);
  p.wall(mid, y, length, 2 * cheek, ceiling);
  roof.box(mid, y, height - .05 - roomSkin / 2, inside, width, roomSkin, blue);
  if (y !== 0) for (const s of sides) p.wall(mid, y + s * 2.11, inside, .414, 2.85);
  for (let i = -5; i <= 5; i++) {
    const x = mid + bay * i;
    roof.box(x, y, 3.135, .055, width, .16, coal);
    for (let j = -4; j <= 4; j++) roof.box(x, y + j, panelZ, bay - .027, .982, roomSkin, slate);
    if (y === 0) continue;
    for (const s of sides) {
      roof.box(x, y + 2.11 * s, 2.97, bay - .006, .414, .187, coal);
      roof.light(x, y + 2.11 * s, 2.868, bay - .17, .129, .036, white);
      roof.light(x, y + .395 * s, ceiling + .003, .151, .147, .012, ice);
    }
  }
}

// Square mesh suspended over the sight well. The thin lit edges sit on the
// bars so the floor and the two hatches below remain visible through it.
function grate({ box, light }: Station, x: number, span: number) {
  const step = span / 24, half = 9 * step;
  for (let i = -9; i <= 9; i++) {
    box(x, i * step, -.018, span, .021, .036, grey);
    light(x, i * step, .001, span, .009, .003, 0xbfecff);
  }
  for (let i = -12; i < 12; i++) {
    const u = x + (i + .5) * step;
    box(u, 0, -.025, .02, 2 * half, .047, silver);
    light(u, 0, -.001, .012, 2 * half, .003, 0x98cedf);
  }
  for (const s of sides) {
    box(x, s, -.064, span, .2, .126, slate);
    light(x, s * .948, .002, span, .021, .006, white);
    // A sill overlaps the neighbouring floor at each end of the open mesh.
    box(x + s * span / 2, 0, -.04, .078, 2 * gap, .09, blue);
  }
}

function vestibule(p: Station, roof: Station) {
  const { box, wall, light, panel } = p;
  const span = front - vestibuleFront, mid = vestibuleFront + span / 2, bay = span / 3;
  const mouth = vestibuleFront + .05;
  grate(p, mid, span);
  wall(mouth, 0, .1, 2 * gap, lintel);
  box(mouth, 0, (3.23 + lintel) / 2 + .002, .1, 2.2, 3.23 - lintel - .004, blue);
  panel(vestibuleFront, 0, 2.68, .046, 2.08, .41, black);
  p.sign(commandLevels[16].plate, 1.5, .3, vestibuleFront - .026, 0, 2.68, -1);
  p.sign('LIFTS A / B', 1.65, .255, front + .043, 0, 2.68, 1);
  light(mouth, 0, lintel + .018, .105, 1.46, .036, white);
  roof.box(mid, 0, 2.86, span, 2.2, .08, slate);
  wall(mid, 0, span, 2 * gap, 2.49);
  for (const s of sides) {
    wall(mid, s * 1.05, span, .1);
    wall(mid, s * .95, span, .1, lintel);
    box(mid, s * 1.074, 1.45, span, roomSkin, 2.9, coal);
    // Longitudinal pipes and collars tucked into the clipped roof corners.
    for (const [offset, diameter, tint] of [[.505, .12, silver], [.666, .094, red]]) {
      roof.rail(mid, s * offset, 2.57, diameter, span, diameter, tint, 0, right);
      for (let i = 0; i < 3; i++) {
        roof.rail(vestibuleFront + (i + .24) * bay, s * offset, 2.57,
          diameter + .034, .065, diameter + .034, slate, 0, right);
      }
    }
  }

  for (let i = 0; i < 3; i++) {
    const x = vestibuleFront + (i + .5) * bay, rib = i ? x - bay / 2 : mouth;
    box(rib, 0, -.081, .084, 2, .095, blue);
    roof.box(x, 0, 2.68, bay - .05, .798, .29, black);
    for (let j = -4; j <= 4; j++) {
      roof.box(x + j * .072, 0, 2.515, .034, .765, .05, grey);
    }
    if (i) roof.box(rib, 0, 2.66, .08, 2.07, .34, slate);
    for (const s of sides) {
      // The padded cassettes, jambs and toe lights all stay outside ±1 m.
      box(rib, s * 1.052, 1.22, .092, .096, 2.44, blue);
      light(rib, s * 1.019, 1.235, .105, .038, 1.96, white);
      panel(x, s * 1.037, 1.25, .054, bay - .128, 1.86, slate, 0, right);
      for (let k = -1; k <= 1; k++) {
        panel(x, s * 1.016, 1.25 + k * .557, .031, bay - .174, .526, blue, 0, right);
      }
      box(x, s * 1.035, .15, bay - .09, .062, .3, black);
      light(x, s * 1.009, .21, bay - .153, .018, .046, white);
      panel(x, s * 1.094, 1.33, .009, bay - .137, 2.10, grey, 0, right);
      box(x, s * 1.097, 1.96, bay - .275, .006, .058, slate);
      light(x, s * 1.095, 2.57, bay - .094, .01, .036, ice);
      roof.box(x, s * .911, 2.497, bay, .412, .065, slate, -s * right / 2);
      roof.light(x, s * .386, 2.52, bay - .112, .024, .041, ice);
      if (i) roof.box(rib, s * .893, 2.485, .086, .327, .079, grey, -s * right / 2);
    }
  }
}

function cicLighting(p: Station, roof: Station) {
  for (const s of sides) {
    for (const t of sides) {
      // Shallow octagonal bezels, with the diffuser flush at the head limit.
      const x = centre + t * 2.15, y = s * 1.8;
      roof.rail(x, y, ceiling + .022, 1.08, .032, 1.08, black, right);
      roof.rail(x, y, ceiling + .015, 1, .024, 1, grey, right);
      roof.disk(x, y, ceiling + .006, .86, .86, .012, white);
    }
    p.wall(centre, s * 4.5, inside, .13, 2.6);
    const pitch = inside / 6;
    for (let i = 0; i < 6; i++) {
      const x = centre + (i - 2.5) * pitch;
      p.box(x, s * 4.51, 2.72, pitch - .03, .11, .24, coal);
      p.light(x, s * 4.447, 2.72, pitch - .17, .024, .085, white);
    }
  }
}

// Two shallow niches share a dark surround on the inside of the sealed end.
// The sill and centre stile pick up contact before the recessed panels.
function rearRecesses({ box, wall, panel, light }: Station) {
  wall(rear - .1075, 0, .145, 2.8);
  box(rear - .0575, 0, 1.29, .045, 2.8, 2.58, black);
  box(rear - .13, 0, 1.28, .1, .107, 2.56, slate);
  box(rear - .127, 0, .312, .102, 2.79, .582, coal);
  for (const s of sides) {
    const y = s * .69;
    panel(rear - .085, y, 1.4, .032, 1.21, 1.592, grey);
    panel(rear - .103, y, 1.4, .022, 1.13, 1.50, 0xd8e1df);
    box(rear - .127, s * 1.348, 1.29, .1, .102, 2.58, slate);
    box(rear - .13, y, .593, .1, 1.274, .066, grey);
    box(rear - .121, y, 2.386, .088, 1.266, .353, coal);
    light(rear - .172, y, 2.43, .016, 1.27, .036, 0xff3929);
    for (let i = -4; i <= 4; i++) box(rear - .168, y + i * .119, 2.291, .017, .078, .053, black);
    panel(rear - .178, y, .307, .004, 1.17, .393, slate);
  }
}

export function operations(p: Station, roof: Station) {
  foundation(p);
  roomShell(p, roof, 0, commandLevels[16].plate, red);
  vestibule(p, roof);
  cicLighting(p, roof);
  rearRecesses(p);
  for (const face of sides) {
    // Interior grab rails serve both turns from the cross aisles.
    for (const s of sides) {
      const cx = centre + face * 3.2;
      p.wall(cx, s * 4.46, 1.36, .21);
      p.rail(cx, s * 4.382, 1.05, .054, 1.36, .054, silver, 0, right);
      for (const t of sides) p.box(cx + t * .622, s * 4.47, 1.05, .079, .19, .083, blue);
      p.panel(cx, s * 4.536, 1.685, .065, 1.465, .734, slate, 0, right);
      p.panel(cx, s * 4.493, 1.685, .028, 1.339, .618, blue, 0, right);
      p.box(cx, s * 4.47, 1.65, .578, .029, .111, black);
      p.box(cx, s * 4.448, 1.65, .404, .044, .05, grey);
      p.light(cx, s * 4.56, 2.103, .934, .029, .036, ice);
    }
  }
}
