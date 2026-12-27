import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DataTexture, Euler, ExtrudeGeometry, Group,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, RingGeometry, Shape, ShapeGeometry, SRGBColorSpace, Vector2, Vector3, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arsia } from '../vehicles';
import { bridge, hatch, operations } from './cic';
import { addCicStations } from './cicStations';
import { addVault } from './cicVault';
import { addPod } from './cicPods';
import { addWalks } from './cicWalks';
import { endWalls, overheadClearance, serviceFloor } from './cicHall';
import { approachY, commandLevels, commandOffset, isCommandDeck } from './commandLayout';
import { addRooms } from './squareRooms';
import type { Obstacle } from './crew';

const height = 3.34, sector = Math.PI / 4, half = sector / 2;
const apothem = 22, railLimit = 21.61, cornerScale = 1 / Math.cos(half);
const black = 0x131920, graphite = 0x303945, steel = 0x54606c, ash = 0x82909c;
const silver = 0xc2cacc, oxide = 0x9e3529, amber = 0xf69243, lamp = 0xfff2d8;
const sides = [-1, 1];

// One atlas per deck. Labels are optional so the same geometry can be built headlessly.
function signage() {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.font = 'bold 82px sans-serif';
  context.fillStyle = '#fff5e5';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const signs: PlaneGeometry[] = [];
  const slots = new Map<string, number>();
  return {
    add(text: string, w: number, h: number, x: number, y: number, z: number, angle: number, facing: number) {
      const slot = slots.get(text) ?? slots.size;
      const u = slot % 4, v = Math.floor(slot / 4);
      if (!slots.has(text)) {
        slots.set(text, slot);
        context.fillText(text, u * 256 + 128, v * 128 + 68, 230);
      }
      const plane = new PlaneGeometry(w, h).rotateX(Math.PI / 2).rotateZ(facing * Math.PI / 2)
        .translate(x, y, z).rotateZ(angle);
      const uv = plane.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i)) / 4, 1 - (v + 1 - uv.getY(i)) / 8);
      signs.push(plane);
    },
    attach(root: Group) {
      if (!signs.length) return;
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      root.add(new Mesh(mergeGeometries(signs), new MeshBasicMaterial({ map, alphaTest: .35, toneMapped: false })));
    },
  };
}

// A single repeating sheet finish. Dark rebates, brushed grain and edge highlights
// give the recessed panels some relief even without shadows in the cutaway view.
export function sheet() {
  const data = new Uint8Array(256 * 256 * 4);
  let seed = 1;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let y = 0; y < 256; y++) {
    const grain = noise() * 13;
    for (let x = 0; x < 256; x++) {
      const d = Math.min(x, y, 255 - x, 255 - y);
      const light = 157 + Math.min(1, d / 34) * 44 + noise() * 38 + grain;
      const level = d === 0 ? 60 : d === 1 ? 252 : d < 6 ? 124 : light;
      const i = (256 * y + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = level;
      data[i + 3] = 255;
    }
  }
  const map = new DataTexture(data, 256, 256);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Unit panel, normal to X. The bevels also catch the inspection lamp at grazing angles.
function panel() {
  const shape = new Shape();
  shape.moveTo(-.4, -.5);
  for (const [x, y] of [[.4,-.5],[.5,-.4],[.5,.4],[.4,.5],[-.4,.5],[-.5,.4],[-.5,-.4]]) shape.lineTo(x, y);
  const geometry = new ExtrudeGeometry(shape, { depth: .96, bevelThickness: .02, bevelSize: .014, bevelSegments: 1 })
    .center().rotateY(Math.PI / 2).scale(1, 1 / 1.028, 1 / 1.028);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getY(i) + .5, position.getZ(i) + .5);
  return geometry;
}

