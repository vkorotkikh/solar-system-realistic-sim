import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DataTexture, Euler, ExtrudeGeometry, Group,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry,
  RepeatWrapping, Shape, ShapeGeometry, SRGBColorSpace, Vector2, Vector3, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arsia } from '../vehicles';
import { cornerX, cornerY, innerRow, partitionStart } from './aisle';
import { hatch, operations } from './cic';
import { addCicStations } from './cicStations';
import { addVault, addHallSides } from './cicVault';
import { addPod } from './cicPods';
import { addWalks, walkFootprints } from './cicWalks';
import { crossLanding, overheadClearance, serviceFloor, sumpFootprints } from './cicHall';
import { approachY, commandLevels, commandOffset, hallStart, hallEnd, hallHalfWidth, isCommandDeck } from './commandLayout';
import { lowerRoom } from './commandRooms';
import type { Obstacle } from './crew';
import { liftDepth, liftDoorX, liftWidth, liftX } from './lifts';
import { deckHalf, dividerEnd, faceHalfSpan, faceRadius, outerHatch, pressureOutline } from './pressure';
import { addReceivingRoom, addReceivingView } from './receivingRoom';

const height = 3.34, sector = Math.PI / 4, half = sector / 2;
const railInset = .39, laneStart = deckHalf - 1.6, laneEnd = deckHalf - .22;
const stripeEnd = laneStart + .13, liftBypass = 2.2, landing = liftDoorX - .45;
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
  type Kind = 'box' | 'panel' | 'rail' | 'light' | 'disk' | 'hex';
  const parts: Record<Kind, { matrix: Matrix4; tint: number }[]> = {
    box: [], panel: [], rail: [], light: [], disk: [], hex: [],
  };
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
      box: primitive('box'), panel: primitive('panel'), rail: primitive('rail'),
      light: primitive('light'), disk: primitive('disk'), hex: primitive('hex'),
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
    const lit = new MeshBasicMaterial({ toneMapped: false });
    function batch(kind: Kind, geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial = metal) {
      const objects = parts[kind];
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
    if (parts.disk.length) batch('disk', new CylinderGeometry(.5, .5, 1, 40).rotateX(Math.PI / 2), lit);
    if (parts.hex.length) batch('hex', new CylinderGeometry(.5, .5, 1, 6).rotateZ(Math.PI / 2), lit);
    batch('light', new BoxGeometry(), lit);
    labels?.attach(root);
  }
  return { at, finish };
}
export type Station = ReturnType<ReturnType<typeof layer>['at']>;

function outline(radius = deckHalf) {
  return new Shape(pressureOutline(radius).map(([x, y]) => new Vector2(x, y)));
}

function deckPlate() {
  const plate = outline();
  for (const s of sides) {
    const front = s * liftDoorX, back = s * (liftDoorX + liftDepth), y = liftWidth / 2;
    plate.holes.push(new Path([
      new Vector2(front, -y), new Vector2(back, -y), new Vector2(back, y), new Vector2(front, y),
    ]));
  }
  return plate;
}

function floor(root: Group, sheet: DataTexture) {
  const map = sheet.clone();
  map.wrapS = map.wrapT = RepeatWrapping;
  // Both the slab and the aisle use ship coordinates as UVs, in 1.5 m plates.
  map.repeat.set(1 / 1.5, 1 / 1.5);
  const slab = new Mesh(new ExtrudeGeometry(deckPlate(), { depth: .16, bevelEnabled: false }),
    new MeshStandardMaterial({ map, color: 0x424b55 }));
  slab.position.z = -.16;
  root.add(slab);
  // Two continuous runs between the shafts. Each offset preserves the width
  // of the lane through both mitres of every short diagonal face.
  const perimeter = (outer: number, stop: number, z: number, color: number) => {
    const arc = (a: number) => [
      [a, stop], ...pressureOutline(a).slice(0, 4), [-a, stop],
    ];
    const path = [...arc(outer), ...arc(laneStart).reverse()];
    const geometry = new ShapeGeometry(sides.map(s => new Shape(path.map(([x, y]) => new Vector2(x, s * y)))));
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, map }));
    mesh.position.z = z;
    root.add(mesh);
  };
  perimeter(laneEnd, liftWidth / 2, .015, graphite);
  perimeter(stripeEnd, liftBypass, .02, amber);
}

