import { BoxGeometry, BufferGeometry, CylinderGeometry, Group, PointLight, Line, LineBasicMaterial, SphereGeometry, TorusGeometry, Float32BufferAttribute } from 'three';
import { KITE } from '../bayDynamics';
import { fitHull } from './kiteHull';
import { rigKiteDefence } from './kiteDefence';
import {
  Section, inlays, numerals, halfWidth, AIRLOCK, CARGO_LOCK, airlockDeck, pitch, floorZ, sides,
  carbon, iron, slate, steel, silver, ivory, rust, red, ochre, blue, teal, glass, ice, warm,
} from './kiteSection';
import { engineRoom, airlock, magazine, cargo } from './kiteOperations';
import { medical, galley, quarters, berths } from './kiteHabitation';
import { stair, stairFlight } from './kiteStairs';
import { cockpit } from './kiteBridge';
import { bridgeDeck, pilotGallery } from './kiteCommand';
export { pitch, floorZ } from './kiteSection';

function deckSign(decks: Section, index: number, z: number) {
  const height = z + (index === 2 ? 2.665 : 2.83);
  decks.box(steel, 0, -.486, height, .62, .106, .394);
  decks.box(carbon, 0, -.547, height, .568, .025, .359);
  numerals(decks, warm, String(index + 1).padStart(2, '0'), 0, -.562, height, .72);
}

// The pressure bulkheads stay inboard of the launch tubes at the shoulders.
const cabinLimit = 5.32;

function cabinWidth(z: number) {
  const r = halfWidth(z) - .14;
  // The inclined chine limits the rear corners of the pressure cabins.
  const rear = r - Math.max(0, 2.17 - .32 * r) * .59 / .545;
  return Math.min(cabinLimit, r - .18, rear);
}

// Keep the hatch shut in both the half-section and the enclosed hold.
function cargoSleeve(decks: Section, inner: number, enclosed: boolean) {
  const { z, halfOpening } = CARGO_LOCK;
  const x = CARGO_LOCK.x - .38, coaming = CARGO_LOCK.x - .058;
  const sill = z - floorZ(0);
  const radius = .813, segments = enclosed ? 24 : 12;
  const arc = (a: number) => [Math.sin(a), Math.cos(a)] as const;
  for (let i = 0; i < segments; i++) {
    const [a, b] = arc(i * Math.PI / 12), [c, d] = arc((i + 1) * Math.PI / 12);
    // Share the circular edges between the liner, the two wear rings and
    // the rectangular transitions at the cabin and the outer coaming.
    function band(paint: number, start: number, end: number, bore: number, rim: number) {
      decks.panel(paint, (u, v, t) => {
        const r = v ? rim : bore;
        return [u ? end : start, r * (t ? a : c), z + r * (t ? b : d)];
      });
    }
    const trim = i % 3 ? steel : ochre;
    band(trim, inner - .04, inner + .08, .785, .84);
    band(iron, inner + .08, x + .03, radius, .867);
    band(trim, x - .19, x - .11, .785, radius);
    decks.panel(iron, (u, v, t) => {
      const dy = t ? a : c, dz = t ? b : d;
      const scale = Math.max(Math.abs(dy), Math.abs(dz));
      return [inner + .08 * u, dy * (v ? (dy > 0 ? 1.99 : 1.02) / scale : .84),
        z + dz * (v ? (dz > 0 ? 3.03 - sill : sill) / scale : .84)];
    });
    decks.panel(iron, (u, v, t) => {
      const dy = t ? a : c, dz = t ? b : d;
      const r = v ? halfOpening / Math.max(Math.abs(dy), Math.abs(dz)) : radius;
      return [u ? coaming : x + .03, r * dy, z + r * dz];
    });
  }
  // Flush leaves meet on the section plane. The dark seal closes the seam.
  decks.add(slate, new CylinderGeometry(radius, radius, .056, segments, 1, false, 0, segments * Math.PI / 12)
    .rotateZ(Math.PI / 2).translate(x, 0, z));
  decks.panel(carbon, (u, v, t) =>
    [x - .034 + .068 * u, .02 * (enclosed ? 2 * v - 1 : v), z + radius * (2 * t - 1)]);
  for (const side of sides) {
    if (!enclosed && side < 0) continue;
    decks.box(iron, x - .028, .14 * side, z, .004, .24, .36);
    for (const end of sides) decks.box(ochre, x - .028, .14 * side, z + end * .22, .004, .24, .08);
  }
  decks.box(ice, inner - .01, enclosed ? 0 : .18, z - .95, .03, enclosed ? .67 : .31, .035);
  if (!decks.near) return;
  // Bolt the liner to the cabin wall just outside the clear bore. Recess
  // the lamp at the foot of the hatch and mark the two closed leaves.
  decks.box(carbon, inner - .009, 0, z - .95, .022, .79, .108);
  decks.box(carbon, inner - .008, 0, z + .995, .03, .94, .183);
  decks.label('CARGO LOCK', inner - .025, 0, z + .995, .733, .121, -Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const angle = (i + .5) * Math.PI / 6;
    const y = .886 * Math.cos(angle), height = z + .886 * Math.sin(angle);
    decks.box(steel, inner - .005, y, height, .021, .081, .081);
    decks.box(carbon, inner - .018, y, height, .012, .044, .044);
  }
  for (const side of sides) {
    decks.box(steel, x - .031, side * .182, z, .009, .112, .265);
    decks.box(carbon, x - .037, side * .182, z, .012, .068, .192);
    decks.box(ochre, x - .049, side * .182, z, .024, .036, .151);
    decks.label(side > 0 ? 'D10' : 'SHUT', x - .032, side * .139, z + .361, .197, .083, -Math.PI / 2);
  }
}

// The armoury opens onto the shared grating. Its side walls end ahead of
// the transverse walking lane, leaving both approaches to the stairs clear.
const armouryStart = -1.10, armouryHalfWidth = 2.65;
function boardingCabin(decks: Section, z: number, covered: boolean) {
  const { innerY, halfWidth, taperY, outerY, terminalHalfWidth } = AIRLOCK;
  const depth = innerY - armouryStart, centre = (innerY + armouryStart) / 2;
  const plate = (start: number, end: number, a: number, b = a) =>
    decks.panel(slate, (u, v, t) => [(2 * u - 1) * (v ? b : a), v ? end : start, z - .22 + .22 * t]);
  plate(armouryStart, innerY, armouryHalfWidth);
  plate(innerY, taperY, halfWidth);
  plate(taperY, outerY, halfWidth, terminalHalfWidth);
  // The exposed boarding sill supplies the last 5 mm of deck.
  plate(outerY, AIRLOCK.y - .005, terminalHalfWidth);

  if (covered) {
    decks.box(iron, 0, centre, z + 2.95, 2 * armouryHalfWidth, depth, .16);
    decks.box(steel, 0, -.47, z + 2.81, 2 * armouryHalfWidth, .11, .12);
    deckSign(decks, levels.length - 1 - airlockDeck, z);
  }
  for (const side of sides) {
    const x = side * (armouryHalfWidth - .05);
    decks.box(slate, x, centre + .012, z + 1.515, .1, depth - .024, 3.03);
    decks.box(silver, x, armouryStart + .012, z + 1.515, .1, .024, 3.03);
    const returnWidth = armouryHalfWidth - .1 - halfWidth;
    decks.box(iron, side * (halfWidth + returnWidth / 2), innerY - .09, z + 1.515, returnWidth, .18, 3.03);
    // Floor guides lead from the grating to the sliding hatch. The overhead
    // lamps run along the two banks, inboard of the rack doors.
    const lane = side * 1.18;
    inlays(decks, carbon, [[lane, -.08, .133, 2]], 'xy', z + .001);
    inlays(decks, ochre, [[lane, -.08, .042, 1.96]], 'xy', z + .002);
    if (covered) for (const y of [-.81, .13]) {
      decks.box(carbon, lane, y, z + 2.824, .26, .54, .092);
      decks.box(ice, lane, y, z + 2.766, .126, .446, .024);
    }
    if (decks.near) {
      const ribs = Array.from({ length: 25 }, (_, i) => [side * .56, -.999 + .079 * i, .998, .025]);
      inlays(decks, iron, ribs, 'xy', z + .001);
    }
  }
}

