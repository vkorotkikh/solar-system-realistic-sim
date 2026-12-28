import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, SphereGeometry, TorusGeometry,
} from 'three';
import { axialScale, bay, bowTubes, collarZ, dock, forwardZ, launch, lengthM, lockY, lockZ, raisedY, raisedZ, ventralY, ventralZ, flankDriveX, smallTurrets } from './stations.mjs';

// Viewer only. Work in the same 463-unit space as the keel. Convert the flight
// model's tank and deck stations back to that space before scaling the ship.
const sides = [-1, 1];
const floor = i => (256 + i * 3.5) / axialScale;
// Decks of the transfer hulls in Pavonis's wings, and the floor that cargo rolls
// on from her collars to the keel.
const story = i => dock.aft + i * (dock.fore - dock.aft) / 5;
const cargoDeck = lockZ(false) - dock.tunnel;
const gold = 0xe9b76c, jade = 0x62ddbc, blue = 0x5aa6e1, copper = 0xe46945;
const iron = 0x536576, steel = 0x8d9daa, dark = 0x1d2c39, ivory = 0xe7e1ce;
const ice = 0x99efff, bronze = 0x965536, teal = 0x27776f;
const cube = new BoxGeometry();
const barrel = new CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2);
const riser = new CylinderGeometry(1, 1, 1, 20);
const sphere = new SphereGeometry(1, 32, 20);
const ring = new TorusGeometry(1, .065, 6, 24);

// One draw per primitive per selectable system, even for the 1,224 berths.
// Back faces reveal the inside of a vessel or beam intersected by the cut.
function assemble(parent, name, draw) {
  const pieces = new Map();
  function add(shape, color, x, y, z, w, h, d, angle = 0) {
    if (!pieces.has(shape)) pieces.set(shape, []);
    pieces.get(shape).push({ color, x, y, z, w, h, d, angle });
  }
  draw({
    box: (...args) => add(cube, ...args),
    can: (c, x, y, z, r, length) => add(barrel, c, x, y, z, r, r, length),
    shaft: (c, x, y, z, r, height) => add(riser, c, x, y, z, r, height, r),
    ball: (c, x, y, z, r, depth = r) => add(sphere, c, x, y, z, r, r, depth),
    hoop: (c, x, y, z, r) => add(ring, c, x, y, z, r, r, r),
  });
  const group = new Group();
  group.name = name;
  const paint = new MeshStandardMaterial({ side: DoubleSide, metalness: .21, roughness: .67 });
  const transform = new Matrix4(), tint = new Color();
  const scale = new Matrix4();
  for (const [shape, parts] of pieces) {
    const mesh = new InstancedMesh(shape, paint, parts.length);
    parts.forEach(({ color, x, y, z, w, h, d, angle }, i) => {
      transform.makeRotationZ(angle).multiply(scale.makeScale(w, h, d)).setPosition(x, y, z);
      mesh.setMatrixAt(i, transform);
      mesh.setColorAt(i, tint.setHex(color));
    });
    group.add(mesh);
  }
  parent.add(group);
  return group;
}

// A clear passage around the twin lift connects both cross-corridors. Deck
// plates stop at the lift trunk. The outer rails leave space for service runs.
function pressureShell({ box, can }) {
  const aft = floor(-9), end = floor(19), mid = (aft + end) / 2;
  for (const s of sides) {
    box(iron, s * 22.8, 0, mid, .4, 38, end - aft);
    box(iron, 0, s * 18.85, mid, 45.25, .4, end - aft);
    for (const t of sides) {
      can(steel, s * 24.8, t * 12, mid, 1.25, end - aft);
      can(copper, s * 24.8, t * 9.6, mid, .68, end - aft);
      can(iron, s * 13, t * 21, mid, 1.5, end - aft);
    }
    box(dark, s * 1.45, 0, mid, 2.84, 3.5, end - aft);
    box(steel, s * 2.86, 0, mid, .22, 3.6, end - aft);
  }
  for (let i = -9; i <= 19; i++) {
    const z = floor(i);
    for (const s of sides) {
      box(iron, s * 12.8, 0, z - .14, 19.6, 37.2, .28);
      box(iron, 0, s * 10.2, z - .14, 6, 16.8, .28);
      if (i === 19) continue;
      // Common service grilles, reserved walkways and shaft landings.
      box(dark, s * 25.1, 0, z - .55, 4.1, 33, .52);
      box(dark, 0, s * 21.3, z - .55, 40, 4, .52);
      box(dark, 0, s * 2.51, z + .03, 5.98, 1.34, .06);
      box(steel, 0, s * 3.09, z + .09, 5.98, .15, .12);
      box(steel, s * 2.87, 0, z + 2.74, .25, 3.6, .99);
      for (const t of sides) {
        box(steel, s * 1.45, t * 1.8, z + 1.15, 1.86, .14, 2.3);
        box(ice, s * 1.45, t * 1.8, z + 2.52, 1.86, .16, .17);
      }
    }
  }
}

