import { CylinderGeometry, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { KITE } from '../bayDynamics';
import { DefenceBatch } from './kiteDefence';
import {
  Section, type Point, AIRLOCK, CARGO_LOCK, PAD_Z, sides, halfWidth, depthOffset, floorZ,
  carbon, iron, slate, steel, silver, ivory, rust, red, ochre, ice, warm,
} from './kiteSection';

const { halfSection, stations } = KITE;
const feet = -KITE.lengthM / 2, bellRim = feet + KITE.nozzleStationM;
const graphite = 0x202a34, basalt = 0x39434b, ceramic = 0x9aabb1, oxide = 0xbc4728;
// Exit planes shared with the maneuvering jets. Each pitch bank mirrors across Y.
export const bowPort = { x: .36, y: 3.45, z: 22.98 };
export const bowYawRadius = 3.91; // Inclined forward thruster exit plane, in metres.
export const sternPort = { x: .36, y: 6.02, z: -22.98 };
// Keep the departure pods 7.64 m ahead of the bell rim so the widest pulse clears it.
export const axialPort = { x: 6.5, y: 1.46, z: bellRim + 7.64 };
export const rollPort = { x: axialPort.x, y: axialPort.y + .74, z: sternPort.z };
export const yawPort = { x: axialPort.x + .62, y: 0, z: sternPort.z };

// The longitudinal cut follows the chines from the drive housing to the antenna base.
function plates(frame: Section, cover: Section) {
  const cut = floorZ(10), collar = -20.35;
  const heights = [...stations.map(([h]) => h), collar, cut].sort((a, b) => a - b);
  const neck = heights.findIndex(h => h >= 7.48);
  // The broad central facet straddles the origin and carries the entire stencil.
  const shoulder = heights.findIndex(h => h > 0);
  const heel = heights[shoulder - 1], crest = heights[shoulder];
  const dark = [basalt, 0x41474b, 0x353c42, iron, 0x3f464b];
  const pale = [0xadbac0, 0xc1c6c2, ceramic, 0xb3bbba, 0xbec3bf];
  const orange = [oxide, 0xb14129, 0xc04c2d, 0xaa3a29, 0xb7492d];
  // Each edge may slope between two fractions across (or along) a facet.
  type Edge = number | [number, number];
  const at = (edge: Edge, t: number) => typeof edge === 'number' ? edge : edge[0] + t * (edge[1] - edge[0]);
  // Keep the pale field continuous across the knuckles of the aft taper and forward bevel.
  function sweep(h: number) {
    if (h < heel) return at([.94, .12], (h + 6.44) / (heel + 6.44));
    if (h < crest) return at([.12, .48], (h - heel) / (crest - heel));
    return at([.48, .93], (h - crest) / (heights[neck] - crest));
  }

  for (const face of sides) {
    const skin = face < 0 ? cover : frame;
    for (let i = 1; i < heights.length; i++) {
      const start = heights[i - 1], end = heights[i], z = (start + end) / 2;
      const length = end - start, aft = halfWidth(start), taper = halfWidth(end) - aft;
      const offset = depthOffset(start), rise = depthOffset(end) - offset;
      // Retain the original tile colours forward of the new collar seam.
      const band = i > neck ? 12 + i - neck : i - Number(start >= collar);
      for (let j = 1; j < halfSection.length; j++) {
        const [x0, y0] = halfSection[j - 1], [x1, y1] = halfSection[j];
        const flank = j === 1 || j === 7, chine = j === 2 || j === 6, spine = j === 4;
        const width = Math.hypot(x1 - x0, y1 - y0) * (aft + taper / 2) + (flank ? offset + rise / 2 : 0);
        // Work from the outside in on both sides. Preserve the winding of the skin.
        const mirror = j > 4;
        function point(u: number, v: number, depth: number): Point {
          const r = face * (aft + taper * v + depth);
          const s = mirror ? 1 - u : u;
          // Translate both ends of the chine together to keep it planar. Only
          // the flank stretches, from the cut at Y=0 out to the lower chine.
          const dy = face * (offset + rise * v) * (flank ? u : 1);
          return [r * (x0 + s * (x1 - x0)), r * (y0 + s * (y1 - y0)) + dy, start + length * v];
        }
        function slab(paint: number, a: number, b: number, c: number, d: number, lo: number, hi: number) {
          skin.panel(paint, (u, v, t) => point(Boolean(u) !== mirror ? b : a, v ? d : c, t ? hi : lo));
        }
        // Only structural panels need backs and edges. Paint and tile faces cost two triangles.
        function mark(paint: number, a: Edge, b: Edge, c: Edge = .01, d: Edge = .99, depth = .04) {
          const quad = new PlaneGeometry();
          const p = quad.attributes.position;
          for (let k = 0; k < 4; k++) {
            const right = (p.getX(k) > 0) !== mirror, top = p.getY(k) > 0;
            const u = at(right ? b : a, Number(top)), v = at(top ? d : c, Number(right));
            p.setXYZ(k, ...point(u, v, depth));
          }
          quad.computeVertexNormals();
          skin.add(paint, quad);
        }
        // Offset alternate columns of heat tiles and grade adjacent replacements independently.
        function tiles(colours: number[], a: Edge = 0, b: Edge = 1, depth = .012, c = 0, d = 1) {
          const cols = Math.max(1, Math.round(width * (at(b, .5) - at(a, .5)) / .58));
          const rows = Math.max(1, Math.round(length * (d - c) / 1.35));
          const across = (u: number, v: number) => at(a, v) + u * (at(b, v) - at(a, v));
          for (let x = 0; x < cols; x++) {
            const left = (x + .021) / cols, right = (x + .979) / cols;
            for (let y = x % 2 ? -.5 : 0; y < rows; y++) {
              const low = c + (Math.max(0, y) + .012) * (d - c) / rows;
              const high = c + (Math.min(rows, y + 1) - .012) * (d - c) / rows;
              const index = (17 * band + 3 * j + face + 7 * x + 4 * y * y + x * y * 2) % colours.length;
              mark(colours[index], [across(left, low), across(left, high)],
                [across(right, low), across(right, high)], low, high, depth);
            }
          }
        }

        // Keep the railgun bore clear through the starboard shoulder ramp.
        // The armoured casing closes the opening around the two rails.
        if (face < 0 && j === 5 && start === 5.77) {
          slab(graphite, 0, .31, 0, 1, -.29, 0);
          slab(graphite, .9, 1, 0, 1, -.29, 0);
          slab(graphite, .31, .9, 0, .27, -.29, 0);
          slab(graphite, .31, .9, .8, 1, -.29, 0);
          continue;
        }

        // Leave the D03 passage clear through the skin to the pressure door.
        if (face > 0 && !flank && !chine && start < AIRLOCK.floor && end > AIRLOCK.floor + 2.46) {
          const sill = (AIRLOCK.floor - start) / length, lintel = sill + 2.46 / length;
          slab(iron, 0, 1, 0, sill, -.29, 0);
          slab(iron, 0, 1, lintel, 1, -.29, 0);
          if (spine) {
            for (const u of [.35, .56]) {
              mark(oxide, u, u + .09, .01, .09);
              mark(oxide, u, u + .09, .81, .99);
            }
          } else {
            const jamb = (Math.max(Math.abs(x0), Math.abs(x1)) - 1.68 / aft) / Math.abs(x1 - x0);
            slab(iron, 0, jamb, sill, lintel, -.29, 0);
            mark(oxide, .08, .98, [sill - .04, .07], [sill - .015, .095]);
            mark(oxide, .08, .18, sill - .015, lintel + .015);
            mark(oxide, .08, .98, [lintel + .015, .85], [lintel + .04, .875]);
          }
          continue;
        }
        // The long aft flats break into three courses beside the coolant trays.
        // Keep the runners outboard of both the clamp pads and cargo coaming.
        const cargo = start < CARGO_LOCK.z && end > CARGO_LOCK.z;
        if (flank && start >= collar && end <= -7.75 && length > 1) {
          mark(carbon, .755, .94, .015, .985);
          slab(slate, .785, .913, .044, .956, 0, .076);
          mark(graphite, .798, .9, .09, .91, .081);
          for (const v of [.09, .86]) {
            mark(steel, .8, .898, v, v + .05, .086);
            mark(oxide, .827, .871, v, v + .05, .092);
          }
          if (cargo) {
            // The angled break skirts the bottom of the circular service lock.
            const seam = (CARGO_LOCK.z - 1.45 - start) / length;
            mark(carbon, 0, .74, [seam, seam - .095], [seam + .024, seam - .071]);
            mark(steel, .045, .44, [seam - .028, seam - .079], [seam - .012, seam - .063]);
            slab(carbon, .08, .454, .07, .292, 0, .049);
            for (let k = 0; k < 5; k++) {
              const v = .09 + .039 * k;
              slab(k ? slate : steel, .104, .43, v, v + .024, .045, .092);
            }
            mark(oxide, .638, .702, .045, seam - .131);
          } else if (end < CARGO_LOCK.z) {
            mark(slate, .058, .696, .08, [.91, .74]);
            mark(graphite, .08, .674, .102, [.882, .724], .053);
            mark(oxide, .536, .666, .118, .171, .066);
          }
        }
        // The D10 sleeve passes through both halves of the starboard flat.
        // Hold the jamb at the sleeve edge through the full armour thickness.
        if (flank && face * x0 > 0 && cargo) {
          const rim = CARGO_LOCK.halfOpening;
          const sill = (CARGO_LOCK.z - rim - start) / length, lintel = sill + 2 * rim / length;
          for (const [jamb, lo, hi] of [[0, 0, sill], [rim, sill, lintel], [0, lintel, 1]]) {
            skin.panel(graphite, (u, v, t) => {
              const [x, y, h] = point(1, v ? hi : lo, t ? 0 : -.29);
              return [x, Boolean(u) !== mirror ? y : face * jamb, h];
            });
            tiles(dark, jamb / width, 1, .012, lo, hi);
          }
          continue;
        }
        // Narrow transition bands are solid forgings between the heavier plates.
        if (z > -22.9 && z < 7.48 && length < 1) {
          slab(graphite, 0, 1, 0, 1, -.29, 0);
        } else {
          slab(carbon, 0, 1, 0, 1, -.29, -.08);
          slab(graphite, .004, .996, .006, .994, -.085, 0);
        }
        if (length < .55 || z > 22.65 || z < -22.9) continue;
        if (!spine) tiles(dark);

        // Keep the pale collar to the last two courses above the drive.
        if (z < collar) {
          if (chine || spine) {
            const border: Edge = end === collar ? [.13, .22] : [.17, .13];
            tiles(pale, border, [1 - border[0], 1 - border[1]], .024);
            const half = .32 / width;
            mark(graphite, .5 - half, .5 + half);
            for (const u of [.5 - half * .68, .5 + half * .22]) mark(oxide, u, u + half * .46, .01, .99, .052);
          } else if (flank) {
            tiles(pale, .14, .74, .024);
            mark(oxide, .035, .105);
          } else {
            tiles(pale, .38, .99, .024);
          }
          continue;
        }
        if (flank) {
          if (z < -11 && z > -17.4 && face * x0 < 0) tiles(pale, .03, .82, .024);
          if (z > 7.48 && z < 15.2) mark(oxide, .6, .69);
          continue;
        }
        if (z < -6.65) {
          if (chine) {
            mark(carbon, .38, .93, .01, .99, .024);
            mark(oxide, .46, .54);
            mark(rust, .56, .59);
            for (const a of [.08, .84]) slab(slate, a, a + .055, .06, .94, 0, .095);
          } else if (!spine) {
            mark(oxide, .37, .68);
            mark(red, .29, .33);
          }
          continue;
        }

        // Dark central keel with a cut stencil running from the bow towards the stern.
        if (spine) {
          if (i === shoulder) {
            const ink = face < 0 ? ivory : red;
            mark(ink, .25, .75, .89, .935);
            mark(ink, [.64, .50], [.75, .6], .755, .88);
            mark(ink, [.25, .40], [.36, .5], .755, .88);
            mark(ink, .25, .75, .63, .677);
            mark(ink, .65, .75, .365, .553);
            mark(ink, .25, .63, .436, .482);
            mark(ink, .25, .75, .237, .282);
            for (const u of [.25, .45, .65]) mark(ink, u, u + .1, u === .45 ? .106 : .064, .224);
          } else if (z < cut) {
            for (const u of [.35, .56]) mark(oxide, u, u + .09);
          }
          continue;
        }
        // A recessed service strip on each launcher ramp, inboard of the collar.
        if (face > 0 && chine && start === 5.77) {
          slab(iron, .34, .78, .08, .92, 0, .055);
          mark(carbon, .355, .704, .15, .85, .068);
          mark(oxide, .721, .76, .15, .85, .068);
          for (let k = 0; k < 4; k++) {
            const u = .38 + .072 * k;
            mark(slate, u, u + .039, .21, .79, .083);
          }
        }
        // Two swept pale fields converge below the lock. Pinstripes turn out onto the shoulders.
        if (z < 7.48) {
          if (!chine) {
            const a: Edge = [sweep(start), sweep(end)];
            tiles(pale, a, .99, .026);
            mark(oxide, [a[0] - .11, a[1] - .11], [a[0] - .04, a[1] - .04]);
          } else if (i === shoulder) {
            mark(silver, .01, .95, [.51, .87], [.61, .97]);
            mark(oxide, .01, .95, [.44, .8], [.49, .85]);
            mark(oxide, .915, .95, .04, [.788, .8]);
            slab(carbon, .16, .52, .1, .32, 0, .055);
            for (let k = 0; k < 5; k++) {
              const v = .117 + k * .038;
              slab(slate, .18, .5, v, v + .018, .05, .095);
            }
            mark(ceramic, .55, .71, .11, .135);
            if (mirror) {
              mark(steel, .61, .82, .23, .57);
              mark(graphite, .623, .807, .243, .557, .052);
              for (const u of [.64, .75]) mark(oxide, u, u + .042, .26, .28, .064);
            }
          } else if (i < shoulder) {
            mark(oxide, .075, .145);
            if (length > 1) {
              mark(slate, .19, .86, .08, .92);
              mark(graphite, .205, .845, .11, .89, .055);
              for (const u of [.24, .74]) mark(steel, u, u + .075, .15, .21, .07);
            }
          }
          continue;
        }
        // Pale cheeks wrap around the nose, leaving room for the inset pitch banks.
        if (chine) {
          if (z < cut) {
            const inner: Edge = z < 13.35 ? [mirror ? .57 : .31, .99] : z < 15.2 ? .99 : [.99, .6];
            tiles(pale, .23, inner, .024);
            mark(oxide, .13, .17);
            if (z > 15.2) tiles(orange, [.99, .63], 1, .032);
            if (!mirror && z < 13.35) {
              mark(steel, .54, .86, .16, [.41, .56]);
              mark(graphite, .558, .842, .175, [.405, .54], .055);
              for (let k = 0; k < 4; k++) mark(ceramic, .59, .65, .2 + .04 * k, .213 + .04 * k, .069);
            }
          } else {
            tiles(orange, z < 20.9 ? [.63, .19] : [.19, .09], .99, .032);
            mark(graphite, [.54, .25], [.58, .29], .43, .98, .055);
          }
        } else if (z > 15.2) {
          tiles(orange, .01, z < cut ? [.96, .82] : [.82, .79], .032);
          mark(red, .845, .912, .56, .97, .05);
        } else if (z > 13.35) {
          tiles(pale, .01, .96, .024);
        }
      }
    }
  }

  // Close the octagonal pressure vessel, including the cut plane under the forepeak.
  for (const z of [stations[0][0], cut, stations[stations.length-1][0]]) {
    const w = halfWidth(z) - .115;
    // Recess the two exposed caps 10 mm behind the armour lips.
    const h = z === cut ? z + .07 : z - Math.sign(z) * .08;
    for (const s of sides) {
      const skin = s < 0 ? cover : frame;
      skin.box(graphite, 0, s * .16 * w, h, 2 * w, .32 * w, .14);
      skin.panel(iron, (u,v,t) => [s * w * (2*u-1) * (1 - .59*v), s * w * (.32+.545*v), h + .14*(t-.5)]);
    }
  }
}

function forepeak(frame: Section, cover: Section) {
  // The launch collars sit over the outboard racks. Their forward paths pass outside
  // the clamp pads and the cheeks of the forward turrets.
  for (const side of sides) {
    const x = side * 7.44, y = 2.12;
    // Brace the exposed outboard half to the broad part of the shoulder.
    // Its inner half sits in the ramp. The throat stays clear above the cap.
    const cheek = (paint: number, half: number, lo: number, hi: number, relief: number) =>
      frame.panel(paint, (u,v,t) => {
        const z = t ? hi : lo, r = 1.09 - .205 * (z - 5.37);
        const out = side > 0 ? u : 1 - u;
        return [x + side * (out ? r + relief : .36), y + (2*v-1) * half, z];
      });
    cheek(iron, .49, 5.37, 7.16, 0);
    cheek(carbon, .38, 5.63, 7.05, .026);
    cheek(slate, .31, 5.71, 6.82, .052);
    cheek(oxide, .23, 6.64, 6.77, .069);
    frame.add(basalt, new CylinderGeometry(.78, 1, .94, 8, 1, false, Math.PI/8)
      .rotateX(Math.PI/2).translate(x, y, 6.63));
    frame.add(graphite, new CylinderGeometry(.72, .81, .13, 8, 1, false, Math.PI/8)
      .rotateX(Math.PI/2).translate(x, y, 7.155));
    frame.drum(carbon, x, y, 7.23, .61, .04);
    frame.drum(graphite, x, y, 7.26, .39, .021);
    const bore = new CylinderGeometry(.53, .52, .31, 16, 1, true).scale(-1, 1, 1);
    bore.computeVertexNormals();
    frame.add(iron, bore.rotateX(Math.PI/2).translate(x, y, 7.4));
    frame.add(slate, new CylinderGeometry(.6, .67, .33, 16, 1, true)
      .rotateX(Math.PI/2).translate(x, y, 7.385));
    frame.add(steel, new TorusGeometry(.58, .054, 6, 16).translate(x, y, 7.55));
    for (const s of sides) {
      frame.panel(iron, (u,v,t) => [
        x + (u-.5)*(t ? .75 : 1.12), y + s*(t ? .677 : .87) + (v-.5)*.19, t ? 7.325 : 6.24,
      ]);
      frame.box(oxide, x, y+s*.765, 7.08, .49, .13, .37);
      frame.box(steel, x, y+s*.716, 7.328, .54, .098, .042);
    }
  }

  // Each sloping shield carries a pair of stepped aerials. Both stay with the
  // fixed dorsal half of the ship when the ventral shell is lifted off.
  for (const side of sides) {
    const high = side < 0;
    const x = side * (high ? 2.54 : 2.1), y = 3.55;
    const cap = high ? 28.4 : 26.2, heel = cap - 1.72;
    const width = high ? 2.74 : 2.06;
    const edge = (dx: number) => cap - side * dx * .65;
    frame.panel(iron, (u,v,t) => [
      x + (u-.5)*width*(t ? .78 : .58), v ? 3.91 : t ? 3.11 : 2.13, t ? 21.61 : 19.03,
    ]);
    frame.panel(graphite, (u,v,t) => [
      x + (u-.5)*width*(t ? .94 : .76), y + (v-.5)*.93, t ? heel : 19.1,
    ]);
    frame.panel(iron, (u,v,t) => [
      x + width*(u-.5), y + (v-.5)*1.04, t ? edge(width*(u-.5)) : heel,
    ]);
    for (const face of sides) {
      const fy = y + face*.54;
      frame.panel(basalt, (u,v,t) => [
        x + (width-.17)*(u-.5), fy + (v-.5)*.066, t ? edge((width-.17)*(u-.5))-.095 : heel+.1,
      ]);
      frame.beam(steel, [x-width/2,fy,edge(-width/2)], [x+width/2,fy,edge(width/2)], .075, .08);
      frame.box(steel, x, fy, heel, width-.03, .06, .075);
      frame.box(iron, x, y+face*.457, heel-3.15, width*.71, .085, 3.97);
      frame.box(carbon, x, y+face*.51, heel-3.19, width*.6, .05, 3.64);
      frame.box(slate, x, y+face*.535, heel-3.19, width*.46, .029, 3.52);
      for (let i=0; i<4; i++) {
        frame.box(iron, x, y+face*.55, heel-4.66+i*.22, width*.37, .036, .128);
      }
      frame.box(iron, x-side*.41, fy, heel+.31, .25, .11, 1.56);
      frame.drum(steel, x-side*.41, fy+face*.065, heel+.31, .19, .095, true);
      frame.drum(carbon, x-side*.41, fy+face*.12, heel+.31, .12, .045, true);
      frame.box(iron, x+side*width*.42, y+face*.46, heel-2.35, .12, .1, 4.66);
      for (let j=0; j<3; j++) {
        frame.box(j ? steel : ivory, x+side*width*.26, y+face*.493, heel-.52-j*.25, .66, .085, .082, side*.49);
      }
    }
    for (const primary of [true, false]) {
      const dx = side * width * (primary ? .085 : .36);
      const root = edge(dx)-.26;
      const tip = KITE.lengthM/2 - (high ? 0 : 2.1) - (primary ? 0 : 1.04);
      const r = primary ? .124 : .081;
      frame.drum(slate, x+dx, y, (tip+root)/2-.14, r, tip-root-.36);
      frame.drum(iron, x+dx, y, root+.5, r*1.55, 1);
      for (const offset of [.72, .94]) frame.drum(steel, x+dx, y, root+offset, r*1.66, .074);
      frame.drum(steel, x+dx, y, tip-.71, r*1.36, .38);
      frame.drum(silver, x+dx, y, tip-.24, r*.69, .48);
      if (primary) frame.drum(ice, x+dx, y, tip-.46, r*1.34, .12);
    }
    frame.box(steel, x+side*width*.22, y, cap+.68, width*.32, .2, .16);
  }

  // Continue the last eight hull facets into a short bevel. The flat rim
  // protects three recessed apertures when viewed along the boresight.
  const [nose, width] = stations[stations.length - 1];
  const lip = nose + .4, jamb = 1.68;
  const knee = halfSection[1][1], [cornerX, cornerY] = halfSection[2];
  const bevel = (z: number) => width - .3*(z-nose)/(lip-nose);
  for (const face of sides) {
    const skin = face < 0 ? cover : frame;
    skin.panel(iron, (u,v,t) => {
      const z = t ? lip : nose, r = bevel(z);
      return [face*(2*u-1)*r*(1-(1-cornerX)*v), face*r*(knee+(cornerY-knee)*v), z];
    });
    for (const side of sides) {
      skin.panel(slate, (u,v,t) => {
        const z = t ? lip : nose, r = bevel(z);
        const outer = side*face > 0 ? u : 1-u;
        return [side*(outer ? r : jamb), face*v*r*knee, z];
      });

      // Service hatches follow the last diagonal flats, then the bevel.
      // The two runs meet at the nose station with a gap around the joint.
      function hatch(paint: number, a: number, b: number, aft: number, fore: number, relief: number) {
        skin.panel(paint, (u,v,t) => {
          const z = t ? fore : aft;
          const r = (z > nose ? bevel(z) : halfWidth(z)) + (v ? relief : -.01);
          const s = Boolean(u) === (side*face > 0) ? a : b;
          return [side*r*(1-(1-cornerX)*s), face*r*(knee+(cornerY-knee)*s), z];
        });
      }
      hatch(carbon, .07, .92, nose-1.32, nose-.07, .014);
      hatch(basalt, .1, .89, nose-1.26, nose-.13, .033);
      hatch(oxide, .76, .84, nose-1.25, nose-.14, .046);
      hatch(graphite, .15, .674, nose-1.18, nose-.63, .041);
      for (const a of [.2, .355, .51]) hatch(slate, a, a+.108, nose-1.11, nose-.705, .058);
      for (const s of [.15,.57]) hatch(steel, s, s+.1, nose-.34, nose-.26, .047);
      hatch(basalt, .1, .89, nose+.022, lip-.01, .045);
    }
    // Fit the backing to the sloped underside of the upper and lower lips.
    skin.panel(carbon, (u,v,t) => {
      const z = t ? lip-.28 : nose-.02;
      return [face*(2*u-1)*jamb, face*v*bevel(z)*knee, z];
    });
    skin.panel(steel, (u,v,t) => {
      const z = t ? lip : lip-.28;
      return [face*(2*u-1)*jamb, face*(v ? bevel(z)*knee : .54), z];
    });
    // The leading edge steps down to a 2.16 m flat across the two hoods.
    skin.panel(slate, (u,v,t) => [
      face*(2*u-1)*((t ? 1.08 : jamb) - .12*v), face*(.51+.18*v), lip + (t ? .064 : -.02),
    ]);
    skin.box(graphite, 0, face*1.147, lip, 1.24, .84, .035);
    for (let j=0; j<4; j++) {
      skin.box(slate, 0, face*(.849+.19*j), lip+.023, 1.05, .109, .028);
    }
    for (const side of sides) {
      // Angled access plates follow the chamfer.
      skin.panel(oxide, (u,v,t) => {
        const outer = side*face > 0 ? u : 1-u;
        return [side*(outer ? 1.76-.89*v : .69), face*(.72+.8*v), lip-.01+.022*t];
      });
      skin.box(iron, side*1.08, face*.88, lip+.014, .52, .1, .016);
      skin.box(steel, side*1.23, face*.88, lip+.023, .13, .052, .012);
      skin.box(rust, side*.862, face*1.208, lip+.013, .194, .423, .012);
      skin.box(ceramic, side*.862, face*1.09, lip+.021, .128, .088, .012);
      skin.box(steel, side*.59, face*.27, lip-.14, .14, .54, .28);
    }

    // Each optical cell has a clipped bezel and flat coated glass behind
    // the jambs. Split all three on the same cut plane as the armour.
    for (const x of [-1.17, 0, 1.17]) {
      const depth = x === 0 ? .045 : .1;
      const pane = (paint: number, w: number, h: number, back: number, front: number) =>
        skin.panel(paint, (u,v,t) => [
          x + face*(2*u-1)*(w-.095*v), face*h*v, lip - (t ? front : back),
        ]);
      pane(slate, .46, .445, .28, depth+.067);
      pane(carbon, .416, .398, depth+.07, depth+.028);
      pane(iron, .373, .336, depth+.031, depth+.016);
      pane(x === 0 ? 0x25536a : 0x183549, .337, .302, depth+.019, depth);
      // A segmented retainer lies below the hood, clear of the sensor face.
      for (const side of sides) {
        skin.box(steel, x + side*.382, face*.067, lip-depth-.023, .047, .107, .036);
      }
      skin.box(steel, x, face*.365, lip-depth-.023, .37, .026, .018);
    }
  }

  // Six triangular banks. The two pitch pairs open exactly at bowPort, with
  // the dark throat recessed 12 cm behind each machined lip.
  for (let k=0; k<6; k++) {
    const angle = k*Math.PI/3;
    const r = k%3 ? bowYawRadius : bowPort.y;
    const part = new Section();
    part.panel(iron, (u,v,t) => [
      (u-.5)*(t ? 2.03 : .8), -r+.16 + v*(t ? 1.34 : .45), t ? 23.51 : 21.79,
    ]);
    part.panel(carbon, (u,v,t) => [
      (u-.5)*(t ? 1.89 : .7), -r+.12 + v*.05, t ? 23.44 : 21.84,
    ]);
    part.box(steel, 0, -r+.065, 23.43, 1.99, .15, .12);
    part.box(slate, 0, -r+.065, 21.87, .74, .15, .12);
    for (const s of sides) {
      part.beam(steel, [s*.33,-r+.066,21.85], [s*.955,-r+.066,23.46], .1, .153);
    }
    for (const [x,z] of [[-bowPort.x,bowPort.z],[bowPort.x,bowPort.z],[0,22.28]]) {
      const throat = new CylinderGeometry(.137, .255, .12, 16, 1, true, Math.PI/16).scale(-1, 1, 1);
      throat.computeVertexNormals();
      part.add(iron, throat.translate(x,-r+.06,z));
      part.add(steel, new CylinderGeometry(.32, .255, .12, 16, 1, true, Math.PI/16).translate(x,-r+.06,z));
    }
    const skin = Math.cos(angle) > 0 ? cover : frame;
    skin.insert(part, angle);
  }
}

// A port and starboard pair forward, a second pair amidships and the aft
// pair clocked through 90 degrees. The outer cheeks define the transfer beam.
function mount(skin: Section, moving: DefenceBatch, angle: number, z: number, root: number, reach: number, baseFlare = 1.38) {
  const unit = new Section();
  // Local -Y points out of the hull. Mirror the two flank linkages so their
  // arms sit on the same side of the ship.
  const hand = angle < 0 ? -1 : 1;
  const r = reach - 1.21;
  // The floor stays level. The outer corners of the forward coamings wrap
  // onto the bevel as the flanks narrow towards the bow.
  const [x0,y0] = halfSection[1], [x1,y1] = halfSection[2];
  function shell(h: number, across: number) {
    const width = halfWidth(z+h), offset = depthOffset(z+h);
    if (z < 0) return width*y1 + offset - .1;
    const bevel = Math.max(0, Math.abs(across) - width*y0 - offset);
    return width - bevel*(x0-x1)/(y1-y0) - .1;
  }
  unit.panel(carbon, (u,v,t) => {
    const h = (t-.5)*5.37, x = (u-.5)*2.81;
    return [x, v ? -shell(h,x)-.03 : -root, z+h];
  });
  // Clipped coaming, armoured bevel and bright lip around the open well.
  const rim = [[-1,-2.6],[1,-2.6],[1.35,-2.25],[1.35,2.25],
    [1,2.6],[-1,2.6],[-1.35,2.25],[-1.35,-2.25]];
  for (let i=0; i<rim.length; i++) {
    unit.panel(i%2 ? slate : graphite, (u,v,t) => {
      const [x,h] = rim[(i+u)%rim.length];
      const flare = v ? 1 : t ? 1.21 : baseFlare;
      return [x*flare, t ? -root-.48 : -shell(h*flare,x*flare), z+h*flare];
    });
    unit.panel(i%2 ? silver : ceramic, (u,v,t) => {
      const [x,h] = rim[(i+u)%rim.length];
      const flare = v ? 1.09 : 1.19;
      return [x*flare, -root-.48-t*.065, z+h*flare];
    });
  }
  for (const s of sides) {
    unit.box(iron, s*1.18, -root-.09, z, .16, .2, 4.38);
    unit.box(steel, s*1.18, -root-.2, z, .062, .04, 3.28);
    unit.box(graphite, 0, -root-.26, z+s*2.22, 1.97, .54, .52);
    unit.box(oxide, 0, -root-.55, z+s*2.22, 1.57, .06, .25);
    unit.box(carbon, 0, -root-.58, z+s*2.22, .69, .056, .126);
    unit.box(steel, s*1.18, -root-.29, z+1.27, .27, .21, .67);
    for (let i=0; i<4; i++) unit.box(slate, 0, -root-.05, z+s*(1.15+i*.21), 1.97, .11, .081);
  }

  // Carry the rotating barrel assembly on its aft bearing. This keeps the
  // hydraulic ram and feed clear of both cheeks through a full quarter-turn.
  const heel = -hand*.8, pin = z-1.33;
  unit.box(graphite, heel, -root-.22, pin, .61, .44, .81);
  unit.box(oxide, heel, -root-.46, pin, .55, .06, .75);
  skin.insert(unit, angle);
  const piston = new Section(), head = new Section();
  piston.box(iron, heel, -(root+.43+r)/2, pin, .33, r-root-.43, .49);
  for (const s of sides) {
    piston.drum(steel, heel+s*.185, -(root+.43+r)/2, pin, .065, r-root-.43, true);
  }
  piston.add(graphite, new CylinderGeometry(.24,.24,.86,12)
    .rotateZ(Math.PI/2).translate(heel,-r,pin));
  piston.add(steel, new CylinderGeometry(.125,.125,.92,12)
    .rotateZ(Math.PI/2).translate(heel,-r,pin));
  piston.box(iron, -hand*.41, -r, z-1.16, .19, .3, .51);
  piston.ring(steel, 0, -r, z-.965, .36, .055);
  head.add(graphite, new CylinderGeometry(.5,.64,1.43,10)
    .rotateX(Math.PI/2).translate(0,-r,z-.08));
  head.add(ivory, new SphereGeometry(.24,10,6).translate(hand*.55,-r,z-.24));
  // Two ribbed shields straddle each barrel cluster. Only the outer corner
  // touches the transfer beam, at zero transverse offset.
  for (const s of sides) {
    function cheek(paint: number, a: number, b: number, lo: number, hi: number, rib = false) {
      head.panel(paint, (u,v,t) => {
        const d = (u ? 1 : -1) === s*hand ? b : a;
        const width = rib ? .3+.04*v : .3*v;
        return [hand*(.51-d+width), -r-s*(.1+d+width), z+(t ? hi : lo)];
      });
    }
    cheek(carbon, 0, .81, -.8, -.59);
    cheek(oxide, 0, .81, -.59, -.48);
    cheek(graphite, 0, .81, -.48, .64);
    for (let i=0; i<4; i++) cheek(iron, .09, .72, -.34+i*.19, -.26+i*.19, true);
    for (let i=0; i<7; i++) cheek(i%2 ? steel : ceramic, .03+i*.113, .095+i*.113, .64, .704);
  }
  // Recessed exhaust aft, six short tubes through a pair of dark collars.
  for (const [h, radius, length, color] of [[-.86,.39,.19,slate],[-.966,.28,.04,carbon],
    [.69,.42,.24,steel],[.93,.264,.16,graphite],[2.28,.264,.15,graphite]]) {
    head.add(color, new CylinderGeometry(radius,radius,length,12)
      .rotateX(Math.PI/2).translate(0,-r,z+h));
  }
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3;
    const x = Math.cos(a)*.157, y = -r+.157*Math.sin(a);
    head.add(steel, new CylinderGeometry(.071,.071,1.71,6).rotateX(Math.PI/2).translate(x,y,z+1.64));
    head.add(iron, new CylinderGeometry(.048,.048,.02,6).rotateX(Math.PI/2).translate(x,y,z+2.493));
    head.add(carbon, new CylinderGeometry(.02,.02,.004,8).rotateX(Math.PI/2).translate(x,y,z+2.503));
  }
  moving.add(angle, z, root, r, head, piston);
}

