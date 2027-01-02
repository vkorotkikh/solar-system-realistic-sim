import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, MathUtils, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PointLight, Quaternion, RingGeometry, Shape, Vector3,
} from 'three';
import { cladding } from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/cladding.mjs';

import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { arsia } from '../vehicles';
import { AIRLOCK, PAD_Z } from './kiteSection';

// Match the transverse plating template in arsia.py. Vertical and crew-scale
// fittings always use metres. The doors face -Y and the thrust deck faces +Z.
const { hangar, corvette } = ship;
const widthScale = hangar.widthM / 36;
const deck = -hangar.heightM / 2, overhead = -deck;
const top = hangar.openingHeightM / 2;
const courses = 6, doorPitch = (hangar.openingHeightM - 1) / courses;
const levels = Array.from({ length: hangar.levels }, (_, i) => deck + (i + .5) * hangar.levelPitchM);
const boarding = levels[hangar.boardingLevel - 1];
// The yard's gallery and berth fittings are already in ship metres.
const landingY = 37.6;
// Station offsets from the yard's reprofiled door leaves. Each lamp bank
// brackets a bolt, with room for the moving seal between adjacent strips.
const boltZ = [-28.60, -21.76, -14.93, -8.10, -1.26, 5.57, 12.40, 19.24, 25.94];
const stripZ = [-18.35, -16.07, -13.79, -11.51, 15.82, 18.10, 20.41, 22.54];
const sides = [-1, 1];
const shadow = 0x101822, carbon = 0x222d39, iron = 0x404e5f, slate = 0x566475;
const steel = 0x8496a6, silver = 0xb4c5cf, chalk = 0xe9e5d7, oxide = 0xe96020, ochre = 0xf69f33;
const white = 0xe2f7ff, blue = 0x76dafc, amber = 0xff9d42;
type Point = [number, number, number];

const cube = new BoxGeometry();
const tieDown = new RingGeometry(.24, .37, 12);
const pipe = new CylinderGeometry(1, 1, 1, 10);
const axis = new Vector3(0, 1, 0);
const outline = new Shape();
outline.moveTo(-.4, -.48);
for (const [u, v] of [[.4, -.48], [.48, -.4], [.48, .4], [.4, .48], [-.4, .48], [-.48, .4], [-.48, -.4]]) {
  outline.lineTo(u, v);
}
const armour = new ExtrudeGeometry(outline, {
  depth: .6, bevelSize: .02, bevelThickness: .2, bevelSegments: 1,
}).center();
const upright = armour.clone().rotateX(Math.PI / 2);

// Bake the fittings into a single indexed surface per material and moving assembly.
// Reuse a few unit shapes so thousands of small parts require no individual scene nodes.
class Surface {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  add(shape: BufferGeometry, color: number, center: Point, size: Point, rotation = new Quaternion()) {
    const { position, normal } = shape.attributes;
    const start = this.positions.length / 3;
    const matrix = new Matrix4().compose(new Vector3(...center), rotation, new Vector3(...size));
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const v = new Vector3(), c = new Color(color);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      this.normals.push(v.x, v.y, v.z);
      this.colors.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < (shape.index?.count ?? position.count); i++) {
      this.indices.push(start + (shape.index?.getX(i) ?? i));
    }
  }

  box(color: number, x: number, y: number, z: number, w: number, d: number, h: number, yaw = 0) {
    this.add(cube, color, [x, y, z], [w, d, h], new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), yaw));
  }

  rod(color: number, a: Point, b: Point, radius: number) {
    const delta = new Vector3(...b).sub(new Vector3(...a));
    const center = new Vector3(...a).addScaledVector(delta, .5);
    this.add(pipe, color, center.toArray(), [radius, delta.length(), radius],
      new Quaternion().setFromUnitVectors(axis, delta.normalize()));
  }

  attach(group: Group, lampColor?: Color) {
    if (!this.indices.length) return;
    const geometry = new BufferGeometry();
    for (const [name, values] of [['position', this.positions], ['normal', this.normals], ['color', this.colors]] as const) {
      geometry.setAttribute(name, new Float32BufferAttribute(values, 3));
    }
    geometry.setIndex(this.indices);
    const material = lampColor ? new MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      : new MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .26 });
    if (lampColor) material.color = lampColor;
    else cladding(material);
    const mesh = new Mesh(geometry, material);
    mesh.name = group.name + (lampColor ? ' lights' : ' metalwork');
    group.add(mesh);
  }
}

class Assembly extends Surface {
  lamps = new Surface();
  readonly lampColor = new Color();