function quarters({ box }) {
  // 16 twelve-person rooms and two six-person rooms on each of six decks.
  // Outer and inner rooms open onto the same corridor through 1.6 m doors.
  function cabin(x, y, z, face, small) {
    const w = small ? 5.3 : 7.8;
    const fit = (color, dx, dy, dz, a, b, c) => box(color, x + dx, y + face * dy, z + dz, a, b, c);
    fit(bronze, 0, 0, .035, w, 5.95, .07);
    fit(0xbd8551, 0, 0, .08, w - .5, 5.45, .03);
    fit(gold, 0, -3, 1.6, w, .16, 3.2);
    for (const s of sides) {
      fit(ivory, s * (w / 2 - .08), 0, 1.6, .16, 5.86, 3.2);
      fit(gold, s * (w / 4 + .4), 3, 1.6, w / 2 - .8, .18, 3.2);
      fit(dark, s * 1.31, -2.45, 1.14, .84, .77, 2.1);
      fit(ivory, s * 1.31, -2.03, 1.57, .55, .09, .21);
      const edge = s * (w / 2 - .81);
      for (const dy of small ? [1.15] : [-1.42, 1.42]) {
        fit(dark, edge, dy - 1.12, 1.44, 1.12, .12, 2.8);
        fit(iron, edge, dy + 1.12, 1.44, 1.12, .12, 2.8);
        for (const height of [.31, 1.26, 2.21]) {
          fit(0x54869c, edge, dy, height, 1.07, 2.15, .23);
          fit(ivory, edge, dy - .8, height + .14, .88, .42, .12);
        }
      }
    }
    fit(dark, 0, 3, 2.78, 1.6, .2, .84);
    fit(ice, 0, 3, 2.57, 1.36, .27, .13);
    fit(ivory, 0, -.64, .89, 1.7, .78, .14);
    fit(dark, -.29, -.82, 1.03, .68, .32, .07);
    fit(ice, -.29, -.82, 1.075, .59, .22, .03);
    fit(gold, 0, 2.66, .115, 1.62, .37, .04);
    fit(iron, 0, -.64, .46, .45, .53, .87);
    for (const dx of [-.58, .58]) fit(dark, dx, .18, .37, .51, .51, .55);
  }
  for (let i = 0; i < 6; i++) {
    const z = floor(i);
    for (const s of sides) {
      for (const x of [-16, -8, 8, 16]) {
        cabin(x, s * 6.35, z, s, false);
        cabin(x, s * 15.35, z, -s, false);
      }
      cabin(0, s * 15.35, z, -s, true);
      for (const dy of [9.84, 11.86]) {
        box(gold, 0, s * dy, z + .02, 41, .18, .04);
      }
      box(ivory, s * 21.3, 0, z + .02, .14, 35, .04);
      box(dark, 0, s * 6.35, z + .02, 7.57, 4.99, .04);
      box(iron, 0, s * 6.35, z + .07, 7.16, 4.64, .06);
      box(gold, s * 12.24, 0, z + .02, 15.53, .17, .04);
      // Benches and a pair of wash stations off each lift lobby.
      box(dark, 0, s * 6.35, z + .42, 1.34, 2.98, .71);
      box(gold, 0, s * 6.35, z + .84, 1.41, 3.08, .17);
      box(ivory, 0, s * 6.35, z + 1.2, .18, 3, .65);
      for (const t of sides) {
        box(steel, s * 3.11, t * 6.35, z + 1.48, 1.38, 3.77, 2.75);
        box(dark, s * 2.39, t * 6.35, z + 1.3, .19, 3.18, 1.1);
        box(ice, s * 2.28, t * 6.35, z + 1.6, .07, 2.79, .24);
        for (const x of [6, 10, 14, 18]) {
          box(dark, s * x, t * 1.89, z + .04, 3.72, 2.15, .08);
          box(iron, s * x, t * 1.89, z + .1, 3.49, 1.97, .06);
        }
      }
    }
  }
}

function mess({ box }) {
  for (let i = -3; i < 0; i++) {
    const z = floor(i);
    for (const s of sides) {
      box(gold, 0, 16 * s, z + 1.4, 39, 3.5, 2.8);
      box(dark, 0, 14.1 * s, z + 1.65, 38, .4, 1);
      for (const x of [-16, -8, 0, 8, 16]) {
        for (const y of [6 * s, 11 * s]) {
          box(bronze, x, y, z + .47, 3.6, .54, .94);
          box(ivory, x, y, z + .93, 4.8, 1.26, .17);
          for (const t of sides) box(gold, x, y + t * 1.13, z + .32, 4.5, .5, .6);
        }
      }
    }
  }
}

