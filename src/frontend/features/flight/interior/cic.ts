import {
  Color, ExtrudeGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Shape,
  type Group, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { commandLevels } from './commandLayout';
import type { Station } from './deck';

const black = 0x0a1015, coal = 0x182129, slate = 0x303f4b, blue = 0x556876;
const grey = 0x8da3af, silver = 0xb8cbd2, white = 0xe2f7ff, ice = 0xaddcee, red = 0xa52a21;
const sides = [-1, 1], right = Math.PI / 2;
export const lobby = 6.34, landing = 9.5, front = 11.9, rear = 21.8;
export const cheek = 4.84, endPlate = .4;
const jamb = .48;
const centre = (front + rear) / 2, length = rear - front;

// The jambs and two stepped head clearances also stop a floating crew member.
export function hatch(
  { box, panel, light, wall, sign }: Station, x: number, gap: number, width: number,
  id: string, face: -1 | 0 | 1 = 0,
) {
  // Keep the lobby frames symmetric. At the CIC extend only the outside
  // face, leaving the inner seals in line with the two vestibules.
  const extra = face ? jamb - .27 : 0;
  const mid = x + face * extra / 2, depth = .54 + extra, height = face ? 3.3 : 3.34;
  wall(mid, 0, depth, 2 * gap, 2.34);
  box(mid, 0, (height + 2.353) / 2, .21 + extra, gap * 2, height - 2.353, coal);
  box(mid, 0, 2.395, .492 + extra, gap * 2 - .42, .102, grey);
  light(mid, 0, 2.349, .216 + extra, gap * 2 - .88, .018, white);
  box(mid, 0, .0225, .56 + extra, gap * 2, .045, blue);
  panel(mid, 0, 2.658, depth - .008, face ? 1.84 : 1.28, face ? .375 : .276, black);
  for (const s of sides) {
    const y = s * (width + gap) / 2;
    wall(mid, y, depth, width - gap);
    wall(mid, s * (gap - .19), depth, .38, 2.02);
    box(x, y + s * .01, height / 2, .21, width - gap - .02, height, coal);
    box(mid, s * (gap + .09), 1.145, face ? depth - .016 : .46, .18, 2.29, blue);
    box(mid, s * (gap - .135), 2.245, .47 + extra, .52, .14, blue, -s * .72);
    light(mid, s * (gap + .02), 1.138, .48 + extra, .028, 1.92, ice);
    panel(mid, s * (gap + .239), 1.44, .58 + extra, .169, .341, black);
    light(mid, s * (gap + .239), 1.56, .594 + extra, .079, .023, red);
    light(mid, s * (gap + .239), 1.39, .594 + extra, .098, .057, ice);
    if (!face) sign(s > 0 ? 'LOBBY' : id, 1.14, .195, x + s * .271, 0, 2.662, s);
  }
  if (face) sign(id, 1.58, .286, x + face * jamb, 0, 2.662, face);
}

// Measure in from the strike face along the wall normal. The overlapping
// bevels leave the dark backing visible around each replaceable plate.
function shield({ panel, box, rail }: Station, x: number, y: number, nx: number, ny: number, width: number) {
  const turn = ny ? right : 0;
  panel(x - nx * .102, y - ny * .102, 1.28, .096, width, 2.4, slate, 0, turn);
  panel(x - nx * .061, y - ny * .061, 1.28, .068, width - .117, 2.283, silver, 0, turn);
  panel(x - nx * .026, y - ny * .026, 1.28, .052, width - .232, 2.168, grey, 0, turn);
  for (const s of sides) {
    const d = s * (width / 2 - .296);
    for (const z of [.53, 2.03]) {
      const u = x + ny * d, v = y + nx * d;
      rail(u, v, z, .115, .013, .115, coal, 0, turn + right);
      rail(u, v, z, .067, .021, .067, blue, 0, turn + right);
    }
  }
  box(x, y, .928, .017, width - .28, .213, coal, 0, turn);
  box(x, y, .928, .023, width - .331, .129, red, 0, turn);
}

// Cut armour plates in the lateral / vertical plane. Batch the fitted parts
// of both end walls together, leaving the removable overhead independent.
function bulkheads(p: Station, root: Group) {
  const { box, wall, panel, light, rail } = p;
  const parts: BufferGeometry[] = [];
  function plate(x: number, depth: number, tint: number, yz: number[][]) {
    const profile = new Shape();
    profile.moveTo(yz[0][0], yz[0][1]);
    for (const [y, z] of yz.slice(1)) profile.lineTo(y, z);
    const surface = new ExtrudeGeometry(profile, { depth, bevelEnabled: false })
      .rotateX(right).rotateZ(right).translate(x - depth / 2, 0, 0);
    const colors = new Float32Array(surface.attributes.position.count * 3);
    const color = new Color(tint);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    surface.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(surface);
  }

  for (const face of sides) {
    const x = face < 0 ? front : rear;
    const at = (offset: number) => x + face * offset;
    // The projecting crown sits above the illuminated hatch identifier.
    plate(at(.239), .354, grey, [[-3.41, 2.58], [-2.8, 2.96], [-1.6, 3.28],
      [1.6, 3.28], [2.8, 2.96], [3.41, 2.58], [1.38, 2.58], [1.11, 2.82], [-1.11, 2.82], [-1.38, 2.58]]);
    plate(at(.425), .041, black, [[-1.93, 2.88], [-1.32, 3.16], [1.32, 3.16], [1.93, 2.88]]);
    plate(at(.454), .039, red, [[-.82, 2.92], [-.69, 3.1], [.69, 3.1], [.82, 2.92]]);
    for (let i = -11; i <= 11; i++) box(at(.478), i * .057, 3.01, .021, .026, .157, coal, -.41);
    for (const s of sides) {
      wall(at((endPlate - .27) / 2), s * 2.96, endPlate + .27, 3.28);
      plate(x, .23, grey, [[1.32, 0], [4.6, 0], [4.6, 2.54], [3.84, 3.3], [1.32, 3.3]]
        .map(([y,z]) => [s * y,z]));
      box(at(.18), s * 3.16, 1.28, .14, 2.88, 2.48, black);
      shield(p, at(endPlate), s * 3.16, face, 0, 2.8);
      // Folding lifting handles sit in shallow sockets above the witness stripe.
      for (const t of sides) {
        const y = s * 3.16 + t * .746;
        panel(at(.399), y, 1.526, .025, .222, .604, slate);
        panel(at(.412), y, 1.526, .014, .15, .494, black);
        rail(at(.434), y, 1.526, .042, .409, .042, silver, right);
        for (const z of [1.33, 1.722]) box(at(.428), y, z, .076, .098, .073, blue);
      }
      light(at(.404), s * 3.16, 2.161, .017, 1.038, .029, ice);

      // Double return at the opening with three locking dogs and a lit reveal.
      wall(at(jamb / 2), s * 1.38, jamb, .76);
      panel(at(jamb / 2), s * 1.39, 1.17, jamb, .74, 2.34, red);
      panel(at(.29), s * 1.38, 2.438, .304, .724, .452, blue);
      box(at(.483), s * 1.082, 1.16, .028, .124, 1.992, coal);
      light(at(.498), s * 1.082, 1.16, .015, .066, 1.914, ice);
      for (const z of [.39, 1.11, 1.95]) {
        panel(at(.479), s * 1.561, z, .042, .329, .22, slate);
        box(at(.494), s * 1.561, z, .032, .253, .082, silver);
      }
    }
  }
  const skin = new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ vertexColors: true, metalness: .23, roughness: .58 }));
  skin.name = 'CIC pressure shell';
  root.add(skin);
}