  build(name: string, scale = widthScale) {
    const group = new Group();
    group.name = name;
    group.scale.set(scale, scale, 1);
    this.attach(group);
    this.lamps.attach(group, this.lampColor);
    return group;
  }
}

function flightDeck() {
  const a = new Assembly();
  a.box(shadow, 0, -1.2, deck - .57, 37.2, 79, .86);
  for (let row = 0; row < 13; row++) {
    const y = row * 6 - 37;
    for (let col = 0; col < 6; col++) {
      const x = col * 6 - 15;
      const tint = [0x394755, 0x3d4957, 0x34414f, 0x465261][(row * 7 + col * 3 + row * col) % 4];
      a.add(armour, tint, [x, y, deck - .08], [5.92, 5.91, .16]);
      for (const s of sides) a.box(carbon, x + s * 2.36, y + 2.48, deck + .01, .41, .19, .02);
    }
    for (const s of sides) {
      a.box(shadow, 14 * s, y, deck + .02, .98, 3.78, .06);
      a.lamps.box(white, 14 * s, y, deck + .08, .48, 3.2, .09);
      a.box(iron, 18.3 * s, y, deck - .42, .6, 5.85, .84);
      a.box(oxide, 18.61 * s, y, deck - .4, .05, 3.45, .29);
    }
  }
  for (const s of sides) {
    // Painted exclusion line around the turn area and flush deck tie-downs.
    for (let y = -34; y <= 34; y += 4) {
      const x = s * 10.5;
      a.add(armour, carbon, [x, y, deck + .02], [1.21, 1.21, .06]);
      a.add(tieDown, steel, [x, y, deck + .055], [1, 1, 1]);
      a.box(steel, x, y, deck + .058, .52, .105, .025);
    }
    a.box(ochre, s * 7.96, -.6, deck + .03, .22, 76.6, .05);
    for (let y = -35; y <= 34; y += 3) a.box(chalk, s * 12.05, y, deck + .03, .2, 1.84, .05);
    for (let y = -32; y <= 29; y += 5) {
      if (Math.abs(y) < 10) continue;
      a.box(chalk, s * 1.45, y, deck + .05, 3.3, .52, .045, s * .5);
      a.lamps.box(blue, s * 7.43, y, deck + .05, .28, 1.57, .065);
    }
    for (const r of [6.4, 7.18]) {
      const arc = new RingGeometry(r, r + (r === 6.4 ? .41 : .13), 48, 1, s * Math.PI / 2 + .15, Math.PI - .3);
      a.add(arc, r === 6.4 ? chalk : oxide, [0, 0, deck + .045], [1, 1, 1]);
    }
  }
  a.add(armour, carbon, [0, 0, deck - .02], [4.66, 4.66, .08]);
  a.box(shadow, 0, -37.46, deck + .03, 15.6, 1.9, .07);
  for (let x = -7; x < 8; x += 1.4) a.box(ochre, x, -37.46, deck + .1, .6, 1.78, .08, .54);
  return a.build('Flight deck');
}