// One colour follows a cabin from its sill to the exposed pressure frame.
// Listed aft to forward, from the cargo hold up to the treatment room.
const cabinBand = [ochre, 0xdc6933, red, 0x4ca3aa, 0xc28c55, 0xcf693d, 0x3cafb2];
const framePitch = 26 * .0254;

function cabinFloor(decks: Section, floor: number, z: number, stripe: number, living: boolean) {
  // Each removable plate is two frame pitches long. Heavy traffic runs on
  // ribbed treads, with a quieter inset resilient surface on the living decks.
  const count = Math.floor(floor / framePitch), span = 2 * framePitch;
  const plates: number[][] = [], grips: number[][] = [], catches: number[][] = [];
  const sill: number[][] = [];
  for (let i = 0; i < count; i++) {
    const x = (i + .5 - count / 2) * span;
    sill.push([x, -.443, span - .046, .043]);
    for (const y of [.045, .885, 1.725]) {
      plates.push([x, y, span - .017, .823]);
      for (const side of sides) catches.push([x + side * .575, y, .062, .023]);
      if (living) {
        grips.push([x, y, span - .224, .728]);
      } else {
        for (let k = -4; k <= 4; k++) grips.push([x + .117 * k, y, .045, .678]);
      }
    }
  }
  inlays(decks, living ? 0x857975 : slate, plates, 'xy', z + .001);
  inlays(decks, living ? 0x595559 : iron, grips, 'xy', z + .002);
  inlays(decks, steel, catches, 'xy', z + .002);
  inlays(decks, stripe, sill, 'xy', z + .002);
}

