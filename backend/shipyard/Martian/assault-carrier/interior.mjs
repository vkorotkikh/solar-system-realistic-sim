import { DoubleSide, ExtrudeGeometry, Group, Mesh, Path, RingGeometry, Shape, Vector2 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { marines, quarters } from './habitation.mjs';
import { training } from './training.mjs';
import { commons } from './commons.mjs';
import { support } from './support.mjs';
import { angle, flankPoint, podSlot, podT } from './section.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];

// Inner faces in deck coordinates, shared with the cabin lining. Leave a
// service gap between the bevels and the outer armor at both shoulders.
const halfWidth = 19.68, halfHeight = 14.57, topWidth = 16.2, wall = .32;
const knuckle = halfHeight - (halfWidth - topWidth) / Math.tan(angle);
export const pressureRoom = [
  [-halfWidth, -halfHeight], [halfWidth, -halfHeight],
  [halfWidth, knuckle], [topWidth, halfHeight],
  [-topWidth, halfHeight], [-halfWidth, knuckle],
].map(([x, y]) => new Vector2(x, y));

function ring(group, finish, x, y, z, inner, outer) {
  const mesh = new Mesh(new RingGeometry(inner, outer, 32), material(finish));
  mesh.position.set(x, y, z);
  group.add(mesh);
}

// A cut exposes both faces of a floor or pressure shell. Keep the cabin
// finishes separate so the exterior stays single-sided and weathered.
function compartment(ship, name, build) {
  const group = new Group();
  group.name = name;
  group.userData.interior = true;
  build(group);
  const finishes = new Map();
  for (const part of group.children) {
    const source = part.material;
    if (!finishes.has(source)) {
      const paint = source.clone();
      paint.name = 'Interior · ' + source.name;
      paint.side = DoubleSide;
      finishes.set(source, paint);
    }
    part.material = finishes.get(source);
  }
  ship.add(group);
}

function tankage(g) {
  const { tankAftM: aft, tankLengthM: length, tankRadiusM: radius, tankAxes } = layout;
  const mid = aft + length / 2;
  const liner = material('edge').clone();
  liner.name = 'CO₂ liner';
  liner.color.setHex(0x4f9cbd);
  for (const [x, y] of tankAxes) {
    drum(g, 'edge', x, y, mid, radius, length, 32).material = liner;
    // The transverse slice exposes the standpipe and annular baffles.
    drum(g, 'slate', x, y, mid, .8, length, 12);
    for (let i = 0; i <= 4; i++) {
      const z = aft + i * length / 4;
      drum(g, 'steel', x, y, z, radius + .13, .6, 32, radius + .13, true);
      if (i > 0 && i < 4) ring(g, 'edge', x, y, z, radius * .7, radius);
    }
    for (const sign of sides) {
      const line = x + Math.sign(x) * 7.35;
      drum(g, sign > 0 ? 'oxide' : 'edge', line, y + sign, mid, .65, length + 2, 10);
      for (const z of [aft, aft + length]) {
        block(g, 'steel', x, y + sign * 5.3, z, 12.1, 2.1, .58);
      }
    }
  }
  // Central power trunk and clamped ribs between the four pressure vessels.
  drum(g, 'black', 0, 0, mid, 5.1, length + 3.5);
  drum(g, 'edge', 0, 0, mid, 2.6, length + 3.5);
  for (let i = 0; i < 7; i++) {
    const z = aft + (i + .5) * length / 7;
    drum(g, 'oxide', 0, 0, z, 5.48, 1.9);
    drum(g, 'hot', 0, 0, z, 5.5, .16);
    for (const side of sides) block(g, 'steel', side * 12, 0, z, 13, 1.4, 1.15);
  }
}

// Keep the fusion fuel in independent insulated vessels in the unoccupied
// service spaces, outboard of the four CO₂ tanks and clear of their risers.
// Amber end bands distinguish these vessels in the transverse cutaway.
function reactorFuel(g) {
  const mid = layout.tankAftM + layout.tankLengthM / 2;
  for (const side of sides) for (const face of sides) {
    const x = side * 20, y = face * 3.6;
    drum(g, 'slate', x, y, mid, 1.78, 17, 24, 1.78, true);
    drum(g, 'oxide', x, y, mid, 1.45, 17, 24);
    for (const dz of [-8, -4, 0, 4, 8]) {
      ring(g, 'steel', x, y, mid + dz, 1.45, 1.8);
      drum(g, 'edge', x, y, mid + dz, 1.86, .25, 24, 1.86, true);
      block(g, 'plate', x, y / 4, mid + dz, .54, 1.84, .32);
    }
    for (const end of sides) {
      const z = mid + end * 8.5;
      drum(g, 'steel', x, y, z, 1.76, .28, 24);
      drum(g, 'hot', x, y, z + end * .2, 1.42, .14, 24, 1.42, true);
      drum(g, 'slate', x, y, z + end * .42, 1.24, .74, 24);
      drum(g, 'edge', x, y, z + end * .92, .6, .32, 12);
    }
    drum(g, 'oxide', x, y, mid - 12, .26, 5, 12);
  }
}

function framing(g) {
  // The pressure hull bears on saddles at the chines. Feed and return lines
  // run outside the quarters, clear of the radial pod transfer passages.
  for (const side of sides) {
    for (const [x, y, pitch] of [[21.75, 5, .75], [23, -10.55, 1], [13.6, -16.8, 1]]) {
      for (const i of sides) {
        drum(g, i < 0 ? 'oxide' : 'edge', (x + i * pitch) * side, y, 129, .73, 86, 12);
      }
    }
    for (const z of [86, 94, 106, 118, 130, 142, 154, 166, 171]) {
      block(g, 'plate', side * 22, 3.55, z, 4, .97, .88);
      block(g, 'plate', side * 23.1, -9.05, z, 6.2, .97, .88);
      block(g, 'slate', side * 12.45, -16.94, z, 15.6, 4.1, .88);
      block(g, 'edge', side * 21.73, -14.77, z, 5.72, .83, .88, side * 1.01);
      block(g, 'steel', side * 21.45, 7.2, z, 3.9, .73, .88, -side * (Math.PI / 2 - angle));
    }
  }
}

function pressureHull(g) {
  const start = 86, end = 172;
  const mid = (start + end) / 2;
  for (const [i, a] of pressureRoom.entries()) {
    const b = pressureRoom[(i + 1) % pressureRoom.length];
    const along = b.clone().sub(a).normalize();
    const center = a.clone().lerp(b, .5).addScaledVector(new Vector2(along.y, -along.x), wall / 2);
    block(g, 'plate', center.x, center.y, mid, a.distanceTo(b) + wall, wall, end - start, along.angle());
  }
  for (const side of sides) {
    // Paired vertical guides and one car berthed at the middle assault lock.
    block(g, 'slate', side * 1.86, 0, mid, .28, 3.8, end - start);
    for (const face of sides) {
      block(g, 'edge', side * 1.65, face * 1.45, mid, .14, .22, end - start);
    }
    block(g, 'oxide', side * 1.36, 0, 107.6, .28, 3, 3.2);
  }
  for (const z of [106.1, 109.1]) block(g, 'oxide', 0, 0, z, 3, 3.1, .2);

  // The lift passes through a 4 × 4 m opening. Each station denotes the
  // walking surface, with the structure below it toward the engines.
  const floor = new Shape(pressureRoom);
  floor.holes.push(new Path([[-2,-2], [-2,2], [2,2], [2,-2]].map(([x,y]) => new Vector2(x,y))));
  const slab = new ExtrudeGeometry(floor, { depth: .24, bevelEnabled: false });
  const decks = [86, 90, ...layout.troopDecks, 126, 130, 134, 138, 142, 146, ...layout.crewDecks, 158, 165, 172];
  for (const z of decks) {
    const deck = new Mesh(slab, material('steel'));
    deck.position.z = z - .24;
    g.add(deck);
    if (z === end) continue;
    for (const side of sides) {
      block(g, 'black', 0, side * 1.97, z + 3.1, 3.72, .2, 1.2);
      block(g, 'lamp', 0, side * 1.97, z + 2.64, 2.6, .34, .16);
      for (const face of sides) {
        block(g, 'oxide', side * 1.45, face * 8.28, z + .03, .14, 12.56, .06);
        block(g, 'edge', side * 10.85, face * 1.6, z + .03, 17.66, .12, .06);
      }
    }
  }
  block(g, 'slate', 0, 0, end - .12, 4, 4, .24);
  block(g, 'slate', 0, 0, start - .12, 4, 4, .24);
}

function dorsalServices(g) {
  // The crown carries long distribution lines above the pressure hull.
  // The inboard filters, like the tanks, can be seen in both section planes.
  const scrubber = material('plate').clone();
  scrubber.name = 'Air treatment';
  scrubber.color.setHex(0x388881);
  for (const side of sides) {
    const x = 4.6 * side;
    block(g, 'slate', x, 18.8, 120, 8.6, .5, 120);
    for (const y of [20, 28.2]) {
      drum(g, 'edge', x, y, 120, .9, 120, 12);
      drum(g, 'oxide', x - 2.4 * side, y, 120, .56, 120, 10);
    }
    for (let z = 60; z <= 180; z += 12) {
      block(g, 'steel', x, 24.1, z, 5.3, 10.1, .47);
      if (z === 180) break;
      if (z >= 84 && z < 156) {
        drum(g, 'plate', x, 24.1, z + 6, 2.91, 11.45, 16).material = scrubber;
        for (const t of [1.1, 5.9, 10.9]) drum(g, 'edge', x, 24.1, z + t, 3.12, .42, 16, 3.12, true);
      } else {
        block(g, 'black', x, 24.1, z + 6, 7.56, 5.84, 11.46);
        for (let t = 1; t < 12; t += 2) {
          block(g, 'plate', side * .71, 24.1, z + t, .71, 5.62, 1.65);
          block(g, z < 84 ? 'hot' : 'lamp', side * .3, 25.25, z + t, .18, 1.02, .18);
        }
      }
    }
  }
}

function locks(g) {
  // Three boarding tunnels lined up with the bellows of the ventral cradles.
  for (const z of layout.dropshipStations) {
    drum(g, 'edge', 0, -17.25, z, 1.9, 5.5, 16, 1.9, true).rotation.x = Math.PI / 2;
    for (const y of [-15, -19]) {
      drum(g, 'oxide', 0, y, z, 2, .57, 16, 2, true).rotation.x = Math.PI / 2;
    }
    block(g, 'black', 0, -14.5, z - .2, 3.15, .2, 3.36);
    block(g, 'lamp', 0, -14.5, z + 1.3, 2.76, .28, .12);
  }
  for (const side of sides) {
    // Terminate flush at the recessed pod seats. The inboard end of a
    // round lock is cut obliquely where it meets the vertical bulkhead.
    const [x, y] = flankPoint(side, podT, -podSlot.depth);
    const run = (Math.abs(x) - halfWidth - wall) / Math.cos(angle);
    for (const z of layout.podStations) {
      const tunnel = drum(g, 'slate', x, y, z, 3.05, run, 20);
      tunnel.rotation.set(0, side * Math.PI / 2, side * angle, 'ZYX');
      const p = tunnel.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setZ(i, p.getZ(i) < 0 ? -run + p.getY(i) * Math.tan(angle) : 0);
      }
      tunnel.geometry.computeVertexNormals();
      for (const back of [.41, 3, 5.6]) {
        const [u, v] = flankPoint(side, podT, -podSlot.depth - back);
        drum(g, back === 3 ? 'oxide' : 'edge', u, v, z, 3.24, .42, 20, 3.24, true).rotation.copy(tunnel.rotation);
      }
    }
  }
}