// Built facing -Y, then turned inwards on the two long sides.
function sideWall() {
  const a = new Assembly();
  a.box(shadow, 0, 18.3, 0, 76.8, .6, hangar.heightM);
  // The pressure shell and exposed service runs remain visible with the roof fitted.
  for (const s of sides) {
    a.rod(slate, [-38.1, 18.98, 9.6 * s], [38.1, 18.98, 9.6 * s], .37);
    a.rod(0x9f5534, [-38.1, 18.98, 8.74 * s], [38.1, 18.98, 8.74 * s], .25);
  }
  for (let y = -35; y < 36; y += 9) {
    a.box(iron, y, 18.91, 0, .98, .78, hangar.heightM);
    for (const s of sides) {
      a.box(steel, y, 19.12, s * 9.16, 1.44, .94, 2.32);
      a.box(oxide, y, 19.11, s * 19.25, 1.37, .83, 2.9);
    }
    a.box(iron, y, 17.65, 0, 1, .8, hangar.heightM);
    a.box(slate, y, 17.22, 0, .6, .13, hangar.heightM - .1);
    for (const z of [-32, -16, 0, 16, 32]) {
      a.box(carbon, y, 16.96, z, 1.3, .48, 3.9);
      a.lamps.box(white, y, 16.67, z, .41, .18, 3.2);
    }
    if (y > 29) continue;
    const x = y + 4.5;
    for (const z of [-29, -19, -9.5, 0, 9.5, 19, 29]) {
      a.add(upright, iron, [x, 18.73, z], [7.81, .46, 9.38]);
      a.add(upright, z === 0 ? slate : carbon, [x, 19, z], [6.55, .29, 8.49]);
      if (z === 0) a.box(oxide, x, 19.17, 4.24, 6.48, .1, .61);
      else for (let i = -3; i <= 3; i++) a.box(iron, x, 19.13, z + i * .88, 5.56, .23, .53);
    }
    for (const z of levels) {
      a.box(0x202b35, x, 17.78, z + .15, 7.93, .47, 5.85);
      a.box(shadow, x, 17.48, z + 1.37, 7.83, .22, 2.71);
      for (const side of sides) {
        // Recessed, human-height doors and angled truss uprights.
        a.box(iron, x + side * .54, 17.21, z + 1.22, 1.02, .39, 2.44);
        a.box(0x933524, x + side * 1.16, 17.05, z + 1.12, .12, .2, 2.24);
        a.rod(slate, [x + side * 1.47, 17.05, z], [x + side * 2.78, 17.05, z + 2.68], .12);
        a.rod(slate, [x + side * 3.82, 17.05, z], [x + side * 2.78, 17.05, z + 2.68], .12);
        a.box(steel, x + side * .55, 16.94, z + 1.43, .54, .19, .18);
      }
      a.box(oxide, x, 16.99, z + 2.48, 1.72, .22, .12);
      for (const f of sides) {
        a.lamps.box(z === boarding ? amber : 0x88a5ba, x + f * 2.83, 16.89, z + 1.32, .112, .14, 1.95);
      }
      a.rod(iron, [x - 3.8, 17.3, z - 2.86], [x + 3.8, 17.3, z - .45], .115);
      if ((y + 35) % 18 === 0) {
        a.lamps.box(white, x + 2.66, 17.04, z - 1.82, .17, .16, 1.52);
        a.lamps.box(white, x + 3.09, 17.04, z - 1.82, .17, .16, 1.52);
      }
    }
  }
  for (const [i, z] of levels.entries()) {
    a.box(iron, 0, 15.5, z - .26, 74, 3.7, .52);
    a.box(z === boarding ? ochre : carbon, 0, 13.63, z - .26, 74, .24, .55);
    // Hang level numbers below the rail, clear of the service doors.
    const tag = -11.25;
    a.box(z === boarding ? ochre : slate, tag, 13.58, z - 1.59, 3.9, .24, 2.16);
    a.box(shadow, tag, 13.43, z - 1.59, 3.58, .1, 1.95);
    numeral(a, Math.floor((i + 1) / 10), tag - .71, 13.35, z - 1.59, 1.55);
    numeral(a, (i + 1) % 10, tag + .71, 13.35, z - 1.59, 1.55);
    a.box(silver, 0, 13.65, z + 1.17, 74, .08, .09);
    a.box(steel, 0, 13.65, z + .6, 74, .08, .07);
    for (let x = -36; x <= 36; x += 3) {
      a.box(steel, x, 13.65, z + .58, .097, .14, 1.2);
      a.box(x % 9 ? 0x863626 : silver, x, 13.71, z + .14, 2.93, .16, .27);
      if (x % 9) continue;
      a.rod(steel, [x, 13.78, z - .38], [x, 17.47, z - 2.97], .14);
      a.lamps.box(z === boarding ? amber : 0x97c2dc, x, 13.49, z - .32, 2.58, .17, .14);
      a.lamps.box(blue, x - .76, 13.61, z + 1.22, .17, .11, .2);
    }
  }
  // Full-height service risers and strapped gas bottles flank the berth.
  for (const x of [-27, 27]) {
    for (const side of sides) a.box(steel, x + side * .93, 12.74, 0, .13, .2, hangar.heightM);
    for (let z = deck; z < overhead; z += .42) a.box(iron, x, 12.74, z, 1.84, .18, .092);
    for (const z of levels) {
      a.rod(steel, [x - .92, 12.61, z - 3], [x + .92, 12.61, z + 3], .085);
      a.box(steel, x, 12.92, z - .12, 2.24, 1.35, .19);
      a.lamps.box(white, x, 12.18, z - .12, .57, .17, .15);
      if (z > -9) continue;
      for (const s of sides) {
        const u = x + s * 1.73;
        a.rod(0xaf7a21, [u, 12.87, z + .67], [u, 12.87, z + 5.22], .56);
        a.rod(slate, [u, 12.87, z], [u, 12.87, z + 6], .23);
        for (const h of [1.31, 3, 4.67]) a.rod(carbon, [u, 12.87, z+h], [u, 12.87, z+h+.18], .6);
      }
    }
  }
  return a.build('Service galleries');
}