function cabin(decks: Section, deck: number, z: number, enclosed: boolean, openTop = false) {
  const floor = cabinWidth(z), ceiling = cabinWidth(z + pitch);
  const living = deck >= 3 && deck <= 5;
  const wall = living ? 0x837769 : deck <= 2 ? iron : 0x4b5b68;
  const trim = living ? 0xb1aa98 : steel;
  const light = living || deck === 1 ? warm : ice;
  const stripe = cabinBand[deck];
  const width = (h: number) => floor + (ceiling - floor) * h / pitch;

  // The detailed fore aisle supplies the half-metre strip at the cut.
  const front = decks.near ? -.52 : -1.02, rear = 2.145;
  decks.box(decks.near ? carbon : slate, 0, (front + rear) / 2, z - .11, 2 * floor, rear - front, .22);
  inlays(decks, carbon, [[0, -.445, 2 * floor, .15]], 'xy', z + .001);
  if (decks.near) cabinFloor(decks, floor, z, stripe, living);
  if (!openTop) {
    decks.box(iron, 0, .785, z + 2.95, 2 * ceiling, 2.41, .16);
    decks.box(trim, 0, -.47, z + 2.95, 2 * ceiling, .11, .115);
    deckSign(decks, levels.length - 1 - deck, z);
  }
  const slots: number[][] = [];
  for (const side of sides) {
    const lock = deck === 0 && side > 0;
    for (let x = .075; !decks.near && x < floor - .14; x += .15) {
      for (const y of [.045, .885]) slots.push([side * x, y, .074, .73]);
    }
    decks.panel(wall, (u, v, t) => {
      const span = width(t * 3.03);
      return [side * span / 2 + span * (u - .5), 1.99 + v * .18, z + t * 3.03];
    });
    decks.box(carbon, side * ceiling / 2, 1.97, z + 2.52, ceiling, .055, .13);
    if (openTop) {
      // The removable overhead seats on an insulated flange. Continue its
      // exposed seal around both returns, including the cargo lock liner.
      const rim = width(3.03);
      decks.box(silver, side * rim / 2, 2.08, z + 3.03, rim, .18, .024);
      decks.box(stripe, side * rim / 2, 2.08, z + 3.043, rim, .068, .006);
      const x = side * (rim + (lock ? .04 : 0)), start = lock ? -1.02 : -.44;
      decks.box(silver, x, (1.99 + start) / 2, z + 3.03, lock ? .08 : .14, 1.99 - start, .024);
      decks.box(stripe, x, (1.99 + start) / 2, z + 3.043, .044, 1.99 - start, .006);
    }
    for (let u = .47; !decks.near && u < ceiling - .1; u += .94) {
      decks.box(trim, side * u, 1.969, z + 1.225, .068, .054, 2.45);
      if (!openTop) decks.beam(steel, [side * u, 1.969, z + 2.45], [side * (u - .3), 1.969, z + 2.87], .066, .054);
    }

    // A pale cut edge over the boxed frames. The two knees follow the
    // sloping side without taking space away from the cabin furniture.
    // Only the whole-ship cut severs the sleeve at the centreline.
    if (lock) cargoSleeve(decks, floor, enclosed || decks.near);
    else {
      decks.beam(slate, [side * floor, .79, z], [side * width(3.03), .79, z + 3.03], .14, 2.46);
      decks.beam(silver, [side * floor, -.46, z], [side * width(3.03), -.46, z + 3.03], .085, .045);
      if (!decks.near) {
        decks.box(carbon, side * (floor - .079), .082, z + 1.48, .042, .19, 1.56);
        decks.box(light, side * (floor - .101), .082, z + 1.48, .024, .061, 1.34);
      }
    }
    for (const [h, end, run] of [[.36, .02, .32], [2.29, 2.89, .55]]) {
      if (openTop && end > h) continue;
      const a = side * width(h), b = side * (width(end) - run);
      decks.beam(iron, [a, -.443, z + h], [b, -.443, z + end], .17, .1);
      const dx = (b - a) * .025, dh = (end - h) * .025;
      decks.beam(silver, [a + dx, -.506, z + h + dh], [b - dx, -.506, z + end - dh], .065, .038);
    }
    // Recessed work lights stop short of the outer knees.
    if (!openTop) {
      const x = side * (ceiling + 1.88) / 2, lampX = x - side * .16;
      const length = ceiling - 2.68;
      decks.box(carbon, lampX, -.13, z + 2.815, length, .5, .11);
      if (decks.near) {
        // The outboard luminaires use two banks of replaceable diffusers.
        // Retainers interrupt the glare along the sightline from the aisle.
        for (const end of sides) {
          const cx = lampX + end * length / 4;
          decks.box(steel, cx, -.13, z + 2.762, length / 2 - .032, .441, .029);
          for (const y of [-.28, .02]) decks.box(light, cx, y, z + 2.739, length / 2 - .106, .084, .022);
          decks.box(iron, cx, -.13, z + 2.738, length / 2 - .032, .121, .028);
        }
      } else {
        for (const y of [-.28, .02]) decks.box(light, lampX, y, z + 2.75, length - .11, .068, .052);
      }
      decks.box(light, x, 1.32, z + 2.845, ceiling - 2.48, .114, .06);
    }

    if (decks.near) {
      // The wall tooling repeats on 26-inch centres. Keep the relief
      // shallow behind the equipment and carry it round the exposed ends.
      const bay = framePitch;
      const skins = new Map<number, number[]>();
      const post = living ? 0x847a70 : 0x5b6c7b;
      const lining = living ? 0x4f4845 : 0x23313e;
      const seam = 0x101820;
      function moduleFaces(end: boolean, centre: number, vent: boolean) {
        // Pressed sheet, folded louvers and fastener faces share one index
        // buffer per finish. Depth is measured inward from the lining.
        function sheet(paint: number, u: number, h: number, span: number, height: number,
          depth: number, top = depth, skew = 0, bevel = 0) {
          const points = skins.get(paint) ?? [];
          skins.set(paint, points);
          for (const v of [0, 1]) for (const s of sides) {
            const a = centre + u + s * span / 2 + (v - .5) * skew;
            const b = h + v * height, relief = (v ? top : depth) + s * bevel / 2;
            if (end) points.push(side * (width(b) - .078 - relief), -side * a, z + b);
            else points.push(a, 1.99 - relief, z + b);
          }
        }
        sheet(seam, 0, .095, .632, 2.352, .007);
        sheet(lining, 0, .168, .581, 2.232, .012);
        for (const s of sides) {
          sheet(post, s * .303, .114, .038, 2.342, .048);
          sheet(trim, s * .28, .182, .008, 2.218, .046);
          for (const h of [.255, 2.31]) {
            sheet(seam, s * .303, h, .026, .026, .049);
            sheet(silver, s * .303, h + .006, .014, .014, .05);
          }
        }
        // Shallow, gasketed access panels let the desks and equipment mount
        // flush to the posts. Omit the aisle lamps behind the fitted bench
        // and the equipment on the machinery and cargo decks.
        if (!end && Math.abs(centre) < 1.9) {
          const face = living ? 0x7b6d60 : deck === 6 ? 0x759495 : 0x374859;
          for (const [h, height] of [[.219, .594], [.912, 1.19], [2.21, .151]]) {
            sheet(seam, 0, h, .534, height, .014);
            sheet(face, 0, h + .016, .509, height - .032, .033);
            sheet(trim, 0, h + height - .023, .509, .014, .033, .015);
          }
          sheet(stripe, 0, 2.127, .563, .053, .029);
          sheet(seam, 0, .701, .148, .057, .035);
          sheet(steel, 0, .73, .101, .016, .036);
          if (deck >= 4 && Math.abs(centre) < bay) {
            const x = side * .205;
            sheet(seam, x, 1.062, .061, .87, .037);
            sheet(light, x, 1.114, .022, .766, .038);
          }
          return;
        }
        if (vent) {
          // Fold each blade back into the dark cavity. The two banks
          // straddle the recessed task light at eye height.
          for (const bank of [.606, 1.56]) {
            for (let i = 0; i < 9; i++) {
              const h = bank + .084 * i;
              sheet(post, 0, h, .53, .076, .043, .014);
              if (bank < 1) sheet(iron, 0, h, .53, .009, .044);
            }
          }
          sheet(seam, 0, 1.38, .58, .161, .047);
          sheet(light, 0, 1.428, .484, .064, .049);
        } else {
          // A pair of full-depth chamfers around each raised diagonal web.
          for (const s of sides) {
            sheet(seam, 0, .714, .111, 1.46, .018, .018, s * .46);
            sheet(post, 0, .714, .068, 1.46, .041, .041, s * .46);
            for (const d of sides) sheet(d > 0 ? trim : iron, d * .041, .714, .014, 1.46,
              .03, .03, s * .46, -d * .022);
          }
          for (const h of [.656, 2.176]) sheet(post, 0, h, .552, .059, .041);
          sheet(iron, 0, 1.395, .088, .097, .044);
          sheet(silver, 0, 1.421, .045, .045, .046);
          sheet(seam, 0, 1.43, .027, .027, .047);
        }
        sheet(post, 0, .138, .552, .231, .039, .02);
        sheet(seam, 0, .188, .137, .046, .038);
        sheet(trim, 0, .214, .103, .012, .039);
        sheet(end ? light : steel, 0, .442, .456, .048, .03);
        if (end) sheet(light, 0, 2.348, .469, .043, .029);
      }

      if (!lock) {
        for (let i = 0; i < 3; i++) {
          const y = -.345 + (i + .5) * bay;
          moduleFaces(true, -side * y, i !== 1);
        }
      }
      const count = Math.floor(ceiling / bay);
      const span = count * bay, mid = side * span / 2;
      const downlights: number[][] = [];
      if (openTop) {
        decks.box(iron, mid, 1.96, z + 2.785, span, .064, .406);
        decks.box(stripe, mid, 1.923, z + 2.91, span, .019, .072);
        decks.box(light, mid, 1.919, z + 2.672, span - .235, .023, .032);
      } else {
        decks.panel(carbon, (u, v, t) =>
          [mid + (u - .5) * span, 1.945 + .052 * v - .239 * t, z + 2.597 + .272 * t]);
      }
      for (let i = 0; i < count; i++) {
        const column = side * (i + .5) * bay;
        moduleFaces(false, column, Math.abs(column) < 3.3);
        if (openTop) continue;
        const edge = column + side * bay / 2;
        decks.beam(post, [edge, 1.924, z + 2.58], [edge, 1.659, z + 2.866], .064, .077);
        decks.box(iron, edge, .923, z + 2.844, .064, 1.494, .064);
        // Reverse the winding of the ceiling inserts to face the floor.
        if (Math.abs(edge) < ceiling - .12) downlights.push([edge, .688, .057, -.089]);
        decks.panel(light, (u, v, t) =>
          [column + (u - .5) * .502, 1.837 + .018 * v - .049 * t, z + 2.697 + .056 * t]);
      }
      if (!openTop) inlays(decks, light, downlights, 'xy', z + 2.81);
      for (const [paint, points] of skins) {
        const geometry = new BufferGeometry();
        const indices: number[] = [], uv: number[] = [];
        for (let i = 0; i < points.length / 3; i += 4) {
          indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
          uv.push(0, 0, 1, 0, 0, 1, 1, 1);
        }
        geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
        geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        decks.add(paint, geometry);
      }
    }
  }
  if (!decks.near) inlays(decks, iron, slots, 'xy', z + .002);
}

// The ventral cut exposes two laminations just inside the retained armour.
// Follow each change of slope, including the short step above the drive.
function cutEdge(decks: Section) {
  const { stations } = KITE;
  for (const side of sides) {
    // Leave the cargo pressure sleeve clear on the starboard side.
    const sill = CARGO_LOCK.z - CARGO_LOCK.halfOpening, lintel = CARGO_LOCK.z + CARGO_LOCK.halfOpening;
    const heights = stations.map(([z]) => z);
    if (side > 0) heights.push(sill, lintel);
    heights.sort((a, b) => a - b);
    for (let i = 1; i < heights.length; i++) {
      const z0 = heights[i - 1], z1 = heights[i];
      if (side > 0 && z0 >= sill && z1 <= lintel) continue;
      const a = halfWidth(z0), b = halfWidth(z1);
      // Taper the backing to the width of the silver lip at each jamb.
      decks.panel(iron, (u, v, t) => {
        const z = t ? z1 : z0;
        const depth = side > 0 && (z === sill || z === lintel) ? .11 : .22;
        return [side * ((t ? b : a) - .30 - depth / 2) + depth * (u - .5), .045 + .17 * v, z];
      });
      decks.panel(silver, (u, v, t) => [
        side * ((t ? b : a) - .36) + .11 * (u - .5), .045 * v, t ? z1 : z0,
      ]);
      // An exposed splice and inspection mark at each long strake.
      if (z1 - z0 > 1.35) {
        decks.panel(steel, (u, v, t) => {
          const z = z0 + .12 + .49 * t;
          return [side * (halfWidth(z) - .463) + (u - .5) * .104, .012 + .034 * v, z];
        });
        decks.panel(ochre, (u, v, t) => {
          const z = z0 + .46 + .11 * t;
          return [side * (halfWidth(z) - .463) + (u - .5) * .094, .015 * v, z];
        });
      }
    }
  }
  for (const [z, w] of [stations[0], stations[stations.length - 1]]) {
    decks.box(silver, 0, .086, z - Math.sign(z) * .20, 2 * (w - .33), .17, .11);
  }
}

