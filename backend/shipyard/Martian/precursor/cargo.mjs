import * as T from 'three';
import { group, mesh, box, cyl, tube, cable, label } from './kit.mjs';

const R = 4.5, floor = 30, lintel = 36.8;
const halfDoor = 0.84, tileEdge = 1.30;
const sides = [-1, 1];
const across = [0, 0, Math.PI / 2];
const outward = [Math.PI / 2, 0, 0];

// Azimuth zero faces the lifts. Separate sectors leave a real opening in the hull.
function skin(parent, finish, profile, a, b) {
  const points = profile.map(([r, y]) => new T.Vector2(r, y));
  const n = Math.ceil(Math.abs(b - a) * 18);
  const geometry = new T.LatheGeometry(points, n, Math.min(a, b), Math.abs(b - a));
  return mesh(parent, geometry, finish);
}

function band(parent, finish, y, height, a = -tileEdge, b = tileEdge, r = R + 0.012) {
  return skin(parent, finish, [[r, y - height / 2], [r, y + height / 2]], a, b);
}

function stencil(parent, text, width, height) {
  const decal = label(parent, text, width, height, [0, 19.4, 0]);
  const arc = width / 4.56;
  decal.geometry.dispose();
  decal.geometry = new T.CylinderGeometry(4.56, 4.56, height, 24, 1, true, -arc / 2, arc);
}

function heatShield(root, nose) {
  const shield = group(root, 'Windward ceramic heat shield');
  const profile = [[R, 3.25], ...nose];
  const joint = profile.map(([r, y]) => [r + 0.014, y]);
  // Split the tapered surface into gores so tiles keep their pitch near the tip.
  const arc = (2 * Math.PI - 2 * tileEdge) / 8;
  for (let j = 0; j < 8; j++) {
    const a = tileEdge + j * arc;
    const tiles = skin(shield, 'tile', profile, a, a + arc);
    const { position, uv } = tiles.geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      const radius = Math.hypot(position.getX(i), position.getZ(i));
      uv.setXY(i, (uv.getX(i) - 0.5) * arc * radius / 4, position.getY(i) / 3.2);
    }
    if (j) skin(shield, 'black', joint, a - 0.005, a + 0.005);
  }
  for (const s of sides) {
    skin(shield, 'graphite', joint, s * (tileEdge - 0.025), s * (tileEdge + 0.006));
  }
  for (const y of [3.39, 12.9, 29.89, 36.92]) {
    band(shield, 'black', y, 0.09, tileEdge, 2 * Math.PI - tileEdge, R + 0.02);
  }
}

function servicePanel(hull, paint, s) {
  const panel = group(hull, 'Skirt umbilical and hinged access cover', [0, 5.33, 0], [0, s * 0.33, 0]);
  box(panel, 'steel', [1.52, 1.89, 0.15], [0, 0, 4.49], 0.07);
  box(panel, 'graphite', [1.37, 1.73, 0.07], [0, 0, 4.58]);
  box(panel, 'silver', [1.29, 0.94, 0.08], [0, 0.34, 4.6], 0.04);
  for (const t of sides) {
    cyl(panel, 'titanium', 0.06, 0.26, [s * 0.64, 0.34 + t * 0.27, 4.65], null, 8);
    box(panel, 'steel', [0.19, 0.11, 0.06], [-s * 0.49, 0.34 + t * 0.27, 4.66]);
    const x = t * 0.31;
    cyl(panel, 'silver', 0.24, 0.13, [x, -0.48, 4.66], outward, 16);
    cyl(panel, 'black', 0.19, 0.08, [x, -0.48, 4.71], outward, 16);
    cyl(panel, t < 0 ? 'blue' : 'red', 0.12, 0.09, [x, -0.48, 4.75], outward, 8);
  }
  label(panel, 'GSE', 0.63, 0.28, [0, 0.42, 4.646]);
  box(panel, paint, [0.68, 0.07, 0.02], [0, 0.19, 4.64]);
}