// Keep the repeated trim, lights and pressure panels to a few draw calls per layer.
function layer(root: Group, obstacles: Obstacle[], map: DataTexture, labels?: ReturnType<typeof signage>) {
  type Kind = 'box' | 'panel' | 'rail' | 'light';
  const parts: Record<Kind, { matrix: Matrix4; tint: number }[]> = { box: [], panel: [], rail: [], light: [] };
  function at(angle: number, offsetY = 0) {
    const c = Math.cos(angle), s = Math.sin(angle);
    function primitive(kind: Kind) {
      return (x: number, y: number, z: number, dx: number, dy: number, dz: number, tint: number, tilt = 0, turn = 0) => {
        const matrix = new Matrix4().makeRotationFromEuler(new Euler(tilt, 0, angle + turn, 'ZYX'));
        matrix.scale(new Vector3(dx, dy, dz)).setPosition(c * x - s * (y + offsetY), s * x + c * (y + offsetY), z);
        parts[kind].push({ matrix, tint });
      };
    }
    return {
      box: primitive('box'), panel: primitive('panel'), light: primitive('light'), rail: primitive('rail'),
      wall(x: number, y: number, dx: number, dy: number, minZ?: number) {
        obstacles.push({ x: c * x - s * (y + offsetY), y: s * x + c * (y + offsetY), hx: dx / 2, hy: dy / 2, angle, minZ });
      },
      sign(text: string, w: number, h: number, x: number, y: number, z: number, facing: number) {
        labels?.add(text, w, h, x, y + offsetY, z, angle, facing);
      },
    };
  }

  function finish() {
    const metal = new MeshStandardMaterial({ map, metalness: .17, roughness: .58 });
    function batch(kind: Kind, geometry: BufferGeometry) {
      const objects = parts[kind];
      const material = kind === 'light' ? new MeshBasicMaterial({ toneMapped: false }) : metal;
      const mesh = new InstancedMesh(geometry, material, objects.length);
      const color = new Color();
      objects.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.setHex(tint));
      });
      root.add(mesh);
    }
    batch('box', new BoxGeometry());
    if (parts.panel.length) batch('panel', panel());
    if (parts.rail.length) batch('rail', new CylinderGeometry(.5, .5, 1, 8));
    batch('light', new BoxGeometry());
    labels?.attach(root);
  }
  return { at, finish };
}
export type Station = ReturnType<ReturnType<typeof layer>['at']>;

function floor(root: Group, sheet: DataTexture) {
  const map = sheet.clone();
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(32, 32);
  const radius = apothem * cornerScale;
  const slab = new Mesh(new CylinderGeometry(radius, radius, .16, 8, 1, false, half).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ map, color: 0x424b55 }));
  slab.position.z = -.08;
  root.add(slab);
  const ring = (inner: number, outer: number, z: number, color: number, perimeter = false) => {
    // Unwrap one row of deck plates around the lift lobby or the eight flats.
    const geometry = perimeter
      ? new RingGeometry(inner * cornerScale, outer * cornerScale, 8, 1, half)
      : new RingGeometry(inner, outer, 128);
    const segments = geometry.parameters.thetaSegments, tiles = perimeter ? 128 : 32;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const arc = (i % (segments + 1)) / segments;
      uv.setXY(i, arc * tiles / map.repeat.x, i <= segments ? 0 : 1 / map.repeat.y);
    }
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, map }));
    mesh.position.z = z;
    root.add(mesh);
  };
  ring(4.1, 5.65, .012, graphite);
  ring(20.4, 21.78, .015, graphite, true);
  ring(5.48, 5.56, .016, amber);
  ring(20.4, 20.53, .02, amber, true);
}

function enclosure(root: Group, ceiling: Group) {
  const outline = (a: number) => new Shape(Array.from({ length: 8 }, (_, i) =>
    new Vector2(a, a * Math.tan(half)).rotateAround(new Vector2(), i * sector)));
  const liner = new Mesh(new ShapeGeometry(outline(apothem)).rotateX(Math.PI),
    new MeshStandardMaterial({ color: 0x232d38 }));
  liner.position.z = height;
  ceiling.add(liner);
  // One continuous wall avoids gaps and overlapping caps at the mitres.
  const shell = outline(apothem);
  shell.holes.push(outline(apothem - .16));
  root.add(new Mesh(new ExtrudeGeometry(shell, { depth: height, bevelEnabled: false }),
    new MeshStandardMaterial({ color: black })));
}