function avionics(decks: Section) {
  const roof = floorZ(10);
  decks.box(steel, 0, .24, roof + .21, 2 * (halfWidth(roof) - .64), .46, .14);

  // Tie the mezzanine cheeks to the avionics bulkhead and the console frames.
  // Leave both side bays open in the longitudinal section.
  const pivot = floorZ(9) + 1.48;
  for (const side of sides) {
    decks.box(iron, side * 1.93, 1.73, pivot, .24, .42, .46);
    decks.box(steel, side * 1.93, 1.51, pivot, .17, .044, .23);
    for (const [h, x] of [[floorZ(9) - .1, 3.69], [roof - .1, 3.52]]) {
      decks.box(iron, side * x, 1.73, h, .37, .42, .2);
      decks.beam(slate, [side * 2, 1.73, pivot], [side * x, 1.73, h], .18, .3);
      decks.beam(steel, [side * 2, 1.57, pivot], [side * x, 1.57, h], .061, .036);
    }
  }

  // A gimballed optical head between the antenna roots. Both trunnions
  // sit on the inclined frame above the paired computer racks.
  const eye = 23.51;
  decks.drum(iron, 0, .49, 23.76, .38, 2.23);
  decks.drum(steel, 0, .49, 24.78, .45, .21);
  decks.drum(slate, 0, .37, 25.09, .28, .45);
  decks.drum(slate, 0, .82, eye, .99, 1, true);
  decks.drum(carbon, 0, .34, eye, .86, .23, true);
  decks.ring(silver, 0, .23, eye, .77, .061, true);
  decks.drum(steel, 0, .24, eye, .61, .18, true);
  decks.drum(glass, 0, .17, eye, .52, .12, true);
  decks.ring(teal, 0, .10, eye, .39, .038, true);
  decks.drum(blue, 0, .10, eye, .30, .046, true);
  decks.drum(glass, 0, .073, eye, .24, .036, true);
  decks.box(ice, -.14, .043, eye + .14, .19, .026, .047, -.51);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4;
    decks.box(i === 2 ? red : iron, .72 * Math.sin(a), .16, eye + .72 * Math.cos(a), .15, .07, .29, a);
  }

  for (const side of sides) {
    decks.beam(iron, [side * 2.02, .66, 22.13], [side * .38, .66, 24.82], .24, .46);
    decks.beam(steel, [side * 1.18, .27, 23.53], [side * .44, .27, 24.77], .14, .42);
    decks.box(iron, side * 1.34, .61, 23.02, .79, .95, .88, -.54 * side);
    decks.box(slate, side * 1.34, .13, 23.02, .66, .13, .73, -.54 * side);
    decks.drum(iron, side * 1.34, .067, 23.02, .23, .10, true);
    decks.box(steel, side * 1.34, .021, 23.02, .09, .032, .35, -.54 * side);

    const x = side * .93;
    decks.box(iron, x, .96, 20.76, 1.79, 1.22, 3.46);
    decks.box(steel, x, .72, 22.46, 1.77, 1.12, .13);
    for (const rail of [-.83, .83]) decks.box(slate, x + rail, .30, 20.71, .11, .32, 3.37);
    for (let i = 0; i < 6; i++) {
      const z = 19.37 + i * .53;
      decks.box(carbon, x, .31, z, 1.49, .27, .48);
      decks.box(slate, x + side * .29, .16, z, .72, .09, .35);
      for (const dz of [-.08, .08]) decks.box(iron, x + side * .31, .11, z + dz, .52, .04, .062);
      decks.box(silver, x - side * .64, .11, z, .08, .16, .29);
      decks.box(i % 3 ? teal : ice, x - side * .35, .15, z + .07, .24, .07, .052);
      decks.box(i === 2 ? warm : red, x - side * .39, .15, z - .07, .15, .07, .052);
    }

    // Collared bottles and a feed following the narrowing thruster bay.
    const tank = side * 2.43;
    decks.drum(iron, tank, .71, 19.08, .22, .18);
    decks.drum(silver, tank, .71, 20.63, .44, 2.32);
    for (const z of [19.47, 21.79]) {
      decks.add(steel, new SphereGeometry(.435, 12, 6).translate(tank, .71, z));
      decks.drum(iron, tank, .71, z, .48, .16);
    }
    decks.drum(rust, tank, .71, 20.04, .455, .35);
    decks.box(ivory, tank, .26, 20.83, .24, .065, .56);
    for (const z of [20.67, 20.74, 20.98]) decks.box(iron, tank, .22, z, .17, .02, .025);
    decks.beam(slate, [side * 3.77, .52, 19.07], [side * 3.22, .52, 21.55], .33, .58);
    decks.beam(rust, [side * 3.66, .19, 19.07], [side * 3.12, .19, 21.52], .13);
    decks.beam(rust, [side * 3.12, .19, 21.52], [side * 1.63, .19, 22.98], .13);
    for (const z of [19.42, 20.5, 21.38]) {
      decks.box(steel, side * (3.66 - .22 * (z - 19.07)), .16, z, .27, .15, .10, -.22 * side);
    }
  }
}

const coolantHeader = { x: CARGO_LOCK.x - 1, z: -14.16 };

