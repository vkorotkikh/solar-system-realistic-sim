import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Shape, ShapeGeometry, Vector2 } from 'three';
import { Section, sides, carbon, iron, slate, steel, silver, ivory, rust, ochre, blue, teal, glass, ice, warm } from './kiteSection';
export { medical } from './kiteMedical';
export { galley } from './kiteGalley';

export function quarters(decks: Section, z: number) {
  berths(decks, z, true);
  if (decks.near) {
    // A shallow enamel badge over the shared recess. Keep the relief flush
    // with the wall so both desk seats can be passed from the centre.
    const brass = 0xdab47e;
    decks.add(iron, new CylinderGeometry(.504, .504, .07, 40).translate(0, 1.939, z + 1.58));
    decks.add(brass, new CylinderGeometry(.484, .484, .017, 40).translate(0, 1.902, z + 1.58));
    decks.add(glass, new CylinderGeometry(.463, .463, .016, 40).translate(0, 1.89, z + 1.58));
    decks.add(0xc35e40, new CylinderGeometry(.29, .29, .009, 32).translate(0, 1.881, z + 1.62));
    // The same two chevrons as the ship insignia in the inspection header.
    const enamel = (points: number[][]) => new Shape(points.map(([x, y]) => new Vector2(x - 14, 16 - y)));
    const crest = enamel([[14, 0], [27, 32], [14, 24], [1, 32]]);
    crest.holes.push(enamel([[14, 8], [7, 24], [14, 20], [21, 24]]));
    const base = enamel([[14, 27], [21, 32], [14, 30], [7, 32]]);
    decks.add(ivory, new ShapeGeometry([crest, base]).scale(.019, .019, 1)
      .rotateX(Math.PI / 2).translate(0, 1.874, z + 1.635));
    decks.label('KITE', 0, 1.873, z + 1.239, .253, .092);
  }
  for (const s of sides) {
    // The drop-front desks flank the open centre of the rear bulkhead.
    // The stays hinge outside the screens and leave both mattresses clear.
    const x = s * 1.39, top = z + .77;
    decks.box(slate, x, 1.911, top + .431, 1.18, .178, 1.062);
    decks.box(carbon, x, 1.762, top + .508, 1.11, .12, .652);
    decks.box(glass, x, 1.684, top + .508, 1.04, .041, .583);
    const bars = s < 0 ? [.18, .296, .14, .324] : [.22, .126, .281, .179];
    if (decks.near) decks.display(s < 0 ? 'nav' : 'comms', x, 1.66, top + .508, .988, .547);
    else bars.forEach((bar, i) => {
      decks.box(i ? teal : ice, x + s * .165, 1.652, top + .681 - i * .099, .51 - .067 * i, .026, .033);
      decks.box(i === 3 ? silver : steel, x - s * (.168 + i * .081), 1.652, top + .318 + bar / 2, .053, .026, bar);
    });
    decks.box(iron, x, 1.698, top + .914, 1.18, .301, .083);
    decks.box(warm, x, 1.606, top + .864, .947, .108, .026);
    for (const d of sides) {
      const hinge = x + d * .552;
      decks.beam(steel, [hinge, 1.222, top], [hinge, 1.841, top + .567], .037);
      decks.box(silver, hinge, 1.222, top + .021, .068, .102, .095);
    }
    decks.soft(decks.near ? 0x736b62 : 0x977460, x, 1.49, top - .037, 1.12, .676, .074, .019);
    decks.box(steel, x, 1.153, top - .023, 1.145, .061, .086);
    decks.box(glass, x, 1.391, top + .019, .538, .338, .04);
    if (decks.near) {
      // Captive slate with an inclined wrist rest. The cup nests in a
      // steel socket, beside a paper logbook under a retaining band.
      decks.display('life', x, 1.391, top + .042, .497, .297, 0, -Math.PI / 2);
      decks.soft(iron, x, 1.199, top + .043, .588, .082, .051, .022);
      const cup = x + s * .381;
      decks.drum(iron, cup, 1.421, top + .024, .09, .05);
      decks.add(s < 0 ? 0xa9b6ae : 0x934333, new CylinderGeometry(.065, .073, .175, 12)
        .rotateX(Math.PI / 2).translate(cup, 1.421, top + .118));
      decks.drum(carbon, cup, 1.421, top + .212, .071, .024);
      decks.box(steel, cup, 1.387, top + .228, .044, .036, .012);
      const book = x - s * .394;
      decks.box(rust, book, 1.428, top + .024, .187, .255, .046);
      decks.box(0xcdc5ab, book, 1.423, top + .025, .18, .25, .031);
      decks.box(carbon, book + .051*s, 1.428, top + .051, .016, .258, .009);
      decks.box(carbon, book + .051*s, 1.298, top + .026, .016, .011, .059);
      decks.box(silver, book - .04*s, 1.408, top + .051, .008, .154, .009);
    } else {
      for (const y of [1.294, 1.36, 1.426]) decks.box(steel, x, y, top + .043, .42, .031, .012);
    }

    // A padded seat swings out on a cantilever below each writing surface.
    decks.box(iron, x, 1.914, z + .396, .38, .172, .56);
    decks.box(steel, x, 1.677, z + .243, .114, .364, .089);
    decks.beam(steel, [x, 1.507, z + .24], [x, .958, z + .342], .102);
    decks.box(iron, x, .956, z + .352, .43, .384, .057);
    decks.soft(0x95503e, x, .956, z + .432, .476, .422, .121, .057);
    if (decks.near) {
      decks.drum(carbon, x, 1.534, z + .243, .089, .137);
      decks.drum(silver, x, 1.534, z + .316, .059, .019);
      decks.box(iron, x, .725, z + .562, .157, .08, .456);
      decks.soft(0xad624b, x, .755, z + .71, .467, .129, .376, .056);
      decks.box(0x673e33, x, .682, z + .757, .376, .025, .127);
      decks.box(steel, x, .657, z + .757, .211, .041, .027);
    }

    // The padded footboard screens the berth from its neighbouring desk.
    decks.box(slate, s * 2.492, 1.221, z + 1.109, .119, 1.436, 1.946);
    if (decks.near) {
      decks.soft(0x9e7661, s * 2.563, 1.25, z + 1.25, .054, 1.02, 1.327, .023);
      decks.box(0xcba77e, s * 2.492, .495, z + 1.171, .068, .021, 1.706);
    }
    for (const u of [2.836, 3.407]) {
      decks.soft(0xb99176, s * u, 1.772, z + 1.298, .549, .067, 1.431, .032);
    }
    decks.box(0x8d7260, s * 4.451, 1.777, z + 1.037, .829, .061, .958);
    const shelf = s * 4.284;
    decks.box(steel, shelf, 1.617, z + 1.58, 1.122, .395, .063);
    const bindings = s < 0 ? [rust, steel, iron, silver, rust] : [iron, silver, steel, rust];
    bindings.forEach((paint, i) => {
      const height = i % 2 ? .356 : .302;
      const spine = s * (4.651 - i * .121);
      decks.box(paint, spine, 1.632, z + 1.61 + height / 2, .108, .273, height);
      if (decks.near) {
        decks.box(ivory, spine, 1.492, z + 1.58 + height, .084, .009, .015);
        decks.box(carbon, spine, 1.491, z + 1.78, .075, .01, .052);
        decks.label('0' + (i + 1), spine, 1.483, z + 1.78, .053, .032);
      }
    });
    decks.box(ivory, s * 3.91, 1.579, z + 1.776, .245, .06, .334);
    decks.box(s < 0 ? blue : rust, s * 3.91, 1.539, z + 1.795, .202, .025, .236);
    if (decks.near) {
      // A framed view of home, layered from two ridge lines and a setting sun.
      decks.add(0xffda9c, new CylinderGeometry(.031, .031, .009, 12)
        .translate(s * 3.943, 1.523, z + 1.842));
      for (let i = 0; i < 2; i++) {
        const ridge = i ? [.04,.056,.038,.062,.052] : [.088,.122,.081,.098,.123];
        for (let j = 0; j < 4; j++) decks.panel(i ? carbon : s < 0 ? teal : 0xc17e57, (u,v,t) => [
          s * 3.91 + (j + u - 2) * .05, 1.516 - i * .009 + v * .011, z + 1.678 + t * ridge[j+u],
        ]);
      }
    } else decks.box(s < 0 ? teal : ochre, s * 3.91, 1.52, z + 1.767, .205, .028, .054);
    decks.box(iron, shelf, 1.424, z + 1.708, 1.102, .055, .041);
    for (const d of sides) decks.box(iron, shelf + d * .534, 1.511, z + 1.692, .058, .227, .276);

    // Deep overhead bins and a shielded lamp above the foot of the bunk.
    const bins = s < 0 ? [2.61, 3.59] : [2.61, 3.59, 4.57];
    const span = bins.length * .98;
    decks.box(iron, s * (2.12 + span / 2), 1.457, z + 2.32, span, 1.086, .496);
    if (s < 0) {
      // An open bay with a soft case strapped between two shelves.
      for (const h of [2.1, 2.54]) decks.box(iron, -4.51, 1.42, z + h, .88, 1.16, .058);
      decks.soft(rust, -4.51, 1.138, z + 2.302, .69, .652, .348, .094);
      decks.soft(0xb35b44, -4.51, .797, z + 2.34, .672, .058, .173, .021);
      decks.label('FLIGHT KIT', -4.51, .764, z + 2.338, .312, .051);
      for (const d of sides) {
        const end = -4.51 + d * .226;
        decks.box(carbon, end, .756, z + 2.302, .075, .044, .391);
        for (const h of [2.137, 2.492]) decks.box(carbon, end, .908, z + h, .075, .347, .044);
        decks.box(silver, end, .724, z + 2.288, .094, .04, .062);
      }
    }
    for (const [i, offset] of bins.entries()) {
      decks.soft(decks.near ? 0xa0a8a6 : 0xd1c5ad, s * offset, .883, z + 2.325, .946, .096, .437, .027);
      if (decks.near) {
        for (const side of sides) {
          decks.box(iron, s * offset + side * .362, .827, z + 2.337, .052, .027, .303);
          decks.box(silver, s * offset + side * .362, .805, z + 2.299, .067, .023, .087);
        }
      }
      decks.box(carbon, s * offset, .814, z + 2.22, .29, .052, .076);
      decks.box(silver, s * offset, .78, z + 2.235, .211, .026, .031);
      decks.box(slate, s * offset, .82, z + 2.429, .55, .045, .101);
      decks.label(['UNIFORM', 'PERSONAL', 'FLIGHT KIT'][i], s * offset, .794, z + 2.429, .42, .061);
    }
    // Suspend the curtain rail from the lockers and recess a warm strip
    // below the track, clear of the gathered screen at the foot.
    for (const u of [2.57, 4.812]) {
      decks.box(iron, s * u, .771, z + 2.053, .084, .594, .071);
    }
    decks.box(slate, s * 3.49, .558, z + 1.981, 1.042, .22, .068);
    decks.box(warm, s * 3.49, .535, z + 1.934, .914, .15, .028);
  }
}