// Block numerals survive distant views without a font or a canvas texture.
function numeral(a: Assembly, n: number, x: number, y: number, z: number, size: number, face = 1) {
  const mark = (u: number, v: number, w: number, h: number) =>
    a.box(chalk, x + u * size * face, y, z + v * size, w * size, .08, h * size);
  if (n === 1) {
    mark(0, 0, .14, 1);
    mark(-.1, .44, .31, .12);
    mark(0, -.44, .55, .12);
    return;
  }
  if (n !== 4) mark(0, .44, .69, .12);
  if (n !== 4 && n !== 7) mark(0, -.44, .69, .12);
  if (n === 0 || n === 7) {
    mark(.28, 0, .13, .76);
    if (n === 0) mark(-.28, 0, .13, .76);
    return;
  }
  mark(0, 0, .69, .12);
  if (n !== 2 && n !== 3) mark(-.28, .22, .13, .32);
  if (n !== 5 && n !== 6) mark(.28, .22, .13, .32);
  if (n === 2 || n === 6 || n === 8) mark(-.28, -.22, .13, .32);
  if (n !== 2) mark(.28, -.22, .13, .32);
}

function innerBulkhead() {
  const a = new Assembly();
  a.box(carbon, 0, 38, 0, 36, .6, hangar.heightM);
  for (const x of [-13, -4.3, 4.3, 13]) {
    for (const z of levels) {
      a.box(iron, x, 37.41, z, 8.26, .54, 5.86);
      a.box(carbon, x, 37.08, z + 1.32, 7.84, .19, 2.58);
      a.add(upright, steel, [x, 36.82, z + 1.2], [2.67, .38, 2.4]);
      for (const side of sides) {
        a.box(iron, x + side * .54, 36.55, z + 1.12, 1.03, .19, 2.14);
        a.rod(slate, [x + side * 1.45, 36.78, z], [x + side * 3.69, 36.78, z + 2.52], .14);
      }
      a.lamps.box(z === boarding ? amber : white, x, 36.51, z + 2.28, 1.57, .17, .13);
      a.box(shadow, x, 36.96, z - 1.67, 7.82, .34, 2.22);
      a.rod(iron, [x-3.83, 36.76, z-2.78], [x+3.83, 36.76, z-.57], .095);
      a.rod(iron, [x-3.83, 36.76, z-.57], [x+3.83, 36.76, z-2.78], .095);
      a.lamps.box(white, x + 2.13, 36.68, z - 1.61, .23, .24, 1.45);
    }
  }
  const edge = landingY / widthScale;
  for (const z of levels) {
    a.box(slate, 0, edge + 2.025, z - .27, 27.3, 4.05, .54);
    if (z === boarding) {
      for (const s of sides) a.box(ochre, s * 7.575, edge, z - .27, 12.15, .03, .54);
      a.add(upright, steel, [0,36.6,z+1.34], [3.12,.47,2.78]);
      for (const s of sides) a.box(carbon, s*.62, 36.31, z+1.21, 1.21, .18, 2.42);
      a.lamps.box(amber, 0, 36.31, z+2.56, 1.66,.13,.102);
    }
    for (const x of [-12, -9, -6, -3, 0, 3, 6, 9, 12]) {
      if (z === boarding && x === 0) continue;
      a.box(silver, x - 1.49, 33.44, z + .58, .09, .09, 1.16);
      for (const dz of [.61, 1.16]) a.box(steel, x, 33.44, z + dz, 3, .1, .08);
      a.box(0x913320, x, 33.44, z + .12, 2.95, .14, .24);
      if (!(x % 6)) a.lamps.box(blue, x, 33.36, z - .31, 1.91, .13, .11);
    }
  }
  for (const s of sides) {
    // Stacked supply canisters on tie-down skids, away from the flight path.
    for (let row = 0; row < (s > 0 ? 2 : 1); row++) {
      const x = s * 10.2, z = deck + 1.88 + row * 3.77;
      a.add(armour, row ? slate : 0x9d4927, [x, 30, z], [6, 7, 3.51]);
      for (const dx of [-2.3, 2.3]) a.box(carbon, x + dx, 30, z, .49, 7.22, 3.77);
      for (let y = 27; y <= 33; y++) a.box(iron, x, y, z + 1.78, 3.65, .42, .13);
      a.box(chalk, x + 1, 26.45, z + .69, 1.5, .14, .52);
    }
  }
  return a.build('Maintenance bulkhead');
}

