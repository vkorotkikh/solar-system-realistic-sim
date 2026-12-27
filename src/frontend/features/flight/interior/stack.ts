import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedMesh,
  LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, Vector2, Vector3,
  type BufferGeometry, type Material, type Raycaster,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arsia } from '../vehicles';
import { front, rear } from './cic';
import { pods } from './cicPods';
import { guardFootprints, walkFootprints } from './cicWalks';
import { approachY, commandOffset, isCommandDeck } from './commandLayout';

type Deck = { number: number; floor_m: number; use: string; kind: string };
const pitch = 3.5, halfHeight = 56, cut = Math.PI / 8;
const innerFlat = 22, skin = innerFlat + .03, cutEdge = innerFlat / Math.cos(cut);
const black = 0x10151d, carbon = 0x232e39, basalt = 0x414d5c, steel = 0x788b9d;
const titanium = 0xb6c4cc, bone = 0xe5e1d7, oxide = 0xe96020, copper = 0x9f5232;
const zones: Record<string, number> = {
  ops: 0x5f9faf, cabins: 0x83aa98, mess: 0xdaba78,
  medical: 0xb497ba, plant: 0xdd9952, stores: 0xb58161,
};

// The section's X axis joins opposite corners. The closest flat has its
// normal 22.5° from the larger of the two local coordinates.
function apothem(x: number, y: number) {
  const a = Math.abs(x), b = Math.abs(y);
  return Math.max(a,b)*Math.cos(cut) + Math.min(a,b)*Math.sin(cut);
}

// Each frame places parts in metres along a sector's radial, tangential and thrust axes.
type Part = { matrix: Matrix4; color: number };
function fittings() {
  const boxes: Part[] = [], lights: Part[] = [], pipes: Part[] = [];
  function frame(level = 0, angle = 0, offsetX = 0) {
    const c = Math.cos(angle), s = Math.sin(angle);
    function place(parts: Part[]) {
      return (color: number, x: number, y: number, z: number, w: number, d: number, h: number) => {
        const matrix = new Matrix4().makeRotationZ(angle)
          .scale(new Vector3(w, d, h)).setPosition(x*c - y*s + offsetX, x*s + y*c, z + level);
        parts.push({ matrix, color });
      };
    }
    return { box: place(boxes), light: place(lights), pipe: place(pipes) };
  }

  function build(root: Group) {
    const metal = new MeshStandardMaterial({roughness: .61, metalness: .24, vertexColors: true});
    function batch(name: string, parts: Part[], shape: BufferGeometry, material: Material) {
      // Bake a contact gradient into the fittings. The lamps stay bright at every depth.
      const lit = material === metal;
      if (lit) {
        const positions = shape.getAttribute('position');
        const colors = new Float32Array(positions.count*3);
        for (let i = 0; i < positions.count; i++) {
          colors.fill(.74 + .52 * positions.getZ(i), i*3, i*3+3);
        }
        shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
      }
      const mesh = new InstancedMesh(shape, material, parts.length);
      mesh.name = name;
      const tint = new Color();
      parts.forEach(({matrix, color}, i) => {
        mesh.setMatrixAt(i, matrix);
        const x = matrix.elements[12], y = matrix.elements[13];
        const interior = apothem(x,y) < innerFlat;
        const exposure = interior && lit ? 3 / (3 + Math.max(y, 0)) : 1;
        mesh.setColorAt(i, tint.setHex(color).multiplyScalar(exposure));
      });
      root.add(mesh);
    }
    batch('Bulkheads and fittings', boxes, new BoxGeometry(), metal);
    batch('Service lines and machinery', pipes, new CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI/2), metal);
    batch('Work lights and signs', lights, new BoxGeometry(), new MeshBasicMaterial({toneMapped: false}));
  }
  return {frame, build};
}

type Frame = ReturnType<typeof fittings>['frame'];
type Station = ReturnType<Frame>;

// Cut through the backs of the wall racks to expose all three berths.
// The two retained even-numbered sectors also have an island rack each.
function rack({box, light}: Station, x: number, y: number) {
  box(carbon, x, y, 1.72, 2.28, .1, 3.12);
  for (const sign of [-1,1]) box(steel, x+sign*1.08, y, 1.72, .12, 1.08, 3.12);
  for (const z of [.31, 1.29, 2.27]) {
    box(bone, x, y, z+.12, 2.04, 1.06, .23);
    box(zones.cabins, x+.23, y, z+.23, 1.5, 1.08, .18);
    light(0xffc787, x-.52, y, z+.82, .83, .37, .06);
  }
}