function operations({ box, can }) {
  for (let i = 6; i < 14; i++) {
    const z = floor(i);
    for (const s of sides) {
      for (const t of sides) {
        box(teal, s * 12.5, t * 9.7, z + .04, 16, 14, .08);
        box(jade, s * 4.7, t * 9.7, z + .1, .18, 14, .04);
        box(jade, s * 12.5, t * 2.88, z + .1, 16, .17, .04);
        box(steel, s * 20.8, t * 10.4, z + 1.55, .46, 12.6, 3.1);
        box(dark, s * 20.5, t * 10.4, z + 1.44, .34, 11.4, 1.6);
        for (const y of [6, 9, 12, 15]) {
          box(jade, s * 20.25, t * y, z + 1.44, .18, 2.48, 1.24);
        }
        box(jade, s * 13, t * 16.8, z + 1.47, 16, .23, 2.94);
        box(dark, s * 13, t * 16.58, z + 1.64, 14.5, .24, 1.89);
        for (const dx of [8, 13, 18]) {
          box(ice, s * dx, t * 16.4, z + 1.7, 4.22, .15, 1.26);
          for (const dy of [6, 12]) {
            const x = s * dx, y = t * dy;
            box(dark, x, y - t * .52, z + .11, 4.51, 4.38, .06);
            box(0x24505b, x, y - t * .52, z + .16, 4.34, 4.16, .05);
            box(dark, x, y, z + .56, 2.6, 1, .98);
            box(jade, x, y, z + 1.09, 2.8, 1.13, .18);
            box(ice, x, y + t * .43, z + 1.52, 2.36, .17, .8);
            box(dark, x, y - t * .1, z + 1.23, 2.23, .53, .13);
            box(blue, x, y - t * .1, z + 1.31, .98, .36, .08);
            box(iron, x, y - t * 1.18, z + .44, .96, 1, .77);
            box(dark, x, y - t * 1.57, z + 1, .94, .19, 1.26);
          }
        }
      }
      can(dark, 0, s * 9, z + .52, 2.86, 1.04);
      can(jade, 0, s * 9, z + 1.16, 2.5, .27);
      can(dark, 0, s * 9, z + 1.33, 2.17, .14);
      can(blue, 0, s * 9, z + 1.42, 1.88, .08);
      can(ice, 0, s * 9, z + 1.52, .7, .16);
      for (const angle of [0, 1, 2, 3, 4, 5]) {
        const a = angle * Math.PI / 3;
        box(steel, 3.24 * Math.cos(a), s * 9 + 3.24 * Math.sin(a), z + .59, .69, 1.73, 1.18, a);
      }
    }
  }
}

function stores({ box }) {
  for (let i = -9; i < 19; i++) {
    if (i >= -3 && i < 14) continue;
    const z = floor(i);
    for (const s of sides) {
      for (const x of [-17, -10, -3, 3, 10, 17]) {
        const y = s * 10;
        box(dark, x, y, z + 1.45, 3.8, 12, 2.9);
        for (let j = -2; j <= 2; j++) {
          box(i < 0 ? steel : teal, x, y + j * 2.34, z + 1.48, 4.2, 2.09, 2.53);
          box(i < 0 ? copper : jade, x, y + j * 2.34, z + 1.17, 4.32, 1.92, .28);
        }
      }
    }
  }
}

// Acheron's outboard pair burns from the same four tanks. A crossfeed runs in
// through each pylon, and the pumps for the radiator wings fill the casing.
function outerDrives({ can, hoop, box }) {
  for (const x of [-flankDriveX, flankDriveX]) {
    can(dark, x, 0, 38, 9, 34);
    for (let z = 24; z < 55; z += 5) {
      can(copper, x, 0, z, 11.5, 3.6);
      hoop(steel, x, 0, z, 11.6);
    }
    can(iron, x, 0, 82, 5.4, 52);
    for (const y of [-9, 9]) {
      can(blue, x, y, 82, 3, 48);
      for (let z = 60; z <= 104; z += 11) hoop(ivory, x, y, z, 3.15);
    }
    for (const y of [-3, 3]) box(blue, x*.62, y, 76, 26, 2.2, 3);
    can(steel, x, 0, 117, 8, 16);
  }
}

function drives({ can, hoop }) {
  // Same four equal cylindrical CO₂ tanks as the flight model. The heater
  // stacks sit aft of the tanks in the straight part of each drive casing.
  const scale = lengthM / 563;
  const rear = 69 * scale / axialScale, length = 64 * scale / axialScale;
  const radius = 14.2 * scale;
  for (const x of [-39, 39]) {
    for (const y of [-36, 36]) {
      can(blue, x, y, rear + length / 2, radius, length);
      // Annular baffles and a central standpipe inside the tank liner.
      for (let i = 1; i < 8; i++) {
        const z = rear + i * length / 8;
        can(0x3e88c2, x, y, z, radius - .2, .15);
        hoop(blue, x, y, z, 8);
      }
      can(steel, x, y, rear + length / 2, 2.55, length - 1);
      for (let i = 0; i <= 4; i++) {
        hoop(i % 2 ? steel : ivory, x, y, rear + i * length / 4, radius);
      }
      for (let j = 0; j < 8; j++) {
        const a = Math.PI * j / 4;
        can(steel, x + 13 * Math.cos(a), y + 13 * Math.sin(a), 81, .69, 89);
      }
      can(iron, x, y, 117, 8, 18);
      can(dark, x, y, 38, 9, 34);
      for (let z = 24; z < 55; z += 5) {
        can(copper, x, y, z, 11.5, 3.6);
        hoop(steel, x, y, z, 11.6);
      }
    }
  }
}