function fittings(frame: Section, cover: Section, fixed: DefenceBatch, ventral: DefenceBatch) {
  const middle = 2.16, shoulder = halfWidth(middle);
  const aft = -13.17, keel = halfWidth(aft)*halfSection[2][1] + depthOffset(aft);
  // Project the translated chine onto its normal to seat the coolant trays.
  const [x0,y0] = halfSection[1], [x1,y1] = halfSection[2];
  const tilt = Math.atan2(y1-y0, x0-x1), width = halfWidth(-13.48);
  const tray = x0*width*Math.sin(tilt) + (y0*width + depthOffset(-13.48))*Math.cos(tilt) + .17;
  for (const s of sides) {
    const side = s * Math.PI/2;
    mount(frame, fixed, side, 17.55, 5.9, 8.53);
    // A narrower foot keeps the coaming inside the armour at the aft shoulder break.
    mount(frame, fixed, side, middle, shoulder+.16, KITE.radiusM, 1.24);
    mount(s < 0 ? cover : frame, s < 0 ? ventral : fixed, s < 0 ? 0 : Math.PI, aft, keel+.16, 10.18);

    // Split the shoulder vents around the folded linkage. The canted blades
    // project beyond the coaming while leaving the trunnion exposed.
    for (const y of [-1.95, 1.95]) {
      const skin = y < 0 ? cover : frame;
      for (const [lo, hi, count] of [[-2.36, -.8, 5], [.52, 2.82, 8]]) {
        skin.panel(carbon, (u,v,t) => {
          const out = s > 0 ? u : 1-u;
          return [s*(shoulder-.05+.83*out), y+(v-.5)*.36,
            middle+(t ? hi : lo)+(.5-t)*.28*out];
        });
        for (let i=0; i<count; i++) {
          const z = middle+lo+.28+i*(hi-lo-.56)/(count-1);
          const cap = i === 0 || i === count-1;
          skin.box(cap ? steel : slate, s*(shoulder+.545), y, z, .85, .43, cap ? .14 : .085, s*.13);
        }
      }
    }
    for (const z of PAD_Z) {
      const edge = halfWidth(z), pad = KITE.padOffsetM;
      // The aft shoe has only 19 cm from plating to contact face. Keep the
      // load shoulder 6 cm below the face for the lips of both clamps.
      frame.box(iron, s*(edge+pad-.26)/2, 0, z, pad-edge+.14, 2.35, 2.51);
      frame.box(oxide, s*(pad-.055), 0, z, .03, 2.06, 2.09);
      frame.box(steel, s*(pad-.025), 0, z, .05, 1.6, 1.6);
      for (const t of sides) frame.box(ice, s*(pad-.05), t*1.05, z+.57, .04, .12, .51);
    }
    // Paired coolant lines below the shoulders, seated on the diagonal flats.
    for (const f of sides) {
      const trunk = new Section();
      trunk.box(carbon, 0, -tray, -13.48, 1.18, .49, 7.31);
      for (const t of sides) {
        trunk.drum(t < 0 ? steel : iron, t*.22, -tray-.27, -13.5, .16, 7.1);
        trunk.box(slate, t*.56, -tray-.24, -13.48, .11, .29, 7.16);
      }
      for (const h of [-16.28,-15.21,-13.81,-12.41]) {
        trunk.box(iron, 0, -tray-.38, h, 1.11, .21, .24);
        trunk.box(oxide, 0, -tray-.5, h, .55, .06, .12);
      }
      trunk.panel(graphite, (u,v,t) => [(u-.5)*1.33, -tray-.64+v*.5, -11.94+t*2.69+v*.27]);
      for (let i=0; i<5; i++) trunk.box(slate, 0, -tray-.68, -11.61+i*.25, 1.04, .11, .113);
      trunk.box(ceramic, 0, -tray-.67, -9.83, 1.19, .08, .67);
      const skin = f < 0 ? cover : frame;
      skin.insert(trunk, Math.atan2(s*(y1-y0), f*(x1-x0)));
    }
  }

  railgun(frame, cover);
}