// The cut follows two opposite radial bulkheads, leaving four complete sectors.
function sector(frame: Frame, level: number, i: number, deck: Deck, tint: number) {
  const angle = i*Math.PI/4 + cut, {kind} = deck;
  const {box, light, pipe} = frame(level, angle);
  const ceiling = deck.number === 17 && i < 2 ? pitch-.5 : pitch;
  if (kind === 'cabins' && i%2) rack(frame(level, angle), 16.45, 1.87);
  for (const side of [-1, 1]) {
    // Leave an open hatch between each pair of wall panels.
    box(steel, 6.34, side*1.75, ceiling/2+.08, .18, 1.8, ceiling-.16);
    box(carbon, 6.34, side*1.73, 1.6, .2, 1.41, 2.42);
    box(tint, 6.34, side*1.73, 2.43, .22, 1.41, .36);
    light(0x92e6df, 6.34, side*1.31, 1.53, .23, .11, .37);
    box(basalt, 13.18, side*3.16, ceiling/2+.08, .16, 4.32, ceiling-.16);
    box(tint, 13.18, side*3.16, 2.43, .19, 4.32, .36);
    box(oxide, 3.55, side*.94, .63, .09, .09, .94);
    for (const r of [4.9, 10, 16.5, 21]) {
      light(0xfff4d6, r, side*.78, ceiling-.16, r > 7 && r < 20 ? 3.15 : 1.2, .13, .1);
    }

    if (kind === 'ops') {
      for (const x of [9, 11.4, 15.7, 18]) {
        const y = side*2.1;
        box(basalt, x-.62, y, .51, .6, .68, .7);
        box(carbon, x-.9, y, 1.1, .17, .7, .98);
        box(tint, x+.5, y, .74, 1, 2.36, 1.16);
        box(black, x+.5, y, 1.38, 1.04, 2.4, .14);
        box(carbon, x+.93, y, 1.72, .15, 1.95, .58);
        light(0x78cbdc, x+.84, y, 1.72, .04, 1.78, .43);
      }
    } else if (kind === 'cabins') {
      const wall = frame(level, angle+side*cut);
      for (const x of [8.5, 15.8, 18.48]) rack(wall, x, -side*.86);
      rack(frame(level, angle-Math.PI/2), -side*2.5, 12.07);
    } else if (kind === 'medical') {
      for (const [x, y] of [[8, 2], [14.4, 3.6], [17.6, 3.6]]) {
        box(tint, x+1.12, side*y, .54, 1.64, .84, .76);
        box(bone, x+1.12, side*y, .96, 2.25, 1.26, .21);
        box(steel, x+.12, side*y, 1.32, .2, 1.26, .65);
        light(0x83ede0, x+.25, side*y, 1.43, .06, .9, .18);
      }
    } else if (kind === 'mess') {
      for (const x of side === 1 ? [10, 15, 18] : [15, 18]) {
        const y = x === 10 ? 0 : side*2.7;
        box(steel, x+.7, y, .49, .48, 2.5, .66);
        box(tint, x+.7, y, .88, 1.4, 3.2, .12);
        for (const dx of [-.42, 1.82]) box(basalt, x+dx, y, .42, .54, 3, .52);
      }
    } else if (kind === 'plant') {
      for (const x of [10, 16.5]) {
        pipe(steel, x, side*2.38, 1.48, 2.5, 2.5, 2.64);
        for (const z of [.46, 2.49]) pipe(carbon, x, side*2.38, z, 2.6, 2.6, .3);
        pipe(tint, x, side*2.38, 2.1, 2.54, 2.54, .24);
        pipe(copper, x, side*2.38, 3.15, .95, .95, .7);
      }
    } else if (kind === 'stores') {
      for (const y of [2, 4.45]) {
        box(carbon, 16.3, side*y, 1.46, 4.6, 1.5, 2.59);
        for (const x of [14.8, 16.3, 17.8]) {
          for (const z of [.83, 2.06]) box(tint, x, side*(y+.75), z, 1.33, .08, 1.09);
        }
      }
    }
  }
  box(oxide, 3.55, 0, 1.14, .09, 2, .08);
  for (const x of [6.34, 13.18]) {
    box(oxide, x, 0, .18, .53, 2, .04);
    box(carbon, x, 0, (ceiling+2.56)/2, .22, 2, ceiling-2.56);
    light(0xbde9ef, x, 0, 2.78, .24, 1.7, .11);
  }
}

const ice = 0xbde9ef;

// Jog the section at each level so that it passes through each occupied
// aisle. Keep the far half of each pod, including its open hatch and console bank.
const cic = {front, back: rear, y: 0};
const [gunnery, guidance] = pods;
const red = 0xb1382f;

