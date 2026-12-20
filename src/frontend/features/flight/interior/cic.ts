import {
  Color, ExtrudeGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Shape,
  type Group, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Station } from './deck';

const black = 0x0a1015, coal = 0x182129, slate = 0x303f4b, blue = 0x556876;
const grey = 0x8da3af, silver = 0xb8cbd2, white = 0xe2f7ff, ice = 0xaddcee, red = 0xa52a21;
const sides = [-1, 1], right = Math.PI / 2;
const lobby = 6.34, landing = 11.95, front = 13.175, rear = 19.82;
const centre = (front + rear) / 2, length = rear - front;

// The jambs and two stepped head clearances also stop a floating crew member.
export function hatch(
  { box, panel, light, wall, sign }: Station, x: number, gap: number, width: number, id: string, height = 3.34,
) {
  wall(x, 0, .54, 2 * gap, 2.34);
  box(x, 0, (height + 2.353) / 2, .21, gap * 2, height - 2.353, coal);
  box(x, 0, 2.395, .492, gap * 2 - .42, .102, grey);
  light(x, 0, 2.349, .216, gap * 2 - .88, .018, white);
  box(x, 0, .0225, .56, gap * 2, .045, blue);
  panel(x, 0, 2.658, .532, 1.28, .276, black);
  for (const s of sides) {
    const y = s * (width + gap) / 2;
    wall(x, y, .54, width - gap);
    wall(x, s * (gap - .19), .54, .38, 2.02);
    box(x, y, height / 2, .21, width - gap, height, coal);
    box(x, s * (gap + .09), 1.145, .46, .18, 2.29, blue);
    box(x, s * (gap - .135), 2.245, .47, .52, .14, blue, -s * .72);
    light(x, s * (gap + .02), 1.138, .48, .028, 1.92, ice);
    panel(x, s * (gap + .239), 1.44, .58, .169, .341, black);
    light(x, s * (gap + .239), 1.56, .594, .079, .023, red);
    light(x, s * (gap + .239), 1.39, .594, .098, .057, ice);
    sign(s > 0 ? 'LIFTS' : id, 1.14, .195, x + s * .271, 0, 2.662, s);
  }
}

// Trace the guards around both shoulders of the wider landing. Each straight
// section uses the same endpoints for its handrail, kick plate and collision.
function guards({ box, panel, rail, wall }: Station) {
  for (const s of sides) {
    function run(x: number, y: number, dx: number, dy: number, bays: number) {
      const span = dx + dy, turn = dy ? right : 0;
      const cx = x + dx / 2, cy = s * (y + dy / 2);
      wall(cx, cy, dx || .125, dy || .125);
      box(cx, cy, .084, span - (dy ? .118 : 0), .118, .168, grey, 0, turn);
      for (const z of [.36, .96]) box(cx, cy, z, span - (dy ? .041 : 0), .041, .044, silver, 0, turn);
      rail(cx, cy, 1.073, .065, span, .065, silver, 0, right - turn);
      for (let i = 0; i < bays; i++) {
        rail(x + dx * i / bays, s * (y + dy * i / bays), .566, .054, 1.018, .054, silver, right);
        if (dy || bays < 3 || i % 4 === 0 || i % 4 === 3) continue;
        const post = x + dx * (i + .5) / bays;
        panel(post, cy, .499, .06, span / bays - .05, .76, grey, 0, right);
        box(post, cy, .823, .217, .068, .046, slate);
      }
    }
    run(6.57, 1.105, landing - 6.57, 0, 7);
    run(landing, 1.105, 0, 2.42 - 1.105, 2);
    run(landing, 2.42, front - .14 - landing, 0, 2);
    box(front - .161, s * 2.42, .562, .089, .099, 1.09, blue);
  }
}