// The later keel gun is independent of the two original aerials. Offset it
// to starboard so the ventral pitch bank can fire past both rails.
function railgun(frame: Section, cover: Section) {
  const x = 2.18, y = -6.09;
  const breech = floorZ(3) - .06, muzzle = 28.35;
  const span = (paint: number, dx: number, dy: number, lo: number, hi: number, w: number, d: number) =>
    cover.box(paint, x+dx, y+dy, (lo+hi)/2, w, d, hi-lo);

  // The feed turns round the aisle outside D08. Leave its two contacts on
  // the fixed side of the cut, just below the starboard transfer cradle.
  const feed = 6.47, h = breech - .79;
  frame.panel(iron, (u,v,t) => {
    const z = h + (t-.5)*.33;
    return [u ? halfWidth(z)-.23 : feed, .04+v*.18, z];
  });
  frame.drum(slate, feed, .115, h, .354, .25, true);
  frame.drum(oxide, feed, -.01, h, .303, .065, true);
  frame.drum(carbon, feed, -.046, h, .239, .036, true);
  // The pair runs back to the accumulator on the outboard side.
  for (const s of sides) {
    frame.box(silver, feed, -.067, h+s*.107, .28, .044, .065);
    const lug = feed + .58 + s*.086;
    const metal = s < 0 ? steel : rust;
    frame.beam(metal, [lug-.31,.047,h+.03], [lug,.047,h+.47], .082);
    frame.box(metal, lug, .34, h+.47, .083, .63, .092);
  }
  cover.drum(iron, feed, -1.45, h, .28, 2.89, true);
  cover.beam(slate, [feed,-2.79,h], [x,y,breech-.34], .42, .41);
  cover.box(iron, x, y, breech-.31, 1.1, .97, .62);

  // Keep one open slot from the receiver through the shoulder to the tip.
  // The casing is split around it, including the three reinforcing collars.
  for (const s of sides) {
    span(steel, 0, s*.18, breech-.03, muzzle-.08, .69, .124);
    span(iron, 0, s*.36, breech-.04, muzzle-1.28, .92, .36);
    cover.panel(slate, (u,v,t) => [
      x+(u-.5)*(t ? .62 : .91), y+s*.35+(v-.5)*.32,
      muzzle-1.3+t*(1.3-s*(v-.5)*.43),
    ]);
    span(graphite, 0, s*.539, 15.2, muzzle-1.45, .44, .092);
    span(steel, s*.383, -.55, 15.13, muzzle-1.38, .094, .069);
    for (const z of [16.26,18.48,21.16,23.51,26.62]) {
      cover.box(slate, x, y+s*.408, z, 1.04, .46, .34);
    }

    span(graphite, s*.528, 0, 5.65, 15.18, .33, 1.28);
    span(graphite, 0, s*.63, 5.66, 15.21, 1.29, .142);
    span(slate, s*.51, -.73, 6.42, 15.15, .19, .12);
    span(oxide, s*.51, -.81, 10.91, 13.53, .18, .06);
    span(slate, s*.694, .08, 8.93, 12.83, .144, 1.14);
    span(iron, s*.77, -.08, 9.17, 12.6, .058, .42);
    for (const z of [6.54,12.99,14.58]) {
      cover.box(iron, x+s*.621, y, z, .43, 1.59, .35);
      cover.box(iron, x, y+s*.718, z, 1.68, .36, .36);
    }
  }
  // The sloped foot seats the casing on the taper. The fork braces the
  // forward span against the forebody below the manoeuvring jets.
  cover.panel(iron, (u,v,t) => [
    x+(u-.5)*1.44, v ? (t ? -4.46 : -5.03) : -5.58, t ? 15.12 : 6.36,
  ]);
  cover.box(graphite, x, -4.51, 16.81, 1.23, .45, 1.04);
  cover.beam(iron, [x,-4.32,16.91], [x,-5.68,18.19], .89, .43);
  cover.beam(steel, [x,-4.41,16.68], [x,-5.78,15.79], .53, .23);
  for (let i=0; i<9; i++) cover.box(slate, x, -6.84, 9.31+i*.28, .61, .15, .13);
  cover.box(silver, x, -6.99, 14.58, .78, .055, .16);
}