function commandPods(root: Group, frame: Frame) {
  // Extrude the chamfered roof and side along X. The stepped ends leave
  // the centreline clear between the front landing and the return walk.
  const profile = [
    [0, 3.29], [3.86, 3.29], [4.6, 2.55], [4.6, 0],
    [4.32, 0], [4.32, 2.43], [3.71, 3.04], [0, 3.04],
  ];
  const wall = new Shape(profile.map(([y,z]) => new Vector2(-z,y)));
  const shell = new ExtrudeGeometry(wall, {depth: 1, bevelEnabled: false}).rotateY(Math.PI/2);
  const shells = new InstancedMesh(shell, new MeshStandardMaterial({color: 0xd4e4ed, metalness: .2, roughness: .56}), 3);
  shells.name = 'Command pressure shells';
  root.add(shells);
  for (const [i, pod] of [cic, gunnery, guidance].entries()) {
    const {front, back: rear, y: aisle} = pod, length = rear-front, mid = (front+rear)/2;
    const half = pod === cic ? 4.6 : 2.8;
    const level = pod === cic ? 0 : pitch;
    const {box, light} = frame(level, 0, commandOffset);
    shells.setMatrixAt(i, new Matrix4().makeScale(length, half/4.6, 1)
      .setPosition(front+commandOffset, aisle, level+.16));
    box(steel, mid, aisle+half/2, .08, length, half, .16);
    box(carbon, mid, aisle+half*.93, 1.37, length-.4, .15, 2.4);
    for (const x of [front+.12, rear-.12]) {
      box(titanium, x, aisle+(half+1)/2, 1.36, .24, half-1, 2.4);
      if (x > mid && pod !== cic) {
        box(titanium, x, aisle+.5, 1.36, .24, 1, 2.4);
      } else if (pod === cic) {
        const sign = x > mid ? 1 : -1;
        box(oxide, x+sign*.36, 1.38, 1.33, .48, .76, 2.34);
        box(titanium, x+sign*.36, 3.16, 1.38, .32, 2.8, 2.36);
        light(ice, x+sign*.62, 1.08, 1.29, .04, .08, 1.9);
      } else light(ice, x, aisle+1, 1.33, .26, .07, 2.34);
      box(basalt, x, aisle+half*.4, 2.88, .24, half*.8, .64);
      box(red, x, aisle+.04, 2.87, .26, .09, .35);
    }
    const count = pod === cic ? 4 : 2, step = (length-.9)/count;
    for (let j = 0; j < count; j++) {
      const x = front+.45+(j+.5)*step;
      const screen = pod === cic ? 0xf27848 : pod === gunnery ? 0xffb063 : 0x78d6f1;
      box(basalt, x, aisle+half-.59, .7, step-.07, .49, 1.08);
      box(black, x, aisle+half-.5, 1.71, step-.05, .24, 1.27);
      light(screen, x, aisle+half-.63, 1.79, step-.28, .04, .74);
      for (const dx of [-.23, .12]) box(carbon, x+dx*step, aisle+half-.66, 1.79, .06, .04, .78);
      box(black, x, aisle+half-.93, 1.24, step-.04, .84, .12);
      light(ice, x-.21, aisle+half-1.31, 1.28, .42, .09, .06);
      box(carbon, x, aisle+half-.66, 1.59, step-.28, .04, .06);
      light(ice, x, aisle+.65, 3.15, step-.27, .19, .1);
    }
    const chairs = pod === cic ? [15.78, 18.22] : [mid];
    for (const x of chairs) {
      const y = aisle + (pod === cic ? 3.44 : 1.35);
      box(steel, x, y, .52, .74, .63, .72);
      box(titanium, x, y-.33, 1.12, .79, .16, 1.28);
      box(carbon, x, y-.44, 1.17, .62, .08, .82);
    }
    if (pod === cic) {
      box(carbon, mid, 4.645, 1.44, length, .09, 2.48);
      for (let i = 0; i < 4; i++) {
        box(titanium, front+(i+.5)*length/4, 4.765, 1.44, 2.4, .15, 2.4);
      }
      box(basalt, 17, 1.44, .6, 2.3, .75, .88);
      box(black, 17, 1.44, 1.09, 2.47, .89, .12);
      light(ice, 17, 1.44, 1.16, 2.25, .75, .04);
    }
  }
}

function bridges({box, light}: Station, number: number) {
  const entry = approachY(number);
  function clip(rect: { x: number; y: number; dx: number; dy: number }) {
    const cutY = number === 15 ? (rect.x > gunnery.back ? guidance.y : gunnery.y) : entry;
    const start = Math.max(cutY, rect.y-rect.dy/2), end = rect.y+rect.dy/2;
    return {x: rect.x, dx: rect.dx, y: (start+end)/2, dy: end-start};
  }
  // Use the walkable model's footprints, clipping at the cut face. Simplify
  // the grating to crossbars and edge beams at this scale.
  for (const walk of walkFootprints(number)) {
    const {x, dx, y, dy} = clip(walk);
    if (dy <= 0) continue;
    const alongX = dx > dy;
    for (let k = -3; k <= 3; k++) {
      if (alongX) box(carbon, x, y+k*(dy-.11)/6, .05, dx, .11, .1);
      else box(carbon, x+k*(dx-.11)/6, y, .05, .11, dy, .1);
    }
    const bays = Math.ceil(Math.max(dx,dy)/.27);
    for (let i = 0; i < bays; i++) {
      const t = (i+.5)/bays-.5;
      if (alongX) box(steel, x+t*dx, y, .13, .11, dy, .06);
      else box(steel, x, y+t*dy, .13, dx, .11, .06);
    }
    for (const sign of [-1,1]) {
      if (alongX) light(ice, x, y+sign*(dy/2-.06), .16, dx-.08, .06, .04);
      else light(ice, x+sign*(dx/2-.06), y, .16, .06, dy-.08, .04);
    }
  }
  for (const guard of guardFootprints(number)) {
    const {x, dx, y, dy} = clip(guard);
    if (dy <= 0) continue;
    box(titanium, x, y, 1.2, dx, dy, .08);
    box(steel, x, y, .7, dx, dy, .05);
    const bays = Math.ceil(Math.max(dx,dy)/.75);
    for (let i = 0; i < bays; i++) {
      const t = (i+.5)/bays-.5, solid = i%5 < 2;
      const width = solid ? Math.max(dx,dy)/bays-.04 : .06;
      box(solid ? titanium : steel, dx>dy ? x+t*dx : x, dx>dy ? y : y+t*dy, .66,
        dx>dy ? width : .08, dx>dy ? .08 : width, solid ? .77 : 1.04);
    }
  }

  // The lobby and its pressure wall follow the offset down to the D14 hatch.
  const low = Math.min(entry, 0);
  if (low < 0) box(steel, 4.295, low/2, .08, 4.09, -low, .16);
  const gap = number === 16 ? .85 : 1;
  for (const [a,b] of [[low,entry-gap], [entry+gap,11.65]]) {
    if (b > a) box(basalt, 6.34, (a+b)/2, 1.83, .2, b-a, 3.34);
  }
  for (const sign of [-1,1]) {
    if (entry+sign < low) continue;
    box(titanium, 6.34, entry+sign, 1.36, .31, .18, 2.4);
    box(carbon, 6.34, entry+sign*.525, 2.98, .33, 1.05, 1.04);
    light(ice, 6.34, entry+sign*.525, 2.53, .35, .88, .12);
  }
}