function catwalk({ box, light }: Station) {
  box(13.05, 0, .008, 14.7, 2.23, .016, black);
  for (let i = 0; i < 14; i++) {
    const x = 6.225 + i * 1.05;
    box(x, 0, .018, 1.026, 1.57, .016, i % 3 ? steel : 0x626e79);
    for (const side of sides) {
      box(x, 1.055 * side, .02, 1.02, .07, .012, oxide);
      const y = .904 * side;
      const lit = i % 3 === 1;
      if (lit) light(x, y, .021, .91, .153, .01, lamp);
      for (let j = -4; j <= 4; j++) box(x + j * .104, y, .027, .046, .18, .01, lit ? graphite : steel);
    }
  }
}

function passage({ wall, box, panel, light, rail, sign }: Station, x: number, gap: number, id: string, room?: string, low = false) {
  const end = x * Math.tan(half);
  const width = end - gap;
  box(x, 0, .025, .59, gap * 2, .03, ash);
  for (const edge of sides) box(x + edge * .21, 0, .044, .042, gap * 2, .009, amber);
  // Low gravity allows a crew member to float above the walking clearance.
  wall(x, 0, .54, gap * 2, 2.34);
  box(x, 0, 2.92, .27, 2 * gap, .84, black);
  box(x, 0, 2.465, .39, 2 * gap, .15, ash);
  box(x, 0, 2.4, .42, 2 * gap - .36, .085, black);
  light(x, 0, 2.35, .17, 2 * gap - .59, .018, lamp);
  for (const s of sides) {
    const y = s * (gap + width / 2);
    wall(x, y, .54, width);
    box(x, y, height / 2, .17, width - .02, height, black);
    panel(x, y, 1.67, .23, width - .08, 2.91, steel);
    box(x, y, .43, .245, width - .09, .32, oxide);
    box(x, y, 2.99, .24, width, .21, graphite);
    // Chamfered lintel, gasket and projecting jamb.
    wall(x, s * (gap - .19), .54, .38, 2.02);
    box(x, s * (gap + .15), 1.325, .48, .26, 2.65, ash);
    box(x, s * (gap + .105), 1.23, .496, .121, 2.46, graphite);
    box(x, s * (gap + .026), 1.18, .519, .052, 2.36, silver);
    box(x, s * (gap - .132), 2.295, .528, .57, .204, ash, -s * Math.PI / 4);
    box(x, s * (gap - .129), 2.295, .536, .54, .119, graphite, -s * Math.PI / 4);
    light(x, s * (gap + .108), 1.42, .503, .043, 1.4, lamp);
    box(x, s * (gap + .166), .31, .525, .32, .51, oxide);

    const center = s * (gap + (width + .32) / 2);
    panel(x, center, 1.72, .25, width - .54, 1.87, graphite);
    panel(x, center, 1.77, .27, width - .69, 1.57, steel);
    box(x, center, 2.3, .28, width - .86, .065, ash);
    const label = s < 0 ? room?.toUpperCase() : 'LIFTS';
    const span = Math.min(width - .8, 2.08);
    // The inward face names the room. On the way back the marker leads to the lifts.
    for (const face of sides) {
      if (face === s && label) {
        const length = Math.min(span, .165 * label.length);
        panel(x + face * .152, center, 1.83, .044, span, .486, graphite);
        sign(label, length, Math.min(.415, 2.73 * length / label.length), x + face * .18, center, 1.83, face);
        box(x + face * .177, center, 1.517, .025, span * .69, .039, oxide);
      } else {
        for (let j = 0; j < 5; j++) box(x + face * .139, center, 1.4 + j * .076, .025, span * .81, .038, black);
      }
      rail(x + face * .24, center, 1.02, .057, width - .68, .057, silver);
      for (const tip of sides) box(x + face * .19, center + tip * (width - .8) / 2, 1.02, .14, .07, .07, black);
    }
    panel(x, s * (gap + .356), 1.47, .39, .17, .39, black);
    light(x, s * (gap + .356), 1.56, .396, .093, .028, 0x92edff);
  }
  const labelZ = low ? 2.665 : 2.79;
  panel(x, 0, labelZ + .01, .38, gap * 2 + .48, low ? .32 : .61, oxide);
  panel(x, 0, labelZ, .39, 1.25, low ? .27 : .47, black);
  for (const face of sides) sign(id, 1.12, low ? .25 : .43, x + face * .198, 0, labelZ, face);
}