function roof() {
  const a = new Assembly();
  a.box(carbon, 0, -1.2, overhead + .5, 37.2, 79, 1);
  for (const s of sides) {
    a.box(steel, 13 * s, 0, overhead - .45, 1, 76.6, .9);
    a.box(iron, s * 16, 0, overhead + 1.15, 2.3, 76, .32);
    for (let y = -34; y <= 30; y += 9) {
      a.add(armour, iron, [s * 7.73, y, overhead + 1.21], [13.49, 8.28, .48]);
      a.box(slate, s * 7.73, y + 4.42, overhead + 1.3, 13.81, .39, .65);
      a.box(oxide, s * 16, y, overhead + 1.38, .71, 6.63, .22);
    }
    for (let y = -37; y <= 36; y += 6) {
      a.add(armour, iron, [6.28 * s, y, overhead - .12], [12.24, 5.8, .24]);
      a.box(shadow, 10.2 * s, y, overhead - .33, 1.24, 4.4, .26);
      a.lamps.box(white, 10.2 * s, y, overhead - .52, .62, 4, .19);
      a.lamps.box(white, 14 * s, y, overhead - .12, .48, 3.2, .24);
    }
  }
  return a.build('Overhead');
}

function crane() {
  const a = new Assembly();
  const rise = overhead - 21.85;
  for (const s of sides) {
    const x = s * 15.6;
    a.box(slate, x, 25, -.67 - rise, 1.38, 2.2, hangar.heightM - 1.4);
    a.box(carbon, x, 23.84, -1 - rise, .76, .24, hangar.heightM - 3.92);
    a.box(oxide, x, 25, -20.18 - 2 * rise, 2.46, 3.49, 3.32);
    a.box(carbon, x, 25, 18.54, 3.38, 4.3, 3.56);
    a.box(ochre, x, 22.75, 18.54, 2.59, .26, 2.95);
    a.lamps.box(white, x, 22.54, 17.77, 1.41, .19, .46);
    const y = 25 + s * 1.19;
    for (const z of [17, 20.2]) {
      a.box(ochre, 0, y, z, 30.92, .51, .68);
      a.box(steel, 0, y, z + .41, 30.92, .71, .21);
    }
    for (let i = 0; i < 10; i++) {
      a.rod(ochre, [i * 3 - 15, y, i % 2 ? 20 : 17], [i * 3 - 12, y, i % 2 ? 17 : 20], .23);
    }
  }
  a.box(iron, -6.5, 25, 18.4, 5.1, 3.34, 4.04);
  a.box(oxide, -6.5, 25, 16.47, 5.64, 3.77, 1.03);
  a.rod(steel, [-8.4, 25, 15.96], [-4.6, 25, 15.96], .83);
  for (const x of [-7.47, -5.53]) {
    for (const y of [24.4, 25.6]) a.rod(silver, [x, y, 15.84], [x, y, 9.36], .075);
  }
  a.add(upright, ochre, [-6.5, 25, 9.3], [3.21, 1.92, 2.32]);
  a.rod(carbon, [-6.5, 24, 9.3], [-6.5, 26, 9.3], .69);
  a.rod(steel, [-6.5, 25, 8.3], [-6.5, 25, 7.3], .26);
  a.box(slate, -6.5, 25, 7.23, 5.6, 1.28, .63);
  for (const x of [-9, -4]) a.box(ochre, x, 25, 6.81, .63, 1.47, 1.77);
  const crane = a.build('Bridge crane');
  // Park the hook above the supply skids, outside the rotating drive bell.
  crane.position.set(0, 4.5, rise);
  return crane;
}

// These assemblies are in ship metres, including X. The heads must seat
// against Kite and the load columns fit just inside the side galleries.
const columnX = 14.35;
const pad = corvette.padOffsetM;
const shoeDepth = .86;
const travel = 13 - pad;

