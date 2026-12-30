import * as T from 'three';
import { group, mesh, box, cyl, tube, cable, label } from './kit.mjs';

const R = 4.5, floor = 30, lintel = 36.8;
const halfDoor = 0.84, tileEdge = 1.30;
const sides = [-1, 1];
const across = [0, 0, Math.PI / 2];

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

function fuselage(root, paint, id) {
  const hull = group(root, 'Welded stainless tanks and payload fairing');
  const nose = [[R, lintel], [R, 39], [4.44, 40.8], [4.26, 42.6], [3.94, 44.4],
    [3.45, 46.2], [2.79, 48], [1.86, 49.85], [1.14, 50.99], [0.54, 51.71]];
  skin(hull, 'silver', [[R, 3.25], [R, floor]], -tileEdge, tileEdge);
  skin(hull, 'silver', nose, -tileEdge, tileEdge);
  skin(hull, 'graphite', [[0.54, 51.71], [0.32, 51.91], [0.12, 51.99], [0, 52]], 0, 2 * Math.PI);
  const shield = group(root, 'Windward ceramic heat shield');
  const tiles = skin(shield, 'tile', [[R, 3.25], ...nose], tileEdge, 2 * Math.PI - tileEdge);
  // Maintain tile pitch along the long tank and its much shorter nose sections.
  const { position, uv } = tiles.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, position.getY(i) / 3.2);
  for (const s of sides) {
    skin(hull, 'silver', [[R, floor], [R, lintel]], s * halfDoor, s * tileEdge);
    skin(shield, 'graphite', [[R, 3.25], ...nose].map(([r, y]) => [r + 0.025, y]),
      s * (tileEdge - 0.025), s * (tileEdge + 0.006));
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
        cyl(port, finish, r, 0.07, [0, 0, z], [Math.PI / 2, 0, 0], 16);
      }
      box(port, paint, [0.25, 0.08, 0.06], [0, 0, 4.64]);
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
    { depth: 0.25, bevelSegments: 2, bevelSize: 0.09, bevelThickness: 0.1 });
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
    cable(leg, 'black', [[0, 6.74, 4.76], [0, 6.15, 5.58], [0, 3.58, 6.37], [0, 3, 6.15]], 0.058);
    for (const s of sides) {
      tube(leg, 'steel', [s * 0.31, 0.56, 7.05], [s * 1.15, 3.78, 4.21], 0.13);
      tube(leg, 'silver', [s * 0.31, 0.56, 7.05], [s * 0.75, 2.25, 5.56], 0.17);
      cyl(leg, paint, 0.2, 0.14, [s * 0.62, 6.62, 4.82], across, 12);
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
  }
}

function pallet(parent, utility, paint, pos, tier) {
  const rack = group(parent, 'Removable rail pallet', pos);
  box(rack, 'steel', [2.98, 0.11, 2.24], [0, 0.06, 0]);
  const count = utility ? 4 : 3;
  const pitch = 2.88 / count;
  for (let i = 0; i < count; i++) {
    const x = pitch * (i + 0.5 - count / 2);
    const finish = [paint, 'white', 'blue', 'foil'][(tier + i) % 4];
    box(rack, finish, [pitch - 0.04, 1.36, 2.1], [x, 0.82, 0], 0.07);
    box(rack, 'graphite', [pitch * 0.61, 0.16, 0.034], [x, 1.16, 1.06]);
    box(rack, 'silver', [pitch * 0.4, 0.061, 0.05], [x, 1.16, 1.07]);
    box(rack, 'white', [pitch * 0.45, 0.18, 0.03], [x, 0.49, 1.065]);
    box(rack, 'steel', [0.073, 1.46, 2.17], [x - pitch * 0.36, 0.84, 0]);
  }
  box(rack, 'graphite', [2.95, 0.095, 0.075], [0, 0.82, 1.11]);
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
      const empty = s > 0 && i === 0;
      pallet(lane, utility, paint, [0, y + 0.07, empty ? -1.15 : 1.15], i);
    }
    box(lane, 'graphite', [3.07, 0.86, 4.6], [0, 6.17, 0]);
    box(lane, 'light', [2.26, 0.05, 0.1], [0, 5.8, 2.35]);
    label(lane, s < 0 ? '01' : '02', 0.67, 0.43, [0, 6.19, 2.31], null, '#fff');
    if (s < 0) {
      for (const x of [-1.48, 1.48]) {
        box(lane, 'titanium', [0.21, 0.28, 4.78], [x, 6.44, 0.15]);
        cyl(lane, paint, 0.22, 0.16, [x, 6.19, 2.52], across, 12);
      }
      continue;
    }
    const basket = group(bay, 'Guided lift and pallet', [1.62, liftY, 6.38]);
    box(basket, 'steel', [3.19, 0.24, 2.64], [0, 0, 0], 0.05);
    box(basket, paint, [3.16, 0.12, 0.08], [0, 0, 1.33]);
    pallet(basket, utility, paint, [0, 0.12, 0], 0);
    for (const x of [-1.48, 1.48]) {
      box(lane, 'titanium', [0.21, 0.28, 5.71], [x, 6.44, 4.9]);
      box(lane, 'silver', [0.16, 0.18, 4.64], [x, 6.24, 5.5]);
      for (const z of [5.14, 7.62]) {
        cyl(lane, paint, 0.22, 0.16, [x, 6.05, z], across, 12);
        tube(bay, 'graphite', [x + 1.62, liftY, z], [x + 1.62, 36.05, z], 0.031, 6);
        box(lane, 'amber', [0.16, 0.12, 0.14], [x, 6.4, z + 0.15]);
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