const crewQuilt = (upper: boolean) => upper ? 0xd38055 : 0x729eb0;

export function berths(decks: Section, z: number, officers = false) {
  const width = officers ? 1.02 : .9;
  const front = 1.25 - width / 2;
  function privacyScreen(s: number, h: number, upper: boolean) {
    const rail = officers ? z + 2.049 : h + .894;
    const hem = h - .111, drop = rail - hem - .015;
    const berth = officers ? (s < 0 ? 1 : 2) : (s < 0 ? 3 : 5) + Number(upper);
    const span = [.35, .76, .336, .885, .592, .323][berth - 1];
    const cloth = officers ? 0xb05c46 : 0x48858a;
    decks.box(steel, s * 3.69, .48, rail, 2.514, .128, .075);
    if (decks.near) {
      decks.box(iron, s * 3.69, .547, rail - .008, 2.445, .21, .123);
      decks.box(carbon, s * 4.43, .414, rail, .444, .027, .089);
      decks.label('BERTH 0' + berth, s * 4.43, .398, rail, .365, .059);
    }
    // Full-height pleats taper into a webbing tie on the stowed curtains.
    // Unsecured curtains hang straight with a vertical pull on the edge.
    const tied = span < .4;
    const folds = decks.near ? 16 : 2;
    const fabric = new BoxGeometry(2, .018, 1, folds, 1, decks.near && tied ? 6 : 1);
    const p = fabric.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = .5 + s * p.getX(i) / 2, t = p.getZ(i);
      const pinch = tied && decks.near ? .47 * Math.exp(-24 * t * t) : 0;
      const pleat = Math.cos(Math.PI * folds * u * (decks.near ? .5 : 1) + t * .65);
      p.setXYZ(i, s * (2.557 + u * span * (1 - pinch)), .484 + p.getY(i) + .047 * pleat,
        hem + (.5 + t) * drop + .012 * (.5 - t) * pleat);
    }
    fabric.computeVertexNormals();
    decks.add(cloth, fabric);
    const middle = hem + drop / 2;
    if (tied && decks.near) {
      const strap = s * (2.557 + span * .264);
      decks.box(iron, strap, .484, middle, span * .61, .136, .078);
      decks.box(0xe1bf83, strap, .411, middle, .076, .017, .056);
    } else {
      const grip = s * (2.557 + span);
      decks.box(iron, grip, .526, middle, .046, .066, drop - .043);
      if (decks.near) decks.box(0xe1bf83, grip, .481, middle, .059, .034, .204);
    }
  }

  function bedding(s: number, h: number, upper: boolean) {
    const phase = s * (upper ? 2 : 1);
    const wool = officers ? 0x728599 : crewQuilt(upper);
    decks.soft(0xa1a9a7, s * 3.69, 1.25, h - .07, 2.2, width, .14, .053);

    // Knit cover pulled over the mattress lip. Follow the rolled edge into
    // the hanging folds, taking up the slack beneath the two webbing straps.
    const rows = [
      [-.028, -.137], [-.043, -.075], [-.04, -.018], [-.026, .029],
      [.018, .051], [.12, .057], [.31, .05], [.55, .054], [width - .05, .043], [width, -.02],
    ];
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    const columns = 32;
    rows.forEach(([depth, rise], j) => {
      for (let i = 0; i <= columns; i++) {
        const u = i / columns, v = j / (rows.length - 1);
        const distance = 2.578 + u * 2.224;
        const slack = Math.min(1, Math.abs(distance - 3.05) * 7, Math.abs(distance - 4.06) * 7);
        const fold = slack * (.012 * Math.sin(u * 31 + phase + v * 4) + .007 * Math.sin(u * 47 - v * 3));
        const end = i === 0 || i === columns;
        positions.push(s * distance, front + depth + (j < 4 ? fold : 0),
          h + rise + (j < 2 ? 1.75 : .65) * fold - (end ? .54 * Math.max(0, rise + .08) : 0));
        uv.push(u, v);
        if (i && j) {
          const a = i + j * (columns + 1), b = a - columns - 1;
          if (s > 0) indices.push(b - 1, b, a, a, a - 1, b - 1);
          else indices.push(b - 1, a, b, a, b - 1, a - 1);
        }
      }
    });
    const blanket = new BufferGeometry().setIndex(indices)
      .setAttribute('position', new Float32BufferAttribute(positions, 3))
      .setAttribute('uv', new Float32BufferAttribute(uv, 2));
    blanket.computeVertexNormals();
    decks.add(wool, blanket);
    // A turned-back linen cuff and woven stripe follow the drape of the
    // blanket over the mattress edge, sharing its normals and vertices.
    const tint = blanket.attributes.color;
    for (let i = 0; i < tint.count; i++) {
      const col = i % (columns + 1);
      if (col >= 22) tint.setXYZ(i, .64, .61, .5);
      else if (col === 19) tint.setXYZ(i, .84, .79, .62);
    }

    // Compress the centre, puff the edges up and pinch the pillowcase at
    // the corners. The slight skew and creases differ from berth to berth.
    const pillow = new BoxGeometry(2, 2, 2, 7, 6, 3);
    const p = pillow.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i), t = p.getZ(i);
      const crease = Math.sin(7*u + 2*v + phase);
      const crown = Math.sqrt((1 - u*u) * (1 - v*v));
      p.setXYZ(i, s*4.47 + .28*u*(1 - .079*t*t) + .025*v,
        1.236 + .374*v*(1 - .092*t*t) + .009*crease,
        h + .09 + .013*crown + .009*s*u + .008*crease*v*v + t*(.038 + .058*crown - .017*crown**6));
    }
    pillow.computeVertexNormals();
    decks.add(0xdad9cc, pillow);
    for (const offset of [3.05, 4.06]) {
      const at = s * offset;
      decks.box(carbon, at, 1.25, h + .063, .071, width, .014);
      decks.beam(carbon, [at, front, h + .063], [at, front - .052, h - .008], .071, .018);
      decks.box(carbon, at, front - .052, h - .08, .071, .017, .155);
      decks.box(steel, at, front - .063, h - .019, .089, .024, .057);
      decks.box(iron, at, front - .078, h - .019, .061, .012, .029);
    }
  }
  for (const s of sides) {
    const x = s * 3.69;
    decks.box(carbon, x, 1.895, z + 1.302, 2.5, .21, 2.556);
    decks.box(iron, s * 5, 1.208, z + 1.285, .216, 1.362, 2.57);
    decks.box(rust, s * 5, .524, z + 1.23, .078, .055, 2.21);
    for (const h of [.947, 1.475]) decks.box(steel, s * 5, .474, z + h, .105, .158, .058);
    decks.box(ochre, s * 5, .415, z + 1.211, .052, .059, .527);
    for (const height of officers ? [.46] : [.39, 1.66]) {
      const h = z + height;
      decks.box(iron, x, 1.224, h - .21, 2.37, 1.239, .14);
      decks.soft(steel, x, .596, h - .18, 2.3, .065, .06, .025);
      privacyScreen(s, h, height > 1);
      if (decks.near) {
        bedding(s, h, height > 1);
      } else {
        decks.box(ivory, x, 1.25, h - .07, 2.2, width, .14);
        const quilt = officers ? 0x728599 : crewQuilt(height > 1);
        decks.box(quilt, s * 3.36, 1.25, h + .03, 1.52, width + .03, .07);
        decks.box(quilt, s * 3.36, front - .02, h, 1.52, .037, .112);
        decks.box(0xe2d4b9, s * 4.017, 1.23, h + .049, .19, width + .05, .057);
        decks.panel(ivory, (u, v, t) => [
          s * 4.49 + (u - .5) * (.536 - .122 * t), 1.25 + (v - .5) * (.716 - .136 * t),
          h - .004 + .155 * t + s * (u - .5) * .058 * t,
        ]);
        for (const offset of [3.05, 4.06]) {
          decks.box(ochre, s * offset, 1.25, h + .069, .092, width + .099, .017);
          decks.box(ochre, s * offset, front - .048, h - .058, .092, .035, .265);
          decks.box(silver, s * offset, front - .075, h - .043, .119, .033, .055);
        }
      }
      // Angled cowl, reading lamp and a recessed intercom at the pillow.
      decks.box(slate, s * 4.841, 1.25, h + .2, .101, width + .02, .685, .039 * s);
      if (!decks.near) {
        decks.box(0xd1c5ad, s * 4.638, 1.196, h + .776, .627, 1.208, .119, -.32 * s);
        decks.box(iron, s * 4.562, 1.187, h + .67, .434, 1.234, .065, -.32 * s);
        decks.box(warm, s * 4.543, 1.166, h + .626, .32, 1.233, .036, -.32 * s);
      } else if (officers) {
        // A sloping repeater, readable while lying down. Frame it between
        // the shelf above and the headboard, with a light underneath.
        const tilt = .86, centre = s * 4.288;
        decks.add(carbon, new BoxGeometry(.934, .083, .476).rotateX(tilt)
          .translate(centre, 1.294, h + .884));
        decks.display(s < 0 ? 'life' : 'nav', centre, 1.263, h + .848, .861, .414, 0, tilt);
        decks.box(warm, centre, 1.445, h + .691, .882, .048, .029);
        for (const d of sides) {
          decks.box(steel, centre + d*.438, 1.584, h + .76, .046, .36, .124);
          decks.box(steel, s*4.754, 1.191 + d*.27, h + .55, .108, .053, .082);
        }
        decks.box(silver, s*4.714, 1.191, h + .55, .042, .585, .041);
      } else {
        // The overhead liner angles down at both ends. Recess a narrow
        // diffuser across the back and fit grab bars on the side walls.
        decks.box(iron, x, 1.154, h + .9, 1.96, 1.269, .065);
        decks.box(carbon, x, 1.654, h + .84, 1.895, .141, .068);
        decks.box(ice, x, 1.574, h + .818, 1.82, .037, .023);
        // A separate hooded lamp above the pillow gives each occupant
        // a reading light without shining into the bunk across the aisle.
        decks.box(iron, s * 4.194, 1.662, h + .654, .496, .205, .102);
        decks.box(warm, s * 4.194, 1.59, h + .602, .398, .071, .026);
        for (const d of sides) {
          const end = x + d * 1.057;
          // The upper berth opens onto the top step at its foot.
          if (height > 1 && d === -s) {
            decks.box(slate, end, .789, h + .706, .449, .539, .084, 1.056*d);
            continue;
          }
          decks.box(slate, end, 1.154, h + .706, .449, 1.269, .084, 1.056*d);
          decks.box(silver, end, 1.236, h + .536, .035, .557, .034);
          for (const dy of [-.263, .263]) {
            decks.box(steel, end + d*.06, 1.236 + dy, h + .536, .135, .048, .062);
          }
        }
      }
      const call = h + (height > 1 ? .425 : .294);
      decks.box(iron, s * 4.232, 1.768, call, .399, .117, .252);
      if (decks.near) decks.display('comms', s * 4.182, 1.705, call, .233, .154);
      else decks.box(teal, s * 4.182, 1.699, call, .206, .042, .145);
      decks.box(silver, s * 4.35, 1.698, call, .052, .042, .145);
      if (officers) continue;

      // Guard the outboard half of the upper mattress. The other end
      // stays open for the transfer from the fifth step.
      if (height > 1) {
        decks.box(steel, s * 4.19, .616, h + .238, 1.348, .054, .049);
        for (const u of [3.54, 4.84]) decks.box(steel, s * u, .616, h + .022, .049, .054, .415);
        if (decks.near) {
          decks.box(0x643c30, s * 4.14, .616, h + .238, .886, .066, .063);
          decks.box(iron, s * 3.54, .587, h - .115, .088, .047, .125);
        }
      }

      // Padded liner with a personal effects pouch.
      for (const u of [3.03, 3.77, 4.51]) {
        decks.box(decks.near ? 0x445260 : 0x968475, s * u, 1.78, h + .499, .706, .055, .823);
      }
      if (decks.near) {
        // Personal kit stays in a canvas pocket. A postcard or folded note
        // sits under the adjacent magnetic clip.
        const pocket = s * (height > 1 ? 3.31 : 3.19);
        decks.soft(s < 0 ? 0x79523e : 0x5c6a5c, pocket, 1.69, h + .496, .437, .128, .271, .039);
        decks.box(iron, pocket, 1.623, h + .55, .426, .026, .096);
        decks.box(silver, pocket, 1.602, h + .492, .049, .021, .049);
        const note = s * (height > 1 ? 3.778 : 3.613);
        decks.box(0xe4d8c0, note, 1.743, h + .536, .204, .022, .223, s * .124);
        if (height > 1) {
          decks.box(s < 0 ? blue : 0xc46644, note, 1.728, h + .545, .17, .01, .161, s * .124);
          decks.box(0x303947, note, 1.721, h + .506, .173, .009, .072, s * .124);
        } else {
          for (let i = 0; i < 4; i++) decks.box(iron, note, 1.728, h + .575 - i * .026, .124, .011, .005, s * .124);
        }
        decks.box(steel, note, 1.719, h + .637, .056, .066, .039);
      } else {
        decks.box(slate, s * 3.519, 1.734, h + .671, .674, .102, .302);
        decks.box(steel, s * 3.519, 1.661, h + .746, .698, .062, .126);
        decks.box(iron, s * 3.519, 1.626, h + .664, .088, .038, .114);
      }
    }
    // A pair of pull-out drawers below each single bunk.
    if (officers) {
      decks.box(carbon, x, 1.217, z + .097, 2.331, 1.177, .194);
      for (const u of [3.114, 4.266]) {
        decks.box(slate, s * u, .599, z + .102, 1.112, .083, .127);
        decks.box(silver, s * u, .545, z + .106, .267, .052, .039);
      }
      continue;
    }

    // The chests beside the bench double as steps into the upper bunk.
    // All five treads sit behind the bench front, clear of the cross aisle.
    decks.box(iron, s * 2.512, .806, z + 1.282, .052, .544, 2.564);
    const run = .22, rise = .28;
    for (let i = 0; i < 5; i++) {
      const centre = s * (1.501 + run * i), top = (i + 1) * rise;
      decks.box(iron, centre, 1.539, z + (top - .04) / 2, run, .704, top - .04);
      decks.box(steel, centre, 1.539, z + top - .021, run, .722, .042);
      if (decks.near) {
        decks.box(carbon, centre, 1.535, z + top + .003, .191, .662, .008);
        decks.box(slate, centre, 1.175, z + (top - .04) / 2, .196, .029, top - .072);
        decks.box(carbon, centre, 1.155, z + top - .122, .144, .017, .064);
        decks.box(silver, centre, 1.144, z + top - .111, .11, .016, .017);
      }
    }
    // A continuous grip fixed to the bulkhead leaves both treads and entry clear.
    const low = z + 1.034, high = low + 4 * rise;
    for (const [u, h] of [[1.501, low], [2.381, high]]) {
      decks.box(steel, s * u, 1.891, h, .066, .217, .073);
    }
    decks.beam(ochre, [s * 1.501, 1.79, low], [s * 2.381, 1.79, high], .045);
  }

  if (officers) return;

  // Four seats on a common wall bracket keep the floor between the bunks open.
  decks.box(iron, 0, 1.914, z + .596, 2.542, .172, .914);
  decks.box(slate, 0, 1.554, z + .342, 2.578, .654, .085);
  for (const s of sides) {
    const edge = s * 1.318;
    decks.box(iron, s * .636, 1.562, z + .182, 1.272, .608, .266);
    decks.box(iron, edge, 1.588, z + .451, .072, .661, .247);
    decks.soft(0x744739, edge, 1.588, z + .591, .103, .661, .084, .036);
    for (const [i, offset] of [.318, .954].entries()) {
      const x = s * offset;
      decks.soft(0x4c626c, x, 1.443, z + .43, .621, .539, .124, .051);
      decks.add(0x5a707a, new BoxGeometry(.624, .152, .643)
        .rotateX(-.132).translate(x, 1.762, z + .748));
      decks.soft(0x3c505c, x, 1.783, z + 1.065, .615, .183, .133, .055);
      if (decks.near) {
        // One latched drawer per bunk. Match the tab to the blanket
        // and the large number to the berth plate above the curtain.
        const number = s < 0 ? 4 - i : 5 + i;
        decks.box(slate, x, 1.226, z + .176, .604, .088, .218);
        decks.box(carbon, x, 1.173, z + .186, .241, .027, .094);
        decks.box(silver, x, 1.153, z + .208, .197, .02, .022);
        decks.box(crewQuilt(number % 2 === 0), x - .213, 1.169, z + .176, .114, .03, .148);
        decks.label('0' + number, x - .213, 1.15, z + .176, .088, .069);
        for (const h of [.584, .739, .894]) {
          decks.box(iron, x, 1.68 + (h - .748) * .133, z + h, .582, .016, .011);
        }
      }
    }
  }

  // A framed landscape above the bench echoes the small print in the officers' quarters.
  decks.box(iron, 0, 1.948, z + 1.759, 2.469, .097, .784);
  decks.box(0xcac0a7, 0, 1.895, z + 1.759, 2.415, .017, .73);
  decks.box(0xaf664c, 0, 1.884, z + 1.759, 2.338, .015, .655);
  decks.add(0xffdda1, new CylinderGeometry(.142, .142, .006, decks.near ? 32 : 12)
    .translate(.53, 1.874, z + 1.799));
  const hills = [
    [0xcd9062, [.452, .397, .378, .349, .283, .251, .308, .321, .292, .232, .184, .235, .268]],
    [0x743e37, [.25, .208, .181, .133, .152, .199, .183, .156, .203, .18, .274, .309, .346]],
    [0x363844, [.172, .148, .119, .114, .089, .082, .058, .057, .1, .095, .12, .151, .183]],
  ] as const;
  hills.forEach(([paint, heights], layer) => {
    // Deform each strip as one piece so there are no seams across the print.
    const count = decks.near ? 12 : 4;
    const strip = new BoxGeometry(2, .003, 1, count);
    const p = strip.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const column = Math.round((p.getX(i) + 1) * 6);
      p.setZ(i, p.getZ(i) > 0 ? heights[column] : 0);
    }
    strip.computeVertexNormals();
    decks.add(paint, strip.scale(1.169, 1, 1).translate(0, 1.87 - layer * .002, z + 1.432));
  });
}