// The outboard tubes line up with the shoulder ports. Each inboard cradle
// carries a spare round and a longer transfer carriage next to the cabins.
function flankSystems(decks: Section) {
  for (const side of sides) {
    // Twin coolant lines run from the reactor header into the pump bed.
    // On starboard both return behind the cargo sleeve before turning up.
    const rail = side * coolantHeader.x, header = coolantHeader.z;
    const foot = side > 0 ? CARGO_LOCK.z + CARGO_LOCK.halfOpening + .4 : header;
    const head = -6.71, center = (foot + head) / 2;
    decks.box(carbon, rail, .9, center, .92, .8, head - foot);
    if (side > 0) decks.box(iron, rail, .89, foot, .94, 1.35, .24);
    for (const s of sides) {
      const x = rail + side * s * .26, paint = s < 0 ? rust : steel;
      decks.drum(paint, x, .38, center, .15, head - foot);
      if (side > 0) decks.drum(paint, x, 1.4, (header + foot) / 2, .15, foot - header);
    }
    for (let z = head - .29; z > foot + .1; z -= 1.48) {
      decks.box(iron, rail, .24, z, .95, .22, .20);
      decks.box(silver, rail, .12, z, .75, .05, .08);
    }

    decks.box(steel, rail, .53, head, .96, .66, .18);
    decks.box(rust, side * 5.54, .73, -6.23, .24, .94, .86);
    decks.panel(iron, (u, v, t) => {
      const z = t ? -4.34 : -6.36;
      const span = halfWidth(z) - .39 - 5.4;
      return [side * (5.4 + span / 2) + span * (u - .5), .96 + v * .42, z];
    });
    decks.beam(rust, [side * 5.54, .67, -6.21], [side * 7.19, .67, -4.25], .22, .63);
    decks.beam(silver, [side * 5.6, .35, -6.14], [side * 7.03, .35, -4.44], .09, .07);
    decks.box(slate, side * 6.06, .77, -4.65, 1.27, .99, .24);
    decks.drum(steel, side * 5.81, .72, -5.13, .34, .62, true);
    decks.drum(iron, side * 5.81, .43, -5.13, .24, .16, true);
    decks.box(ochre, side * 5.81, .34, -5.13, .09, .08, .38, side * .6);

    // The short outboard bay holds an accumulator and a feed to the breech.
    const bottle = side * 7.04;
    decks.box(carbon, bottle, 1.29, -2.82, .75, .5, 3.02);
    decks.drum(steel, bottle, .84, -2.87, .32, 2.31);
    decks.drum(rust, bottle, .84, -2.88, .33, 1.48);
    decks.box(iron, bottle, .52, -2.81, .22, .08, .48);
    for (const z of [-2.69, -2.79]) decks.box(ivory, bottle, .47, z, .15, .04, .054);
    for (const z of [-3.81, -1.93]) {
      decks.box(iron, bottle, .68, z, .68, .41, .22);
      decks.box(silver, bottle, .46, z, .52, .09, .087);
    }
    decks.box(iron, bottle, .87, -4.19, .67, .66, .34);
    decks.box(ochre, bottle, .51, -4.15, .23, .09, .16);
    decks.beam(steel, [bottle, .84, -1.78], [side * 7.43, 2.12, -1.16], .21);
    decks.box(iron, side * 7.44, 2.06, -1.23, .92, .87, .18);

    // Stepped web between the shallow transfer cradle and recessed launch tube.
    decks.box(rust, side * 6.82, 1.48, 2.41, .36, 1.36, 7.25);
    decks.box(iron, side * 6.83, .8, 2.41, .21, .17, 7.13);
    for (const z of [-.83, .92, 2.59, 4.23, 5.72]) {
      decks.box(steel, side * 6.82, .71, z, .36, .17, .16);
      decks.box(ochre, side * 6.82, .616, z, .14, .08, .09);
    }
    decks.beam(iron, [side * 5.59, 1.13, 7.23], [side * 7.68, 1.13, 6.05], .17, .25);
    decks.beam(steel, [side * 5.71, 1, 7.16], [side * 7.55, 1, 6.12], .063, .05);

    // Outer service trunk braced against the cut ribs beside the gun well.
    decks.box(iron, side * 8.03, 1.91, 2.26, .29, .99, 6.5);
    decks.box(rust, side * 8.05, 1.37, 2.44, .13, .15, 6.69);
    for (const z of [-.66, 1.29, 3.32, 5.46]) {
      decks.beam(slate, [side * 8.26, .13, z], [side * 8.05, 1.65, z], .15, .22);
    }
    for (const z of [.15, 4.51]) {
      decks.box(slate, side * 8.03, 1.26, z, .32, .33, 1.19);
      decks.box(silver, side * 8.03, 1.09, z, .23, .11, .93);
      for (const h of [-.33, 0, .33]) decks.box(iron, side * 8.03, 1.02, z + h, .25, .11, .09);
    }

    for (const live of [true, false]) {
      const x = side * (live ? 7.44 : 6.08), y = live ? 2.12 : .87;
      const top = live ? 6.16 : 6.94, bottom = live ? -1.28 : -4.53;
      const h = top - bottom, mid = (top + bottom) / 2;
      const rail = live ? .43 : .55;
      // The bevel over the launch collar cuts back the dorsal plate and outer rail.
      const bevel = live ? .7 : 0;
      decks.box(carbon, x, y + .41, mid - bevel / 2, 2 * rail - .03, .12, h - .04 - bevel);
      for (const s of sides) {
        const edge = x + s * rail;
        const trim = s === side ? bevel : 0;
        decks.box(rust, edge, y - .05, mid - trim / 2, .092, .84, h - .03 - trim);
        decks.box(steel, edge, y - .49, mid, .074, .084, h - .12);
        for (const z of [bottom + .43, mid, top - .43]) {
          decks.box(red, edge, y - .48, z, .11, .16, .65);
        }
      }
      // Equal rounds sit at staggered heights to clear the stepped aft shoulder.
      const tip = top - .41, tail = tip - 6.43;
      const shoulder = tip - .85;
      decks.add(live ? steel : 0xc3492b, new CylinderGeometry(.345, .345, shoulder - tail, 16, 1, true)
        .rotateX(Math.PI / 2).translate(x, y, (tail + shoulder) / 2));
      decks.add(ivory, new CylinderGeometry(.085, .345, .85, 16)
        .rotateX(Math.PI / 2).translate(x, y, tip - .425));
      decks.drum(iron, x, y, tip - 1.09, .36, .47);
      decks.drum(ochre, x, y, tip - 1.04, .37, .15);
      decks.drum(iron, x, y, tail + .21, .37, .42);
      decks.box(iron, x + side * .23, y - .24, tail + 2.09, .11, .13, 2.21);
      decks.box(silver, x + side * .23, y - .31, tail + 2.09, .058, .048, 2.15);
      decks.drum(iron, x, y, tail + 2.28, .365, .18);
      decks.drum(red, x, y, tail + .59, .36, .23);
      decks.box(carbon, x, y - .34, tip - 2.24, .29, .065, 1.12);
      for (const dz of [1.84, 1.98, 2.54]) decks.box(ivory, x, y - .38, tip - dz, .19, .027, .072);
      for (const z of [tail + .91, tip - 3.04]) {
        decks.drum(iron, x, y, z, .4, .32);
        decks.box(silver, x, y - .43, z, 2 * rail, .09, .13);
        decks.box(iron, x, y - .49, z, .26, .12, .23);
        decks.box(ochre, x, y - .56, z, .12, .045, .08);
      }
      if (live) {
        // Half sleeve cut on the same diagonal as the chine.
        decks.add(slate, new CylinderGeometry(.432, .432, .24, 10, 1, true, -(2 + side) * Math.PI / 4, Math.PI)
          .rotateX(Math.PI / 2).translate(x, y, top - .12));
        decks.drum(steel, x, y, (bottom + tail) / 2, .41, tail - bottom);
      } else {
        const travel = tail - bottom;
        decks.drum(iron, x, y, bottom + travel / 2, .39, travel);
        for (let i = 0; i < 6; i++) {
          decks.drum(i ? rust : silver, x, y, bottom + .25 + i * .75, .45, .21);
        }
        decks.box(steel, x, y - .46, bottom + travel / 2, .17, .18, travel - .04);
        decks.box(warm, x, y - .56, bottom + .55, .077, .053, .33);
      }
    }
  }
}

