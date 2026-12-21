import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';

const sides = [-1, 1];

// Build across the hull. In this frame +Z runs outboard and +X points aft.
// Every armor panel follows both the sweep and the taper of the spars.
const leading = r => 276.5 + (60-r)*1.75;
const trailing = r => 250 - (60-r)*.5;
const height = r => 6 + (60-r)*.21;
const section = (r, y, h, inset, c) =>
  [r, -(leading(r)+trailing(r))/2, y, (leading(r)-trailing(r))/2-inset, h, c];

// Lift-out magazine covers sit inboard of the four launch cells.
function magazines(span, s) {
  const lid = (finish, z, width, start, end, offset, h) =>
    loft(span, finish, [start, end].map(r => [r, -z, s*(height(r)+offset), width, h, .13]));
  lid('black', 273.25, 11.7, 35.7, 46.5, .06, .23);
  for (const z of [265, 270.5, 276, 281.5]) {
    lid('steel', z, 2.58, 36, 46.15, .39, .31);
    lid('cream', z, 2.31, 37, 38.14, .64, .18);
    lid('slate', z, 1.94, 39, 45.37, .68, .21);
    for (const r of [40, 41.4, 42.8, 44.2]) lid('plate', z, 1.69, r, r+.52, .9, .17);
  }
}

function structure(span) {
  // Stop the central web seven metres behind the launcher rims. Continue
  // the leading and trailing spars all the way to the clipped tip.
  loft(span, 'black', [27, 51].map(r => section(r, 0, height(r)-1, 1.8, 1)));
  for (const s of sides) {
    const edge = r => s > 0 ? -leading(r) : -trailing(r);
    loft(span, 'steel', [27, 60].map(r => [r, edge(r)+s*1.35, 0, 1.25, 4.7, .68]));
    loft(span, 'slate', [30, 59].map(r => [r, edge(r)+s*.22, 0, .48, 2.2, .32]));
    for (const r of [32, 37, 42, 47, 52, 57]) {
      loft(span, r === 32 || r === 57 ? 'oxide' : 'plate',
        [r, r+1.16].map(at => [at, edge(at)+s*.36, 0, 1.01, 4.5, .56]));
      if (r < 57) {
        loft(span, 'black', [r+1.42, r+4.74].map(at => [at, edge(at)-s*.24, 0, .24, 1.32, .15]));
        loft(span, r === 37 || r === 52 ? 'lamp' : 'steel',
          [r+2, r+4.1].map(at => [at, edge(at)-s*.48, 0, .14, .24, .1]));
      }
    }

    // Continuous backing under individually removable upper and lower plates.
    const skin = (finish, start, end, rim, inset, base = 3.41) => {
      loft(span, finish, [start, end].map(r => {
        const h = (height(r)+rim-base)/2;
        return section(r, s*(base+h), h, inset, .9);
      }));
    };
    skin('slate', 27, 60, -.58, .25, 2.9);
    skin('steel', 27, 33.2, 1.14, -.31);
    skin('oxide', 33.4, 34.9, .64, -.19);
    for (const r of [35.2, 41.4, 47.6, 53.8]) {
      skin('plate', r, r+5.91, 0, 0);
      // Swept ceramic stripe, split at the panel joints.
      loft(span, r === 41.4 ? 'cream' : 'oxide', [r, r+5.91].map(at =>
        [at, -leading(at)+5.3, s*height(at), 3.55, .22, .14]));
      loft(span, 'steel', [r+.21, r+5.7].map(at =>
        [at, -trailing(at)-4, s*height(at), 2.3, .38, .21]));
    }
    magazines(span, s);

    // Two flared roots transfer the load into the existing shoulder frames.
    for (const [root, tip] of [[248, 256], [316, 294]]) {
      const rib = (r, z, w, h) => [r, -z, s*height(r), w, h, .8];
      loft(span, 'steel', [rib(28,root,7,3.4), rib(34,root,6,2.7), rib(46,tip,3,.91)]);
      loft(span, 'black', [[31,-root,s*15,3.8,.68,.47], [34,-root,s*14.25,3.8,.68,.47]]);
      for (const d of [-2, 0, 2]) block(span, 'edge', -root+d, s*15.36, 32.1, .68, .54, 2.1);
    }
  }
}