function grating(p: Station) {
  const { box, light } = p;
  const mid = (lobby + front) / 2, span = front - lobby;
  box(mid - .0575, 0, -.075, span - .115, 2.34, .15, coal);
  box(mid, 0, .016, 6.39, 1.64, .026, coal);
  for (let i = 0; i < 6; i++) {
    const x = 7.101 + i * 1.064;
    box(x, 0, .042, 1.061, 1.56, .027, slate);
    light(x, 0, .057, .813, .64, .009, ice);
    box(x, 0, -.195, .094, 2.38, .105, blue);
    for (const s of sides) {
      // Alternating web members tie the lower chords to the cross beams.
      box(x, s * 1.075, -.334, .061, 1.127, .064, blue, (i % 2 ? 1 : -1) * .304, right);
    }
  }
  for (let j = -18; j <= 18; j++) box(mid, j * .043, .071, 6.38, .012, .018, silver);
  for (let i = 0; i <= 72; i++) box(6.56 + .0885 * i, 0, .067, i % 12 ? .009 : .045, 1.58, .014, blue);
  for (const s of sides) {
    box(mid, .943 * s, .039, 6.42, .24, .064, blue);
    light(mid, .808 * s, .061, 6.3, .027, .021, ice);
    box(mid, s * 1.075, -.498, span, .109, .08, slate);
    for (const x of [6.78, landing]) {
      box(x, s * 1.075, -.819, .19, .15, .653, slate);
      box(x, s * 1.075, -1.14, .325, .31, .12, blue);
    }
    const edge = landing - .0625;
    const deckEnd = front - .115, shoulder = (deckEnd + edge) / 2;
    box(shoulder, s * 1.83, -.075, deckEnd - edge, 1.32, .15, coal);
    box(shoulder, s * 1.79, .016, deckEnd - edge - .095, 1.19, .032, blue);
    box(landing, s * 1.83, -.213, .125, 1.32, .15, grey);
    box(landing, s * 1.699, -.528, .095, 1.41, .087, blue, s * .45);
  }
  guards(p);
}

// Cut armour plates in the lateral / vertical plane. Batch the fitted parts
// of both end walls together, leaving the removable overhead independent.
function bulkheads({ box, wall, panel, light }: Station, root: Group) {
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
    plate(at(.135), .147, grey, [[-3.41, 2.58], [-2.8, 2.96], [-1.6, 3.28],
      [1.6, 3.28], [2.8, 2.96], [3.41, 2.58], [1.38, 2.58], [1.11, 2.82], [-1.11, 2.82], [-1.38, 2.58]]);
    plate(at(.215), .041, black, [[-1.93, 2.88], [-1.32, 3.16], [1.32, 3.16], [1.93, 2.88]]);
    plate(at(.244), .039, red, [[-.82, 2.92], [-.69, 3.1], [.69, 3.1], [.82, 2.92]]);
    for (let i = -11; i <= 11; i++) box(at(.268), i * .057, 3.01, .021, .026, .157, coal, -.41);
    for (const s of sides) {
      if (face < 0) wall(x, s * 2.96, .54, 3.28);
      plate(x, .23, grey, [[1.32, 0], [4.6, 0], [4.6, 2.54], [3.84, 3.3], [1.32, 3.3]]
        .map(([y,z]) => [s * y,z]));
      panel(at(.125), s * 2.32, 1.35, .054, 1.83, 2.351, black);
      for (const t of sides) box(at(.181 + t * .007), s * 2.32, 1.35, .086, .119, 2.668, grey, t * .651);
      box(at(.182), s * 2.32, 1.35, .111, 1.78, .152, blue);
      panel(at(.242), s * 2.32, 1.35, .04, .27, .262, slate);
      box(at(.143), s * 3.405, 1.36, .094, .197, 2.24, blue);
      light(at(.194), s * 3.405, 1.36, .019, .088, 2.065, ice);
      panel(at(.119), s * 4.04, 1.357, .057, .798, 2.284, slate);
      panel(at(.156), s * 4.04, 1.357, .047, .583, 1.97, black);
      for (let i = 0; i < 14; i++) box(at(.19), s * 4.04, .586 + i * .119, .082, .514, .072, red);
    }
  }
  const skin = new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ vertexColors: true, metalness: .23, roughness: .58 }));
  skin.name = 'CIC pressure shell';
  root.add(skin);
}