function commandDeck(station: Station, number: number, tint: number) {
  const {box, light} = station;
  const lobby = 4.295;
  // Half of the 30.8 m square, with a continuous armoured perimeter.
  box(steel, -.18, 7.7, .08, 13.04, 15.4, .16);
  box(steel, 15.22, 13.525, .08, 17.76, 3.75, .16);
  for (const x of [-6.56, 23.96]) {
    box(basalt, x, 7.7, 1.75, .28, 15.4, pitch);
    box(titanium, x, .05, 1.75, .29, .12, pitch-.08);
    box(carbon, x, -.03, 1.75, .14, .08, pitch-.39);
    for (const z of [.39, 3.11]) box(red, x, -.09, z, .23, .05, .27);
  }
  for (const [a,b] of [[-6.42,lobby-1.045], [lobby+1.045,23.82]]) {
    box(basalt, (a+b)/2, 15.26, 1.75, b-a, .28, pitch);
  }
  box(carbon, 15.17, 11.58, 1.75, 17.66, .14, pitch);
  // Lift A is on the retained side, beyond the square and facing the lobby.
  for (const sign of [-1,1]) {
    box(steel, lobby+sign*.527, 14.99, 1.353, 1.04, .11, 2.386);
    light(ice, lobby+sign*1.134, 14.84, 1.4, .06, .04, 2.2);
  }
  box(tint, lobby, 15.12, 3.023, 2.24, .4, .954);
  box(titanium, 2.25, .94, 1.36, .31, .18, 2.4);
  box(carbon, 2.25, .54, 2.98, .33, 1.08, 1.04);
  light(ice, 2.25, .44, 2.53, .35, .88, .12);
  for (const [a,b] of [[11.65,12.55], [14.45,15.12]]) {
    box(basalt, 6.34, (a+b)/2, 1.83, .2, b-a, 3.34);
  }
  for (const x of [8.15, 10.65, 13.15, 15.65, 18.15, 20.65]) {
    box(tint, x, 14.41, .74, 2.21, 1.14, 1.16);
    light(ice, x, 14.97, 3.05, 1.8, .2, .12);
  }
  for (const y of [0, 6.1, 12.2]) {
    if (y < 12) box(steel, -2.1, y+3.05, 1.83, 8.7, .16, 3.34);
    box(basalt, 2.25, y+2, 1.83, .16, 2.1, 3.34);
    if (y < 12) box(basalt, 2.25, y+4.1, 1.83, .16, 2.1, 3.34);
    for (const x of [-2.52, .32]) {
      box(tint, x, y+1.88, .63, 2.1, 1.12, .94);
      box(carbon, x, y+2.41, 1.55, 2.19, .17, 1.31);
      light(0x78cbdc, x, y+2.31, 1.69, 1.77, .05, .77);
      box(basalt, x, y+.83, .54, .72, .78, .72);
      box(steel, x, y+.47, 1.12, .72, .11, .82);
      light(0xffedd6, x, y+.47, 3.27, 2.39, .23, .14);
    }
  }
  bridges(station, number);
  if (number === 16) {
    // Recessed service sump under the entry grating and return walk.
    box(black, 15.17, 5.825, -.42, 17.66, 11.65, .16);
    for (const x of [8, 11, 14, 17, 20, 23]) {
      box(basalt, x, 2.86, -.17, .35, 1, .34);
      light(ice, x, 2.86, .01, .15, .74, .04);
    }
  } else if (number === 14) {
    box(carbon, 8.7, 7.7, 3.42, 30.8, 15.4, .16);
    for (let i = 0; i <= 5; i++) {
      const x = 6.52+i*3.46;
      box(steel, x, 11.35, -1.9, .34, .31, 9.75);
      box(steel, x, 5.75, 3.13, .34, 11.5, .43);
      if (i < 5) for (const y of [1.92, 5.41, 8.75]) light(ice, x+1.73, y, 3.14, 2.73, .38, .16);
    }
  }
}