function fuselage(root, paint, id) {
  const hull = group(root, 'Welded stainless tanks and payload fairing');
  const nose = [[R, lintel], [R, 39], [4.44, 40.8], [4.26, 42.6], [3.94, 44.4],
    [3.45, 46.2], [2.79, 48], [1.86, 49.85], [1.14, 50.99], [0.54, 51.71]];
  skin(hull, 'silver', [[R, 3.25], [R, floor]], -tileEdge, tileEdge);
  skin(hull, 'silver', nose, -tileEdge, tileEdge);
  skin(hull, 'graphite', [[0.54, 51.71], [0.32, 51.91], [0.12, 51.99], [0, 52]], 0, 2 * Math.PI);
  heatShield(root, nose);
  for (const s of sides) {
    skin(hull, 'silver', [[R, floor], [R, lintel]], s * halfDoor, s * tileEdge);
    servicePanel(hull, paint, s);
    band(hull, 'titanium', 16.6, 26.65, s * 0.93, s * 0.937);
    const conduit = group(hull, 'Protected feed and telemetry raceway', [0, 0, 0], [0, s * 1.075, 0]);
    box(conduit, 'steel', [0.43, 30.6, 0.15], [0, 19.75, 4.55]);
    box(conduit, 'silver', [0.33, 30.52, 0.09], [0, 19.75, 4.65]);
    for (let j = 0; j < 12; j++) {
      box(conduit, 'graphite', [0.45, 0.09, 0.25], [0, 5.3 + j * 2.64, 4.59]);
    }
    for (const y of [9.25, 27, 38.5]) {
      const port = group(hull, 'Service coupling', [0, y, 0], [0, s * 0.74, 0]);
      for (const [r, z, finish] of [[0.43, 4.5, 'steel'], [0.35, 4.55, 'silver'], [0.23, 4.6, 'graphite']]) {
        cyl(port, finish, r, 0.07, [0, 0, z], outward, 24);
      }
      box(port, paint, [0.25, 0.08, 0.06], [0, 0, 4.64]);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        cyl(port, 'steel', 0.034, 0.037, [0.29 * Math.cos(a), 0.29 * Math.sin(a), 4.59], outward, 6);
      }
    }
    const jets = group(hull, 'Forward attitude jets', [0, 41.76, 0], [0, s * 0.69, 0]);
    const plate = group(jets, 'Refractory insert', [0, 0, 4.34], [-0.1, 0, 0]);
    box(plate, 'steel', [1.61, 0.89, 0.16], [0, 0, 0], 0.075);
    box(plate, 'graphite', [1.46, 0.75, 0.09], [0, 0, 0.1], 0.04);
    for (const t of sides) {
      cyl(plate, 'titanium', 0.21, 0.16, [t * 0.34, 0, 0.18], outward, 20, 0.27);
      cyl(plate, 'black', 0.23, 0.02, [t * 0.34, 0, 0.26], outward, 20);
    }
  }
  for (let y = 4.5; y < floor; y += 1.7) band(hull, 'titanium', y, 0.032);
  for (let i = 1; i < nose.length - 1; i++) {
    const [r, y] = nose[i];
    band(hull, 'titanium', y, 0.03, -tileEdge, tileEdge, r + 0.022);
  }
  for (const y of [3.39, 12.9, 29.89, 36.92]) band(hull, 'steel', y, 0.19, -tileEdge, tileEdge, 4.53);
  for (const y of [7.24, 28.95, 37.75]) {
    band(hull, paint, y, 0.64, -tileEdge, tileEdge, 4.54);
    band(hull, paint, y + 0.58, 0.14, -tileEdge, tileEdge, 4.54);
  }
  const marks = group(hull, 'Mission markings');
  band(marks, 'white', 19.35, 2.8, -0.51, 0.51, 4.54);
  band(marks, paint, 21.06, 0.45, -0.51, 0.51, 4.54);
  stencil(marks, id, 3.95, 1.96);
  for (const s of sides) {
    const badge = group(marks, 'Inspection stencil', [0, 0, 0], [0, s * 0.76, 0]);
    stencil(badge, 'ARC', 1.6, 0.73);
    for (let i = 0; i < 3; i++) {
      box(badge, paint, [0.24, 0.82, 0.04], [(i - 1) * 0.45, 20.37, 4.51], 0, [0, 0, -0.42]);
    }
  }
}

