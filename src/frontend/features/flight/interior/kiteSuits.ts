import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute,
  PlaneGeometry, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import {
  type Section, carbon, iron, slate, steel, silver, ivory, ice, warm, rust, ochre, sides,
} from './kiteSection';

const rubber = 0x10161d, weave = 0x596670;
type Seam = [height: number, halfWidth: number, front: number, back: number, offset?: number, slant?: number];

// Sweep elliptical seams around the bent axis of the garment. Mirroring just
// the offset keeps the winding (and therefore the contact shading) intact.
function garment(decks: Section, x: number, z: number, side = 1) {
  return (paint: number, seams: Seam[], resolution = 12) => {
    // At cutaway scale the two ends and a single waist retain the silhouette.
    const n = decks.near ? resolution : 6;
    if (!decks.near && seams.length > 3) {
      seams = [seams[0], seams[Math.floor(seams.length / 2)], seams[seams.length - 1]];
    }
    const points: number[] = [], indices: number[] = [], uv: number[] = [];
    for (let row = 0; row < seams.length; row++) {
      const [h, r, front, back, dx = 0, slant = 0] = seams[row];
      for (let j = 0; j < n; j++) {
        const a = Math.PI * 2 * j / n;
        points.push(x + side * dx + r * Math.sin(a), front + (back - front) * (.5 - .5 * Math.cos(a)),
          z + h + slant * Math.sin(a));
        uv.push(j / n, row / (seams.length - 1));
        if (!row) continue;
        const i = (row - 1) * n + j, k = (row - 1) * n + (j + 1) % n;
        indices.push(i, k, i + n, k, k + n, i + n);
      }
    }
    for (const row of [0, seams.length - 1]) {
      const [h, , front, back, dx = 0] = seams[row];
      const cap = points.length / 3;
      points.push(x + side * dx, (front + back) / 2, z + h);
      uv.push(.5, .5);
      for (let j = 0; j < n; j++) {
        const i = row * n + j, k = row * n + (j + 1) % n;
        if (row) indices.push(cap, i, k);
        else indices.push(cap, k, i);
      }
    }
    const part = new BufferGeometry().setIndex(indices);
    part.setAttribute('position', new Float32BufferAttribute(points, 3));
    part.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    part.computeVertexNormals();
    decks.add(paint, part);
  };
}

function helmet(decks: Section, x: number, z: number, enamel: number) {
  const y = .918, h = z + 1.966;
  const n = decks.near ? 20 : 10;
  if (decks.near) {
    decks.drum(rubber, x, y, z + 1.769, .163, .101);
    decks.drum(silver, x, y, z + 1.784, .177, .033);
  } else {
    garment(decks, x, z)(steel, [[1.71, .166, .765, 1.089], [1.803, .173, .745, 1.091]]);
  }
  decks.add(enamel, new SphereGeometry(1, n, n / 2)
    .scale(.19, .201, .203).translate(x, y, h));

  // Curl the corners of the seal and the lens around the same bubble.
  const pane = (paint: number, scale: number, width: number, height: number) => {
    const part = new PlaneGeometry(1, 1, n, n / 2);
    const p = part.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = 2 * p.getX(i), v = 2 * p.getY(i);
      const a = u * width * (1 - .12 * v ** 6);
      const b = v * height * (1 - .13 * u ** 6) + .055;
      p.setXYZ(i, Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), Math.sin(b));
    }
    part.scale(.19 * scale, .207 * scale, .205 * scale).translate(x, y, h);
    part.computeVertexNormals();
    decks.add(paint, part);
    return part;
  };
  if (decks.near) {
    pane(silver, 1.025, 1.18, .727);
    pane(rubber, 1.043, 1.105, .66);
  }
  const lens = pane(0x0b2437, 1.061, 1.034, .588);
  if (!decks.near) return;
  // Bake the cold ceiling light into the glass within the cabin paint batch.
  const { color, uv } = lens.attributes;
  const floor = new Color(0x081321), sky = new Color(0x5daac4), tint = new Color();
  for (let i = 0; i < color.count; i++) {
    const v = uv.getY(i);
    tint.copy(floor).lerp(sky, v ** 4 + .11 * (1 - v) ** 5);
    color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  const gleam = (paint: number, left: number, arc: number, top: number, height: number) => {
    decks.add(paint, new SphereGeometry(1.072, 8, 5, left, arc, top, height)
      .scale(.19, .207, .205).rotateX(Math.PI / 2).translate(x, y, h));
  };
  gleam(0xbfecf4, .919, .83, 1.141, .047);
  gleam(0x6398b3, 2.187, .07, 1.242, .5);
  for (const s of sides) {
    decks.add(iron, new CylinderGeometry(.087, .087, .055, 16).rotateZ(Math.PI / 2)
      .translate(x + s * .176, .926, h));
    decks.add(steel, new CylinderGeometry(.054, .054, .016, 12).rotateZ(Math.PI / 2)
      .translate(x + s * .205, .926, h));
    decks.box(silver, x + s * .172, .83, h + .026, .052, .068, .067);
    decks.box(ice, x + s * .172, .793, h + .028, .024, .012, .022);
  }
  decks.box(carbon, x, .752, h - .14, .116, .072, .048);
  for (const dz of [-.008, .008]) decks.box(steel, x, .713, h - .14 + dz, .087, .01, .005);
}