// Illuminated numerals built with the other lamp instances, independent of fonts or a canvas.
function panel(frame: Frame, level: number, number: number, tint: number, zoneEnd: boolean) {
  const {box, light} = frame(level);
  // Break the stripe at every change of use, even between zones of the same colour.
  box(black, -27.88, -.52, 1.75, .95, .25, pitch);
  light(tint, -27.88, -.68, zoneEnd ? 2 : 1.75, .66, .1, zoneEnd ? 3 : pitch);
  if (zoneEnd) {
    box(carbon, -26.28, -.47, .34, 2.23, .21, .68);
    for (const x of [-27.11, -26.58, -25.42]) box(steel, x, -.62, .34, .3, .18, .68);
    light(tint, -25.99, -.61, .34, .59, .18, .27);
  }
  // Keep the directory outside the command belt even at its 25.07 m corners.
  box(steel, 26.42, .37, 1.75, 2.5, 1.05, 3.44);
  box(black, 26.42, -.21, 1.75, 2.36, .14, 3.24);
  light(tint, 25.39, -.3, 1.75, .14, .05, 2.97);
  const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  for (const [i, digit] of String(number).padStart(2, '0').split('').entries()) {
    const x = 26.01 + i*1.05, segments = digits[Number(digit)];
    for (const [key, z] of [['a', 2.72], ['g', 1.75], ['d', .78]] as const) {
      if (segments.includes(key)) light(0xe6f5f5, x, -.32, z, .86, .06, .25);
    }
    for (const [key, dx, z] of [['f', -.32, 2.23], ['b', .32, 2.23], ['e', -.32, 1.27], ['c', .32, 1.27]] as const) {
      if (segments.includes(key)) light(0xe6f5f5, x+dx, -.32, z, .22, .06, .8);
    }
  }
  if (isCommandDeck(number)) return;
  for (const sign of [-1, 1]) {
    // Shaft indexing lamps and the exposed service raceway at the edge of each deck.
    box(black, sign*3.17, -.25, 1.75, .48, .09, 1.03);
    light(tint, sign*3.17, -.32, 1.75, .22, .06, .69);
    const edge = cutEdge - .08*Math.tan(cut);
    box(titanium, sign*(3.4+edge)/2, .04, .08, edge-3.4, .08, .16);
    const ceiling = number === 17 && sign > 0 ? pitch-.5 : pitch;
    const end = cutEdge - .45*Math.tan(cut);
    box(carbon, sign*(3.4+end)/2, .21, ceiling-.22, end-3.4, .48, .44);
    box(tint, sign*(3.4+end)/2, -.04, ceiling-.22, end-3.4, .05, .21);
    for (const r of [5, 9.8, 16.6, 21/Math.cos(cut)]) {
      light(0xffedd6, sign*r, .04, ceiling-.5, r > 6 && r < 20 ? 2.9 : 1.3, .25, .12);
    }
  }
}

