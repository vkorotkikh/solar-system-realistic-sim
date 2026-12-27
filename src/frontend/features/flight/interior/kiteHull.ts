import { CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { KITE } from '../bayDynamics';
import {
  Section, type Point, AIRLOCK, PAD_Z, sides, halfWidth, floorZ,
  carbon, iron, slate, steel, silver, ivory, rust, red, ochre, ice, warm,
} from './kiteSection';

const { halfSection, stations } = KITE;
const graphite = 0x202a34, basalt = 0x39434b, ceramic = 0x9aabb1, oxide = 0xbc4728;
// Exit planes shared with the maneuvering jets. Each pitch bank mirrors across Y.
export const bowPort = { x: .36, y: 3.45, z: 22.98 };
export const sternPort = { x: .36, y: 6.02, z: -22.98 };
export const axialPort = { x: 6.5, y: 1.46, z: -24.25 };

// The longitudinal cut follows the chines from the drive housing to the antenna base.
function plates(frame: Section, cover: Section) {
  const cut = floorZ(10);
  const heights = [...stations.map(([h]) => h), cut].sort((a, b) => a - b);
  for (const face of sides) {
    for (let i = 1; i < heights.length; i++) {
      const start = heights[i - 1], end = heights[i], z = (start + end) / 2;
      const skin = face < 0 ? cover : frame;
      for (let j = 1; j < halfSection.length; j++) {
        const [x0, y0] = halfSection[j - 1], [x1, y1] = halfSection[j];
        // Fractions across a facet and up a strake, followed by radial depth in metres.
        function tile(paint: number, a: number, b: number, c: number, d: number, lo: number, hi: number) {
          skin.panel(paint, (s, t, k) => {
            const u = s ? b : a, h = start + (end - start) * (t ? d : c);
            const r = face * (halfWidth(h) + (k ? hi : lo));
            return [r * (x0 + u * (x1 - x0)), r * (y0 + u * (y1 - y0)), h];
          });
        }
        const chine = j === 2 || j === 6, flank = j === 1 || j === 7;
        const belt = z < -17.4 && z > -22.9, shoulder = z >= -3.5 && z < 7.48;
        const orange = chine && (z > 20 || shoulder || belt);
        let paint = chine ? slate : j === 4 ? graphite : basalt;
        if (flank) paint = z > 7 || z < -6.6 ? iron : ceramic;
        if (shoulder && j === 4) paint = iron;
        if (z > 15.2 && !flank) paint = j === 4 ? basalt : ceramic;
        if (z < -6.6 && z > -17.4 && chine) paint = steel;
        if (orange) paint = oxide;
        tile(carbon, 0, 1, 0, 1, -.29, -.085);
        tile(paint, .008, .992, .012, .988, -.09, 0);
        if (end - start < .55) continue;
        if (chine) {
          const mirror = j === 6;
          const stripe = (color: number, a: number, b: number) =>
            tile(color, mirror ? 1-b : a, mirror ? 1-a : b, .02, .98, 0, .045);
          stripe(graphite, .02, .135);
          stripe(orange ? silver : rust, .14, .175);
          stripe(graphite, .84, .96);
          if (z > 7.48 && z < 15.2) stripe(oxide, .17, .38);
          if (z < -6.6 && z > -17.4) {
            stripe(iron, .35, .78);
            for (const a of [.4, .68]) stripe(ceramic, a, a + .045);
          }
          if (belt || z > -6.6 && z < -1 || face > 0 && shoulder) {
            tile(carbon, .24, .79, .09, .91, 0, .07);
            const ribs = Math.ceil((end - start) * 2.7);
            for (let k = 0; k < ribs; k++) {
              const h = .14 + k * .74 / ribs;
              tile(slate, .27, .76, h, h + .4 / ribs, .07, .13);
            }
          } else {
            // Inset service panels and small alignment stencils on the large planes.
            tile(orange ? rust : iron, .34, .71, .08, .76, 0, .025);
            tile(paint, .353, .697, .102, .736, .025, .047);
            tile(orange ? ivory : steel, .43, .62, .12, .15, .047, .058);
            for (const u of [.22, .77]) tile(graphite, u, u+.045, .81, .91, 0, .04);
          }
        } else if (flank) {
          for (const u of [.66, .78, .9]) tile(carbon, u, u + .06, .06, .94, 0, .031);
        } else if (j === 4) {
          tile(carbon, .06, .94, .055, .95, 0, .045);
          tile(z > 20 ? rust : slate, .09, .91, .075, .925, .045, .075);
          for (const u of [.18, .76]) tile(steel, u, u + .06, .14, .37, .075, .09);
          if (z > 19 || z < -17.4) {
            for (const v of [.48, .59, .7, .81]) tile(carbon, .25, .75, v, v+.06, .075, .12);
          }
        } else {
          tile(graphite, .15, .85, .16, .24, 0, .055);
          tile(z < -10 ? red : silver, .25, .45, .19, .22, .055, .078);
        }
      }
    }
  }

  // Close the octagonal pressure vessel, including the cut plane under the forepeak.
  for (const z of [stations[0][0], cut, stations[stations.length-1][0]]) {
    const w = halfWidth(z) - .115;
    const h = z === cut ? z + .07 : z - Math.sign(z) * .07;
    for (const s of sides) {
      const skin = s < 0 ? cover : frame;
      skin.box(graphite, 0, s * .16 * w, h, 2 * w, .32 * w, .14);
      skin.panel(iron, (u,v,t) => [s * w * (2*u-1) * (1 - .59*v), s * w * (.32+.545*v), h + .14*(t-.5)]);
    }
  }
}

// Asymmetric antenna vanes fixed to the dorsal spine, with a common base under the bow.
function forepeak(frame: Section, cover: Section) {
  for (const side of sides) {
    const high = side < 0;
    const x = side * (high ? 2.54 : 1.94), y = 2.75;
    const tip = KITE.lengthM / 2 - (high ? 0 : 2.18);
    const cap = high ? 28.42 : 26.25;
    const width = high ? 2.74 : 2.03;
    frame.box(graphite, x, y, (19+cap)/2, width*.87, .94, cap-19);
    for (const f of sides) {
      for (const [offset,color] of [[0, iron], [.07, high ? oxide : silver]]) {
        frame.panel(color, (u,v,t) => [
          x + width*(u-.5), y + (v-.5)*(1+offset),
          (t ? cap : cap-3.15) - side*(u-.5)*1.82 + offset,
        ]);
      }
      const dx = x + f*width*.38;
      frame.box(steel, dx, y, 23.1, .12, 1.02, 5);
      frame.drum(steel, dx, y, cap+.18, .066, 2.65);
      frame.box(iron, x, y + f*.52, cap-1.89, .29, .05, 1.62);
    }
    frame.drum(silver, x, y, (tip+cap)/2, .11, tip-cap-.24);
    frame.drum(iron, x, y, tip-.79, .24, .63);
    frame.drum(ice, x, y, tip-.24, .15, .48);
    for (let j=0; j<5; j++) frame.box(carbon, x, y-.49, cap-3.28-j*.24, width*.62, .14, .115);
  }
  // Recessed triangular thruster wells wrap around the nose.
  for (let k=0; k<6; k++) {
    const angle = k*Math.PI/3;
    const r = k%3 ? 3.47 : bowPort.y - .44;
    const part = new Section();
    part.box(iron, 0, -r, 22.6, 1.68, .29, 1.96);
    part.box(carbon, 0, -r-.15, 22.6, 1.46, .11, 1.68);
    for (const [x, z] of [[-bowPort.x,bowPort.z],[bowPort.x,bowPort.z],[0,22.28]]) {
      part.drum(steel, x, -r-.25, z, .28, .22, true);
      part.drum(carbon, x, -r-.37, z, .214, .08, true);
      part.drum(rust, x, -r-.42, z, .12, .035, true);
    }
    const skin = Math.cos(angle) > 0 ? cover : frame;
    skin.insert(part, angle);
  }
}

// A port and starboard pair forward, a second pair amidships and the aft
// pair clocked through 90 degrees. The outer cheeks define the transfer beam.
function mount(skin: Section, angle: number, z: number, root: number, reach: number) {
  const unit = new Section();
  const r = reach - 1.26;
  unit.box(graphite, 0, -root, z, 2.73, .55, 4.14);
  unit.box(slate, 0, -root-.24, z, 2.31, .42, 3.47);
  for (const side of sides) {
    unit.box(iron, side*1.12, -root-.47, z, .19, .28, 3.18);
    unit.box(silver, 0, -root-.46, z+side*1.33, 1.84, .16, .15);
    unit.box(oxide, 0, -root-.5, z+side*1.61, 1.21, .14, .22);
  }
  unit.drum(iron, 0, -(root+r)/2, z, .73, r-root, true);
  for (const y of [root+.52, r-.49]) unit.drum(steel, 0, -y, z, .82, .16, true);
  unit.add(iron, new SphereGeometry(.81, 16, 10).translate(0,-r,z));
  for (const side of sides) {
    unit.box(carbon, 0, -r+side*.91, z-.11, 1.24, .7, 1.21);
    unit.box(slate, 0, -r+side*.91, z+.51, 1.19, .62, .2);
    for (let k=0; k<4; k++) unit.box(iron, 0, -r+side*.91, z-.55+k*.23, 1.29, .68, .1);
    unit.box(ochre, 0, -r+side*.91, z+.04, 1.32, .59, .067);
  }
  unit.drum(silver, 0, -r, z+.73, .38, .43);
  for (let k=0; k<6; k++) {
    const a = k*Math.PI/3;
    unit.drum(steel, Math.cos(a)*.154, -r+.154*Math.sin(a), z+1.57, .062, 1.49);
  }
  for (const h of [1, 2.18, 2.36]) unit.drum(graphite, 0, -r, z+h, .267, .117);
  skin.insert(unit, angle);
}

function fittings(frame: Section, cover: Section) {
  for (const s of sides) {
    const side = s * Math.PI/2;
    mount(frame, side, 17.05, 5.08, 8.53);
    mount(frame, side, 2.26, 8.67, KITE.radiusM);
    mount(s < 0 ? cover : frame, s < 0 ? 0 : Math.PI, -13.17, 5.49, 10.18);
    for (const z of PAD_Z) {
      const edge = halfWidth(z), pad = KITE.padOffsetM;
      frame.box(iron, s*(edge+pad-.26)/2, 0, z, pad-edge+.14, 2.35, 2.51);
      frame.box(oxide, s*(pad-.21), 0, z, .18, 2.06, 2.09);
      frame.box(steel, s*(pad-.08), 0, z, .16, 1.6, 1.6);
      for (const t of sides) frame.box(ice, s*(pad-.26), t*1.05, z+.57, .11, .12, .51);
    }
    // Long paired coolant trunks on the narrower drive housing.
    for (const f of sides) {
      const skin = f < 0 ? cover : frame;
      const x = s * 4.15;
      skin.box(iron, x, f*4.04, -13.65, .69, .82, 7.35);
      skin.drum(silver, x, f*4.38, -13.68, .18, 7.37);
      for (let k=0; k<5; k++) skin.drum(oxide, x, f*4.38, -16.72 + 1.56*k, .236, .23);
    }
    // Paired bleed louvers on the forward shoulders.
    for (const z of [13.98,19.1]) {
      const r = halfWidth(z);
      frame.box(iron, s*(r+.27), 0, z, 1, 1.07, .62, -.18*s);
      frame.box(steel, s*(r+.54), -.58, z, .51, .11, .46, -.18*s);
    }
  }
}

function pressureDoor(frame: Section) {
  const {x,y,floor:z} = AIRLOCK;
  // The landing is centred on the longitudinal spine. Clear height is 2.46 m.
  frame.box(graphite, x, y-.54, z+1.36, 3.74, .86, 2.98);
  frame.box(steel, x, y-.17, z+1.31, 3.48, .22, 2.78);
  frame.box(carbon, x, y-.08, z+1.26, 3.11, .11, 2.52);
  for (const side of sides) {
    const c = x+side*.713;
    frame.box(slate, c, y-.033, z+1.22, 1.4, .046, 2.44);
    for (const [height, tilt] of [[.8, .21], [1.88, -.21]]) {
      frame.box(rust, c, y-.012, z+height, .999, .023, .579, side*tilt);
      frame.box(graphite, c, y, z+height, .931, .023, .51, side*tilt);
    }
    frame.box(iron, c, y, z+.16, .76, .045, .3);
    frame.box(carbon, x+side*.073, y+.009, z+1.22, .129, .032, 2.44);
    for (let i=0; i<13; i++) frame.box(ochre, x+side*.073, y+.028, z+.105+i*.181, .115, .019, .085, side*.52);
    frame.box(iron, x+side*1.77, y-.12, z+1.17, .23, .36, 2.51);
    frame.beam(steel, [x+side*1.73, y+.02, z+2.29], [x+side*1.31, y+.02, z+2.72], .19, .19);
    for (let i=0; i<5; i++) frame.box(steel, x+side*1.69, y+.06, z+.29+i*.395, .26, .13, .069);
    frame.box(warm, c, y+.034, z+2.66, .61, .09, .061);
  }
  frame.box(iron, x, y-.13, z+2.86, 3.07, .46, .26);
  frame.box(ice, x, y+.11, z+2.85, 1.06, .06, .05);
  frame.box(silver, x, y-.27, z-.045, 2.2, .54, .09);
}

function propulsion(frame: Section, cover: Section) {
  // Aft pitch pairs counter the forepeak jets. The four axial maneuvering
  // nozzles fire alongside the drive truss, leaving the main bell cold.
  for (const face of sides) {
    const skin = face < 0 ? cover : frame;
    const port = sternPort;
    skin.box(iron, 0, face * (port.y - .59), port.z, 1.68, .62, 1.07);
    for (const side of sides) {
      skin.drum(steel, side * port.x, face * (port.y - .19), port.z, .28, .32, true);
      skin.drum(carbon, side * port.x, face * (port.y - .04), port.z, .21, .08, true);
      const x = side * axialPort.x, y = face * axialPort.y, z = axialPort.z;
      skin.box(slate, x - side * .28, y, z + 1.25, 1.52, .97, 1.61);
      skin.drum(iron, x, y, z + .28, .45, .62);
      skin.ring(steel, x, y, z, .37, .066);
      skin.drum(carbon, x, y, z - .03, .31, .04);
    }
  }
  // The open thrust frame ends at a stepped bell with a second liner inside the rim.
  const ring = (r: number, z: number, a: number): Point => [r*Math.cos(a), r*Math.sin(a), z];
  const throat = -26.85, rim = -31.39;
  frame.drum(iron, 0, 0, -23.68, 5.21, .41);
  frame.drum(carbon, 0, 0, -25.39, 3.7, 3.44);
  for (let i=0; i<13; i++) frame.drum(i%4 ? slate : rust, 0, 0, -24-i*.24, 3.86, .105);
  for (let i=0; i<12; i++) {
    const a = i*Math.PI/6;
    for (const s of sides) frame.beam(steel, ring(5.16,-23.67,a+s*.24), ring(4.1,throat,a), .24);
    const joint = new Section();
    joint.box(graphite, 0, -4.14, throat+.11, .75, .63, .53);
    joint.box(oxide, 0, -4.38, throat+.12, .42, .26, .29);
    frame.insert(joint, a);
    if (!(i%2)) {
      const foot = new Section();
      foot.box(iron, 0, -5.29, -31.77, 1.31, .31, 1.11);
      foot.box(slate, 0, -5.18, -32.33, 1.02, .56, .34);
      foot.box(steel, 0, -5.48, -31.4, .31, .21, 1.74);
      const skin = i < 3 || i > 9 ? cover : frame;
      skin.insert(foot, a);
    }
  }
  const sections = [[throat,4.15],[-28.15,4.79],[-29.57,5.19],[rim,5.46]];
  // Split the bell, stiffeners and liner at the same azimuth. The throat and
  // its supporting truss remain intact when the ventral shell comes off.
  for (const side of sides) {
    const skin = side > 0 ? frame : cover;
    function hoop(paint: number, z: number, radius: number, tube: number) {
      skin.add(paint, new TorusGeometry(radius, tube, 6, 24, Math.PI)
        .rotateZ(side > 0 ? 0 : Math.PI).translate(0, 0, z));
    }
    for (let j = 1; j < sections.length; j++) {
      const [hi, r] = sections[j - 1], [lo, q] = sections[j];
      for (const inner of [false, true]) {
        const t = inner ? .18 : 0;
        const shell = new CylinderGeometry(r - t, q - t, hi - lo, 24, 1, true, side * Math.PI / 2, Math.PI);
        if (inner) {
          shell.scale(-1, 1, 1);
          shell.computeVertexNormals();
        }
        skin.add(inner ? carbon : basalt, shell.rotateX(Math.PI / 2).translate(0, 0, (lo + hi) / 2));
      }
      // Both lips of the cut stay with the retained half of the bell.
      if (side > 0) {
        for (const s of sides) skin.beam(steel, [s * (r - .09), 0, hi], [s * (q - .09), 0, lo], .18, .06);
      }
      for (let i = 0; i < 18; i++) {
        const a = i * Math.PI / 18 + (side > 0 ? 0 : Math.PI);
        skin.beam(iron, ring(r, hi, a), ring(q, lo, a), .104);
      }
      hoop(steel, hi, r, .092);
      for (let i = 1; i <= 4; i++) hoop(iron, hi + (lo - hi) * i / 4, r + (q - r) * i / 4 - .19, .059);
    }
    hoop(steel, rim, 5.36, .136);
  }
  for (let i=0; i<7; i++) frame.ring(i%2 ? carbon : iron, 0, 0, -27.13, 3.51-i*.45, .19);
}

export function fitHull(frame: Section, cover: Section) {
  plates(frame, cover);
  forepeak(frame, cover);
  fittings(frame, cover);
  pressureDoor(frame);
  propulsion(frame, cover);
}