function sleeve(decks: Section, x: number, z: number, s: number, enamel: number, band: number) {
  const arm = garment(decks, x, z, s);
  // Shoulders are drawn in by the pack straps. The elbow stays back as
  // the gauntlet drops forward under its own weight.
  arm(weave, [
    [1.046, .054, .769, .899, .304], [1.216, .062, .792, .949, .331],
    [1.34, .069, .829, .997, .33], [1.5, .09, .805, 1.039, .298],
    [1.659, .097, .817, 1.042, .246],
  ]);
  arm(enamel, [
    [1.522, .086, .792, 1.054, .293], [1.582, .114, .781, 1.06, .279],
    [1.671, .116, .792, 1.05, .251], [1.728, .073, .834, 1.01, .222],
    [1.745, .036, .872, .982, .206],
  ]);
  arm(enamel, [
    [1.066, .066, .729, .918, .309], [1.097, .078, .725, .928, .318, .008],
    [1.113, .072, .736, .926, .319, .014], [1.138, .082, .724, .95, .322, .018],
    [1.172, .087, .726, .964, .327], [1.219, .088, .736, .986, .33, -.018],
    [1.24, .075, .761, .977, .33, -.014], [1.267, .083, .754, .998, .33, -.006],
    [1.289, .072, .791, .996, .33],
  ]);
  arm(rubber, [
    [.856, .039, .699, .807, .258], [.967, .064, .688, .868, .297],
    [1.083, .067, .752, .914, .307],
  ], 8);
  if (!decks.near) return;
  if (s < 0) {
    decks.box(carbon, x - .322, .736, z + 1.16, .09, .055, .088);
    decks.box(steel, x - .322, .705, z + 1.16, .072, .018, .068);
    decks.box(rubber, x - .322, .691, z + 1.16, .063, .014, .054);
    decks.label('EVA', x - .322, .682, z + 1.16, .048, .022);
  }
  arm(band, [
    [1.467, .096, .784, 1.059, .304], [1.516, .101, .784, 1.062, .296],
  ]);
  arm(carbon, Array.from({ length: 9 }, (_, i): Seam => {
    const r = i % 2 ? .09 : .076;
    return [1.293 + i * .014, r, .915 - r * 1.28, .915 + r * 1.24, .334 - .0025 * i];
  }));
  arm(steel, [[1.019, .073, .708, .889, .3], [1.076, .079, .726, .911, .31]]);
  arm(band, [[1.032, .078, .708, .903, .301], [1.059, .082, .715, .916, .306]]);
  // Four padded fingers wrap towards the palm. Their tips and the separate
  // opposed thumb are visible even in profile from the lock.
  for (let i = 0; i < 4; i++) {
    const y = .722 + i * .036, tip = .806 + .012 * (i - 1) ** 2;
    arm(iron, [
      [tip, .013, y - .011, y + .011, .229], [tip + .034, .022, y - .019, y + .019, .275],
      [.905, .024, y - .019, y + .019, .3], [.932, .02, y - .017, y + .017, .297],
    ], 6);
  }
  arm(iron, [[.857, .014, .674, .716, .208], [.902, .028, .652, .727, .218], [.977, .024, .687, .766, .274]], 8);
  arm(slate, [[.912, .028, .678, .728, .313], [.962, .046, .67, .753, .313], [1.01, .038, .696, .76, .318]], 8);
}