function supports() {
  const a = new Assembly();
  const cap = PAD_Z[1] + 5;
  for (const s of sides) {
    const x = s * columnX;
    a.add(armour, carbon, [x, 0, deck + .58], [3.18, 9.6, 1.16]);
    for (const f of sides) {
      const y = f * 2.22;
      a.box(iron, x, y, (deck + cap) / 2, 1.4, 1.12, cap - deck);
      a.box(oxide, x, y + f * .59, (deck + cap) / 2, 1.19, .24, cap - deck);
      a.box(carbon, x, y + f * .76, (deck + cap) / 2, .66, .12, cap - deck);
      a.rod(steel, [x, y, deck + 7], [x, f * 4.15, deck + 1], .31);
      for (let z = deck + 1; z < cap; z += 5) {
        a.rod(slate, [x, y, z], [x, -y, Math.min(z + 5, cap)], .23);
        a.box(steel, x, y, z, 1.56, 1.34, .45);
      }
    }
    for (const z of PAD_Z) {
      a.add(armour, slate, [x, 0, z], [1.7, 5.84, 4.95]);
      a.box(carbon, x, 0, z, 1.72, 6.02, 3.27);
      for (const f of sides) {
        a.box(oxide, x, 0, z + f * 1.93, 1.76, 5.78, .47);
        a.rod(steel, [x, f * 2.36, z - 2.34], [x, f * 2.36, z + 2.34], .37);
        for (const dz of [-1, 0, 1]) {
          a.box(ochre, x, f * 3.04, z + dz, 1.22, .14, .44);
        }
      }
    }
  }
  return a.build('Berth towers', 1);
}

function clamps(s: number) {
  const heads = new Assembly(), pistons = new Assembly();
  const span = columnX - pad - shoeDepth;
  for (const z of PAD_Z) {
    // Opposed faces seat on the 1.6 m pads. The lips capture the larger
    // 2.35 × 2.51 m pad bases in Y and Z so thrust loads bear on steel.
    heads.box(carbon, s * (pad + .12), 0, z, .24, 1.6, 1.6);
    heads.add(armour, ochre, [s * (pad + .55), 0, z], [.62, 3.23, 3.4]);
    // The broader aft flats leave room for a 100 mm lip behind the pad face.
    const lipDepth = z < 0 ? .76 : 1, ribDepth = z < 0 ? .95 : 1.06;
    const lipX = s * (pad + .66 - lipDepth / 2);
    for (const f of sides) {
      heads.box(steel, lipX, 0, z + f * 1.47, lipDepth, 2.35, .43);
      heads.box(iron, lipX, f * 1.39, z, lipDepth, .43, 3.37);
      heads.box(oxide, s * (pad + .85 - ribDepth / 2), f * 1.66, z, ribDepth, .15, 2.93);
      heads.lamps.box(0xffffff, s * (pad + .33), f * 1.76, z, .39, .08, 1.82);
      for (const h of sides) {
        const x = s * (pad + .33);
        heads.rod(silver, [x, f * 1.7, z + h * 1.18], [x, f * 1.85, z + h * 1.18], .15);
      }
      // The exposed lengths of the twin rams and shear beams shorten into
      // the column. No moving fittings extend through the gallery behind it.
      pistons.rod(silver, [0, f * .88, z], [-s * span, f * .88, z], .49);
      pistons.box(slate, -s * span / 2, 0, z + f * .97, span, 2.61, .7);
      pistons.box(oxide, -s * span / 2, 0, z + f * 1.34, span, 2.75, .18);
    }
    pistons.box(iron, -s * span / 2, 0, z, span, .54, 1.6);
  }
  const name = s < 0 ? 'Port' : 'Starboard';
  const head = heads.build(name + ' clamps', 1);
  const ram = pistons.build(name + ' rams', 1);
  ram.position.x = s * columnX;
  function withdraw(f: number) {
    head.position.x = s * travel * f;
    ram.scale.x = 1 - travel * f / span;
    heads.lampColor.setHex(f === 0 ? 0x66ffcb : f === 1 ? blue : amber);
  }
  return { head, ram, withdraw };
}