function partition({ box, wall, rail, light }: Station) {
  const start = 6.7, length = 20.2 * cornerScale - start, width = length / 7;
  wall(start + length / 2, 0, length, .37);
  box(start + length / 2, 0, height / 2, length, .16, height, black);
  for (let i = 0; i < 7; i++) {
    const x = start + (i + .5) * width;
    box(x, 0, 1.6, width - .06, .2, 2.84, steel);
    box(x, 0, 1.42, width - .23, .223, 1.86, graphite);
    box(x, 0, 1.62, width - .34, .235, 1.32, i % 2 ? steel : 0x475260);
    box(x, 0, .71, width - .06, .24, .31, oxide);
    box(x, 0, 2.65, width - .23, .224, .25, black);
    light(x, 0, 2.66, width - .56, .229, .078, lamp);
    box(x, 0, 3.15, width - .04, .26, .33, ash);
    for (const s of sides) {
      rail(x - .916, s * .161, 1.55, .043, 1.07, .043, silver, Math.PI / 2);
      for (const z of [1.05, 2.05]) box(x - .916, s * .14, z, .062, .079, .06, black);
    }
  }
}

function hullPanel({ box, panel, wall, rail, light, sign }: Station, width: number, ladder: boolean, id?: string) {
  panel(21.808, 0, 1.66, .089, width - .047, 3.1, steel);
  box(21.756, 0, .6, .043, width - .047, .34, oxide);
  box(21.766, 0, 2.87, .065, width - .09, .25, black);
  light(21.72, 0, 2.87, .042, width - .38, .078, lamp);
  if (ladder) {
    wall(21.61, 0, .21, .86);
    panel(21.72, 0, 1.53, .096, 1.09, 2.5, black);
    for (const s of sides) {
      rail(21.55, s * .37, 1.57, .076, 3.14, .076, silver, Math.PI / 2);
      for (const z of [.18, 1.51, 2.92]) box(21.655, s * .37, z, .26, .12, .13, oxide);
    }
    for (let i = 1; i <= 9; i++) rail(21.55, 0, .313 * i, .053, .75, .053, i % 3 ? ash : amber);
    return;
  }
  rail(21.65, 0, 1, .062, width - .18, .062, silver);
  for (const s of sides) box(21.703, s * .83, 1, .14, .076, .08, black);
  if (id) {
    panel(21.74, 0, 1.87, .089, 1.74, 1.38, graphite);
    panel(21.68, 0, 1.87, .058, 1.56, 1.22, oxide);
    sign(id, 1.36, .75, 21.64, 0, 1.86, -1);
  } else {
    panel(21.746, 0, 1.87, .07, 1.91, 1.52, graphite);
    for (const s of sides) panel(21.691, s * .459, 1.88, .07, .88, 1.31, steel);
    for (let i = 0; i < 4; i++) box(21.65, 0, 1.42 + .069 * i, .017, 1.45, .029, black);
  }
}