function pressureDoor(frame: Section) {
  const {x,y,floor:z} = AIRLOCK;
  // The landing is centred on the longitudinal spine. Clear height is 2.46 m.
  frame.box(graphite, x, y-.54, z+1.36, 3.74, .86, 2.98);
  frame.box(steel, x, y-.17, z+1.31, 3.48, .22, 2.78);
  frame.box(carbon, x, y-.08, z+1.26, 3.11, .11, 2.52);
  // Two recessed leaves, with the centre shear keys carried by opposing ribs.
  for (const side of sides) {
    const c = x + side * .713;
    frame.box(slate, c, y-.033, z+1.22, 1.4, .046, 2.44);
    const rib = (u: number, h: number, v: number, k: number, width = .09) =>
      frame.beam(ceramic, [x+side*u, y+.014, z+h], [x+side*v, y+.014, z+k], width, .054);
    frame.box(graphite, c, y-.002, z+1.39, 1.18, .016, 1.83);
    rib(.12, .48, 1.34, .48);
    rib(.12, 1.16, 1.34, 1.54, .13);
    rib(.12, 1.72, .53, 1.39);
    rib(.12, 2.04, .54, 1.69);
    rib(.54, 1.69, .54, 1.31);
    rib(.12, 2.32, .97, 2.32);
    rib(.97, 2.32, 1.35, 1.94);
    rib(1.35, 1.94, 1.35, .96);
    rib(1.35, .96, .91, .48);
    rib(.91, .48, .91, .05);
    frame.box(carbon, x+side*.078, y+.009, z+1.22, .133, .035, 2.44);
    for (const h of [.11,.17,.23,.29,1.24,1.31,1.38,1.45,1.52,1.59,1.66,1.73,1.80,1.87]) {
      frame.box(ochre, x+side*.075, y+.031, z+h, .125, .022, .031, side*.51);
    }
    for (let i=0;i<3;i++) frame.box(iron, x+side*.32, y+.012, z+1.49+i*.058, .18, .033, .023, -side*.27);
    frame.box(graphite, x+side*1.61, y-.18, z+1.28, .37, .58, 2.56);
    frame.box(steel, x+side*1.47, y+.105, z+1.31, .087, .066, 1.41);
    frame.beam(steel, [x+side*1.47,y+.105,z+2], [x+side*.99,y+.105,z+2.48], .1, .074);
    frame.beam(steel, [x+side*1.47,y+.105,z+.64], [x+side*.99,y+.105,z+.13], .1, .074);
    frame.box(ice, x+side*1.72, y+.124, z+1.31, .045, .033, 1.20);
    frame.box(warm, c, y-.021, z+2.66, .61, .2, .061);
  }
  frame.box(iron, x, y-.13, z+2.86, 3.07, .46, .26);
  frame.box(ice, x, y+.11, z+2.85, 1.06, .06, .05);
  frame.box(silver, x, y-.27, z-.045, 2.2, .54, .09);
}