export function bridge(p: Station, root: Group) {
  const { box, light, panel } = p;
  hatch(p, lobby, .85, 2.63, commandLevels[16].plate);
  for (const s of sides) {
    panel(6.216, s * 1.911, 1.67, .201, 1.37, 3.325, blue);
    box(6.16, s * 1.119, 1.09, .168, .156, .7, black);
    light(6.069, s * 1.119, 1.09, .021, .074, .42, red);
    box(6.161, s * .706, 2.66, .198, .13, .13, silver);
    box(6.052, s * .706, 2.66, .022, .042, .17, coal, -.78);
  }
  hatch(p, front, 1, 1.32, commandLevels[16].plate, -1);
  hatch(p, rear, 1, 1.32, commandLevels[16].plate, 1);
  bulkheads(p, root);
}

// The pod rests on two transverse saddles above the bottom of the hall.
function foundation({ box, light }: Station) {
  box(centre, 0, -.08, length, 9.2, .16, slate);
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

function sidesAndRoof(p: Station, roof: Station) {
  const { box, wall, panel, light, rail } = p;
  const inside = length - .23;
  wall(centre, 0, length, 9.2, 3.04);
  roof.box(centre, 0, 3.199, inside, 7.704, .154, slate);
  for (const s of sides) {
    wall(centre, s * (4.44 + cheek) / 2, length, cheek - 4.44);
    wall(centre, 4.22 * s, length, .76, 2.39);
    wall(centre, 2.11 * s, inside, .414, 2.85);
    box(centre, 4.499 * s, 1.272, inside, .076, 2.544, black);
    roof.box(centre, s * 4.154, 2.87, inside, 1.033, .179, grey, -s * right / 2);

    // The continuous liner closes the joints between four 150 mm plates.
    box(centre, s * 4.61, 1.28, length, .16, 2.48, black);
    for (let i = 0; i < 4; i++) {
      const x = front + (i + .5) * length / 4;
      shield(p, x, s * cheek, 0, s, 2.4);
      if (i === 0 || i === 3) {
        panel(x, s * cheek, 1.61, .04, 1.64, .47, slate, 0, right);
        p.sign(commandLevels[16].plate, 1.41, .289, x, s * (cheek + .024), 1.61, 1 + s);
      }
      light(x, s * cheek, 2.161, .918, .017, .029, ice);
    }

    const pitch = inside / 10;
    for (let i = 0; i < 10; i++) {
      const x = front + .115 + (i + .5) * pitch;
      for (const z of [.632, 1.829]) box(x, 4.456 * s, z, pitch - .028, .024, 1.17, coal);
      box(x, 4.442 * s, 2.271, pitch - .11, .022, .055, red);
      if (i % 3 === 0) light(x, 4.434 * s, 1.338, .044, .037, 1.654, ice);
    }
    for (const face of sides) {
      // Handholds let a floating crew member turn from the end stations into
      // the cross aisle without pulling on the display or a rack handle.
      const cx = centre + face * 3.2;
      wall(cx, s * 4.371, 1.36, .142);
      rail(cx, s * 4.327, 1.05, .054, 1.36, .054, silver, 0, right);
      for (const t of sides) box(cx + t * .622, s * 4.382, 1.05, .079, .14, .083, blue);
      panel(cx, s * 4.422, 1.685, .072, 1.465, .734, slate, 0, right);
      panel(cx, s * 4.387, 1.685, .028, 1.339, .618, blue, 0, right);
      box(cx, s * 4.366, 1.65, .578, .029, .111, black);
      box(cx, s * 4.345, 1.65, .404, .044, .05, grey);
      box(cx, s * 4.425, 2.103, 1.031, .071, .086, black);
      light(cx, s * 4.388, 2.103, .934, .029, .036, ice);
      const x = face < 0 ? front + .16 : rear - .16;
      for (let i = 0; i < 7; i++) panel(x, (1.548 + i * .441) * s, 1.263, .094, .421, 2.384, slate);
      box(x, s * 2.624, 2.647, .1, 2.601, .074, slate);
      light(x - face * .052, s * 2.624, 2.647, .036, 2.584, .028, red);
    }
  }
  const bay = inside / 11;
  for (let i = -5; i <= 5; i++) {
    const x = centre + bay * i;
    for (let j = -3; j <= 3; j++) roof.box(x, j, 3.101, bay - .027, .958, .079, slate);
    for (const s of sides) {
      roof.box(x, 2.11 * s, 2.97, bay - .006, .414, .179, coal);
      roof.light(x, 2.11 * s, 2.872, bay - .17, .129, .036, white);
      roof.light(x, .395 * s, 3.049, .151, .147, .018, ice);
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = centre + (i - 2) * inside / 5;
    roof.box(x, 0, 3.282, inside / 5 - .041, 1.632, .036, coal);
    for (const s of sides) {
      roof.box(x, s * 2.308, 3.278, inside / 5 - .041, 2.901, .036, blue);
      roof.box(x, s * 3.415, 3.288, .868, .153, .024, slate);
    }
  }
}

// Recessed pressure seals and handholds at each end of the through aisle.
function vestibule(p: Station, roof: Station, door: number, inward: number) {
  const { box, wall, light, rail } = p;
  const at = (d: number) => door + inward * d;
  for (const s of sides) {
    wall(at(.745), 1.255 * s, 1.2, .51);
    wall(at(.72), .81 * s, 1.15, .38, 2.02);
    box(at(.72), 1.198 * s, 1.122, 1.15, .392, 2.244, slate);
    for (let i = 0; i < 4; i++) {
      const x = at(.347 + .258 * i);
      box(x, s * 1.002, 1.23, .236, .037, 1.356, blue);
      light(x, s * .974, .224, .22, .047, .175, white, -.37 * s);
      roof.box(x, s * .956, 2.318, .242, .27, .569, black, -.82 * s);
      for (let j = -1; j <= 1; j++) roof.rail(x, s * (.856 - j * .082), 2.156 + j * .082, .09, .221, .09, grey, 0, right);
    }
    light(at(1.285), s * 1.012, 1.141, .054, .068, 1.797, white);
    roof.box(at(1.285), s * .865, 2.255, .089, .565, .078, blue, -s * .703);
    box(at(1.309), s * 1.143, 1.194, .069, .255, 2.371, blue);
    roof.box(at(1.33), s * 1.143, 2.828, .092, .136, .84, slate, s * .627);
    rail(at(.74), s * 1.48, 1.07, .053, 1.02, .053, silver, 0, right);
    for (const d of [.29, 1.18]) box(at(d), s * 1.43, 1.07, .066, .12, .066, coal);
    for (let j = 0; j < 6; j++) {
      light(at(.435 + j * .147), s * .99, .655, .046, .057, .012, j % 2 ? red : ice);
    }
  }
  wall(at(.68), 0, 1.36, 2, 2.34);
  roof.box(at(.625), 0, 2.717, 1.2, 2.75, .731, coal);
  box(at(1.275), 0, 2.717, .1, 2.75, .731, coal);
  for (let i = 0; i < 4; i++) roof.box(at(.347 + .258 * i), 0, 2.352, .236, 1.38, .017, slate);
  roof.light(at(1.241), 0, 2.352, .058, 1.221, .023, white);
  box(at(1.333), 0, 2.681, .042, 1.556, .345, black);
  p.sign(inward > 0 ? 'LOBBY' : 'WALKWAY', 1.274, .255, at(1.358), 0, 2.681, inward);
}

export function operations(p: Station, roof: Station) {
  foundation(p);
  sidesAndRoof(p, roof);
  vestibule(p, roof, front, 1);
  vestibule(p, roof, rear, -1);
}