function enclosure(root: Group, ceiling: Group, low: boolean) {
  // On D17 the command hall's pressure floor replaces this part of the liner.
  const top = deckPlate();
  if (low) {
    const x0 = commandOffset + hallStart, x1 = commandOffset + hallEnd;
    top.holes.push(new Path([
      new Vector2(x0, -hallHalfWidth), new Vector2(x1, -hallHalfWidth),
      new Vector2(x1, hallHalfWidth), new Vector2(x0, hallHalfWidth),
    ]));
  }
  const liner = new Mesh(new ShapeGeometry(top).rotateX(Math.PI),
    new MeshStandardMaterial({ color: 0x232d38 }));
  liner.position.z = height;
  ceiling.add(liner);
  // One continuous wall avoids gaps and overlapping caps at the mitres.
  const shell = outline();
  shell.holes.push(outline(deckHalf - .16));
  root.add(new Mesh(new ExtrudeGeometry(shell, { depth: height, bevelEnabled: false }),
    new MeshStandardMaterial({ color: black })));
}

function catwalk({ box, light }: Station, end: number, hasLift: boolean) {
  if (hasLift) {
    // Only mark the two lift approaches, leaving the centre free of raised sills.
    for (const s of sides) for (const x of [6.28, 6.66]) {
      box(x, s * .145, .032, .46, .075, .012, amber, 0, -s * Math.PI / 4);
    }
    // Lead the marked perimeter aisle around the inward face of the lift.
    const start = landing - .045, corner = liftBypass - .045;
    for (const s of sides) {
      box((start + stripeEnd) / 2, s * liftBypass, .022, stripeEnd - start, .09, .008, amber);
      box(landing, s * (corner - .5), .022, .09, 1, .008, amber);
    }
  }
  const start = 5.7, length = end - start;
  const tiles = Math.round(length / 1.05), pitch = length / tiles;
  box(start + length / 2, 0, .008, length, 2.23, .016, black);
  for (let i = 0; i < tiles; i++) {
    const x = start + (i + .5) * pitch;
    box(x, 0, .018, pitch - .024, 1.57, .016, i % 3 ? steel : 0x626e79);
    for (const side of sides) {
      box(x, 1.055 * side, .02, pitch - .03, .07, .012, oxide);
      const y = .904 * side;
      const lit = i % 3 === 1;
      if (lit) light(x, y, .021, .91, .153, .01, lamp);
      for (let j = -4; j <= 4; j++) box(x + j * .104, y, .027, .046, .18, .01, lit ? graphite : steel);
    }
  }
}