function operations(g) {
  for (const side of sides) {
    // Twin situation tables forward of the crew spaces, with a dais and
    // three ranks of flight consoles flanking each table.
    const y = side * 8;
    drum(g, 'plate', 0, y, 158.6, 3.5, 1.2);
    drum(g, 'edge', 0, y, 159.3, 3.65, .22);
    drum(g, 'black', 0, y, 159.48, 3.3, .16);
    for (const r of [1, 2, 3]) ring(g, 'lamp', 0, y, 159.57, r - .06, r);
    for (const a of [0, Math.PI / 2]) block(g, 'edge', 0, y, 159.585, 6.4, .08, .015, a);
    for (const flank of sides) {
      for (const b of [4.5, 8.5, 12.5]) {
        block(g, 'plate', (side > 0 ? 9.9 : 11) * flank, b * side, 158.05, side > 0 ? 12.2 : 14.6, 3.65, .1);
      }
      for (const x of (side > 0 ? [6, 10.1, 14.2] : [6, 11, 16])) for (const b of [4.5, 8.5, 12.5]) {
        const a = x * flank, station = b * side;
        block(g, 'black', a, station, 158.63, 3.45, 1.13, 1.26);
        block(g, 'edge', a, station, 159.29, 3.62, 1.26, .17);
        block(g, 'black', a, station - side * .14, 159.42, 2.78, .66, .09);
        block(g, 'lamp', a, station - side * .14, 159.48, 1.64, .22, .05);
        block(g, 'slate', a, station + side * .5, 160.01, 3.52, .27, 1.26);
        block(g, 'lamp', a, station + side * .34, 160.02, 3.1, .11, .86);
        block(g, 'oxide', a, station - side * 1.32, 158.45, 1.18, 1.1, .9);
        block(g, 'slate', a, station - side * 1.78, 159.19, 1.18, .24, 1.66);
      }
      for (const x of [5, 11, 16.9]) {
        const a = x * flank;
        drum(g, 'slate', a, y, 168.29, 2.45, 6.58, 12);
        for (const z of [166, 168, 170]) drum(g, 'edge', a, y, z, 2.67, .41, 12, 2.67, true);
      }
    }
  }
}

export function addInterior(ship) {
  compartment(ship, 'CO₂ tanks and power trunk', tankage);
  compartment(ship, 'Deuterium · reactor fuel', reactorFuel);
  compartment(ship, 'Dorsal services and air treatment', dorsalServices);
  compartment(ship, 'Hull framing and service lines', framing);
  compartment(ship, 'Pressure decks and lift', pressureHull);
  compartment(ship, 'Boarding locks', locks);
  compartment(ship, 'Troop decks · 48 couches and bunks each', marines);
  compartment(ship, 'Crew quarters · 24 twin cabins each', quarters);
  compartment(ship, 'Training and briefing', training);
  compartment(ship, 'Recreation and mess', commons);
  compartment(ship, 'Medical, services and engineering', support);
  compartment(ship, 'Flight control and avionics', operations);
}