function trousers(decks: Section, x: number, z: number, s: number, enamel: number, band: number) {
  const leg = garment(decks, x, z, s);
  leg(weave, [
    [.338, .084, .81, 1.04, .141], [.519, .078, .81, 1.023, .136],
    [.697, .079, .796, .989, .133], [.89, .093, .774, 1.01, .116],
    [1.074, .095, .767, 1.059, .108], [1.145, .093, .799, 1.058, .101],
  ]);
  leg(enamel, [
    [.779, .096, .755, 1.022, .129], [.798, .11, .73, 1.047, .129, .008],
    [.817, .104, .75, 1.034, .127, .014], [.846, .111, .729, 1.045, .13, .02],
    [.936, .115, .722, 1.063, .12], [1.006, .118, .72, 1.083, .115, -.017],
    [1.023, .108, .737, 1.057, .116, -.014], [1.042, .118, .715, 1.083, .114, -.008],
    [1.072, .11, .731, 1.083, .111],
  ]);
  leg(steel, [
    [.595, .053, .731, .851, .133], [.671, .094, .696, .899, .133],
    [.72, .088, .708, .872, .132], [.753, .051, .735, .832, .13],
  ]);
  // Stiff tread and heel roll into a raised toe, then taper to the ankle.
  leg(rubber, [
    [.214, .093, .618, 1.045, .159], [.26, .11, .611, 1.06, .158],
    [.309, .103, .624, 1.052, .154], [.354, .091, .73, 1.043, .148],
    [.413, .084, .808, 1.04, .14],
  ]);
  if (!decks.near) return;
  leg(iron, Array.from({ length: 13 }, (_, i): Seam => {
    const r = i % 2 ? .104 : .091;
    return [.58 + i * .016, r, .895 - r * 1.29, .895 + r * 1.27, .134 - .0007 * i];
  }));
  leg(carbon, [
    [.626, .041, .693, .751, .134], [.665, .073, .672, .748, .133],
    [.705, .071, .675, .748, .133], [.729, .045, .694, .749, .132],
  ]);
  leg(silver, [
    [.373, .082, .77, 1.006, .144], [.407, .091, .732, 1.014, .144],
    [.514, .096, .734, 1.02, .136], [.578, .074, .775, 1.006, .134],
  ]);
  leg(band, [[.395, .096, .728, 1.023, .144], [.437, .1, .722, 1.023, .142]]);
  leg(steel, [[.237, .112, .603, 1.051, .158], [.26, .112, .602, 1.058, .158]]);
  leg(slate, [[.268, .103, .596, .801, .167], [.296, .097, .592, .829, .167], [.331, .075, .656, .826, .159]]);
  decks.box(iron, x + s * .142, .725, z + .93, .127, .041, .124, s * .068);
  decks.box(steel, x + s * .142, .702, z + .973, .12, .024, .037, s * .068);
  decks.box(carbon, x + s * .142, .685, z + .956, .032, .015, .056);
}

function pressureSuit(decks: Section, x: number, z: number, enamel: number, band: number) {
  const body = garment(decks, x, z);
  body(iron, [
    [.99, .096, .846, 1.027], [1.067, .21, .776, 1.08], [1.149, .226, .763, 1.095],
    [1.298, .187, .787, 1.078], [1.366, .17, .795, 1.066],
  ]);
  body(enamel, [
    [1.311, .16, .778, 1.067], [1.39, .207, .74, 1.096],
    [1.573, .248, .711, 1.126], [1.656, .254, .743, 1.105],
    [1.718, .185, .797, 1.071], [1.749, .133, .811, 1.02],
  ], 16);
  body(carbon, [[1.139, .231, .74, 1.107], [1.236, .214, .735, 1.098]]);
  decks.box(silver, x, .727, z + 1.189, .105, .051, .074);
  decks.soft(carbon, x, .718, z + 1.503, .215, .111, .149, .014);
  decks.box(0x387989, x, .657, z + 1.525, .166, .019, .066);
  helmet(decks, x, z, enamel);
  for (const s of sides) {
    sleeve(decks, x, z, s, enamel, band);
    trousers(decks, x, z, s, enamel, band);
    decks.beam(carbon, [x + s * .123, .777, z + 1.181], [x + s * .19, .76, z + 1.683], .057, .063);
    if (!decks.near) continue;
    decks.beam(carbon, [x + s * .188, .75, z + 1.658], [x + s * .17, .946, z + 1.744], .058, .051);
    decks.box(silver, x + s * .177, .727, z + 1.583, .07, .026, .049, s * .136);
    decks.box(iron, x + s * .177, .711, z + 1.583, .042, .012, .023, s * .136);
    decks.box(iron, x + s * .153, .753, z + 1.181, .11, .113, .132);
    decks.box(band, x + s * .154, .693, z + 1.213, .1, .018, .029);
    // Keyed supply and return couplings on the pressure shell.
    const port = x + s * .081;
    decks.drum(steel, port, .73, z + 1.351, .047, .09, true);
    decks.drum(s < 0 ? 0x438595 : ochre, port, .682, z + 1.351, .041, .016, true);
    decks.drum(rubber, port, .669, z + 1.351, .031, .021, true);
    for (const end of sides) {
      decks.box(silver, port + end * .043, .68, z + 1.351, .019, .034, .028);
    }
    const hose = new CatmullRomCurve3([
      new Vector3(x + s * .081, .688, z + 1.351), new Vector3(x + s * .109, .623, z + 1.32),
      new Vector3(x + s * .205, .688, z + 1.254), new Vector3(x + s * .222, .918, z + 1.234),
      new Vector3(x + s * .196, 1.19, z + 1.308),
    ]);
    decks.add(rubber, new TubeGeometry(hose, 16, .018, 6));
  }
  if (!decks.near) return;
  decks.box(rubber, x, .698, z + 1.189, .059, .013, .046);
  decks.box(steel, x, .656, z + 1.458, .184, .022, .034);
  decks.box(iron, x, .744, z + 1.635, .154, .041, .047);
  decks.label('MCRN', x, .722, z + 1.635, .123, .031);
  decks.display('vitals', x, .646, z + 1.525, .164, .08);
  for (let i = -1; i <= 1; i++) {
    decks.box(i < 0 ? ice : i ? ochre : rust, x + .051 * i, .64, z + 1.458, .027, .02, .017);
  }
}