function flap(root, paint, s, forward) {
  const wing = group(root, forward ? 'Forward trim flap' : 'Aft body flap', [0, 0, 0], [0, s * 0.29, 0]);
  const path = forward
    ? [[4.24, 40.35], [6.37, 40.9], [6.58, 41.23], [6.58, 42.43], [3.26, 47.38], [2.89, 47.58]]
    : [[4.3, 4.6], [8.21, 5.32], [8.39, 5.68], [8.39, 8.36], [4.88, 15.48], [4.3, 15.53]];
  const profile = path.map(([x, y]) => new T.Vector2(s * x, y));
  const blade = new T.ExtrudeGeometry(new T.Shape(profile),
    { depth: 0.25, bevelSegments: 2, bevelSize: 0.09, bevelThickness: 0.08 });
  mesh(wing, blade, 'graphite', [0, 0, -0.125]);
  mesh(wing, new T.ShapeGeometry(new T.Shape(profile)), 'silver', [0, 0, 0.23]);
  const backing = new T.ShapeGeometry(new T.Shape(profile.map(p => new T.Vector2(-p.x, p.y))));
  const uv = backing.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 3.2);
  mesh(wing, backing, 'tile', [0, 0, -0.23], [0, Math.PI, 0]);
  const [x, y] = path[3];
  const [hx, hy] = path[4];
  const base = path[1][1];
  const run = forward ? 1.54 : 2.78;
  for (const f of [0.16, 0.4, 0.76]) {
    const bx = x - f * run;
    const top = y + (hy - y) * (x - bx) / (x - hx);
    tube(wing, 'titanium', [s * bx, base, 0.23], [s * bx, top - 0.08, 0.23], 0.037, 6);
  }
  for (const [offset, height] of [[0.38, 0.34], [0.69, 0.09]]) {
    box(wing, paint, [run, height, 0.025], [s * (x - run / 2 - 0.1), base + offset, 0.24]);
  }
  const [ax, ay] = path[0], [bx, by] = path[5];
  tube(wing, 'steel', [s * ax, ay, 0], [s * bx, by, 0], 0.33, 16);
  for (const t of [0.1, 0.49, 0.9]) {
    const end = f => [s * (ax + f * (bx - ax)), ay + f * (by - ay), 0];
    tube(wing, 'silver', end(t - 0.055), end(t + 0.055), 0.39, 16);
    tube(wing, 'graphite', end(t - 0.01), end(t + 0.01), 0.405, 16);
  }
}