function reactor({ can, ball, hoop, box }) {
  // The spherical shield surrounds two coil cages and the axial chamber.
  ball(0x71392b, 0, 0, 67, 20.5);
  ball(copper, 0, 0, 67, 11.6);
  for (let i = -3; i <= 3; i++) {
    hoop(copper, 0, 0, 67 + i * 4.7, Math.sqrt(18.7 ** 2 - (i * 4.7) ** 2));
    hoop(steel, 0, 0, 67 + i * 3.5, Math.sqrt(13 ** 2 - (i * 3.5) ** 2));
  }
  can(0xfbc275, 0, 0, 67, 4.8, 54);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const x = Math.cos(a), y = Math.sin(a);
    box(iron, 21 * x, 21 * y, 67, 2.42, 2.6, 48, a);
    can(steel, 15.5 * x, 15.5 * y, 67, .54, 44);
    for (const s of sides) {
      box(copper, 13 * x, 13 * y, 67 + s * 21.5, 16, 2.7, 2.48, a);
    }
  }
}

// Two independent exchanger banks above and below the containment sphere.
// The open center aisles run past the pumps into the tapering forward bays.
function reactorService({ box, can, hoop }) {
  const roof = z => 38 - Math.max(0, z - 89) * 13 / 46;
  for (const side of sides) {
    box(iron, 0, side * 25.3, 87.5, 27.6, .6, 85);
    for (const z of [46, 67, 88, 100, 112, 124]) {
      const top = roof(z + .8);
      box(steel, 0, side * (top - .5), z, 27.6, 1, 1.5);
      for (const x of [-13.2, 13.2]) {
        box(iron, x, side * (25 + top) / 2, z, 1, top - 25, 1.32);
      }
    }
    for (const s of sides) {
      const x = s * 6.8, y = side * 31.4;
      can(steel, x, y, 67, 3.7, 33);
      can(iron, x, y, 67, 2.35, 39);
      for (const z of [52, 58, 64, 70, 76, 82]) hoop(copper, x, y, z, 3.79);
      for (const z of [55, 79]) box(dark, x, side * 27.1, z, 5.5, 3.2, 3);
      // Supply and return lines run outboard of the removable casings.
      for (const dy of [-2, 2]) {
        can(dy < 0 ? copper : steel, s * 11.65, y + dy, 70, .68, 47);
      }
      for (const z of [94, 104, 114, 124]) {
        const h = roof(z + 4) - 26.4;
        box(iron, x, side * (25.6 + h / 2), z, 10.4, h, 7.9);
        box(steel, x, side * (25.8 + h), z, 10.8, .44, 8);
        box(copper, s * 1.5, side * (25.6 + h / 2), z, .24, h * .55, 6.5);
      }
    }
  }
}

function coolant({ can, hoop, ball }) {
  for (const x of [-12, 12]) {
    for (const y of [-10, 10]) {
      for (const z of [117, 155]) {
        can(blue, x, y, z, 8.85, 27);
        for (const s of sides) {
          ball(blue, x, y, z + s * 13.5, 8.85, 4.3);
          hoop(ivory, x, y, z + s * 12, 8.97);
          hoop(iron, x, y, z + s * 4.1, 9.1);
        }
      }
      can(0x406999, x, y, 136, 3.43, 82);
    }
    for (const y of [-19, 19]) {
      can(copper, x / 2, y, 136, 1.02, 82);
      can(steel, x / 4, y, 136, .81, 82);
    }
  }
  can(iron, 0, 0, 136, 4.05, 82);
  for (let z = 100; z <= 172; z += 9) can(copper, 0, 0, z, 4.65, 2.4);
}