function lift({ box, panel, wall, rail, light, sign }: Station, deck: string, car?: string) {
  wall(1.64, 0, 3.28, 2.57);
  box(3.04, 0, height / 2, .13, 2.56, height, graphite);
  panel(3.11, 0, 1.55, .08, 2.46, 2.92, steel);
  const labelZ = deck === 'D17' ? 2.664 : 2.86;
  box(3.105, 0, labelZ + .01, .13, 2.5, .4, oxide);
  if (car) {
    // The twin lift car roofs are visible through the cutaway.
    box(1.32, 0, 3.214, 2.4, 3.24, .15, steel);
    box(1.32, 0, 3.29, 1.64, 2.41, .024, black);
    for (let j = -6; j <= 6; j++) box(1.32, j * .17, 3.311, 1.5, .079, .04, ash);
    for (const s of sides) box(1.32 + s, 0, 3.302, .12, 3.04, .056, oxide);
    panel(3.154, 0, 1.28, .105, 2.13, 2.55, black);
    for (const s of sides) {
      box(3.21, s * .47, 1.167, .05, .922, 2.326, ash);
      panel(3.239, s * .49, 1.17, .03, .755, 1.99, steel);
      box(3.264, s * .108, 1.18, .026, .062, 2.25, oxide);
      light(3.226, s * .995, 1.22, .043, .052, 1.961, lamp);
    }
    panel(3.28, -.47, 1.35, .08, .3, .62, black);
    light(3.325, -.47, 1.52, .016, .205, .078, 0x92edff);
    for (const z of [1.18, 1.34]) box(3.33, -.47, z, .03, .121, .093, silver);
    box(3.409, 0, .024, .42, 1.93, .035, ash);
    for (const s of sides) box(3.409 + .084 * s, 0, .043, .039, 1.92, .012, black);
    sign('LIFT ' + car, 1.36, deck === 'D17' ? .3 : .431, 3.18, 0, labelZ, 1);
  } else {
    panel(3.18, 0, 1.89, .08, 2.13, 1.34, graphite);
    sign(deck, 1.84, 1.04, 3.225, 0, 1.9, 1);
    wall(3.43, 0, .33, 2.03);
    rail(3.55, 0, 1, .069, 2, .069, silver);
    for (const s of sides) {
      rail(3.55, s * .939, .5, .063, 1, .063, silver, Math.PI / 2);
      box(3.55, s * .939, .116, .108, .108, .23, oxide);
    }
  }
}

function overhead({ box, light }: Station) {
  for (const s of sides) box(13.12, s * 1.27, 3.302, 15.24, .52, .068, graphite);
  for (let i = 0; i < 7; i++) {
    const x = 6.67 + i * 2.16;
    box(x, 0, 3.29, 2.08, 1.64, .079, steel);
    for (const s of sides) {
      box(x, s * 1.27, 3.264, 2.04, .38, .039, black);
      light(x, s * 1.27, 3.239, 1.8, .194, .022, lamp);
    }
  }
  box(4.68, 0, 3.291, 1.35, 1.21, .086, black);
  for (const s of sides) light(4.68, s * .27, 3.239, .94, .22, .021, lamp);
}

// The sump below the CIC is half a metre lower than the rest of D16.
// Recess the lights flush with the liner so a floating crew member can
// still use all 2.84 metres of clearance under this part of the deck.
function sumpLiner({ box, light, wall }: Station) {
  const z = height - .5, width = 24 - 6.34, depth = 23.3;
  const x = commandOffset + 6.34 + width / 2;
  wall(x, 0, width, depth, z);
  box(x, 0, z + .252, width, depth, .496, black);
  const dx = width / 10, dy = depth / 14;
  for (let i = 0; i < 10; i++) for (let j = 0; j < 14; j++) {
    const cx = x + (i - 4.5) * dx, cy = (j - 6.5) * dy;
    box(cx, cy, z + .022, dx - .023, dy - .023, .04, graphite);
    if (j % 3 === 1) light(cx, cy, z + .008, dx - .23, .16, .016, lamp);
  }
}