function base(root, paint) {
  const engines = group(root, 'Chemical thrust section');
  cyl(engines, 'graphite', 4.49, 0.33, [0, 4.5, 0], null, 72);
  skin(engines, 'steel', [[4.33, 4.4], [4.33, 3.26], [4.49, 3.26]], 0, 2 * Math.PI);
  for (let i = 0; i < 6; i++) {
    const outer = i % 2 === 0;
    const cluster = group(engines, outer ? 'Vacuum nozzle' : 'Landing nozzle', [0, 0, 0], [0, i * Math.PI / 3, 0]);
    const bell = group(cluster, 'Regenerative cooling jacket', [0, outer ? 1.28 : 1.81, outer ? 2.79 : 0.92]);
    const r = outer ? 1.23 : 0.69;
    const path = [[r, 0], [r * 0.93, 0.58], [r * 0.77, 1.23], [r * 0.43, 1.94], [r * 0.36, 2.28]];
    skin(bell, 'titanium', path, 0, 2 * Math.PI);
    skin(bell, 'black', path.map(([x, y]) => [x - 0.045, y]).reverse(), 0, 2 * Math.PI);
    for (const [x, y] of path) {
      mesh(bell, new T.CylinderGeometry(x + 0.017, x + 0.037, 0.09, 36, 1, true), 'steel', [0, y + 0.035, 0]);
    }
    cyl(bell, 'graphite', r * 0.43, 1.14, [0, 2.68, 0]);
    for (const s of sides) {
      tube(bell, 'gold', [s * r * 0.41, 2, 0], [s * r * 0.74, 3.05, 0], 0.083);
      cable(bell, 'steel', [[0, 2.21, s * 0.34 * r], [0.1, 1.85, s * 0.63 * r],
        [0.24, 1.27, s * 0.85 * r], [0.21, 0.62, s * 0.92 * r]], 0.036);
    }
  }

  const gear = group(root, 'Six independent landing struts');
  // Offset the corner feet to keep both vertical pallet paths clear.
  for (const degrees of [42, 90, 138, 222, 270, 318]) {
    const leg = group(gear, 'Gimballed foot and damper', [0, 0, 0], [0, T.MathUtils.degToRad(degrees), 0]);
    cyl(leg, 'graphite', 0.88, 0.25, [0, 0.125, 7.05], null, 12, 0.81);
    cyl(leg, 'steel', 0.78, 0.21, [0, 0.35, 7.05], null, 12, 0.41);
    cyl(leg, 'silver', 0.24, 0.87, [0, 0.57, 7.05], across, 12);
    box(leg, 'titanium', [1.07, 1.68, 0.52], [0, 6.74, 4.59], 0.11);
    cyl(leg, 'graphite', 0.39, 1.23, [0, 6.62, 4.82], across, 12);
    tube(leg, 'silver', [0, 0.56, 7.05], [0, 6.62, 4.82], 0.21, 16);
    tube(leg, 'steel', [0, 2.71, 6.26], [0, 6.62, 4.82], 0.33, 16);
    tube(leg, paint, [0, 2.72, 6.25], [0, 3, 6.15], 0.35, 16);
    tube(leg, 'graphite', [0, 2.57, 6.31], [0, 2.73, 6.25], 0.3, 16);
    tube(leg, 'silver', [0, 5.8, 5.12], [0, 6.02, 5.04], 0.36, 16);
    cable(leg, 'black', [[0, 6.74, 4.76], [0, 6.15, 5.58], [0, 3.58, 6.37], [0, 3, 6.15]], 0.058);
    for (const s of sides) {
      box(leg, 'graphite', [0.48, 0.61, 0.4], [s * 1.12, 3.72, 4.36], 0, [0, s * 0.25, 0]);
      cyl(leg, 'titanium', 0.21, 0.57, [s * 1.12, 3.7, 4.55], across, 12);
      tube(leg, 'steel', [s * 0.31, 0.56, 7.05], [s * 1.12, 3.7, 4.55], 0.13);
      tube(leg, 'silver', [s * 0.31, 0.56, 7.05], [s * 0.75, 2.25, 5.7], 0.17);
      cyl(leg, paint, 0.2, 0.14, [s * 0.62, 6.62, 4.82], across, 12);
      cyl(leg, 'silver', 0.11, 0.12, [s * 0.64, 6.62, 4.82], across, 6);
    }
  }
}

