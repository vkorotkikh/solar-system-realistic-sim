import { DoubleSide, ExtrudeGeometry, Group, Mesh, Path, RingGeometry, Shape, Vector2 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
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
function compartment(ship, name, build, narrowBays = false) {
  const group = new Group();
  group.name = name;
  group.userData.interior = true;
  build(group);
  const finishes = new Map();
  for (const part of group.children) {
    // The two dorsal bays have narrower equipment rows. Keep the common
    // passage, lift and full-length couches clear of the sloping walls.
    if (narrowBays && part.position.y > 0) {
      const firstRow = Math.sign(part.position.x) * 6;
      part.position.x = firstRow + (part.position.x - firstRow) * .73;
      part.scale.x *= .73;
    }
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

function marines(g) {
  // Four squads on each deck. The couches recline across the thrust axis.
  // The aisles on the centreline lead directly from the lift to the boats.
  for (const z of layout.troopDecks) {
    for (const flank of sides) for (const face of sides) {
      block(g, 'black', flank * 11, face * 8, z + .05, 14.6, 11.5, .1);
      block(g, 'oxide', flank * 3.72, face * 8, z + .12, .21, 11.5, .08);
      block(g, 'cream', flank * 11, face * 2.4, z + .13, 14, .14, .07);
      block(g, 'plate', flank * 11, face * 2.4, z + 3.14, 14.6, .28, 1.05);
      block(g, 'lamp', flank * 11, face * 2.4, z + 2.65, 8, .3, .1);
      block(g, 'edge', flank * 18.95, face * 8, z + 1.5, 1.24, 11.6, 3);
      for (const a of [6, 9.5, 13, 16.5]) {
        const x = flank * a;
        block(g, 'slate', x, face * 7.8, z + .12, 2.74, 9.74, .04);
        block(g, 'plate', x, face * 13.54, z + 1.35, 3.16, 1.4, 2.68);
        block(g, 'oxide', x, face * 12.78, z + 1.8, 2.87, .14, .29);
        block(g, 'cream', x, face * 13.54, z + 2.72, 1.34, .26, .06);
        for (const b of [4.5, 7.8, 11.1]) {
          const y = face * b;
          block(g, 'steel', x, y, z + .45, 1.37, 2.45, .7);
          block(g, 'edge', x, y - face * .61, z + .9, 1.25, 1.22, .21);
          block(g, 'oxide', x, y + face * .56, z + 1.1, 1.25, 1.32, .27).rotation.x = face * .37;
          block(g, 'cream', x, y + face * 1.04, z + 1.43, .78, .34, .25).rotation.x = face * .37;
          for (const s of sides) {
            block(g, 'black', x + .32 * s, y + face * .34, z + 1.19, .14, .98, .08).rotation.x = face * .37;
          }
        }
      }
    }
  }
}

function quarters(g) {
  for (const z of layout.crewDecks) {
    for (const side of sides) for (const face of sides) {
      block(g, 'plate', side * 11.25, face * 8.1, z + .04, 16, 11.8, .08);
      for (const a of [6, 11.25, 16.5]) {
        const x = side * a;
        // A passage separates each pair of double bunks. The low inboard
        // rails keep the approaches to the lift clear.
        const wall = x - side * 2.55;
        for (const y of [4.65, 11.55]) {
          const h = a === 6 ? 1.04 : 3.64;
          block(g, 'cream', wall, face * y, z + h / 2, .17, 4.9, h);
          block(g, 'oxide', wall, face * y, z + h, .24, 4.9, .1);
        }
        block(g, 'black', x, face * 8.1, z + .12, 4.96, 1.86, .08);
        for (const b of [5.1, 11.1]) {
          const y = face * b;
          block(g, 'black', x, y + face * 1.23, z + 1.36, 1.22, .18, 2.72);
          block(g, 'black', x, y - face * 1.23, z + 1.36, 1.22, .18, 2.72);
          for (const h of [.48, 1.83]) {
            block(g, 'edge', x, y, z + h, 1.22, 2.34, .23);
            block(g, 'cream', x, y + face * .87, z + h + .17, .9, .5, .15);
          }
          block(g, 'slate', x + side * 1.83, y, z + 1.22, .91, 2.34, 2.44);
          block(g, 'lamp', x + side * 1.34, y, z + 2.05, .09, 1.8, .11);
        }
      }
    }
  }
}

function readyRooms(g) {
  // Briefing benches face the outboard displays. Equipment racks back
  // onto the common passage for the squad on the opposite side.
  for (const z of [126, 130]) {
    for (const side of sides) for (const face of sides) {
      const y = 8 * face;
      block(g, 'slate', 11.5 * side, y, z + .04, 15, 11.4, .08);
      block(g, 'black', 18.85 * side, y, z + 1.99, .68, 11.34, 3.52);
      for (const dy of [-3.5, 0, 3.5]) {
        block(g, 'lamp', 18.4 * side, y + dy, z + 2.15, .28, 3.16, 2.4);
      }
      for (const x of [8, 11, 14]) {
        block(g, 'steel', x * side, y, z + .42, .9, 8.4, .82);
        block(g, 'cream', x * side, y, z + .85, 1.18, 8.5, .12);
        block(g, 'oxide', (x - .54) * side, y, z + 1.24, .21, 8.5, .85);
      }
      for (let i = 0; i < 6; i++) {
        block(g, 'plate', 5 * side, y + (i - 2.5) * 1.84, z + 1.46, 1.65, 1.73, 2.92);
        block(g, 'oxide', 4.16 * side, y + (i - 2.5) * 1.84, z + 2.1, .11, 1.56, .48);
      }
    }
  }
}

function support(g) {
  for (const side of sides) for (const face of sides) {
    for (const a of [6, 10, 14, 18]) {
      const x = side * a;
      for (const b of [5, 11]) {
        const y = face * b;
        for (const z of [86, 90, 134, 138]) {
          block(g, 'plate', x, y, z + 1.52, 3.12, 4.7, 3.04);
          block(g, z < 94 ? 'edge' : 'oxide', x, y, z + 2.22, 3.2, 4.79, .42);
        }
        for (const z of [142, 146]) {
          block(g, 'slate', x, y, z + .55, 1.85, .68, 1.1);
          block(g, 'cream', x, y, z + 1.12, 3.06, 1.2, .16);
          for (const s of sides) block(g, 'oxide', x, y + s * 1.28, z + .32, 3, .58, .64);
        }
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
  compartment(ship, 'Dorsal services and air treatment', dorsalServices);
  compartment(ship, 'Hull framing and service lines', framing);
  compartment(ship, 'Pressure decks and lift', pressureHull);
  compartment(ship, 'Boarding locks', locks);
  compartment(ship, 'Troop decks · 48 couches each', marines, true);
  compartment(ship, 'Crew quarters · 48 berths each', quarters, true);
  compartment(ship, 'Ready rooms', readyRooms, true);
  compartment(ship, 'Stores and mess', support, true);
  compartment(ship, 'Flight control and avionics', operations);
}