function frame() {
  const a = new Assembly();
  const markers = new Surface();
  const height = hangar.openingHeightM + 4;
  const shell = overhead - height / 2;
  for (const s of sides) {
    // Split the jamb about the sliding tracks so each leaf passes through it.
    a.box(iron, s * 18.5, -42.42, 0, 3, .36, height);
    a.box(iron, s * 18.5, -38.23, 0, 3, .26, height);
    for (const y of [-42.7, -38]) {
      a.box(oxide, s * 18.6, y, 0, .38, .24, hangar.openingHeightM + 1);
      a.box(oxide, 0, y, s * (top + .52), 34.62, .24, .35);
      for (let i = 0; i <= courses; i++) {
        const z = (i - courses / 2) * doorPitch;
        a.box(shadow, s * 17.77, y, z, .98, .26, 1.25);
        a.lamps.box(0xffffff, s * 17.77, y, z, .55, .44, .66);
      }
    }
    a.box(iron, 0, -40.35, s * (top + 1), 40, 4.5, 2);
    a.box(carbon, 0, -39.55, s * (overhead - shell / 2), 37.2, 2.9, shell);
    // Threshold lights and centre chevrons stay on station as the leaves part.
    const h = s * (top + 1.375);
    for (const f of sides) {
      for (let i = 0; i < 4; i++) {
        const x = f * (2.47 + 1.18 * i);
        a.box(shadow, x, -42.65, h, .72, .1, 1.1);
        markers.box(white, x, -42.745, h, .5, .11, .89);
      }
      a.box(chalk, f * 14, -42.64, h, .54, .09, .8);
      for (const sign of sides) {
        a.add(cube, chalk, [f * 1.08, -42.64, h + sign * .22], [1.24, .09, .3],
          new Quaternion().setFromAxisAngle(axis, -sign * f * .4));
      }
    }
    // Paired seal lines run between the service covers on each jamb.
    for (const f of sides) a.rod(steel, [s * 19.4 + f * .18, -42.78, -31], [s * 19.4 + f * .18, -42.78, 31], .1);
    for (let i = 0; i <= courses; i++) {
      const z = (i - courses / 2) * doorPitch;
      a.add(upright, slate, [s * 19.4, -42.81, z], [.98, .43, 2.1]);
      for (const f of sides) a.box(oxide, s * 19.4, -43.05, z + f * .65, .44, .06, .18);
    }
  }
  const group = a.build('Ventral sill');
  // Keep the white lights independent of the amber/green status beacons.
  const threshold = new Group();
  threshold.name = 'Threshold';
  markers.attach(threshold, new Color());
  group.add(threshold);
  return { group, beacons: a.lampColor };
}

function door(s: number) {
  const a = new Assembly();
  a.box(slate, 8.5 * s, -39.975, 0, 17, 1.75, hangar.openingHeightM);
  const n = s < 0 ? 1 : 2;
  for (const f of sides) {
    // Outboard face follows the numbered panels and bracing of _rear_hangar.
    // Shallower fittings on the cabin side leave clearance for the inner jamb.
    const depth = f === 1 ? 1 : .5;
    const relief = depth * f;
    const y = -39.975 - f * .875 - relief * .105;
    for (let i = 0; i < courses; i++) {
      const z = (i + .5 - courses / 2) * doorPitch;
      a.add(upright, carbon, [10 * s, y, z], [12.51, .27 * depth, 9.16]);
      if (i) {
        a.add(upright, iron, [10 * s, y - relief * .15, z], [10.89, .17 * depth, 7.84]);
        a.rod(steel, [s * 4.33, y - relief * .37, z - 3.9], [s * 15.67, y - relief * .37, z + 3.9], .39 * depth);
      } else {
        numeral(a, n, 10 * s, y - relief * .19, z, 5.1, f);
      }
    }
    for (let i = 0; i <= courses; i++) {
      a.box(steel, 10 * s, y - relief * .3, (i - courses / 2) * doorPitch, 12.7, .71 * depth, .58);
    }
    for (const x of [3.3, 16.6]) a.box(iron, x * s, y - relief * .32, 0, .6, .86 * depth, hangar.openingHeightM);
    a.add(upright, shadow, [1.6 * s, y - relief * .33, 0], [2.52, .87 * depth, hangar.openingHeightM - 1.6]);
    a.box(oxide, s * .47, y - relief * .81, 0, .27, .16 * depth, hangar.openingHeightM - 2.64);
    for (const z of boltZ) {
      a.box(steel, s * 1.4, y - relief * .88, z, 2.8, .33 * depth, 1.24);
      if (f < 0) a.lamps.box(amber, s * 1.72, y - relief * 1.06, z, 1.44, .09 * depth, .23);
    }
  }
  for (const z of stripZ) {
    a.box(shadow, s * 1.49, -41.745, z, 2.9, .11, .8);
    a.lamps.box(white, s * 1.49, -41.875, z, 2.76, .15, .49);
  }
  return a.build('Door ' + n);
}