// A sealed circular service lock on the starboard flat of the cargo deck.
// The coaming ends just aft of the capture shoe and its retaining lip.
function cargoLock(frame: Section) {
  const {z, x: r} = CARGO_LOCK;
  const lock = new Section();
  lock.box(graphite, 0, r+.037, z, 2.83, .19, 2.32);
  lock.box(oxide, 0, r+.142, z, 2.62, .045, 2.2);
  lock.drum(carbon, 0, r+.19, z, 1.074, .094, true);
  lock.drum(slate, 0, r+.235, z, .84, .05, true);
  lock.ring(steel, 0, r+.27, z, .912, .068, true);
  lock.ring(graphite, 0, r+.257, z, .72, .032, true);
  for (let k = 0; k < 8; k++) {
    const angle = k * Math.PI / 4;
    const a = Math.cos(angle), b = Math.sin(angle);
    lock.box(silver, a*.951, r+.332, z+b*.951, .18, .042, .086, -angle);
    lock.box(iron, a*.49, r+.273, z+b*.49, .43, .047, .068, -angle);
  }
  lock.drum(graphite, 0, r+.296, z, .31, .084, true);
  lock.drum(ochre, 0, r+.347, z, .216, .03, true);
  lock.box(carbon, 0, r+.37, z, .26, .027, .05);
  for (const side of sides) {
    lock.box(carbon, side*1.184, r+.181, z, .153, .072, 1.69);
    lock.box(warm, side*1.184, r+.223, z+.66, .078, .026, .215);
    for (let i=0; i<5; i++) lock.box(steel, side*1.184, r+.22, z-.68+i*.21, .19, .037, .067);
  }
  frame.insert(lock, -Math.PI / 2);
}