function passage({ wall, box, panel, light, rail, sign }: Station, x: number, id: string, room: string | undefined,
  low: boolean, column?: number) {
  const gap = 1, top = low ? lowerRoom.ceiling : height, outer = column === undefined;
  box(x, 0, .025, outer ? .55 : .59, gap * 2, .03, ash);
  for (const edge of sides) box(x + edge * .21, 0, .044, .042, gap * 2, .009, amber);
  // Low gravity allows a crew member to float above the walking clearance.
  wall(x, 0, .54, gap * 2, 2.34);
  box(x, 0, (top + 2.5) / 2, .27, 2 * gap, top - 2.5, black);
  box(x, 0, 2.465, .39, 2 * gap, .15, ash);
  box(x, 0, 2.4, .42, 2 * gap - .36, .085, black);
  light(x, 0, 2.35, .17, 2 * gap - .59, .018, lamp);
  for (const s of sides) {
    // Adjacent inner doors share the wall between them. The two end panels
    // finish flush with the returns to the radial bulkheads.
    const end = outer ? x * Math.tan(half)
      : column === s ? cornerX + .08 - innerRow : innerRow / 2;
    const width = end - gap;
    const y = s * (gap + width / 2);
    wall(x, y, .54, width);
    box(x, y, top / 2, outer ? .15 : .18, width, top, black);
    panel(x, y, top / 2, .23, width - .08, top - .43, steel);
    box(x, y, .43, .245, width - .09, .32, oxide);
    box(x, y, top - .35, .24, width, .21, graphite);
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
    const label = s < 0 ? room?.toUpperCase() : 'CROSS DECK';
    const span = Math.min(width - .8, 2.08);
    // The inward face names the room. The return face points back to the open floor.
    for (const face of sides) {
      if (outer && face === s && label) {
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
  // The two transverse D17 headers just clear the edge of the low liner.
  const labelZ = low ? 2.665 : 2.79, depth = outer ? .34 : .39, offset = depth / 2 + .003;
  panel(x, 0, labelZ + .01, depth - .01, gap * 2 + .48, low ? .32 : .61, oxide);
  const header = !outer && room ? room.toUpperCase() : id;
  panel(x, 0, labelZ, depth, header === id ? 1.25 : 2.19, low ? .27 : .47, black);
  sign(header, header === id ? 1.12 : 2.02, low ? .25 : .43, x - offset, 0, labelZ, -1);
  sign(id, 1.12, low ? .25 : .43, x + offset, 0, labelZ, 1);
}

// Short returns join each straight doorway row to the four angled dividers.
function returnsToPartitions({ wall, box, panel, light }: Station, low: boolean) {
  const top = low ? lowerRoom.ceiling : height;
  for (const sx of sides) for (const sy of sides) {
    for (const [x, end] of [[cornerX, cornerY], [cornerY, cornerX]]) {
      const mid = sy * (innerRow + end) / 2, span = Math.abs(end - innerRow);
      wall(sx * x, mid, .27, span);
      box(sx * x, mid, top / 2, .16, span, top, black);
      panel(sx * x, mid, top / 2, .2, span - .32, top - .49, steel);
      box(sx * x, mid, .43, .22, span - .33, .32, oxide);
      light(sx * x, mid, 2.5, .212, span - .62, .044, lamp);
    }
  }
}

function partition(p: Station, angle: number, low: boolean) {
  p.wall((partitionStart + dividerEnd) / 2, 0, dividerEnd - partitionStart, .37);
  // Step up only after the full width of the .26 m cap clears the D17 sump.
  const step = low ? Math.min((commandOffset + hallEnd) / Math.abs(Math.cos(angle)),
    hallHalfWidth / Math.abs(Math.sin(angle))) + .13 * Math.tan(half) : partitionStart;
  if (low) partitionBays(p, partitionStart, step, lowerRoom.ceiling);
  partitionBays(p, step, dividerEnd, height);
}

function partitionBays({ box, rail, light }: Station, start: number, end: number, ceiling: number) {
  const length = end - start, count = Math.round(length / 2.16), width = length / count;
  const top = Math.min(ceiling, 3.02);
  box((start + end) / 2, 0, ceiling / 2, length, .16, ceiling, black);
  for (let i = 0; i < count; i++) {
    const x = start + (i + .5) * width;
    box(x, 0, (top + .18) / 2, width - .06, .2, top - .18, steel);
    box(x, 0, 1.42, width - .23, .223, 1.86, graphite);
    box(x, 0, 1.62, width - .34, .235, 1.32, i % 2 ? steel : 0x475260);
    box(x, 0, .71, width - .06, .24, .31, oxide);
    box(x, 0, 2.65, width - .23, .224, .25, black);
    light(x, 0, 2.66, width - .56, .229, .078, lamp);
    if (ceiling === height) box(x, 0, 3.15, width - .04, .26, .33, ash);
    const grip = x - width / 2 + .16;
    for (const s of sides) {
      rail(grip, s * .161, 1.55, .043, 1.07, .043, silver, Math.PI / 2);
      for (const z of [1.05, 2.05]) box(grip, s * .14, z, .062, .079, .06, black);
    }
  }
}

function hullPanel({ box, panel, wall, rail, light, sign }: Station,
  radius: number, width: number, ladder: boolean, id?: string) {
  panel(radius - .192, 0, 1.66, .089, width - .047, 3.1, steel);
  box(radius - .244, 0, .6, .043, width - .047, .34, oxide);
  box(radius - .234, 0, 2.87, .065, width - .09, .25, black);
  light(radius - .28, 0, 2.87, .042, width - .38, .078, lamp);
  if (ladder) {
    wall(radius - railInset, 0, .21, .86);
    panel(radius - .28, 0, 1.53, .096, 1.09, 2.5, black);
    for (const s of sides) {
      rail(radius - .45, s * .37, 1.57, .076, 3.14, .076, silver, Math.PI / 2);
      for (const z of [.18, 1.51, 2.92]) box(radius - .345, s * .37, z, .26, .12, .13, oxide);
    }
    for (let i = 1; i <= 9; i++) rail(radius - .45, 0, .313 * i, .053, .75, .053, i % 3 ? ash : amber);
    return;
  }
  rail(radius - .35, 0, 1, .062, width - .18, .062, silver);
  for (const s of sides) box(radius - .297, s * .83, 1, .14, .076, .08, black);
  if (id) {
    panel(radius - .26, 0, 1.87, .089, 1.74, 1.38, graphite);
    panel(radius - .32, 0, 1.87, .058, 1.56, 1.22, oxide);
    sign(id, 1.36, .75, radius - .36, 0, 1.86, -1);
  } else {
    panel(radius - .254, 0, 1.87, .07, width - .08, 1.52, graphite);
    for (const s of sides) panel(radius - .309, s * (width - .15) / 4, 1.88, .07, width / 2 - .115, 1.31, steel);
    for (let i = 0; i < 4; i++) box(radius - .35, 0, 1.42 + .069 * i, .017, 1.45, .029, black);
  }
}

// The local X axis points outboard. Command levels supply their translated ship origin.
function lift({ box, panel, wall, light, sign }: Station, car: string, origin = 0) {
  const x = origin + liftX, door = origin + liftDoorX;
  wall(x, 0, liftDepth, liftWidth);
  box(x + .06, 0, 1.57, liftDepth - .12, liftWidth - .02, 3.14, graphite);
  // Solid car roof and vent grille in the cutaway.
  box(x, 0, 3.214, liftDepth, liftWidth, .15, steel);
  box(x, 0, 3.29, 1.64, 2.41, .024, black);
  for (let j = -6; j <= 6; j++) box(x, j * .17, 3.311, 1.5, .079, .04, ash);

  box(door + .089, 0, 1.57, .074, liftWidth, 3.14, black);
  box(door + .028, 0, 1.193, .056, .01, 2.386, black);
  box(door + .036, 0, 2.77, .05, 2.98, .46, oxide);
  sign('LIFT ' + car, 1.36, .431, door, 0, 2.77, -1);
  for (const s of sides) {
    box(x + s, 0, 3.302, .12, 3.04, .056, oxide);
    box(x, s * (liftWidth / 2 - .012), .62, liftDepth - .29, .024, .32, oxide);
    box(door + .026, s * (liftWidth / 2 - .024), 1.57, .052, .048, 3.14, steel);
    box(door + .034, s * .5, 1.193, .052, .99, 2.386, ash);
    panel(door + .011, s * .52, 1.19, .02, .755, 1.99, steel);
    box(door + .006, s * .108, 1.18, .012, .062, 2.25, oxide);
    box(door + .035, s * 1.12, 1.24, .054, .165, 2.48, steel);
    light(door + .009, s * 1.12, 1.22, .018, .052, 1.961, lamp);
  }
  panel(door + .034, 1.36, 1.35, .05, .26, .62, black);
  light(door + .008, 1.36, 1.52, .016, .183, .078, 0x92edff);
  for (const z of [1.18, 1.34]) box(door + .008, 1.36, z, .016, .121, .093, silver);
  box(door - .21, 0, .024, .42, 2, .035, ash);
  for (const s of sides) box(door - .21 + .084 * s, 0, .043, .039, 1.99, .012, black);
}

function overhead({ box, light, wall }: Station, i: number, low: boolean, end: number) {
  // Begin beyond the lower D17 liner, leaving the sight well open. The
  // diagonal runs need to clear the sump across the full width of the lamps.
  const limit = i % 4 === 0 ? commandOffset + hallEnd
    : i % 2 ? hallHalfWidth * Math.SQRT2 + 1.53 : hallHalfWidth;
  const start = low ? limit + .16 : 5.5, length = end - start;
  const count = Math.round(length / 2.16), pitch = length / count;
  wall(start + length / 2, 0, length, 1.64, 3.25);
  for (const s of sides) {
    wall(start + length / 2, s * 1.27, length, .52, 3.228);
    box(start + length / 2, s * 1.27, 3.302, length, .52, .068, graphite);
  }
  for (let j = 0; j < count; j++) {
    const x = start + (j + .5) * pitch;
    box(x, 0, 3.29, pitch - .08, 1.64, .079, steel);
    for (const s of sides) {
      box(x, s * 1.27, 3.264, pitch - .12, .38, .039, black);
      light(x, s * 1.27, 3.239, pitch - .36, .194, .022, lamp);
    }
  }
}

// Line the underside of the D16 pressure floor. The four runs around the well
// keep the headroom map and the visible edges of the opening together.
function sumpLiner({ box, light, wall }: Station) {
  const z = lowerRoom.ceiling;
  for (const [x0, x1, y0, y1] of sumpFootprints) {
    const width = x1 - x0, depth = y1 - y0;
    wall((x0 + x1) / 2, (y0 + y1) / 2, width, depth, z);
    const nx = Math.round(width / 1.8), ny = Math.round(depth / 1.8);
    const dx = width / nx, dy = depth / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const cx = x0 + (i + .5) * dx, cy = y0 + (j + .5) * dy;
      const row = y0 > 0 ? ny - 1 - j : j;
      box(cx, cy, z + .019, dx - .023, dy - .023, .04, graphite);
      if (row % 3 === 1) light(cx, cy, z + .005, dx - .23, .16, .016, lamp);
    }
  }
  // A floating crew member can reach the beams over the well but stays on D17.
  for (const { x, y, dx, dy } of walkFootprints(16)) wall(x + commandOffset, y, dx, dy, 3.3);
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
    commandBlock(root, ceiling, obstacles, map, number);
    return { root, ceiling, obstacles };
  }
  const low = number === 17;
  floor(root, map);
  enclosure(root, ceiling, low);
  const structure = layer(root, obstacles, map, signage()), roof = layer(ceiling, obstacles, map);
  returnsToPartitions(structure.at(0), low);
  if (low) {
    // From D17 the same hall is visible above the well, with no solid
    // command-deck walls participating in the medical floor's collision map.
    commandBlock(root, ceiling, [], map, number);
    sumpLiner(roof.at(0));
    addReceivingRoom(structure.at(0), roof.at(0));
  } else {
    // Straight strips light the cross-deck route between the lift approaches.
    const { box, light, wall } = roof.at(0);
    for (const s of sides) wall(0, s * 1.27, 10.68, .38, 3.235);
    for (const s of sides) for (let i = -2; i <= 2; i++) {
      box(i * 2.16, s * 1.27, 3.3, 2.04, .38, .07, black);
      light(i * 2.16, s * 1.27, 3.25, 1.8, .194, .03, lamp);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = i * sector;
    const radial = structure.at(a);
    const id = deck + ' / ' + 'ABCDEFGH'[i];
    const car = i === 0 ? 'A' : i === 4 ? 'B' : undefined;
    if (car) lift(radial, car);
    else {
      const column = i % 4 - 2;
      const doorway = structure.at(i < 4 ? Math.PI / 2 : -Math.PI / 2, column * innerRow);
      passage(doorway, innerRow, id, rooms?.[i], low, column);
    }
    passage(radial, outerHatch, id, car ? 'LIFT ' + car : rooms?.[i], low && i % 4 !== 2);
    partition(structure.at(a + half), a + half, low);
    const end = car ? liftDoorX - .42 : faceRadius(i, laneStart);
    catwalk(radial, end, !!car);
    overhead(roof.at(a), i, low, end);
    // The lift replaces the sign panel on its flat. Stop the rails at the shaft.
    const radius = faceRadius(i), span = faceHalfSpan(i, deckHalf - railInset);
    radial.wall(radius - railInset / 2, 0, railInset, 2 * faceHalfSpan(i));
    const bays = car ? 8 : i % 2 ? 2 : 9;
    const width = car ? (span - liftWidth / 2) / bays : span / (bays + .5);
    if (!car) hullPanel(radial, radius, width, false, id);
    for (const side of sides) for (let j = 0; j < bays; j++) {
      const y = side * (span - (j + .5) * width);
      hullPanel(structure.at(a, y), radius, width, side < 0 && j === 0);
    }
  }
  structure.finish();
  roof.finish();
  return { root, ceiling, obstacles };
}

// Keep the active floor at Z=0 for crew physics. In walk mode all levels are
// present. Removing the overhead for the plan reveals only this level.
function commandBlock(root: Group, ceiling: Group, obstacles: Obstacle[], map: DataTexture,
  number: number) {
  const hall = new Group();
  hall.position.set(commandOffset, 0, (number - 16) * 3.5);
  ceiling.add(hall);
  const vault = layer(hall, [], map);
  addVault(vault.at(0));
  vault.finish();

  for (const deck of [14, 15, 16] as const) {
    const current = number === deck;
    const level = new Group(), lid = new Group();
    level.name = commandLevels[deck].room;
    level.position.set(commandOffset, 0, (number - deck) * 3.5);
    lid.position.copy(level.position);
    (current ? root : ceiling).add(level);
    ceiling.add(lid);
    const solids = current ? obstacles : [];
    const body = layer(level, solids, map, signage());
    const top = layer(lid, solids, map);
    const p = body.at(0), roof = top.at(0), entry = body.at(0, approachY(deck));
    if (current) overheadClearance(p, deck);
    for (const side of sides) {
      const car = side > 0 ? 'A' : 'B';
      crossLanding(p, roof, deck, side);
      hatch(entry, side > 0 ? hallEnd : hallStart, commandLevels[deck].plate, side, car);
      lift(body.at(side > 0 ? 0 : Math.PI), car, -side * commandOffset);
    }
    addHallSides(p, deck);
    addWalks(p, deck);
    if (deck === 16) {
      serviceFloor(p);
      operations(p, roof);
      addCicStations(level, solids);
    } else if (deck === 15) addPod(p, roof, deck);
    body.finish();
    top.finish();
  }
  for (const solid of obstacles) solid.x += commandOffset;
  if (number !== 17) {
    // The receiving hatches are in ship coordinates. Keep this view out of
    // the selected deck's plan and crew collision geometry.
    const receiving = new Group();
    receiving.position.z = (number - 17) * 3.5;
    ceiling.add(receiving);
    // Oblique views back through the well reach the lift and the hull.
    floor(receiving, map);
    enclosure(receiving, receiving, true);
    const lower = layer(receiving, [], map, signage());
    addReceivingView(lower.at(0));
    const approach = lower.at(Math.PI);
    lift(approach, 'B');
    passage(approach, outerHatch, 'D17 / E', 'LIFT B', true);
    catwalk(approach, liftDoorX - .42, true);
    for (const s of sides) {
      const angle = Math.PI + s * half;
      partition(lower.at(angle), angle, true);
    }
    lower.finish();
  }
}
