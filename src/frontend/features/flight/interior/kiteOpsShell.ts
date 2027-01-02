import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, ShapeGeometry } from 'three';
import { Section, sides, carbon, iron, slate, steel, ice, rust, ochre } from './kiteSection';
import { opsPlan } from './kiteOpsFloor';

const { coreX, coreY, bankX, bankY, endX, endY, skin } = opsPlan;
const height = 3.05;
const graphite = 0x263341, rubber = 0x0a121c;
type Corner = [number, number];

// Rounded corners on the stamped bulkhead faces and diffuser apertures.
function profile(points: Corner[], trim: number) {
  const shape = new Shape();
  points.forEach(([x, h], i) => {
    const [a, b] = points[(i + points.length - 1) % points.length];
    const [c, d] = points[(i + 1) % points.length];
    const before = trim / Math.hypot(x - a, h - b), after = trim / Math.hypot(x - c, h - d);
    const u = x + (a - x) * before, v = h + (b - h) * before;
    if (i) shape.lineTo(u, v);
    else shape.moveTo(u, v);
    shape.quadraticCurveTo(x, h, x + (c - x) * after, h + (d - h) * after);
  });
  shape.closePath();
  return shape;
}

function plate(decks: Section, shape: Shape, y: number, z: number, depth: number, paint: number) {
  const sheet = new ExtrudeGeometry(shape, { depth, curveSegments: 3, bevelEnabled: false });
  sheet.setIndex(Array.from({ length: sheet.attributes.position.count }, (_, i) => i));
  decks.add(paint, sheet.rotateX(Math.PI / 2).translate(0, y, z));
}

// Clockwise apertures in the same stamped cover.
const openings: Corner[][] = [
  [[.39, 2.2], [.89, 2.77], [1.40, 1.64], [.9, .92]],
  [[1.05, .91], [1.74, 1.92], [1.74, .91]],
  [[.63, .19], [.89, .76], [1.74, .76], [1.74, .42], [1.56, .19]],
];

// A continuous light box behind the three openings. Only the narrow seams
// between adjacent concave blue cells expose the luminous rear sheet.
function diffuser(panel: Section, x: (u: number) => number, y: number, z: number) {
  panel.box(ice, x(1.06), y, z + 1.47, 1.48, .012, 2.68);
  const radius = .047, spacing = Math.sqrt(3) * radius;
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let row = -18; row <= 18; row++) {
    for (let col = -9; col <= 9; col++) {
      const u = 1.06 + (col + .5 * Math.abs(row % 2)) * spacing, h = 1.47 + 1.5 * row * radius;
      // Cull cells more than a radius outside any edge of each aperture.
      if (!openings.some(points => points.every(([a, b], i) => {
        const [c, d] = points[(i + 1) % points.length];
        return (c - a) * (h - b) - (d - b) * (u - a) <= radius * Math.hypot(c - a, d - b);
      }))) continue;
      const start = vertices.length / 3;
      vertices.push(x(u), y - .009, z + h);
      uv.push(.5, .5);
      for (let n = 0; n < 6; n++) {
        const a = Math.PI * (n + .5) / 3;
        const dx = Math.cos(a), dh = Math.sin(a);
        vertices.push(x(u) + dx * .045, y - .021, z + h + dh * .045);
        uv.push(.5 + .5 * dx, .5 + .5 * dh);
        indices.push(start, start + 1 + n, start + 1 + (n + 1) % 6);
      }
    }
  }
  const cells = new BufferGeometry().setIndex(indices);
  cells.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  cells.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  cells.computeVertexNormals();
  panel.add(0x61d2ff, cells);
}

// Fit the stamped light panels along the two short walls beside the
// plot and stair landing. Local X runs from the end door toward the seats.
function wallLights(decks: Section, side: number, z: number) {
  const panel = new Section(true, decks.near);
  const y = endX - skin;
  const x = (u: number) => side * (u - (endY - skin));
  const lenses = openings.map(points => profile(points.map(([u, h]) => [x(u), h]), .106));
  if (decks.near) {
    const frame = profile([[x(.28), .04], [x(1.82), .04], [x(1.82), 2.94], [x(.28), 2.94]], .032);
    frame.holes.push(...lenses);
    diffuser(panel, x, y - .011, z);
    plate(panel, frame, y - .033, z, .049, graphite);
    const cap = profile([[x(.39), 2.39], [x(.78), 2.83], [x(.39), 2.83]], .078);
    plate(panel, cap, y - .082, z, .008, rubber);
    for (const u of [.30, 1.805]) panel.box(iron, x(u), y - .089, z + 1.5, .025, .022, 2.92);
    for (const h of [.36, 2.47]) {
      panel.box(carbon, x(.18), y - .063, z + h, .20, .084, .61);
      for (let i = -2; i <= 2; i++) panel.box(iron, x(.18), y - .111, z + h + i * .055, .168, .023, .022);
    }
  } else {
    panel.add(ice, new ShapeGeometry(lenses, 1).rotateX(Math.PI / 2).translate(0, y - .008, z));
  }
  panel.box(carbon, x(.18), y - .042, z + 1.41, .25, .084, 1.52);
  for (const h of [1.09, 1.74]) {
    panel.box(ice, x(.18), y - .09, z + h, .17, .018, .584);
  }
  if (decks.near) {
    for (const u of [.134, .226]) {
      panel.box(iron, x(u), y - .112, z + 1.41, .029, .036, 1.31);
      for (const h of [.8, 1.41, 2.02]) panel.box(steel, x(u), y - .132, z + h, .043, .022, .034);
    }
  }
  decks.insert(panel, -side * Math.PI / 2);
}