function reactor(decks: Section) {
  const z = -18.8, y = 2.61;
  const heel = -23.26, header = coolantHeader.z;
  const slope = (coolantHeader.x - 5.23) / (header - heel);
  const rail = (h: number) => 5.23 + (h - heel) * slope;
  const length = Math.hypot(header - heel, coolantHeader.x - rail(heel));
  const mid = (header + heel) / 2;
  // Two coolant trunks flank the containment cage. A diagonal load path
  // ties the shield to the cargo deck above and the thrust frame below.
  for (const side of sides) {
    decks.beam(slate, [side * 2.17, 1.52, -14.22], [side * (rail(-17.84) + .5), 1.52, -17.84], .35, .64);
    decks.beam(slate, [side * (rail(-19.73) + .5), 1.52, -19.73], [side * 2.26, 1.52, -23.29], .35, .64);
    decks.beam(steel, [side * 1.01, .84, -14.19], [side * rail(-16.77), .84, -16.77], .16);
    decks.beam(steel, [side * 1.01, .84, -23.36], [side * rail(-20.78), .84, -20.78], .16);
    for (const h of [header, heel]) {
      const span = rail(h) + .07;
      decks.box(iron, side * (.23 + span / 2), 1.16, h, span, 1.12, .33);
      decks.box(slate, side * 2.18, .53, h, .98, .21, .29);
      decks.box(steel, side * rail(h), .55, h, .92, .64, .32);
    }
    for (const h of [-17.84, -19.73]) {
      const span = rail(h) + .65 - 4.37;
      decks.box(iron, side * (4.37 + span / 2), 1.27, h, span, 1.28, .46);
      decks.box(slate, side * (rail(h) + .52), .89, h, .38, 1.18, .53);
    }
    for (const s of sides) {
      decks.add(s < 0 ? rust : steel, new CylinderGeometry(.18, .18, length, 16)
        .rotateX(Math.PI / 2).rotateY(side * Math.atan(slope)).translate(side * (rail(mid) + s * .26), .55, mid));
    }
    for (const h of [-22.82, -20.27, -17.34, -14.75]) {
      decks.box(iron, side * rail(h), .58, h, 1.04, .66, .30);
      decks.box(steel, side * rail(h), .24, h, .83, .12, .16);
      decks.box(ochre, side * rail(h), .17, h, .17, .05, .11);
    }
  }

  // Faceted shield bolted to the torus, with radial dampers suspended
  // between pairs of diagonal ties. Leave the ceramic shell visible.
  decks.ring(iron, 0, 1.05, z, 4.09, .36, true);
  decks.ring(rust, 0, 1.13, z, 3.62, .14, true);
  decks.ring(slate, 0, 2.36, z, 2.84, .25, true);
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) * Math.PI / 6, s = Math.sin(a), c = Math.cos(a);
    decks.panel(carbon, (u, v, t) => {
      const b = a + (u - .5) * Math.PI / 6, r = t ? 4.41 : 2.17;
      return [r * Math.sin(b), (t ? 2.30 : 3.74) + .16 * v, z + r * Math.cos(b)];
    });
    for (const side of sides) {
      const b = a + side * Math.PI / 12;
      decks.beam(slate, [s * 2.78, 2.42, z + c * 2.78],
        [Math.sin(b) * 4.38, 2.42, z + Math.cos(b) * 4.38], .17, .25);
    }
    decks.beam(steel, [s * 2.09, y, z + c * 2.09], [s * 4.15, 1.07, z + c * 4.15], .27);
    decks.box(slate, s * 4.1, .82, z + c * 4.1, 1.87, .68, .70, a);
    decks.box(i % 3 === 1 ? rust : steel, s * 4.1, .46, z + c * 4.1, 1.53, .13, .43, a);
    decks.box(carbon, s * 4.1, .38, z + c * 4.1, .94, .09, .27, a);
    if (i % 3 === 1) {
      decks.box(warm, s * 4.1, .32, z + c * 4.1, .64, .045, .076, a);
    } else {
      for (let j = -2; j <= 2; j++) {
        decks.box(slate, s * 4.1 + c * j * .15, .32, z + c * 4.1 - s * j * .15, .062, .09, .19, a);
      }
    }
    decks.box(iron, s * 3.52, 1.45, z + c * 3.52, .51, 1.14, .57, a);
    decks.box(steel, s * 3.52, .86, z + c * 3.52, .27, .08, .38, a);
  }

  // Injector and stepped heat exchanger above the drive collar.
  decks.drum(slate, 0, y, -15.41, .58, 2.84);
  for (const h of [-14.24, -14.68, -15.73]) decks.drum(steel, 0, y, h, .68, .18);
  decks.drum(iron, 0, y, -22.16, 1.05, 2.54);
  for (const h of [-21.13, -22.98]) decks.drum(steel, 0, y, h, 1.21, .29);
  for (let i = 0; i < 6; i++) decks.drum(rust, 0, y, -21.49 - i * .23, 1.14, .13);

  // Segmented ceramic plates over the spherical vessel. The two wide
  // hoop joints straddle the dark equator and its inspection port.
  decks.add(carbon, new SphereGeometry(2.23, 32, 20).translate(0, y, z));
  for (let i = 1; i < 15; i++) {
    const start = i * Math.PI / 8;
    decks.add(i % 4 ? slate : rust, new CylinderGeometry(2.25, 2.25, .61, 3, 1, true, start, .33)
      .rotateX(Math.PI / 2).translate(0, y, z));
  }
  for (let i = 0; i < 12; i++) {
    const step = Math.PI / 6, start = i * step + .019;
    for (const [angle, span] of [[.29, .48], [.81, .49], [1.84, .49], [2.37, .48]]) {
      decks.add(i % 3 === 1 ? steel : silver, new SphereGeometry(2.26, 4, 3, start, step - .038, angle, span)
        .rotateX(Math.PI / 2).translate(0, y, z));
    }
  }
  for (const side of sides) {
    decks.ring(iron, 0, y, z + side * .58, 2.19, .104);
    decks.ring(steel, 0, y, z + side * .49, 2.21, .059);
  }
  decks.drum(slate, 0, .45, z, .81, .49, true);
  decks.ring(silver, 0, .21, z, .71, .074, true);
  decks.drum(carbon, 0, .20, z, .625, .15, true);
  decks.ring(ice, 0, .117, z, .49, .042, true);
  decks.drum(teal, 0, .114, z, .35, .087, true);
  for (const dz of [-.12, 0, .12]) decks.box(iron, 0, .067, z + dz, .49, .064, .048);
}

export const levels = [
  ['Pilot station', cockpit], ['Command bridge', bridgeDeck], ['Airlock and armoury', airlock],
  ['Medbay and lab', medical], ['Galley and mess', galley], ['Officer quarters', quarters],
  ['Crew bunks', (section: Section, z: number) => berths(section, z)],
  ['Magazine and equipment', magazine], ['Engineering and shop', engineRoom], ['Cargo hold', cargo],
] as const;

// Leave a solid transfer lane at each end of the flight. The cargo deck
// closes the bottom of the stairwell across the whole width of the bay.
const landingHalfWidth = 1.6;
function stairLanding(section: Section, index: number, z: number) {
  const { start, lip, y, halfOpening } = stair;
  const plate = (left: number, right: number, back: number, front: number) =>
    section.box(iron, (left + right) / 2, (back + front) / 2, z - .11, right - left, front - back, .22);
  if (index === levels.length - 1) plate(-landingHalfWidth, landingHalfWidth, -3.82, -2.24);
  else {
    plate(-landingHalfWidth, start, -3.82, -2.24);
    plate(lip, landingHalfWidth, -3.82, -2.24);
    plate(start, lip, -3.82, y - halfOpening);
    plate(start, lip, y + halfOpening, -2.24);
    inlays(section, ochre, [
      [start - .02, y, .04, 2 * halfOpening], [lip + .02, y, .04, 2 * halfOpening],
    ], 'xy', z + .002);
  }
  if (!section.near) return;
  for (const side of sides) {
    const edge = side < 0 ? start : lip;
    const x = (side * 1.5 + edge) / 2, width = 1.5 - Math.abs(edge) - .15;
    inlays(section, carbon, [[x, y, width, 1.32]], 'xy', z + .001);
    inlays(section, slate, Array.from({ length: 32 }, (_, i) =>
      [x, y - .62 + i * .04, width - .035, .012]), 'xy', z + .003);
  }
}