function propulsion(frame: Section, cover: Section) {
  const [cap, width] = stations[0], [shoulder, beam] = stations[2];
  // Each departure pod carries one transverse roll jet. The bridge between
  // the two pods on each flank carries a single outward-facing yaw jet.
  function collar(x: number, y: number, z: number) {
    const part = new Section();
    part.drum(iron, x, y-.19, z, .33, .24, true);
    part.drum(steel, x, y-.08, z, .28, .11, true);
    part.drum(carbon, x, y-.04, z, .21, .08, true);
    return part;
  }
  for (const side of sides) {
    frame.panel(iron, (u, v, t) => {
      const z = yawPort.z + (t - .5) * 1.02;
      return [side * (u === (side + 1) / 2 ? axialPort.x + .42 : halfWidth(z) - .15), (v - .5) * 2.02, z];
    });
    frame.box(rust, side * (axialPort.x+.42), 0, yawPort.z, .04, 1.92, .76);
    frame.insert(collar(0, yawPort.x, yawPort.z), -side * Math.PI / 2);
    frame.insert(collar(side * rollPort.x, rollPort.y, rollPort.z), 0);
    cover.insert(collar(side * rollPort.x, rollPort.y, rollPort.z), Math.PI);
  }

  // Aft pitch pairs and the four axial departure jets. Each dark core sits
  // flush with its exhaust plane, inside a raised metal lip.
  for (const face of sides) {
    const skin = face < 0 ? cover : frame;
    const port = sternPort;
    skin.panel(iron, (u, v, t) => {
      const z = port.z + (t - .5) * 1.22;
      const root = halfWidth(z) * halfSection[2][1] + depthOffset(z) - .12;
      return [(u - .5) * 1.94, face * (v === (face + 1) / 2 ? port.y - .305 : root), z];
    });
    skin.box(carbon, 0, face * (port.y - .31), port.z, 1.54, .09, .97);
    for (const side of sides) {
      skin.box(steel, side * .88, face * (port.y - .33), port.z, .11, .12, .91);
      skin.drum(slate, side * port.x, face * (port.y - .17), port.z, .31, .31, true);
      skin.drum(carbon, side * port.x, face * (port.y - .04), port.z, .25, .08, true);
      skin.add(silver, new TorusGeometry(.303, .033, 5, 16)
        .rotateX(Math.PI / 2).translate(side * port.x, face * port.y, port.z));

      const x = side * axialPort.x, y = face * axialPort.y, z = axialPort.z;
      // Taper the pod into the last full-width station. Keep the outer
      // rubbing strip parallel to the pod, clear of the transverse jets.
      const heel = axialPort.x + .505, slope = (beam - .02 - heel) / (shoulder - z - .5);
      const strip = side * (heel + slope * .68), tilt = side * Math.atan(slope);
      skin.panel(graphite, (u, v, t) => [
        t ? side * (beam - .12) + (u - .5) * .2 : x - side * .26 + (u - .5) * 1.53,
        y + (v - .5) * (t ? .75 : 1.22), t ? shoulder : z + .5,
      ]);
      skin.box(iron, x - side * .24, y, z + .53, 1.48, 1.16, .16);
      skin.box(slate, strip, y, z + 1.18, .14, .62, 1.09, tilt);
      skin.box(oxide, strip + side * .041, y, z + 1.18, .14, .4, .14, tilt);
      skin.drum(steel, x, y, z + .35, .495, .28);
      skin.drum(iron, x, y, z + .14, .445, .25);
      skin.drum(carbon, x, y, z + .03, .32, .06);
      skin.add(silver, new TorusGeometry(.38, .056, 5, 16).translate(x, y, z));
    }
  }

  // Measure azimuth from −Y to align the truss beams with their bearing blocks.
  const radial = (r: number, z: number, a: number): Point => [r * Math.sin(a), -r * Math.cos(a), z];
  // The bevel joins each quarter of the octagonal cap to four facets of
  // the circular mounting plate. Split the long chine at its midpoint.
  const [, flank, chine] = halfSection;
  const quarter = [halfSection[0], flank, [(flank[0]+chine[0])/2, (flank[1]+chine[1])/2], chine, [0, chine[1]]];
  for (const face of sides) for (const side of sides) {
    for (let i = 0; i < 4; i++) {
      frame.panel(iron, (u, v, t) => {
        const j = i + (face === side ? u : 1 - u);
        const [x, y] = quarter[j], a = j * Math.PI / 8;
        const r = (t ? width - .04 : 5.04) - .18 * v;
        return [side * r * (t ? x : Math.cos(a)), face * r * (t ? y : Math.sin(a)), cap + (t ? .02 : -.24)];
      });
    }
  }
  // Flight measures the nozzle plane from the feet. Keep the bell profile
  // fixed and extend the truss and feed lines between the two collars.
  const throat = bellRim + 4.52;
  const foreCollar = cap - .51, aftCollar = throat + .94;
  const centre = (foreCollar + aftCollar) / 2, span = foreCollar - aftCollar;
  frame.drum(graphite, 0, 0, cap - .13, 5.01, .35);
  frame.drum(iron, 0, 0, cap - .335, 4.72, .12);
  frame.drum(carbon, 0, 0, centre + .18, 3.18, span + .53);
  for (const z of [foreCollar, aftCollar]) {
    frame.drum(slate, 0, 0, z, 3.44, .31);
    frame.drum(graphite, 0, 0, z, 3.52, .16);
  }
  frame.add(iron, new CylinderGeometry(3.35, 4.08, .82, 48, 1, true)
    .rotateX(Math.PI / 2).translate(0, 0, throat + .41));
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const joint = new Section();
    joint.box(iron, 0, -3.22, centre - .04, .36, .22, span + .89);
    joint.drum(i % 3 ? steel : rust, 0, -3.35, centre, .093, span - .08);
    joint.box(graphite, 0, -4.13, throat + .11, .64, .49, .48);
    joint.box(slate, 0, -4.38, throat + .11, .39, .07, .31);
    joint.box(oxide, 0, -4.42, throat + .11, .13, .05, .18);
    frame.insert(joint, a);
    const seat = new Section();
    seat.box(iron, 0, -5.17, -23.81, .61, .52, .5);
    seat.box(slate, 0, -5.4, -23.84, .38, .13, .23);
    frame.insert(seat, a + Math.PI / 12);
    for (const s of sides) {
      const b = a + s * Math.PI / 12;
      frame.beam(graphite, radial(4.13, throat + .16, a), radial(5.19, -23.76, b), .29);
      frame.beam(steel, radial(4.29, throat + .16, a), radial(5.35, -23.76, b), .075);
    }
  }

  // The three rows of jacket plates flare out over a continuous, ribbed
  // liner. Leave clearance for both pairs of expanding departure jets.
  const sections = [[throat, 4.1], [throat - .7, 4.54], [throat - 2, 4.91], [bellRim + 1.25, 5.16], [bellRim, 5.3]];
  const wall = .32, titanium = 0x687b87;
  for (const side of sides) {
    const skin = side > 0 ? frame : cover;
    const start = side * Math.PI / 2;
    function hoop(paint: number, z: number, radius: number, tube: number) {
      skin.add(paint, new TorusGeometry(radius, tube, 5, 24, Math.PI)
        .rotateZ(side > 0 ? 0 : Math.PI).translate(0, 0, z));
    }
    for (let j = 1; j < sections.length; j++) {
      const [hi, r] = sections[j - 1], [lo, q] = sections[j];
      for (const inner of [false, true]) {
        const t = inner ? wall : .13;
        const shell = new CylinderGeometry(r - t, q - t, hi - lo, 24, 1, true, start, Math.PI);
        if (inner) {
          shell.scale(-1, 1, 1);
          shell.computeVertexNormals();
        }
        skin.add(inner ? graphite : carbon, shell.rotateX(Math.PI / 2).translate(0, 0, (lo + hi) / 2));
      }
      if (side > 0) {
        for (const s of sides) {
          skin.beam(steel, [s * (r - wall / 2), 0, hi], [s * (q - wall / 2), 0, lo], wall, .05);
        }
      }
      // Stagger the seams by half a plate, clipping either end at the cut.
      const step = Math.PI / 8, bottom = lo + (lo === bellRim ? .17 : .068);
      for (let i = j % 2 ? -.5 : 0; i < 8; i++) {
        const a = start + Math.max(i, 0) * step + .004;
        const b = start + Math.min(i + 1, 8) * step - .004;
        const paint = j === 1 ? iron : (i + j) % 3 < 1 ? steel : titanium;
        skin.panel(paint, (u, v, t) => radial((v ? r : q) - (t ? 0 : .17), v ? hi - .068 : bottom, u ? b : a));
      }
      hoop(graphite, hi, r - .035, .084);
      hoop(iron, (hi + lo) / 2, (r + q) / 2 - wall, .058);
      hoop(slate, lo, q - wall, .058);
    }
    hoop(iron, bellRim, 5.14, .17);
  }

  // Six split shoes sit inboard of the lip. The two on the cut plane
  // keep half of each clamp attached when the ventral cover is lifted.
  for (let i = 0; i < 6; i++) {
    const a = (i + .5) * Math.PI / 3;
    for (const s of sides) {
      const foot = new Section();
      foot.box(iron, s * .084, -5.29, feet + 1.02, .16, .25, 1.52);
      foot.box(slate, s * .13, -5.36, feet + 1.78, .22, .18, .24);
      foot.box(iron, s * .27, -5.03, feet + .55, .52, .43, .42);
      foot.panel(slate, (u, v, t) => [
        s * (t ? .58 : .48) + (u - .5) * (t ? 1.12 : .92), -4.86 + .4 * (v - .5), feet + (t ? .53 : .1),
      ]);
      foot.box(graphite, s * .46, -4.86, feet + .07, .9, .37, .14);
      const y = s * .46 * Math.sin(a) - 4.86 * Math.cos(a);
      const skin = y < 0 ? cover : frame;
      skin.insert(foot, a);
    }
  }

  // Concentric field coils sit on the recessed inner cone.
  const bore = 1.12, mouth = sections[0][1] - wall, rise = .79;
  const depth = (r: number) => throat + (mouth - r) * rise / (mouth - bore);
  frame.drum(carbon, 0, 0, throat + .82, 1.31, .14);
  const recess = new CylinderGeometry(bore, mouth, rise, 48, 1, true).scale(-1, 1, 1);
  recess.computeVertexNormals();
  frame.add(carbon, recess.rotateX(Math.PI / 2).translate(0, 0, throat + rise / 2));
  for (const [r, paint] of [[1.14, iron], [1.56, steel], [2.67, steel], [3.85, iron]]) {
    frame.add(paint, new TorusGeometry(r, .108, 5, 48).translate(0, 0, depth(r)));
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const spoke = (r: number) => radial(r, depth(r), a);
    frame.beam(iron, spoke(1.62), spoke(2.6), .23);
    frame.beam(slate, spoke(2.75), spoke(3.48), .09);
  }
}

export function fitHull(frame: Section, cover: Section) {
  plates(frame, cover);
  forepeak(frame, cover);
  const fixed = new DefenceBatch(), ventral = new DefenceBatch();
  fittings(frame, cover, fixed, ventral);
  pressureDoor(frame);
  cargoLock(frame);
  propulsion(frame, cover);
  return { fixed, ventral };
}