function hatch(root, s, open, paint) {
  const a = s * halfDoor;
  const x = R * Math.sin(a), z = R * Math.cos(a);
  const hinge = group(root, 'Side hinge', [x, 0, z], [0, open ? s * 2.12 : 0, 0]);
  const door = group(hinge, 'Curved cargo door', [-x, 0, -z]);
  const seam = 0.019 * s;
  band(door, 'silver', 33.4, 6.8, seam, a, R);
  band(door, 'steel', 33.4, -6.8, seam, a, 4.37);
  skin(door, 'titanium', [[4.30, floor], [R, floor]], seam, a);
  skin(door, 'titanium', [[R, lintel], [4.30, lintel]], seam, a);
  for (const y of [floor, 31.7, 33.4, 35.1, lintel]) {
    band(door, 'titanium', y, 0.047, seam, a);
    band(door, 'graphite', y, -0.13, seam, a, 4.30);
  }
  band(door, paint, 30.45, 0.32, seam, a);
  const control = group(door, 'Latch drive and inspection cover', [0, 0, 0], [0, a * 0.49, 0]);
  for (const t of sides) {
    const y = 33.4 + t * 1.7;
    box(control, 'graphite', [0.62, 0.89, 0.22], [0, y, 4.53], 0.05);
    box(control, 'titanium', [0.53, 0.81, 0.09], [0, y, 4.65], 0.04);
    box(control, paint, [0.37, 0.09, 0.03], [0, y - 0.24, 4.7]);
    cyl(control, 'graphite', 0.14, 0.06, [0, y + 0.08, 4.71], outward, 12);
    box(control, 'silver', [0.19, 0.06, 0.06], [0, y + 0.08, 4.74]);
    for (const v of sides) {
      tube(control, 'titanium', [0, y, 4.28], [1.62 * v, y + t * 1.7, 3.98], 0.054, 8);
      tube(control, 'titanium', [0, y, 4.28], [1.62 * v, 33.4, 3.98], 0.054, 8);
    }
    cyl(control, 'steel', 0.25, 0.21, [0, y, 4.23], outward, 12);
    cyl(control, 'graphite', 0.19, 0.07, [0, y, 4.11], outward, 12);
    cyl(control, paint, 0.10, 0.08, [0, y, 4.07], outward, 6);
  }
  box(control, 'black', [0.71, 0.42, 0.18], [0, 33.4, 4.2], 0.05);
  for (const v of sides) box(control, 'amber', [0.23, 0.09, 0.04], [v * 0.16, 33.4, 4.1]);
  for (const [angle, width] of [[seam, 0.14], [a * 0.49, 0.1], [a, 0.15]]) {
    const beam = group(door, 'Door stiffener', [0, 0, 0], [0, angle, 0]);
    box(beam, 'graphite', [width, 6.8, 0.21], [0, 33.4, 4.36]);
    if (angle === seam) {
      for (let i = 0; i < 6; i++) {
        box(beam, 'steel', [0.3, 0.29, 0.14], [s * 0.09, 30.6 + i * 1.12, 4.5]);
        box(beam, paint, [0.21, 0.09, 0.16], [s * 0.09, 30.6 + i * 1.12, 4.51]);
        box(beam, 'silver', [0.17, 0.27, 0.11], [s * 0.08, 30.6 + i * 1.12, 4.23]);
      }
    }
  }
  for (const t of [0.19, 0.78]) {
    const stile = group(door, 'Inner safety rail', [0, 0, 0], [0, a * t, 0]);
    for (const y of [31.7, 35.1]) {
      cyl(stile, paint, 0.054, 1.33, [0, y, 4.19], null, 8);
      for (const v of sides) box(stile, 'silver', [0.15, 0.13, 0.23], [0, y + v * 0.63, 4.29]);
    }
  }
  for (const y of [30.7, 33.4, 36.1]) {
    cyl(hinge, 'graphite', 0.16, 1.26, [0, y, 0], null, 12);
    cyl(hinge, 'silver', 0.19, 0.69, [0, y, 0], null, 12);
    for (const t of sides) cyl(hinge, 'titanium', 0.21, 0.08, [0, y + t * 0.38, 0], null, 12);
  }
}