// The inspection view opens at the near edge of this grating. Walking the ship
// also needs the return bulkhead, including the taper under the bow armour.
function foreAisle(section: Section, index: number, enclosed = false, room = false) {
  const deck = levels.length - 1 - index, z = floorZ(deck);
  const span = cabinWidth(z);
  const rim = (h: number) => Math.min(cabinWidth(h) - .07, halfWidth(h) * .69);
  const edge = rim(z);
  const boarding = deck === airlockDeck;
  const endY = boarding ? armouryStart : -1.02;
  const aisleDepth = endY + 2.24;
  section.panel(iron, (u, v, t) =>
    [(2 * u - 1) * (edge + v * (span - edge)), -2.24 + v * aisleDepth, z - .22 + .19 * t]);
  section.box(slate, 0, -2.18, z - .015, 2 * edge, .12, .03);
  if (boarding) section.box(slate, 0, endY - .035, z - .015, 2 * edge, .07, .03);
  for (const sign of sides) {
    if (!boarding) section.box(slate, sign * span / 2, -.7725, z - .11, span, .505, .22);
    section.beam(silver, [sign * edge, -2.24, z - .025], [sign * span, endY, z - .025], .06);
    for (const y of [-1.23, -2.06]) {
      section.box(carbon, sign * edge / 2, y, z - .012, edge, .12, .036);
      section.box(ice, sign * edge / 2, y, z + .008, edge - .13, .039, .012);
    }
    if (!room) {
      for (let i = -1; i <= 1; i++) section.panel(ochre, (u, v, t) =>
        [sign * 1.14 + (i + .5 * (u + v - 1)) * .14, -2.23 + v * .1, z + .004 * t]);
    }
  }
  const n = Math.floor(edge / .061);
  inlays(section, steel, Array.from({ length: 2 * n + 1 }, (_, i) =>
    [(i - n) * .061, -1.64, section.near ? .012 : .03, .69]), 'xy', z + .002);
  if (section.near) {
    // Welded square grating in removable sections. Keep the raised seams
    // and diagonal caution tape flush enough for a boot to slide across.
    section.box(carbon, 0, -1.64, z - .017, 2 * edge, .71, .03);
    inlays(section, steel, Array.from({ length: 12 }, (_, i) =>
      [0, -1.975 + i * .061, 2 * edge, .012]), 'xy', z + .003);
    const panels = Math.round(edge / .73);
    inlays(section, silver, Array.from({ length: panels * 2 + 1 }, (_, i) =>
      [(i - panels) * (edge - .02) / panels, -1.64, .037, .7]), 'xy', z + .005);
    if (!room) section.label('STAIRS 02–10', 0, -1.876, z + .011, .75, .077, Math.PI, -Math.PI / 2);
  }
  // Only the Room cut stops at the grating. Deck inspection retains the
  // landing but looks through the bulkhead at the exposed stair.
  const jamb = room ? 0 : landingHalfWidth;
  for (const side of sides) {
    section.box(silver, side * (edge + jamb) / 2, -2.25, z - .1, edge - jamb, .02, .2);
  }
  if (room) return;
  stairLanding(section, index, z);
  if (!enclosed) return;

  const top = cabinWidth(z + pitch), crown = rim(z + pitch);
  if (boarding) {
    // The aisle extends beyond the narrower bridge plate. Close its roof
    // below D02 and turn both ends back onto the armoury partitions.
    section.panel(iron, (u, v, t) => [
      (2 * u - 1) * (v ? top : crown), v ? endY : -2.24, z + 2.95 + .08 * t,
    ]);
    for (const side of sides) {
      const width = span - armouryHalfWidth, x = side * (armouryHalfWidth + width / 2);
      section.box(slate, x, endY + .05, z + 1.515, width, .1, 3.03);
      section.box(carbon, x, endY - .011, z + 2.41, width - .24, .022, .15);
      section.box(ice, x, endY - .025, z + 2.41, width - .36, .006, .046);
      // The medbay ceiling below still spans the full width.
      section.box(iron, x, (endY - .52) / 2, z - .18, width, -.52 - endY, .08);
    }
  }
  const living = deck >= 3 && deck <= 5;
  const light = living ? warm : ice;
  const deckNo = String(index + 1).padStart(2, '0');
  const tip = Math.min(edge, crown) - .24;
  // The return wall faces +Y. Mount the graphic a few millimetres proud
  // of its glass along the same compound angle as the bezel.
  function monitor(kind: Parameters<Section['display']>[0], x: number, h: number, w: number, yaw: number) {
    const tilt = -.063, y = -2.138, height = w * .56;
    for (const [paint, trim, depth] of [[carbon, .1, .054], [glass, .038, .068]]) {
      section.add(paint, new BoxGeometry(w + trim, depth, height + trim)
        .rotateX(tilt).rotateZ(yaw).translate(x, y, z + h));
    }
    const face = .037 * Math.cos(tilt);
    section.display(kind, x + face * Math.sin(yaw), y - face * Math.cos(yaw),
      z + h - .037 * Math.sin(tilt), w, height, yaw, tilt);
  }
  const height = pitch - .22;
  // The stepped bridge leaves the outer ends of this aisle uncovered.
  // Finish those walls at their own ceiling, below the bridge floor.
  const wallHeight = boarding ? height : pitch;
  section.box(iron, 0, -3.77, z + height / 2, 2 * landingHalfWidth, .1, height);
  for (const side of sides) {
    const post = side * (jamb - .05), lane = side * 1.14;
    section.box(slate, post, -2.98, z + height / 2, .1, 1.48, height);
    section.box(silver, post, -2.2, z + 1.39, .097, .08, 2.79);
    section.box(light, post, -2.152, z + 1.48, .032, .019, 2.28);
    section.box(carbon, lane, -3.705, z + 1.55, .56, .03, .48);
    section.box(light, lane, -3.686, z + 1.756, .44, .008, .024);
    section.label('D' + deckNo, lane, -3.686, z + 1.59, .35, .16, Math.PI);
    const direction = side < 0 ? 'UP ' + String(index).padStart(2, '0')
      : deck ? 'DOWN ' + String(index + 2).padStart(2, '0') : 'CARGO';
    section.label(direction, lane, -3.686, z + 1.407, .405, .076, Math.PI);
    section.panel(iron, (u, v, t) => {
      const width = edge + (crown - edge) * t - jamb;
      return [side * (jamb + width / 2) + (u - .5) * width, -2.34 + .10 * v, z - .04 + (wallHeight + .04) * t];
    });
    // Facets between the stair landing and the tapered side walls. D10 has a
    // full-height cargo lock liner reaching the first seam.
    section.panel(slate, (u, v, t) => {
      const end = edge + (crown - edge) * t, width = span + (top - span) * t;
      return [side * (end + (width - end) * v) + .12 * (u - .5), -2.24 + aisleDepth * v, z + wallHeight * t];
    });
    if (!boarding && (side < 0 || deck !== 0)) {
      section.panel(slate, (u, v, t) => [
        side * (span + (top - span) * t) + .12 * (u - .5), -1.04 + .63 * v, z + pitch * t,
      ]);
    }
    if (section.near) {
      // The handholds at the aisle ends follow the taper of both chines.
      const facet = (paint: number, h: number, height: number, width: number, inset: number, depth: number) =>
        section.panel(paint, (u, v, t) => {
          const level = h + (t - .5) * height, q = .5 + (v - .5) * width;
          const end = edge + (crown - edge) * level / pitch;
          const outer = span + (top - span) * level / pitch;
          return [side * (end + (outer - end) * q - inset) + depth * (u - .5), -2.24 + aisleDepth * q, z + level];
        });
      facet(carbon, 1.52, 2.21, .83, .083, .056);
      facet(iron, 1.52, 2.05, .73, .118, .032);
      facet(steel, 1.52, 1.19, .036, .228, .041);
      for (const sign of sides) {
        facet(ochre, 1.52 + sign * .56, .08, .08, .182, .137);
        facet(slate, 1.52 + sign * .82, .205, .61, .142, .035);
      }
    }
    section.box(carbon, side * tip, -2.213, z + 1.45, .13, .062, 2.75);
    section.box(light, side * tip, -2.178, z + 1.61, .044, .018, 1.74);
    section.box(steel, side * (tip + jamb) / 2, -2.225, z + .22, tip - jamb, .056, .104);
    section.box(carbon, side * crown / 2, -2.04, z + (boarding ? 2.905 : 2.91), crown, .35, .25);
    section.box(light, side * crown / 2, -1.85, z + 2.9, crown - .32, .04, .046);
    if (section.near) {
      // Bevelled frames turn onto the ceiling over the X-braced bays.
      // The two outboard pitches carry a service console in place of braces.
      const count = Math.round((tip - jamb) / .69);
      const bay = (tip - jamb) / count;
      const paint = living ? 0x958775 : 0x5a6d80;
      for (let i = 0; i <= count - 2; i++) {
        const u = jamb + i * bay, x = side * u;
        section.box(paint, x, -2.166, z + 1.5, .073, .117, 1.96);
        section.beam(paint, [x, -2.166, z + 2.46], [x, -1.94, z + 2.81], .074, .112);
        section.beam(paint, [x, -2.166, z + .54], [x, -2.113, z + .25], .074, .112);
        if (i === count - 2) break;
        const middle = side * (u + bay / 2);
        section.box(living ? 0x594f49 : 0x1d2936, middle, -2.221, z + 1.5, bay, .055, 2.37);
        for (const end of sides) {
          const dx = end * (bay / 2 - .052);
          section.beam(paint, [middle - dx, -2.165, z + .63], [middle + dx, -2.165, z + 2.37], .069, .058);
          section.box(light, middle, -2.169, z + 1.5 + end * 1.044, bay - .14, .033, .054);
        }
        section.box(steel, middle, -2.131, z + 1.5, .103, .031, .103, Math.PI / 4);
      }
      const x = side * (tip - bay);
      const task = ['helm', 'nav', 'life', 'vitals', 'life', 'life', 'life', 'defence', 'reactor', 'cargo'] as const;
      section.box(carbon, x, -2.211, z + 1.51, 2 * bay - .12, .089, 2.33);
      monitor(side < 0 ? task[index] : 'comms', x, 1.62, 2 * bay - .32, Math.PI + side * .063);
      for (let j = 0; j < 5; j++) {
        section.add(slate, new BoxGeometry(2 * bay - .26, .039, .091).rotateX(.38)
          .translate(x, -2.144, z + .473 + j * .1));
      }
      section.label('D' + deckNo + (side < 0 ? ' / SYS' : ' / COM'), x, -2.162, z + 2.31, .68, .105, Math.PI);
      for (const u of [jamb, tip - 2 * bay, tip]) section.box(steel, side * u, -2.105, z + 1, .062, .096, .12);
      section.box(ochre, side * (tip + jamb) / 2, -2.063, z + 1, tip - jamb, .041, .044);
    }
  }
}