/** Metres in the shipyard's XY plane. +Z points to the bow and the finished floor is at zero. */
export function createDeck(number: number, rooms?: readonly string[]) {
  if (!Number.isInteger(number) || number < 1 || number > 32) throw new RangeError(arsia.name + ' has decks 1 through 32');
  const root = new Group(), ceiling = new Group();
  const obstacles: Obstacle[] = [];
  const deck = 'D' + String(number).padStart(2, '0');
  root.name = deck;
  ceiling.name = 'Overhead';
  ceiling.visible = false;
  root.add(ceiling);
  const map = sheet();
  if (isCommandDeck(number)) {
    commandBlock(root, ceiling, obstacles, map, number, rooms);
    return { root, ceiling, obstacles };
  }
  floor(root, map);
  enclosure(root, ceiling);
  const structure = layer(root, obstacles, map, signage()), roof = layer(ceiling, obstacles, map);
  const cap = new Mesh(new CylinderGeometry(3.33, 3.33, 3.15, 8).rotateX(Math.PI / 2).rotateZ(half),
    new MeshStandardMaterial({ color: black }));
  cap.position.z = 3.15 / 2;
  root.add(cap);

  const low = number === 17;
  if (low) sumpLiner(roof.at(0));
  const span = 2 * apothem * Math.tan(half);
  const width = 2 * railLimit * Math.tan(half) / 9;
  for (let i = 0; i < 8; i++) {
    const a = i * sector;
    const radial = structure.at(a);
    const id = deck + ' / ' + 'ABCDEFGH'[i];
    lift(radial, deck, i === 0 ? 'A' : i === 4 ? 'B' : undefined);
    passage(radial, 6.34, .85, id, rooms?.[i], low);
    passage(radial, 13.175, 1, id, rooms?.[i], low);
    partition(structure.at(a + half));
    catwalk(radial);
    // Fit the nine panels to the shorter span at the rails, with the sign on axis.
    radial.wall((apothem + railLimit) / 2, 0, apothem - railLimit, span);
    for (let j = -4; j <= 4; j++) hullPanel(structure.at(a, j * width), width, j === -4, j === 0 ? id : undefined);
    overhead(roof.at(a));
  }
  structure.finish();
  roof.finish();
  return { root, ceiling, obstacles };
}

// Keep the active floor at Z=0 for crew physics. In walk mode all levels are
// present. Removing the overhead for the plan reveals only this level's rooms.
function commandBlock(root: Group, ceiling: Group, obstacles: Obstacle[], map: DataTexture,
  number: number, rooms: readonly string[] = []) {
  const active = new Group();
  root.add(active);
  active.position.x = ceiling.position.x = commandOffset;
  const hall = new Group();
  hall.position.z = (number - 16) * 3.5;
  ceiling.add(hall);
  const enclosure = layer(hall, [], map);
  addVault(enclosure.at(0));
  endWalls(enclosure.at(0));
  serviceFloor(enclosure.at(0));
  enclosure.finish();

  for (const deck of [14, 15, 16] as const) {
    const current = number === deck;
    const level = new Group(), lid = new Group();
    level.name = commandLevels[deck].room;
    level.position.z = lid.position.z = (number - deck) * 3.5;
    (current ? active : ceiling).add(level);
    ceiling.add(lid);
    const solids = current ? obstacles : [];
    const body = layer(level, solids, map, signage());
    const top = layer(lid, solids, map);
    const p = body.at(0), roof = top.at(0), entry = body.at(0, approachY(deck));
    if (current) {
      addRooms(p, roof, deck, rooms);
      overheadClearance(p, deck);
    } else {
      // Close the pressure doors on the two inactive levels behind their hatches.
      entry.box(5.75, 0, 1.67, .14, 3.2, 3.34, black);
      for (const s of sides) {
        entry.panel(5.84, s * .54, 1.16, .1, 1.04, 2.28, steel);
        entry.box(6, s * 1.15, 1.2, .66, .12, 2.4, graphite);
        entry.light(5.91, s * .875, 1.32, .052, .03, 1.35, silver);
      }
      entry.box(6, 0, -.08, .68, 2.3, .16, steel);
    }
    addWalks(p, deck);
    if (deck === 16) {
      bridge(p, level);
      operations(p, roof);
      addCicStations(level, solids);
    } else {
      hatch(entry, 6.34, 1, 2.63, commandLevels[deck].plate);
      if (deck === 15) addPod(p, roof, deck);
    }
    body.finish();
    top.finish();
  }
  for (const solid of obstacles) solid.x += commandOffset;
}