function transfer({ box, can }, heavy) {
  can(dark, 0, 0, 201, 4, 50);
  // The locks share a clear cross-passage beside the axial trunk. Flank frames
  // match the openings in the armor. On Pavonis its floor is level with the
  // tunnels in the wings, and it ends below the first pressure deck.
  const y = heavy ? 12 : lockY(heavy), z = heavy ? 210 : (cargoDeck + 227) / 2;
  const half = heavy ? 5.3 : z - cargoDeck + .2;
  box(steel, 0, y + 2.83, z, 55.8, .34, 2 * half - .4);
  // Missiles cross on a track of their own: into the wing roots on Acheron, and
  // under the trunk to the lifts in the transfer hulls on Pavonis.
  const track = heavy ? 0 : -y, start = heavy ? 3.6 : 0, end = heavy ? 34.4 : 32;
  for (const s of sides) {
    box(iron, 0, y, z + s * half, 55.8, 6, .4);
    box(steel, s * 15.15, y - 2.83, z, 25.5, .34, 2 * half - .4);
    // Openings 4.8 m wide join the trunk to the crossings.
    for (const t of heavy ? [1] : sides) {
      box(iron, s * 2.6, t * y / 2, z, .4, y - 6, 7);
      box(steel, 0, t * y / 2, z + s * 3.3, 4.8, y - 6, .4);
    }
    box(gold, 0, y + s * 2.12, z - half + .25, 55.8, .14, .1);
    for (const x of [20.5, 27.5]) {
      for (const t of sides) {
        box(copper, s * x, y + t * 2.42, z, .8, .5, 2 * half - .45);
        box(iron, s * x, y, z + t * (half - .5), .8, 4.4, .58);
      }
      box(ice, s * x, y, z + half - .86, .66, 2.12, .16);
    }
    for (const t of sides) {
      box(steel, s * (start + end) / 2, track + t * 2.4, z, end - start, .58, 9.6);
      box(copper, s * (start + end) / 2, track + t * 2, z, end - start, .24, 1.1);
    }
    box(iron, s * 15, track, z, 8.2, 3.8, 7.6);
    for (const d of [-2.8, 2.8]) box(bronze, s * 15, track, z + d, 8.5, 3.9, .52);
    for (let j = 0; j < 6; j++) {
      const shelf = 184 + 7.6 * j, beside = Math.abs(shelf + 2.5 - z) < 8;
      // Leave the crossings clear. Pavonis's shelves stand back from both.
      if (heavy && s > 0 && beside) continue;
      const back = !heavy && beside ? 1.4 : 0;
      for (const t of sides) {
        box(iron, t * 12, s * (15 + back), shelf - .4, 18, 11.5, .8);
        for (const x of [7, 13, 18]) {
          box(j % 2 ? bronze : steel, t * x, s * (14 + back), shelf + 2.48, 4.68, 7.9, 4.96);
          for (const d of [-2, 2]) box(copper, t * x, s * (14 + back) + d, shelf + 2.52, 4.88, .51, 5.1);
        }
      }
    }
  }
  const collar = collarZ(heavy);
  // On Acheron, pass between the coolant tanks above the axial conduit
  // and turn forward into the cargo bay behind the docking collar.
  if (heavy) {
    box(steel, 0, 8, (collar + 187) / 2, 5.9, 6, 187 - collar);
    box(steel, 0, 5, 187, 5.9, 12, 6);
    box(steel, 0, 15, collar, 5.9, 20, 9);
  } else {
    box(steel, 0, 12.5, collar, 5.9, 21, 9);
  }
  for (let h = 5; h < 24; h += 3) box(copper, 0, h, collar, 6, .8, 9.2);
}