// Nested bridge spans slide back to the boarding gallery before Kite turns.
// The walking surface stays in the plane of both thresholds while docked.
function boardingBridge() {
  const root = new Group();
  root.name = 'Boarding bridge';
  root.position.set(AIRLOCK.x, landingY, boarding);
  const span = landingY - AIRLOCK.y;
  const count = 9;
  const spacing = span / count;
  // A folding sill bridges the last 20 cm. Retract it before raising the
  // walking surface past the handles and lamps on the airlock face.
  const lip = .2;
  const sill = new Assembly();
  sill.box(ochre, 0, -lip / 2, -.035, 1.66, lip, .07);
  const flap = sill.build('Airlock sill', 1);
  const segments = Array.from({ length: count }, (_, i) => {
    const a = new Assembly();
    const length = i === count - 1 ? spacing - lip : spacing;
    const w = 1.38 - .068 * i;
    a.box(steel, 0, -length / 2, -.17, 2 * w, length, .22);
    a.box(iron, 0, -length / 2, -.04, 2 * w, length, .05);
    for (let j = -5; j <= 5; j++) {
      a.box(carbon, w * j * .11, -length / 2, -.009, .035, length, .018);
    }
    for (const side of sides) {
      const x = side * w;
      a.box(silver, x, -length / 2, 1.1, .06, length - .2, .09);
      a.box(steel, x, -length / 2, .86, .055, length - .1, .08);
      a.box(slate, x, -length / 2, .35, .05, length, .7);
      a.box(ochre, x, -length / 2, .57, .063, length - .1, .18);
      a.box(silver, x * .81, -length / 2, -.008, w * .32, length, .016);
      a.box(ochre, x * .61, -length / 2, -.008, .04, length - .1, .016);
      a.lamps.box(amber, x, -length / 2, -.13, .06, length - .45, .1);
      for (let y = -.38; y > -length + .82; y -= 1.2) {
        a.box(steel, x, y, .52, .06, .12, 1.11);
        a.box(ochre, .977 * x, y, -.008, .078, .62, .016);
        a.box(steel, x, y, .47, .06, .22, .94);
        a.box(carbon, x, y - .49, .53, .055, .62, .14);
      }
    }
    const segment = a.build('Bridge span ' + (i + 1), 1);
    if (i === count - 1) {
      flap.position.y = -length;
      segment.add(flap);
    }
    root.add(segment);
    return segment;
  });
  function withdraw(f: number) {
    flap.rotation.x = MathUtils.smoothstep(f, 0, .05) * Math.PI / 2;
    // Lift the narrower spans clear of the wider ones before stacking.
    const lift = MathUtils.smoothstep(f, .05, .25);
    const reach = 1 - MathUtils.smoothstep(f, .25, 1);
    segments.forEach((segment, i) => {
      segment.position.z = .31 * i * lift;
      segment.position.y = -spacing * i * reach;
    });
  }
  return { root, withdraw };
}

/** Moving fittings shared by the interior scene, exterior flight and yard model. */
export function createBerth() {
  const root = new Group();
  root.name = 'Kite berth';
  const bridge = boardingBridge();
  root.add(supports(), bridge.root);
  const jaws = sides.map(clamps);
  for (const { head, ram } of jaws) root.add(head, ram);

  function update(release: number, y: number, launched: boolean) {
    const f = launched || y < 0 ? 1 : MathUtils.clamp(release, 0, 1);
    bridge.withdraw(f);
    for (const jaw of jaws) jaw.withdraw(f);
  }
  update(0, 0, false);
  return { root, update };
}

export function createHangar() {
  const root = new Group();
  root.name = arsia.name + ' ventral hangar';
  const ceiling = roof();
  const far = sideWall();
  far.rotation.z = Math.PI / 2;
  const near = far.clone();
  near.rotation.z = -Math.PI / 2;
  const sill = frame();
  const berth = createBerth();
  root.add(flightDeck(), innerBulkhead(), sill.group, berth.root, far, near, ceiling, crane());

  const workLight = new PointLight(0x95ceff, 495, 56);
  workLight.position.set(8, -15, 18);
  const hatchLight = new PointLight(0xc3deff, 150, 48);
  hatchLight.position.set(3, 14, 13);
  root.add(workLight, hatchLight);

  const hardware = sides.map(s => {
    const leaf = door(s);
    root.add(leaf);
    return { s, leaf };
  });
  function setState(doors: number, release: number, y = 0, launched = false) {
    berth.update(release, y, launched);
    sill.beacons.setHex(doors >= 1 && release >= 1 ? 0x66ffcb : amber);
    for (const { s, leaf } of hardware) {
      leaf.position.x = s * hangar.openingWidthM / 2 * MathUtils.clamp(doors, 0, 1);
    }
  }

  function setCutaway(on: boolean) {
    near.visible = ceiling.visible = !on;
  }
  setState(0, 0);
  setCutaway(true);
  return { root, setState, setCutaway };
}