// A turned profile can continue down the inside wall to leave a real opening.
function turn(parent, finish, x, y, profile, segments = 16) {
  const points = profile.map(([r,z]) => new Vector2(r,z));
  const part = new Mesh(new LatheGeometry(points, segments).rotateX(Math.PI/2), material(finish));
  part.position.set(x, y, 0);
  parent.add(part);
}

function launchers(span) {
  for (const z of [255, 260.5, 266, 271.5]) {
    turn(span, 'steel', -z, 0, [[2.3,50.8], [2.3,56.7], [2.61,57], [2.61,57.7]]);
    turn(span, 'edge', -z, 0, [[2.61,57.7], [2.4,58], [1.96,58]]);
    turn(span, 'black', -z, 0, [[1.96,58], [1.8,57.46], [1.8,50.9]]);
    for (const s of sides) {
      block(span, 'oxide', -z, s*3.28, 59.71, 5.16, .74, .72);
      block(span, 'hot', -z, s*3.31, 60.1, 1.11, .22, .16);
    }
  }
  for (const z of [251.35, 275.15]) {
    block(span, 'steel', -z, 0, 59.8, 1.55, 8.2, .74);
    block(span, 'lamp', -z, 0, 60.18, .34, 3.67, .17);
  }
}

// A pair of six-barrel point-defense cannons covers each tip. Their
// parked bearings are canted outboard to clear either bow.
function pointDefense(wing, side) {
  const mount = new Group();
  mount.position.set(52, side*8, 266);
  mount.rotation.set(0, .35, side < 0 ? Math.PI : 0, 'YXZ');
  wing.add(mount);
  const ring = (finish, y, h, r, top = r) =>
    drum(mount, finish, 0, y, 0, r, h, 16, top).rotation.x = -Math.PI/2;
  ring('steel', -.19, 2.5, 4.77, 3.92);
  ring('oxide', 1.1, .32, 3.89);
  ring('black', 1.38, .38, 3.25);
  ring('plate', 1.73, .46, 3.56, 3.3);

  const head = new Group();
  head.position.y = 3.68;
  mount.add(head);
  loft(head, 'plate', [
    [-2.8, 0, 0, .86, .86, .35], [-1.82, 0, 0, 1.4, 1.38, .5],
    [1.42, 0, 0, 1.4, 1.38, .5], [2.24, 0, 0, 1, 1, .42],
  ]);
  for (const s of sides) {
    // Elevation forks, trunnion caps and ammunition feeds.
    block(head, 'steel', s*1.76, -.96, 0, .74, 1.74, 2.9);
    drum(head, 'black', s*1.74, 0, 0, 1.04, 1.2, 12).rotation.y = Math.PI/2;
    drum(head, 'oxide', s*2.36, 0, 0, .69, .14, 12).rotation.y = Math.PI/2;
    loft(head, 'slate', [[-2.53, s*1.72, .03, .64, .95, .28], [-1, s*1.72, .03, .64, .95, .28]]);
    for (const z of [-2.19, -1.78, -1.37]) block(head, 'edge', s*2.37, .05, z, .13, 1.08, .14);
  }
  block(head, 'black', 0, 1.44, .18, 1.32, .68, 1.77);
  block(head, 'lamp', 0, 1.47, 1.08, .72, .17, .12);
  drum(head, 'black', 0, 0, 2.31, .88, .58, 12);
  for (let i = 0; i < 6; i++) {
    const angle = i*Math.PI/3;
    const x = .48*Math.cos(angle), y = .48*Math.sin(angle);
    turn(head, 'edge', x, y, [[.16,2.55], [.16,6.43], [.21,6.5], [.21,6.86], [.12,6.86]], 8);
    turn(head, 'black', x, y, [[.12,6.86], [.12,6.19]], 8);
  }
  for (const z of [3.7, 6.1]) drum(head, 'steel', 0, 0, z, .71, .24, 12);
}

export function addWings(ship) {
  const wing = new Group();
  wing.name = 'Starboard wing';
  const span = new Group();
  span.rotation.y = Math.PI/2;
  wing.add(span);
  structure(span);
  launchers(span);
  for (const side of sides) pointDefense(wing, side);

  const port = wing.clone();
  port.name = 'Port wing';
  port.rotation.z = Math.PI;
  ship.add(port, wing);
}