function endDoor(decks: Section, z: number) {
  const y = endY - skin;
  decks.box(carbon, 0, y + skin / 2, z + height / 2, 2 * endX, skin, height);
  decks.box(iron, 0, y - .034, z + 2.839, 2.89, .068, .395);
  decks.box(rubber, 0, y - .076, z + 2.796, 1.56, .03, .135);
  decks.box(ice, 0, y - .096, z + 2.782, 1.32, .012, .052);
  for (const s of sides) {
    // The door retains its original opening, flanked by two ribbed posts.
    decks.box(iron, s * 1.645, y - .027, z + height / 2, .35, .054, height);
    decks.box(graphite, s * 1.645, y - .061, z + 1.49, .282, .018, 2.78);
    if (decks.near) {
      for (let i = 0; i < 10; i++) decks.box(iron, s * 1.645, y - .08, z + .27 + i * .271, .26, .02, .037);
    }
    decks.box(graphite, s * .69, y - .009, z + 1.32, 1.354, .018, 2.61);
    decks.box(iron, s * 1.42, y - .050, z + 1.326, .094, .1, 2.642);
    decks.box(iron, s * .06, y - .038, z + 1.313, .078, .04, 2.61);
    for (const t of sides) {
      decks.beam(iron, [s * .084, y - .042, z + 1.32], [s * 1.343, y - .042, z + 1.32 + t * 1.08], .11, .044);
    }
    if (!decks.near) continue;
    // Three stamped pockets on each leaf leave a load-bearing X at the seam.
    for (const t of sides) {
      const pocket = profile([[s * .132, 1.32 + t * .165], [s * .132, 1.32 + t * 1.134],
        [s * 1.232, 1.32 + t * 1.134]], .07);
      plate(decks, pocket, y - .016, z, .008, carbon);
      decks.box(slate, s * .684, y - .039, z + 1.32 + t * 1.207, 1.24, .042, .022);
      decks.box(ochre, s * .166, y - .028, z + 1.32 + t * .744, .027, .012, .646);
      for (let i = -4; i <= 4; i++) {
        decks.box(carbon, s * .166, y - .038, z + 1.32 + t * .744 + .07 * i, .043, .011, .035, -s * .47);
      }
    }
    const recess = profile([[s * .26, 1.32], [s * 1.26, 2.177], [s * 1.26, .463]], .108);
    plate(decks, recess, y - .016, z, .009, rubber);
    decks.box(iron, s * .936, y - .050, z + 1.32, .764, .05, .117);
    decks.box(rust, s * .936, y - .081, z + 1.32, .728, .018, .034);
    decks.box(slate, s * .186, y - .073, z + 1.32, .145, .063, .116);
    decks.box(carbon, s * .186, y - .107, z + 1.32, .101, .008, .061);
  }
}

export function opsShell(decks: Section, z: number, enclosed: boolean) {
  for (const side of sides) {
    // The console backs sit flush at X ±3.72. Box in the deeper central
    // equipment bay without moving the screens or their supporting webs.
    decks.box(carbon, side * (bankX - skin / 2), 0, z + height / 2, skin, 2 * (bankY - skin), height);
    decks.box(carbon, side * (coreX - skin / 2), 0, z + height / 2, skin, 2 * coreY, height);
    for (const end of sides) {
      decks.box(iron, side * (coreX - skin + bankX) / 2, end * (coreY - skin / 2), z + height / 2,
        coreX - skin - bankX, skin, height);
      const y = end * 1.1;
      decks.panel(iron, (u, v, t) => [
        side * (3.681 - .48 * t) + .078 * (u - .5), y + 2.176 * (v - .5), z + 2.25 + .8 * t,
      ]);
      decks.box(carbon, side * 3.225, y, z + 2.982, .174, 2.186, .134);
      decks.box(ice, side * 3.181, y, z + 2.911, .058, 1.954, .025);
      if (decks.near) {
        for (const dy of [-.996, 0, .996]) {
          decks.beam(graphite, [side * 3.62, y + dy, z + 2.274], [side * 3.192, y + dy, z + 2.955], .076);
        }
      }
    }
  }

  for (const end of sides) {
    if (!enclosed && end < 0) continue;
    const wall = new Section(true, decks.near);
    endDoor(wall, z);
    for (const s of sides) {
      wall.box(carbon, s * (endX + bankX) / 2, bankY - skin / 2, z + height / 2,
        bankX - endX, skin, height);
      wall.box(carbon, s * (endX - skin / 2), (bankY + endY - 2 * skin) / 2, z + height / 2,
        skin, endY - bankY, height);
      wallLights(wall, s, z);
    }
    decks.insert(wall, end < 0 ? Math.PI : 0);
  }
}