// In each transfer hull five floors stack along the thrust, 4.4 m apart. The
// cargo tunnel stands on the second and takes the height of three. From the keel
// out come the lock, the missile lift, the sorting hall and the airlock.
function cargoDocks({ box, can, hoop, shaft }) {
  const y = lockY(false), middle = lockZ(false), roof = story(4), side = dock.tunnel + .4;
  const lock = [28.1, 39.2], hall = [39.6, 58], airlock = [58.6, 69.6];
  const span = (color, s, [x0, x1], [y0, y1], z, d) => box(color, s * (x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, d);
  const container = (color, x, h, z) => {
    box(color, x, h, z + 1.3, 12.19, 2.44, 2.59);
    for (const d of [-5.8, -2, 2, 5.8]) box(copper, x + d, h, z + 1.3, .4, 2.54, 2.69);
  };
  for (const s of sides) {
    // The lock passes over the crew's passage in the root spar.
    span(iron, s, lock, [y - 3, y + 3], cargoDeck - .2, .4);
    span(iron, s, lock, [y - 3, y + 3], 227.2, .4);
    for (const t of sides) {
      span(steel, s, [28.1, 32.7], [y + t * 2.83 - .17, y + t * 2.83 + .17], (cargoDeck + 227) / 2, 227 - cargoDeck);
      span(gold, s, [28.1, 57.4], [y + t * 1.05 - .07, y + t * 1.05 + .07], cargoDeck + .05, .1);
    }
    // One container at a time goes through to the magazine.
    box(iron, s * 13, y, cargoDeck + .4, 12.6, 2.5, .5);
    container(bronze, s * 13, y, cargoDeck + .65);

    // Floors of the hall. It is open on its upper side to the handling hatch.
    for (const [z, inner] of [[story(0) + .65, 10.4], [cargoDeck, 10.4], [story(2), -side], [story(3), -side], [roof + .3, 10.4]]) {
      span(iron, s, hall, [-11.6, inner], z - .15, .3);
    }
    for (const i of [2, 3]) span(gold, s, hall, [-side - .14, -side], story(i) + 1.1, .14);
    // Loads wait in racks. A few places stay empty for the next one.
    for (const [i, rows] of [[0, [-10.2,-7.5,-4.8,3.5,8.9]], [1, [-9.6]], [2, [-9.6]], [3, [-9.6]], [4, [-10.2,-4.8,3.5,6.2,8.9]]]) {
      const z = i ? story(i) + .5 : story(0) + .9;
      rows.forEach((row, k) => {
        container((i + k) % 2 ? bronze : steel, s * 48.6, row, z);
        for (const d of [-4, 4]) box(iron, s * 48.6 + d, row, z - .12, .6, 2.6, .3);
      });
    }

    // A flat rolls in from the collar with three containers abreast. A hoist
    // under the roof moves them to the lock's track, the racks or the hatch.
    span(iron, s, airlock, [-4.5, 4.5], cargoDeck - .25, .5);
    for (const t of sides) span(gold, s, [hall[0], airlock[1]], [t * 3 - .25, t * 3 + .25], cargoDeck + .12, .24);
    box(iron, s * 50, 0, cargoDeck + .6, 12.8, 8, .5);
    for (const row of [-2.56, 0, 2.56]) for (const k of [0, 1]) {
      container(row && k ? steel : ivory, s * 50, row, cargoDeck + .9 + k * 2.7);
    }
    for (const x of [42, 56]) span(steel, s, [x - .3, x + .3], [-6.8, 10.4], roof - .5, .7);
    span(iron, s, [41.4, 56.6], [6.8, 8], roof - 1.3, .8);
    box(copper, s * 50, y, roof - 2.2, 3, 2, 1);

    // The gate to the hall, the bottles that take the airlock's air, and the
    // housings of the four rams that run the collar out.
    for (const t of sides) {
      box(teal, s * 58.3, t * 3.45, middle, .5, 6.8, roof - cargoDeck);
      for (const d of [-4.4, 0, 4.4]) box(steel, s * 57.95, t * 3.6, middle + d, .3, 5.8, .5);
      box(ice, s * 57.98, t * .9, middle, .16, .16, 6);
      for (const i of [1, 2, 3]) {
        for (const x of [61.6, 65.4]) {
          can(blue, s * x, t * 9.9, story(i) + 2.2, 1.35, 3.3);
          hoop(ivory, s * x, t * 9.9, story(i) + 2.2, 1.4);
        }
        box(copper, s * 63.5, t * 9.9, story(i) + 1, .9, 2, 1.8);
      }
      for (const d of [-7.6, 7.6]) {
        box(steel, s * 64.4, t * 7.6, middle + d, 9.6, .9, .9);
        box(copper, s * 60, t * 7.6, middle + d, 1.6, 1.5, 1.5);
      }
    }
    // The lift along the frame ends at a hatch in the airlock's floor.
    for (const t of sides) span(iron, s, [57, 62], [t * 2.7 - .15, t * 2.7 + .15], 212.4, 3);
    span(dark, s, [58.8, 62], [-1.8, 1.8], cargoDeck + .05, .1);

    // Missiles ride from the magazine's track up to the floors in front. Their
    // lift passes below the lock.
    for (const x of [33.3, 38.7]) for (const h of [-10.7, -4.1]) box(steel, s * x, h, 222, .5, .5, 21.6);
    box(iron, s * 36, -y, cargoDeck + .3, 4.8, 6.4, .6);
    for (const x of [34.5, 37.5]) {
      can(ivory, s * x, -y, cargoDeck + 5.3, 1.3, 8.6);
      can(copper, s * x, -y, cargoDeck + 10.9, 1.1, 2.6);
    }
    // Landings with suit lockers join its shaft to the crew's passage. The watch
    // room above them runs the hoist and the cargo arms.
    for (let i = 0; i < 4; i++) {
      span(iron, s, [32.8, 39.2], [-3.7, 4.2], story(i) + .65, .3);
      for (const h of [-2.6, 3.1]) box(ivory, s * 37.6, h, story(i) + 1.9, 2.6, 1.6, 2.2);
      box(ice, s * 36, .2, story(i) + 4.1, 3, .3, .16);
    }
    span(teal, s, [32.8, 39.2], [-10.8, 10.8], roof + .45, .3);
    for (const h of [-8, -3, 3, 8]) {
      box(dark, s * 36, h, roof + 1.2, 4.6, 1.1, 1.2);
      box(jade, s * 36, h, roof + 1.9, 4.8, 1.2, .18);
    }

    // The duct's coolant and power pass under the hall and beside its racks.
    for (const [color, h, low] of [[copper, -.6, -9], [blue, .6, -10.3]]) {
      box(color, s * 41.4, h, 211.6, 3.4, .9, .9);
      shaft(color, s * 40.2, (h + low) / 2, 211.6, .45, h - low);
      can(color, s * 40.2, low, 222, .45, 21.6);
    }
  }
}

function framing({ box }, heavy) {
  // Deep transverse frames leave the clipped corners clear of the nacelles. The
  // one ahead of the magazine stands aft of Pavonis's locks.
  for (const z of [46, 93, 136, 176, heavy ? 226 : 212.7, 330]) {
    for (const s of sides) {
      box(steel, 0, s * 22.75, z, 38, 1.65, 1.98);
      box(iron, s * 26.65, 0, z, 1.5, 30.8, 2);
      for (const t of sides) box(steel, s * 22.7, t * 18.8, z, 1.62, 11.8, 2, s * t * Math.PI / 4);
    }
  }
  for (const s of sides) {
    for (const t of sides) {
      box(iron, s * 23.25, t * 17, 188, 2.3, 2.4, 288);
      // Tie the two service galleries to the frames around containment.
      for (const z of [46, 93]) box(steel, s * 12, t * 24.3, z, 3, 1.7, 1.8);
    }
  }
}

function wingBays({ box, can }) {
  // Two tiers of racks hold spare torpedoes for the bow.
  const length = bay.fore - bay.aft;
  const center = bay.aft + length / 2;
  for (const s of sides) {
    for (const t of sides) {
      for (const x of bay.columns) {
        const y = t * bay.row;
        can(iron, s * x, y, center, 2.37, length);
        for (let i = 0; i < 5; i++) {
          const z = bay.aft + (i + .5) * length / 5;
          can(steel, s * x, y, z, 2.6, 1.1);
          can(bronze, s * x, y, z + 1, 2.47, .85);
        }
      }
      box(steel, 40.25 * s, t * 5.6, center, 11.3, .5, length);
    }
  }
}

// Each of Pavonis's wings stores 84 missiles under its two launch bays. A
// shuttle on the handling floor carries them to the lift in either bay. Modules
// hang in the frame aft of the cargo dock. The port wing is turned over, and its
// launch bays and locks are not.
function missileStore({ box, can, hoop }) {
  const { aft, nose, bays, z: [z0, z1], store } = launch;
  for (const s of sides) {
    for (const [z, count] of store.banks) {
      for (let j = 0; j < count; j++) {
        const x = s*(store.x0 + j*store.pitch);
        for (const y of store.rows) {
          can(ivory, x, y, z-.6, 1.3, 8.6);
          can(copper, x, y, z+5.2, 1.1, 2.6);
        }
      }
    }
    for (const [x0, x1] of bays) {
      const x = s*(x0+x1)/2, z = (z0+z1)/2;
      box(steel, x, 7.4, z, x1-x0-1.4, .6, 16);
      for (const d of [-3.4, 3.4]) box(iron, x+d, 4.6, z, .6, 5, 14);
    }
    box(bronze, s*44.6, 2.4, 251, 28, .5, 5);
    box(copper, s*38, 3, 251, 5, .8, 6);
    box(steel, s*31, 3.4, (aft+nose)/2-4, 3, 4, nose-aft-14);
    // The passage through the root spar and the armored duct along the frame.
    can(jade, s*29.4, 0, 181, 1.9, 103.4);
    for (let z = 146.75; z < 210; z += 11.5) {
      for (const y of [-.6, .6]) can(y < 0 ? copper : blue, s*42.6, y, z, .5, 10.6);
    }
    // In the modules: a missile on a bench in the workshop, batteries, pumps for
    // both faces, spare parts and the rooms of the party on watch.
    can(ivory, s*51, 3.6, 146.6, 1.3, 8.2);
    box(iron, s*51, 1.6, 146.6, 5.6, 1, 8);
    for (const y of [-6.4, 6.4]) {
      box(bronze, s*59.4, y, 146.6, 5, 5.6, 6);
      can(copper, s*39.1, y, 169.75, 2.2, 7);
      hoop(iron, s*39.1, y, 169.75, 2.8);
      box(gold, s*39.1, y, 204.05, 9, 5.4, 6.8);
    }
    box(steel, s*39.1, -s*6.3, 158.25, 9, 5.4, 7.4);
    box(bronze, s*39.1, s*6.3, 181.25, 9, 5.4, 7.4);
  }
}

// One hoist serves each small turret from the ready room beneath it.
function smallFeeds({ shaft, box }) {
  const { y, z } = smallTurrets;
  for (const s of sides) {
    shaft(iron, 0, s*(y+20)/2, z, 3.3, y-20.6);
    shaft(copper, 0, s*(y+20)/2, z, 1.4, y-20.2);
    for (const x of [-7, 7]) box(bronze, x, s*22, z, 5, 3, 9);
  }
}

// A pair of hoists inside the rotating trunk. The reinforcement rings
// fit within the 7.1 m bearing, just below the lip of each mounting flange.
function turretFeed(shaft, z, base, deck) {
  const sign = Math.sign(deck - base);
  const height = Math.abs(deck - base) - .15;
  const y = base + sign * height / 2;
  shaft(iron, 0, y, z, 5.92, height);
  for (const x of [-3.6, 3.6]) shaft(copper, x, y, z, 1.7, height);
  for (let offset = 1; offset < height - 1; offset += 4.4) {
    shaft(steel, 0, base + sign * offset, z, 6.7, 1.14);
    shaft(copper, 0, base + sign * (offset + .76), z, 6.46, .31);
  }
}

function upperBattery({ box, can, shaft }) {
  // Local origin at the raised turret axis.
  turretFeed(shaft, 0, 24, raisedY);
  for (const s of sides) {
    can(iron, s * 8.6, 26.5, -30, 1.78, 114);
    for (let i = 0; i < 7; i++) {
      const z = -79 + 11 * i;
      const h = 3 + 2.5 * i;
      box(steel, s * 9, 25 + h / 2, z, 14, h, 1);
      box(iron, s * 7, 25 + h / 2, z - 5, 10.5, h - 1.36, 8.2);
      box(s < 0 ? blue : copper, s * 7, 24.8 + h, z - 4.9, 11, .97, 8.24);
    }
    for (const z of [13, 18, 23, 28, 33]) {
      const h = Math.min(15, 37 - z);
      box(iron, 8 * s, 28 + h / 2, z, 12, h, 4.13);
      box(steel, 7 * s, 28 + h, z, 11, .81, 4.5);
    }
  }
}

function weapons({ can, box, hoop, shaft }, heavy) {
  if (heavy) {
    // Two packs of four tubes. Each holds five torpedoes nose to tail, and the
    // loading bay on that side feeds all four.
    for (const x of bowTubes.columns) {
      for (const y of bowTubes.rows) {
        can(iron, x, y, 391.5, 2.1, 113);
        for (let z = 339; z <= 443; z += 13) hoop(copper, x, y, z, 2.2);
      }
    }
    turretFeed(shaft, forwardZ, 10, 30);
    turretFeed(shaft, ventralZ, -14, ventralY);
    for (const y of [17, -22]) {
      for (const x of [-17, -11, 11, 17]) {
        can(steel, x, y, 381, 2.4, 84);
        for (let z = 343; z < 422; z += 12) hoop(iron, x, y, z, 2.48);
      }
      for (const z of [376, 409]) {
        box(steel, 0, y, z, 14, 8, 14);
        for (const s of sides) box(dark, 0, y + s * 2.4, z, 15, 1.6, 13);
      }
    }
    for (const s of sides) {
      // Magazines under the eight small guns, and the gear in the shelf.
      for (const [x, y, z] of [[36, 11, 378], [31, 9.6, 441], [21, -23, 390], [21, -23, 412]]) box(bronze, s * x, y, z, 5, 5, 6);
      box(copper, s * 14, -10, 420, 9, 4.6, 40);
      box(iron, s * 14, -10, 370, 14, 4.6, 44);
      box(dark, s * 4.4, -10, 436, 5, 4.6, 16);
    }
  } else {
    for (const s of sides) {
      can(iron, s * 10, 8, 352, 3.38, 34);
      for (let z = 337; z <= 365; z += 4) hoop(copper, s * 10, 8, z, 3.55);
    }
    for (const x of [-12, -4, 4, 12]) {
      can(steel, x, -15, 374, 3.64, 75);
      for (let z = 338; z < 411; z += 7) hoop(iron, x, -15, z, 3.8);
    }
  }
}

export function makeInterior(shipName) {
  const heavy = shipName === 'Acheron';
  const interior = new Group();
  interior.name = shipName + ' interior';
  assemble(interior, 'Keel frames', parts => framing(parts, heavy));
  assemble(interior, 'Reactor and containment', reactor);
  assemble(interior, 'Reactor service galleries', reactorService);
  assemble(interior, 'Drive plant and CO₂ tanks', drives);
  if (heavy) assemble(interior, 'Outboard drives and wing pumps', outerDrives);
  assemble(interior, 'Coolant reservoirs', coolant);
  assemble(interior, 'Docking and cargo transfer', parts => transfer(parts, heavy));
  if (heavy) assemble(interior, 'Torpedo stores in the wings', wingBays);
  else assemble(interior, 'Wing missile stores and pods', missileStore);
  if (!heavy) assemble(interior, 'Cargo docks and missile lifts', cargoDocks);
  if (!heavy) assemble(interior, 'Turret feeds', smallFeeds);
  assemble(interior, 'Pressure decks and twin lifts', pressureShell);
  assemble(interior, 'Crew quarters · 204 berths per deck', quarters);
  assemble(interior, 'Galley and mess', mess);
  assemble(interior, 'Operations', operations);
  assemble(interior, 'Stores and equipment', stores);
  if (heavy) assemble(interior, 'Elevated turret trunk and cooling bus', upperBattery).position.z = raisedZ;
  assemble(interior, heavy ? 'Bow magazines and turret feeds' : 'Forward rail feeds', parts => weapons(parts, heavy));
  return interior;
}