function furnishDeck(section: Section, index: number, enclosed = false, room = false, animateLock = false) {
  const deck = levels.length - 1 - index, z = floorZ(deck);
  // Remove ceilings only for overhead inspection. Walk and room cameras
  // see the overhead fittings, as does the side cut through the whole ship.
  const openTop = section.near && !enclosed && !room;
  if (deck === airlockDeck) {
    boardingCabin(section, z, !openTop);
    airlock(section, z, !openTop, animateLock);
  } else {
    if (index === 0) pilotGallery(section, z, enclosed);
    else if (index >= 2) cabin(section, deck, z, enclosed, openTop);
    levels[index][1](section, z, enclosed);
  }
  if (index < 2) return;

  if (section.near || deck === airlockDeck) foreAisle(section, index, enclosed, room);
  else {
    // The whole-ship section retains both approaches to each stair.
    section.box(iron, 0, -1.63, z - .11, 3.2, 1.22, .22);
    for (const side of sides) section.box(ice, side * 1.54, -1.63, z + .003, .032, 1.22, .008);
    stairLanding(section, index, z);
  }
  if (!room) stairFlight(section, z, index);
}

// The drawing lights every level. Live inspection only needs the selected room.
export function lightKiteDeck(group: Group, index: number) {
  const z = floorZ(levels.length - 1 - index);
  const offset = index === 0 ? 1.25 : index === 1 ? 1.78 : index === 2 ? 1.12 : 3.48;
  const color = index === 2 || index === 9 ? 0xb1deff : index === 1 ? 0x96ccff : index === 7 ? 0xdcc8ff : 0xffd490;
  for (const side of sides) {
    const lamp = new PointLight(color, index <= 2 ? 7 : 13, index < 2 ? 5 : 3.7);
    lamp.position.set(side * offset, index === 0 ? 1.94 : -.82, z + 2.32);
    group.add(lamp);
  }
  if (index < 2) {
    const task = new PointLight(color, index === 1 ? 6 : 10, 3.5);
    // Keep the bridge light over the plot, clear of the polished stair nosings.
    if (index === 1) task.position.set(.54, 2.23, z + 2.5);
    else task.position.set(0, 1.14, z + 2.19);
    group.add(task);
  } else if (index === 2) {
    const wash = new PointLight(color, 7, 3.4);
    wash.position.set(0, (AIRLOCK.innerY + AIRLOCK.outerY) / 2, z + 2.42);
    group.add(wash);
  } else {
    const aisle = new PointLight(0xbbe1ff, 6, 3);
    aisle.position.set(0, -.94, z + 1.6);
    group.add(aisle);
  }
}

export function createKiteDetail(index: number, inside = false, animateLock = false) {
  const section = new Section(true, true);
  if (index < 2) {
    // The gallery shares the bridge's overhead space. Keep the descending
    // flight in the opening even when the rest of D03 is cut away.
    furnishDeck(section, 0, inside);
    furnishDeck(section, 1, inside);
    const below = floorZ(levels.length - 3);
    if (inside) {
      // The stairwell camera looks through the open treads onto D03.
      foreAisle(section, 2, true);
      stairFlight(section, below - pitch, 3);
    } else stairLanding(section, 2, below);
    stairFlight(section, below, 2);
  } else {
    furnishDeck(section, index, false, inside, animateLock);
    if (!inside) stairLanding(section, index - 1, floorZ(levels.length - index));
  }
  const detail = section.build(levels[index][0]);
  lightKiteDeck(detail, index);
  return detail;
}

export function createKiteWalkSection(animateLock = false) {
  const section = new Section(true, true);
  levels.forEach((_, index) => furnishDeck(section, index, true, false, animateLock));
  return { root: section.build('Kite pressure cabins') };
}

export function createCutter() {
  const frame = new Section(), cover = new Section(), decks = new Section(true);
  const mounts = fitHull(frame, cover);
  cutEdge(decks);
  avionics(decks);
  flankSystems(decks);
  reactor(decks);
  levels.forEach((_, index) => furnishDeck(decks, index));
  const root = new Group();
  root.name = 'Kite';
  const ventral = cover.build('Ventral armour');
  const interior = decks.build('Ten pressure decks');
  const airframe = frame.build('Airframe and drive');
  airframe.add(mounts.fixed.build('Kite PDC battery'));
  ventral.add(mounts.ventral.build('Kite ventral PDC'));
  root.add(airframe, ventral, interior);
  // Trace the selected compartment along the actual seam of the open armour.
  const outline = new Float32BufferAttribute(new Float32Array((2 * KITE.stations.length + 5) * 3), 3);
  const trace = new Line(new BufferGeometry().setAttribute('position', outline), new LineBasicMaterial({
    color: 0xffac5f, depthTest: false, toneMapped: false,
  }));
  trace.name = 'Selected compartment';
  trace.renderOrder = 3;
  trace.visible = false;
  interior.add(trace);
  interior.visible = false;
  return {
    root,
    setDefence: rigKiteDefence(root),
    select(index: number | null) {
      trace.visible = index !== null;
      if (index === null) return;
      const deck = levels.length - 1 - index;
      const z = floorZ(deck), upper = z + pitch;
      // The shoulder can change taper more than once within a single deck.
      const heights = [z, ...KITE.stations.map(([h]) => h).filter(h => z < h && h < upper), upper];
      let count = 0;
      for (const h of heights) outline.setXYZ(count++, halfWidth(h), -.59, h);
      for (const h of heights.reverse()) outline.setXYZ(count++, -halfWidth(h), -.59, h);
      outline.setXYZ(count++, halfWidth(z), -.59, z);
      // Three.js measures all allocated positions when deriving bounds, even past drawRange.
      for (let i = count; i < outline.count; i++) outline.copyAt(i, outline, 0);
      outline.needsUpdate = true;
      trace.geometry.setDrawRange(0, count);
      trace.geometry.computeBoundingSphere();
    },
    setCutaway(on: boolean) {
      ventral.visible = !on;
      interior.visible = on;
    },
  };
}