function pallet(parent, utility, paint, pos, tier) {
  const rack = group(parent, 'Removable rail pallet', pos);
  box(rack, 'steel', [2.98, 0.11, 2.24], [0, 0.06, 0]);
  for (const t of sides) {
    box(rack, 'graphite', [0.34, 0.08, 0.05], [0.86 * t, 0.06, 1.10]);
    box(rack, 'silver', [0.07, 1.56, 2.19], [1.45 * t, 0.83, 0]);
  }
  if (tier === 'power') {
    const power = group(rack, 'Twenty solar rail cassettes');
    for (let row = 0; row < 4; row++) for (let col = -2; col <= 2; col++) {
      const x = col * 0.56, y = 0.31 + row * 0.39;
      box(power, 'blue', [0.54, 0.37, 2.16], [x, y, 0]);
      box(power, 'silver', [0.42, 0.13, 0.05], [x, y, 1.09]);
      box(power, paint, [0.27, 0.06, 0.03], [x, y, 1.11]);
    }
    return;
  }
  const count = utility ? 4 : 3;
  const pitch = 2.88 / count;
  for (let i = 0; i < count; i++) {
    const x = pitch * (i + 0.5 - count / 2);
    const finish = [paint, 'white', 'blue', 'foil'][(tier + i) % 4];
    box(rack, finish, [pitch - 0.04, 1.36, 2.1], [x, 0.82, 0], 0.07);
    box(rack, 'graphite', [pitch * 0.61, 0.16, 0.034], [x, 1.16, 1.06]);
    box(rack, 'silver', [pitch * 0.4, 0.061, 0.05], [x, 1.16, 1.07]);
    box(rack, 'white', [0.44, 0.18, 0.03], [x, 0.55, 1.065]);
    if (tier === 0) {
      label(rack, ['NAV', 'RIG', 'HAUL', 'KIT'][i], 0.37, 0.13, [x, 0.55, 1.086]);
    } else {
      box(rack, 'graphite', [0.31, 0.07, 0.02], [x, 0.55, 1.08]);
    }
    for (const t of sides) {
      const strap = x + t * pitch * 0.39;
      box(rack, 'titanium', [0.046, 1.41, 2.17], [strap, 0.82, 0]);
      box(rack, 'graphite', [0.09, 0.18, 0.05], [strap, 0.35, 1.09]);
      box(rack, 'graphite', [pitch * 0.86, 0.07, 0.2], [x, 1.51, t * 0.74]);
    }
    box(rack, 'silver', [pitch * 0.76, 0.2, 0.07], [x, 0.82, 1.08]);
  }
  box(rack, 'graphite', [2.95, 0.095, 0.05], [0, 0.82, 1.10]);
}

function winch(lane, x, z, paint) {
  const drum = group(lane, 'Hoist drum and brake', [x, 6.05, z]);
  cyl(drum, 'graphite', 0.15, 0.16, [0, 0, 0], across, 16);
  for (const t of sides) {
    box(drum, 'steel', [0.046, 0.33, 0.35], [0.1 * t, 0.17, 0]);
    cyl(drum, paint, 0.22, 0.048, [0.1 * t, 0, 0], across, 16);
    cyl(drum, 'silver', 0.13, 0.052, [0.11 * t, 0, 0], across, 12);
    cyl(drum, 'black', 0.064, 0.04, [0.118 * t, 0, 0], across, 6);
  }
}