// The cut follows opposite corners. A command plan keeps all eight flats
// and just the selected row, using the same dimensions as the cutaway.
function pressureVessel(deck?: number) {
  const parts: BufferGeometry[] = [];
  const fullRing = deck !== undefined;
  const first = fullRing ? 16-deck : 0, last = fullRing ? first : 2;
  const bottom = first*pitch, top = (last+1)*pitch;
  function corners(flat: number) {
    const r = flat / Math.cos(cut);
    return Array.from({length: fullRing ? 8 : 5}, (_, i) => new Vector2(r*Math.cos(i*2*cut), r*Math.sin(i*2*cut)));
  }
  function paint(geometry: BufferGeometry, color: number) {
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    const tint = new Color(color);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function plate(shape: Shape, z: number, height: number, color: number) {
    paint(new ExtrudeGeometry(shape, {depth: height, bevelEnabled: false, curveSegments: 16}).translate(0,0,z), color);
  }
  function band(inner: number, outer: number, z: number, height: number, color: number) {
    const rim = corners(outer), bore = corners(inner).reverse();
    const shape = new Shape(fullRing ? rim : [...rim, ...bore]);
    if (fullRing) shape.holes.push(new Shape(bore));
    plate(shape, z, height, color);
  }
  if (fullRing) {
    band(innerFlat, skin, bottom, pitch, steel);
    // The armoured square is isolated from the outer skin by service bays.
    // Cut the apron around both lift wells as well as the command rooms.
    const inShipAxes = (x: number, y: number) => new Vector2(x,y).rotateAround(new Vector2(), cut);
    const apron = new Shape(corners(innerFlat));
    const outline = [
      [-15.4,-15.4], [-5.955,-15.4], [-5.955,-18.7], [-2.855,-18.7], [-2.855,-15.4], [15.4,-15.4],
      [15.4,15.4], [-2.855,15.4], [-2.855,18.7], [-5.955,18.7], [-5.955,15.4], [-15.4,15.4],
    ];
    apron.holes.push(new Shape(outline.reverse().map(([x,y]) => inShipAxes(x,y))));
    plate(apron, bottom, .16, carbon);
    for (let face = 0; face < 4; face++) {
      for (const y of [-8, -2, 2, 8]) {
        const shape = new Shape([[15.4,y-.11], [22,y-.11], [22,y+.11], [15.4,y+.11]]
          .map(([x,v]) => inShipAxes(x,v).rotateAround(new Vector2(), face*Math.PI/2)));
        plate(shape, bottom+.16, pitch-.16, basalt);
      }
    }
  } else {
    band(innerFlat, skin, -halfHeight, 2*halfHeight, steel);
    for (const z of [-halfHeight-.04, halfHeight]) plate(new Shape(corners(skin)), z, .04, steel);
    // Close the circular lift trunk flush with the D13 floor.
    const cap = new Shape();
    cap.absarc(0, 0, 3.4, 0, Math.PI, false);
    plate(cap, 3*pitch, .16, carbon);
  }

  // Continuous laminate behind three rows of replaceable strike plates.
  band(22.04, 22.35, bottom, top-bottom, carbon);
  band(22.35, 22.88, bottom, top-bottom, basalt);
  if (first === 0) band(22.88, 23.16, 0, .36, oxide);
  if (last === 2) band(22.88, 23.16, top-.36, .36, oxide);
  // Match the shipyard's clipped corners and 70 mm expansion seams.
  const span = 22.88*Math.tan(cut), w = span/4-.035;
  for (let row = first; row <= last; row++) {
    const lo = Math.max(row*pitch, .36) + .035;
    const hi = Math.min((row+1)*pitch, 3*pitch-.36) - .035;
    const profile = [[-w+.3, lo], [w-.3, lo], [w, lo+.3], [w, hi-.3],
      [w-.3, hi], [-w+.3, hi], [-w, hi-.3], [-w, lo+.3]];
    const shape = new Shape(profile.map(([y,z]) => new Vector2(y,z)));
    const panel = new ExtrudeGeometry(shape, {depth: .22, bevelEnabled: false}).rotateX(Math.PI/2).rotateZ(Math.PI/2);
    for (let face = 0; face < (fullRing ? 8 : 4); face++) {
      for (let col = 0; col < 4; col++) {
        paint(panel.clone().translate(22.88, (col-1.5)*span/2, 0).rotateZ((2*face+1)*cut), titanium);
      }
    }
  }
  const geometry = mergeGeometries(parts);
  // Plans use ship axes and measure height from the top of the deck slab.
  if (fullRing) geometry.rotateZ(-cut).translate(0,0,-bottom-.16);
  const hull = new Mesh(geometry, new MeshStandardMaterial({vertexColors: true, metalness: .24, roughness: .61}));
  hull.name = 'Pressure vessel';
  return hull;
}

export function commandPressureSlice(number: number) {
  if (!isCommandDeck(number)) throw new RangeError('Command pressure slices cover decks 14 to 16');
  return pressureVessel(number);
}

// Half of the octagonal tower in the frame of the longitudinal cut.
function outline(radius: number) {
  const y = radius * Math.tan(cut);
  return [[radius, y], [radius, radius/2], [radius/2, radius], [-radius/2, radius],
    [-radius, radius/2], [-radius, -y]].map(([x, v]) => new Vector2(x, v).rotateAround(new Vector2(), -cut));
}

function tower(root: Group, frame: Frame) {
  const wall = new Shape([...outline(28), ...outline(25.6).reverse()]);
  const shell = new ExtrudeGeometry(wall, {depth: 112, bevelEnabled: false}).translate(0, 0, -56);
  root.add(new Mesh(shell, new MeshStandardMaterial({color: basalt, metalness: .3, roughness: .63})));
  root.add(pressureVessel());

  // Armour, longerons and strap ties on the uncut side.
  for (let i = 1; i <= 4; i++) {
    const {box, light, pipe} = frame(0, i*Math.PI/4 - cut);
    const corner = i % 2 === 1;
    const r = corner ? 29.7 : 28, width = corner ? 19.6 : 23.4;
    for (let z = -49; z < 56; z += 14) {
      for (const sign of [-1, 1]) {
        box(steel, r+.14, sign*width/4, z, .4, width/2-.19, 13.77);
        box(basalt, r+.35, sign*width/4, z, .23, width/2-.54, 13.44);
        box(carbon, r+.48, sign*(width/2-1.24), z, .14, 1.42, 11.5);
        box(titanium, r+.57, sign*(width/2-1.24), z+3.6, .12, .51, 3.5);
      }
    }
    box(carbon, r+.54, 0, 0, .26, 11.4, 112);
    box(corner ? oxide : steel, r+.84, 0, 0, .4, 10.8, 110);
    for (const y of [-4, 0, 4]) box(corner ? copper : basalt, r+1.08, y, 0, .12, .72, 109);
    for (let z = -53; z <= 53; z += 5) {
      box(carbon, r+1.17, 0, z, .43, 11.24, .73);
      light(0xffce86, r+1.4, 0, z, .07, 1.42, .19);
    }

    // Run the service lines over flats, away from the projecting corners.
    // Paired struts flank each line, with the middle pair just below D16.
    const depth = (corner ? 38.4/Math.SQRT2 : 25.6) - skin;
    for (const y of [-4, 4]) {
      pipe(corner ? copper : steel, 24.38, y, 0, 1.86, 1.86, 112);
      for (let z = -56; z <= 56; z += 14) {
        const centreZ = z === 0 ? -.5 : Math.max(-55.5, Math.min(55.5, z));
        for (const side of [-1, 1]) box(steel, skin+depth/2, y+side*1.28, centreZ, depth, .56, .98);
      }
    }
  }

  const {box, pipe} = frame();
  // Exposed service risers opposite the illuminated deck directory.
  box(black, -26.28, .83, 0, 2.23, .24, 112);
  for (const x of [-27.11, -26.58, -25.99, -25.42]) {
    const d = x === -25.99 ? .56 : .34;
    pipe(x === -25.99 ? oxide : titanium, x, .32, 0, d, d, 112);
    for (let z = -52.5; z < 56; z += 7) pipe(carbon, x, .32, z, d+.1, d+.1, .53);
  }
  for (const side of [-1, 1]) {
    box(carbon, side*29.13, .33, 0, 2.34, .83, 112);
    box(steel, side*29.01, -.16, 0, 1.8, .27, 112);
    box(oxide, side*29.51, -.36, 0, .59, .23, 112);
    for (let z = -55.5; z < 56; z += 7) {
      box(black, side*29.13, -.48, z, 2.34, .49, .92);
      box(titanium, side*28.93, -.74, z, 1.48, .1, .34);
    }
  }
}

function lifts(frame: Frame) {
  for (let i = 0; i <= 4; i++) {
    // The square decks have a lobby beside the well, outside the central trunk.
    for (const [bottom, top] of [[-halfHeight, -.5], [3*pitch+.16, halfHeight]]) {
      const {box} = frame((bottom+top)/2, i*Math.PI/4);
      box(oxide, 3.16, 0, 0, .33, .48, top-bottom);
      box(steel, 2.89, 0, 0, .18, .29, top-bottom);
    }
  }
  // Lift A and its tracks run outside the armour. Its twin is on the
  // removed side of the cut.
  const {box} = frame();
  const x = 4.295+commandOffset;
  for (const sign of [-1,1]) {
    box(basalt, x+sign*1.45, 16.95, 1.5*pitch, .2, 3.1, 3*pitch);
    box(oxide, x+sign*1.24, 17, 1.5*pitch, .2, .33, 3*pitch);
  }
  box(basalt, x, 18.6, 1.5*pitch, 3.1, .2, 3*pitch);
  // Place the two lift cars at landings either side of the stack centre.
  for (const [x, z] of [[-1.32, -7 * pitch], [1.32, 4 * pitch]]) {
    const {box, light} = frame(z, -cut);
    box(basalt, x, 0, 1.45, 2.4, 3.24, 2.9);
    box(black, x, -1.63, 1.45, 1.98, .11, 2.6);
    for (const dx of [-.45, .45]) box(titanium, x+dx, -1.7, 1.33, .85, .14, 2.17);
    light(0xffbd69, x, -1.71, 2.59, 1.76, .11, .18);
  }
}

function plates(decks: Deck[], centre: number) {
  // Step up onto the ring aisles and trace their inner edges in brass.
  const brass = 0xd5934b;
  const profile = [
    [3.4, 0, black], [innerFlat, 0, carbon], [innerFlat, .16, steel], [21.78, .16, steel],
    [21.78, .175, carbon], [20.53, .175, carbon], [20.53, .18, brass], [20.4, .18, brass],
    [20.4, .16, basalt], [13.25, .16, steel], [5.65, .16, basalt], [5.65, .175, carbon],
    [5.56, .18, brass], [5.46, .18, brass], [5.44, .175, carbon], [4.1, .175, carbon],
    [4.1, .16, steel], [3.4, .16, steel], [3.4, 0, carbon],
  ];
  const shape = new LatheGeometry(profile.map(([r,z]) => new Vector2(r,z)), 32, Math.PI/2, Math.PI)
    .rotateX(Math.PI/2);
  const positions = shape.getAttribute('position');
  const colors = new Float32Array(positions.count*3);
  const tint = new Color();
  for (let i = 0; i < positions.count; i++) {
    const [r,,color] = profile[i % profile.length];
    // Project the outer aisle and its marking onto the flats, leaving the
    // trunk and central lobby round. Every eighth slice is a corner.
    if (r >= 20.4) {
      const x = positions.getX(i), y = positions.getY(i), scale = r / apothem(x,y);
      positions.setXY(i, x*scale, y*scale);
    }
    tint.setHex(color).multiplyScalar(3 / (3 + positions.getY(i))).toArray(colors, i*3);
  }
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const mesh = new InstancedMesh(shape, new MeshStandardMaterial({vertexColors: true, flatShading: true}), decks.length);
  mesh.name = 'Transverse floors';
  decks.forEach((deck, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(0, 0, deck.floor_m-centre)));
  return mesh;
}

export function createStack(decks: Deck[]) {
  const centre = Math.min(...decks.map(deck => deck.floor_m)) + halfHeight;
  const root = new Group();
  root.name = arsia.name + ' deck stack';
  const section = new Group();
  section.rotation.z = cut;
  root.add(section);
  const {frame, build} = fittings();
  tower(section, frame);
  lifts(frame);
  commandPods(section, frame);
  section.add(plates(decks.filter(d => !isCommandDeck(d.number)), centre));
  for (const deck of decks) {
    const level = deck.floor_m-centre, tint = zones[deck.kind] ?? steel;
    const next = decks.find(d => d.number === deck.number+1);
    panel(frame, level, deck.number, tint, next?.use !== deck.use);
    if (isCommandDeck(deck.number)) {
      commandDeck(frame(level, 0, commandOffset), deck.number, tint);
      continue;
    }
    for (let i = 0; i < 4; i++) {
      const angle = i*Math.PI/4;
      sector(frame, level, i, deck, tint);
      const height = deck.number === 17 && i < 3 ? 2.84 : 3.34;
      const wallEnd = 20.2 / Math.cos(cut);
      if (i) frame(level, angle).box(steel, (6.7+wallEnd)/2, 0, .16+height/2, wallEnd-6.7, .16, height);
    }
  }
  build(section);

  // The main target spans every floor, including the gaps in the lift trunk and the signs.
  // Its shape also defines the illuminated bands around the active compartment.
  const shape = new ExtrudeGeometry(new Shape(outline(30)), {depth: 1, bevelEnabled: false})
    .translate(0, -.89, 0);
  const wash = new MeshBasicMaterial({color: 0xff8028, transparent: true, opacity: .24, depthWrite: false});
  const target = new Mesh(shape, new MeshBasicMaterial({side: DoubleSide}));
  target.visible = false;
  target.position.z = -halfHeight;
  target.scale.z = 2*halfHeight;
  // These two approaches project forward of the normal cut. An oblique
  // click on either would otherwise pass through it and select the deck behind.
  const extension = new BoxGeometry();
  const balconyEdge = Math.max(...walkFootprints(14).map(r => r.x+r.dx/2));
  const firstCrossing = Math.min(...walkFootprints(15).filter(r => r.y === 0).map(r => r.x-r.dx/2));
  const steps = [
    {number: 14, start: 2.25, end: balconyEdge, y: approachY(14)},
    {number: 15, start: firstCrossing, end: gunnery.back, y: gunnery.y},
  ].map(({number, start, end, y}) => {
    const mesh = new Mesh(extension, target.material);
    mesh.visible = false;
    mesh.scale.set(end-start, -.89-y, pitch);
    mesh.position.set(commandOffset+(start+end)/2, (y-.89)/2, (16.5-number)*pitch);
    section.add(mesh);
    return {number, mesh};
  });
  const targets = [target, ...steps.map(s => s.mesh)];
  const marker = new Group();
  marker.name = 'Selected deck';
  marker.visible = false;
  const fill = new Mesh(shape, wash);
  fill.scale.z = pitch;
  const stepFill = new Mesh(extension, wash);
  marker.add(fill, stepFill);
  const border = new Shape(outline(30));
  border.holes.push(new Shape(outline(29.52).map(p => p.setY(p.y + .44))));
  const ring = new ExtrudeGeometry(border, {depth: 1, bevelEnabled: false}).translate(0, -.89, 0);
  const edge = new MeshBasicMaterial({color: 0xff9c43, toneMapped: false});
  for (const z of [0, pitch-.28]) {
    const rim = new Mesh(ring, edge);
    rim.position.z = z;
    rim.scale.z = .28;
    marker.add(rim);
  }
  section.add(target, marker);

  function select(number: number) {
    const deck = decks.find(d => d.number === number);
    marker.visible = !!deck;
    if (deck) marker.position.z = deck.floor_m-centre;
    const step = steps.find(s => s.number === number);
    stepFill.visible = !!step;
    if (step) {
      stepFill.position.copy(step.mesh.position).setZ(pitch/2);
      stepFill.scale.copy(step.mesh.scale);
    }
  }

  function pick(ray: Raycaster) {
    section.updateWorldMatrix(true, true);
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    // The upper face of a projecting step still belongs to that same deck.
    const step = steps.find(s => s.mesh === hit.object);
    if (step) return step.number;
    // End caps belong to the outermost deck. Clamp round-off at either boundary.
    const z = Math.max(-halfHeight, Math.min(halfHeight - 1e-6, section.worldToLocal(hit.point).z)) + centre;
    return decks.find(d => z >= d.floor_m && z < d.floor_m+pitch)?.number ?? null;
  }
  return {root, select, pick};
}