export function bridge(p: Station, root: Group) {
  const { box, light, panel } = p;
  hatch(p, lobby, .85, 2.63, '16A   /   CIC');
  for (const s of sides) {
    panel(6.216, s * 1.911, 1.67, .201, 1.37, 3.325, blue);
    box(6.16, s * 1.119, 1.09, .168, .156, .7, black);
    light(6.069, s * 1.119, 1.09, .021, .074, .42, red);
    box(6.161, s * .706, 2.66, .198, .13, .13, silver);
    box(6.052, s * .706, 2.66, .022, .042, .17, coal, -.78);
  }
  grating(p);
  hatch(p, front, 1, 1.32, 'TACTICAL', 3.3);
  bulkheads(p, root);
}

// The pod rests on two transverse saddles above the bottom of the hall.
function foundation({ box, light }: Station) {
  box(centre, 0, -.08, length + .23, 9.2, .16, slate);
  for (const s of sides) {
    for (const y of [1.43, 4.21]) box(centre, s * y, -.246, length + .23, .129, .174, coal);
    const x = centre + s * 2.253;
    box(x, 0, -.414, .409, 8.745, .182, blue);
    for (const t of sides) {
      box(x, t * 3.773, -.804, .315, .371, .712, slate);
      box(x, t * 3.773, -1.123, .693, .779, .154, blue);
      box(x, t * 4.044, -.776, .143, .882, .154, grey, t * .797);
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = centre + (i - 3) * .98;
    box(x, 0, -.205, .079, 9.137, .112, blue);
    if (i % 2 === 1) light(x, 0, -.267, .058, 2.09, .021, ice);
    box(x, 0, .007, .957, 1.549, .014, blue);
    for (const s of sides) {
      box(x, s * 2.647, .007, .957, 3.51, .014, coal);
      box(x, s * .823, .008, .951, .047, .016, grey);
      if (i % 2 === 0) light(x, s * .823, .017, .578, .029, .006, ice);
    }
  }
}

function sidesAndRoof(p: Station, roof: Station) {
  const { box, wall, panel, light } = p;
  const inside = length - .23;
  wall(centre, 0, length, 9.2, 3.04);
  roof.box(centre, 0, 3.199, inside, 7.704, .154, slate);
  for (const s of sides) {
    wall(centre, 4.52 * s, length, .16);
    wall(centre, 4.22 * s, length, .76, 2.39);
    wall(17.1, 2.11 * s, 5.26, .414, 2.85);
    box(centre, 4.499 * s, 1.272, inside, .076, 2.544, black);
    roof.box(centre, s * 4.154, 2.874, inside, 1.033, .179, grey, -s * right / 2);

    // Braced side panels and the lower sill follow the pitch of the saddles.
    for (const z of [.11, 2.433]) box(centre, s * 4.545, z, inside, .11, .214, grey);
    for (let i = -1; i <= 1; i++) {
      const x = centre + i * inside / 3;
      panel(x, s * 4.548, 1.274, .049, 2.084, 2.165, grey, 0, right);
      panel(x, s * 4.569, 1.274, .031, 1.849, 1.984, coal, 0, right);
      for (const t of sides) box(x, s * (4.581 + .003 * t), 1.274, .038, .107, 2.475, silver, t * .744, right);
      box(x, s * 4.589, 1.274, 1.889, .047, .122, slate);
      for (let j = -3; j <= 3; j++) box(x + j * .096, s * 4.598, 1.274, .057, .041, .079, red);
    }

    for (let i = 0; i < 7; i++) {
      const x = 13.773 + i * .905;
      for (const z of [.632, 1.829]) box(x, 4.456 * s, z, .878, .024, 1.17, coal);
      box(x, 4.442 * s, 2.271, .815, .022, .055, red);
      if (i % 2 === 0) light(x, 4.434 * s, 1.338, .044, .037, 1.654, ice);
      panel(19.665, (1.538 + i * .443) * s, 1.263, .094, .421, 2.384, slate);
      panel(13.33, (1.638 + i * .42) * s, 1.263, .092, .398, 2.384, slate);
    }
    light(19.685, s * 2.624, 2.647, .052, 2.584, .028, red);
  }
  for (let i = 0; i < 6; i++) {
    const x = 14.914 + .87 * i;
    for (let j = -3; j <= 3; j++) roof.box(x, j, 3.101, .842, .958, .079, slate);
    for (const s of sides) {
      roof.box(x, 2.11 * s, 2.97, .868, .414, .179, coal);
      roof.light(x, 2.11 * s, 2.872, .695, .129, .036, white);
      roof.light(x, .395 * s, 3.049, .151, .147, .023, ice);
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

function airlock(p: Station, roof: Station) {
  const { box, wall, light } = p;
  for (const s of sides) {
    wall(13.894, 1.197 * s, 1.15, .394);
    wall(13.894, .81 * s, 1.15, .38, 2.02);
    box(13.894, 1.198 * s, 1.122, 1.15, .392, 2.244, slate);
    for (let i = 0; i < 4; i++) {
      const x = 13.522 + .258 * i;
      box(x, s * 1.002, 1.23, .236, .037, 1.356, blue);
      light(x, s * .974, .224, .22, .047, .175, white, -.37 * s);
      roof.box(x, s * .956, 2.318, .242, .27, .569, black, -.82 * s);
      for (let j = -1; j <= 1; j++) roof.rail(x, s * (.856 - j * .082), 2.156 + j * .082, .09, .221, .09, grey, 0, right);
    }
    light(14.46, s * 1.012, 1.141, .054, .068, 1.797, white);
    roof.box(14.46, s * .865, 2.255, .089, .565, .078, blue, -s * .703);
    box(14.484, s * 1.143, 1.133, .069, .255, 2.248, blue);
    roof.box(14.505, s * 1.143, 2.828, .092, .136, .84, slate, s * .627);
    for (let j = 0; j < 6; j++) {
      const x = 13.61 + j * .147;
      light(x, s * .99, .655, .046, .057, .012, j % 2 ? red : ice);
    }
  }
  wall(13.79, 0, 1.35, 2, 2.34);
  roof.box(13.85, 0, 2.717, 1.3, 2.75, .731, coal);
  for (let i = 0; i < 4; i++) roof.box(13.522 + .258 * i, 0, 2.352, .236, 1.38, .017, slate);
  roof.light(14.416, 0, 2.352, .058, 1.221, .023, white);
}

function sealedDoor({ box, wall, panel, light }: Station) {
  wall(rear, 0, .54, 9.2);
  box(rear, 0, 1.65, .23, 2.64, 3.3, black);
  for (const face of sides) {
    const at = (d: number) => rear + face * d;
    panel(at(.139), 0, 2.646, .076, 2.494, .311, slate);
    light(at(.184), 0, 2.646, .027, .571, .064, red);
    box(at(.161), 0, 1.217, .076, .052, 2.358, blue);
    for (const s of sides) {
      const y = s * .554;
      box(at(.128), y, 1.216, .042, 1.041, 2.347, blue);
      panel(at(.16), y, 1.217, .05, .949, 2.192, coal);
      for (const t of sides) box(at(.198 + t * .005), y, 1.217, .058, .084, 2.202, silver, t * .411);
      panel(at(.228), y, 1.217, .041, .303, .332, slate);
      box(at(.258), y, 1.217, .027, .163, .063, red);
      box(at(.145), s * 1.177, 1.216, .125, .173, 2.407, grey);
      light(at(.207), s * 1.177, 1.216, .024, .034, 1.762, red);
    }
  }
}

export function operations(p: Station, roof: Station) {
  foundation(p);
  sidesAndRoof(p, roof);
  airlock(p, roof);
  sealedDoor(p);
}