function loadingBay(root, utility, paint) {
  const bay = group(root, 'Twin independent freight lanes');
  skin(bay, 'graphite', [[4.36, lintel], [4.36, floor]], halfDoor, 2 * Math.PI - halfDoor);
  for (const y of [floor, lintel]) cyl(bay, 'steel', 4.49, 0.17, [0, y, 0], null, 64);
  const liftY = 24.35;
  for (const s of sides) {
    const lane = group(bay, s < 0 ? 'Port transfer lane' : 'Starboard transfer lane', [s * 1.62, floor, 0]);
    for (const x of [-1.54, 1.54]) {
      box(lane, 'steel', [0.11, 6.76, 4.78], [x, 3.4, 0]);
      box(lane, 'silver', [0.11, 6.76, 0.15], [x, 3.4, 2.42]);
    }
    for (let i = 0; i < 3; i++) {
      const y = 0.14 + i * 1.9;
      box(lane, 'silver', [3.07, 0.12, 4.76], [0, y, 0]);
      box(lane, paint, [2.82, 0.09, 0.06], [0, y, 2.41]);
      if (s > 0 && i === 0) {
        // The first service load is on the lift. Its power kit is next in line.
        const rollerY = y + 0.085;
        pallet(lane, utility, paint, [0, rollerY + 0.055, -1.15], 'power');
        for (const t of sides) {
          box(lane, 'graphite', [0.62, 0.06, 4.72], [t * 0.93, y + 0.06, 0]);
          for (let j = 0; j < 20; j++) {
            cyl(lane, 'titanium', 0.06, 0.48, [t * 0.93, rollerY, (j - 9.5) * 0.23], across, 8);
          }
        }
      } else {
        pallet(lane, utility, paint, [0, y + 0.07, 1.15], i);
      }
    }
    box(lane, 'graphite', [3.07, 0.86, 4.6], [0, 6.17, 0]);
    box(lane, 'light', [2.26, 0.05, 0.1], [0, 5.8, 2.35]);
    label(lane, s < 0 ? '01' : '02', 0.67, 0.43, [0, 6.19, 2.31], null, '#fff');
    if (s < 0) {
      for (const x of [-1.48, 1.48]) {
        box(lane, 'titanium', [0.21, 0.28, 4.78], [x, 6.44, 0.15]);
        winch(lane, x, 2.5, paint);
      }
      continue;
    }
    const basket = group(bay, 'Guided lift and pallet', [1.62, liftY, 6.38]);
    box(basket, 'steel', [3.19, 0.24, 2.64], [0, 0, 0], 0.05);
    box(basket, paint, [3.16, 0.2, 0.08], [0, 0, 1.33]);
    for (let j = -5; j <= 5; j++) {
      box(basket, 'black', [0.12, 0.15, 0.02], [j * 0.27, 0, 1.38], 0, [0, 0, -0.46]);
    }
    const ramp = group(basket, 'Folded discharge ramp', [0, 0.12, 1.28]);
    box(ramp, 'steel', [2.62, 0.45, 0.07], [0, 0.24, 0]);
    for (const t of sides) {
      cyl(ramp, 'silver', 0.062, 0.54, [t * 0.94, 0, 0.04], across, 10);
      box(ramp, 'graphite', [1.05, 0.19, 0.06], [t * 0.68, 0.24, 0.04]);
      box(ramp, 'amber', [0.18, 0.06, 0.04], [t * 1.06, 0.24, 0.08]);
    }
    pallet(basket, utility, paint, [0, 0.12, 0], 0);
    for (const x of [-1.48, 1.48]) {
      box(lane, 'steel', [0.22, 0.34, 3.6], [x, 6.44, 3.19]);
      box(lane, 'silver', [0.14, 0.27, 4.64], [x, 6.44, 5.5]);
      box(lane, 'graphite', [0.19, 0.06, 4.64], [x, 6.29, 5.5]);
      box(lane, paint, [0.19, 0.06, 4.64], [x, 6.58, 5.5]);
      for (const z of [4.64, 4.91, 7.67]) {
        box(lane, 'titanium', [0.25, 0.41, 0.14], [x, 6.44, z]);
      }
      box(lane, 'amber', [0.14, 0.12, 0.08], [x, 6.44, 7.8]);
      for (const t of sides) {
        const offset = t * 1.24;
        const z = basket.position.z + offset;
        winch(lane, x, z - t * 0.15, paint);
        tube(lane, 'graphite', [x, liftY - floor + 1.11, z], [x, 6.05, z], 0.031, 6);
        box(basket, 'steel', [0.14, 1.08, 0.14], [x, 0.59, offset]);
        cyl(basket, paint, 0.104, 0.23, [x, 1.13, offset], null, 8);
        tube(basket, 'steel', [x, 0.1, 0], [x, 1.05, offset], 0.039, 8);
      }
      box(basket, 'silver', [0.08, 0.08, 2.58], [x, 1.06, 0]);
    }
  }
}

export function cargo(utility = false, open = false) {
  const id = utility ? 'U-01' : 'D-01';
  const paint = utility ? 'teal' : 'orange';
  const ship = group(null, id);
  fuselage(ship, paint, id);
  base(ship, paint);
  for (const s of sides) {
    flap(ship, paint, s, true);
    flap(ship, paint, s, false);
    hatch(ship, s, open, paint);
  }
  box(ship, 'graphite', [0.17, 6.8, 0.26], [0, 33.4, 4.28]);
  if (open) loadingBay(ship, utility, paint);
  return ship;
}