export function evaSuits(decks: Section, z: number) {
  // Two 940 mm bays. The carriages run against a common backplate.
  decks.box(carbon, 0, 1.51, z + 1.29, 1.88, .08, 2.58);
  decks.box(slate, 0, .96, z + .074, 1.88, 1.02, .148);
  decks.box(iron, 0, 1, z + 2.47, 1.88, .94, .22);
  for (const u of [-.92, 0, .92]) {
    decks.box(slate, u, 1.25, z + 1.25, .04, .44, 2.4);
    decks.box(steel, u, 1.01, z + 1.25, .033, .04, 2.36);
    if (decks.near) {
      decks.box(ice, u, .984, z + 1.28, .011, .014, 1.337);
      decks.beam(slate, [u, .59, z + 2.39], [u, 1.1, z + 2.06], .04, .085);
      decks.beam(slate, [u, .58, z + .12], [u, 1.1, z + .33], .04, .085);
    }
  }
  for (const side of sides) {
    const x = side * .47;
    pressureSuit(decks, x, z, side < 0 ? ivory : 0xd76438, side < 0 ? rust : ivory);
    decks.box(carbon, x, .5, z + 2.47, .898, .064, .167);
    decks.label(side < 0 ? 'EVA   01' : 'EVA   02', x, .465, z + 2.47, .423, .092);
    if (!decks.near) decks.box(warm, x, .462, z + 2.47, .372, .018, .027);
    decks.box(ice, x, .843, z + 2.352, .751, .14, .026);
    decks.box(iron, x, 1.45, z + 1.24, .836, .05, 2.14);
    decks.box(steel, x, 1.375, z + 1.64, .31, .11, 1.45);
    decks.box(carbon, x, 1.214, z + 1.454, .436, .24, .692);
    if (decks.near) {
      decks.box(iron, x, .94, z + .153, .742, .683, .03);
      decks.box(warm, x + .384, .462, z + 2.47, .042, .014, .042);
      // The carriage runs on a slotted spine, with the locking pins above
      // the pack and the soles seated on separate magnetic boot plates.
      decks.box(carbon, x, 1.31, z + 2.078, .181, .024, .562);
      for (let j = 0; j < 5; j++) decks.box(iron, x, 1.289, z + 1.877 + .1 * j, .144, .025, .043);
      for (const s of sides) {
        decks.box(slate, x + s * .164, 1.339, z + 1.74, .087, .192, .139);
        decks.box(silver, x + s * .174, 1.226, z + 1.456, .112, .205, .57);
        decks.box(iron, x + s * .203, 1.352, z + 1.804, .133, .189, .144);
        decks.drum(steel, x + s * .209, 1.25, z + 1.813, .049, .057, true);
        decks.drum(ochre, x + s * .209, 1.217, z + 1.813, .026, .018, true);
        const boot = x + s * .159;
        decks.box(steel, boot, .834, z + .191, .262, .514, .046);
        decks.box(carbon, boot, .584, z + .219, .166, .047, .1);
        decks.box(ochre, boot, .557, z + .228, .094, .015, .029);
      }
    }
  }
}
