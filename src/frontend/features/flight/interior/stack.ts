import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  RepeatWrapping, Shape, Vector2, Vector3,
  type Material, type Raycaster,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { arsia } from '../vehicles';
import { cornerX, cornerY, innerRow, partitionStart } from './aisle';
import { lowerRoom, pods, roomFront, roomRear, roomLength, roomHalfWidth, roomSkin, vestibuleFront } from './commandRooms';
import { sumpFootprints } from './cicHall';
import { bridgeLanding, guardFootprints, trussFootprints, walkFootprints } from './cicWalks';
import { approachY, bridgeStart, commandOffset, hallEnd, hallHalfWidth, hallStart, isCommandDeck } from './commandLayout';
import { fixturePositions } from './fittings';
import { liftDepth, liftDoorX, liftWidth, liftX } from './lifts';
import { deckHalf, dividerEnd, faceHalfSpan, faceRadius, flatHalf, outerHatch, pressureOutline } from './pressure';

type Deck = { number: number; floor_m: number; use: string; kind: string };
const pitch = 3.5, halfHeight = 56, cut = Math.PI / 8;
const skin = deckHalf + .03, backing = deckHalf + .88, belt = deckHalf + 1.16;
// arsia._tower has 52 m flats and 9 m chamfers. The aft cuts deepen to
// 18 m for the braking jets. _loft insets each *vertex* radially before
// interpolating between these two stations in the 352 m section frame.
const towerFlat = 35, bevel = 9, aftBevel = 18, inset = 2.4*1.125;
const aftZ = 290.125-352, shoulderZ = 326.125-352;
function towerProfile(z: number) {
  const t = Math.max(0, (shoulderZ-z)/(shoulderZ-aftZ));
  const run = towerFlat-bevel, aft = towerFlat-aftBevel;
  const scale = 1-inset/Math.hypot(towerFlat,run), taper = 1-inset/Math.hypot(towerFlat,aft);
  return {
    outer: run*(1-t) + aft*t,
    bore: towerFlat*(scale*(1-t) + taper*t),
    inner: run*scale*(1-t) + aft*taper*t,
  };
}
const riserX = -towerProfile(-halfHeight).bore+1.12, directoryX = towerFlat-1.58, markerFlat = towerFlat+2.4;
const liftBack = liftDoorX + liftDepth, halfShaft = liftWidth / 2;
const hallRadius = (hallEnd - hallStart) / 2;
const black = 0x10151d, carbon = 0x232e39, basalt = 0x414d5c, steel = 0x788b9d;
const titanium = 0xb6c4cc, bone = 0xe5e1d7, oxide = 0xe96020, copper = 0x9f5232;
const zones: Record<string, number> = {
  ops: 0x5f9faf, cabins: 0x83aa98, mess: 0xdaba78,
  medical: 0xb497ba, plant: 0xdd9952, stores: 0xb58161,
};

// Each frame places parts in metres along a sector's radial, tangential and thrust axes.
type Part = { matrix: Matrix4; color: number };
function fittings() {
  const boxes: Part[] = [], lights: Part[] = [], pipes: Part[] = [], shells: Part[] = [];
  function frame(level = 0, angle = 0, offsetX = 0) {
    const c = Math.cos(angle), s = Math.sin(angle);
    function place(parts: Part[]) {
      return (color: number, x: number, y: number, z: number, w: number, d: number, h: number, tilt = 0, rake = 0) => {
        const matrix = new Matrix4().makeRotationZ(angle);
        if (tilt) matrix.multiply(new Matrix4().makeRotationX(tilt));
        if (rake) matrix.multiply(new Matrix4().makeRotationY(rake));
        matrix.scale(new Vector3(w, d, h)).setPosition(x*c - y*s + offsetX, x*s + y*c, z + level);
        parts.push({ matrix, color });
      };
    }
    return { box: place(boxes), light: place(lights), pipe: place(pipes), shell: place(shells) };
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
        const interior = Math.max(Math.abs(x), Math.abs(y)) < deckHalf && Math.abs(x)+Math.abs(y) < deckHalf+flatHalf;
        const exposure = interior && lit ? 3 / (3 + Math.max(y, 0)) : 1;
        mesh.setColorAt(i, tint.setHex(color).multiplyScalar(exposure));
      });
      root.add(mesh);
    }
    batch('Command pressure shells', shells, new BoxGeometry(), metal);
    batch('Bulkheads and fittings', boxes, new BoxGeometry(), metal);
    batch('Service lines and machinery', pipes, new CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI/2), metal);
    batch('Work lights and signs', lights, new BoxGeometry(), new MeshBasicMaterial({toneMapped: false}));
  }
  return {frame, build};
}

type Frame = ReturnType<typeof fittings>['frame'];
type Station = ReturnType<Frame>;

// The three levels of an exposed berth rack share one frame.
function rack({box, light}: Station, x: number, y: number) {
  box(carbon, x, y, 1.72, 2.28, .1, 3.12);
  for (const sign of [-1,1]) box(steel, x+sign*1.08, y, 1.72, .12, 1.08, 3.12);
  for (const z of [.31, 1.29, 2.27]) {
    box(bone, x, y, z+.12, 2.04, 1.06, .23);
    box(zones.cabins, x+.23, y, z+.23, 1.5, 1.08, .18);
    light(0xffc787, x-.52, y, z+.82, .83, .37, .06);
  }
}

// Only the +Y row survives the longitudinal cut. Use a transverse frame
// so all three sills and the two pairs of returns share the same wall plane.
function innerHatches({box, light}: Station, ceiling: number, tint: number) {
  const mid = (ceiling+.16)/2, height = ceiling-.16;
  for (const side of [-1, 1]) {
    box(steel, (innerRow+cornerY)/2, side*cornerX, mid, innerRow-cornerY, .16, height);
    box(steel, (innerRow+cornerX)/2, side*cornerY, mid, cornerX-innerRow, .16, height);
    for (const [start, end] of [[1,innerRow-1], [innerRow+1,cornerX+.08]]) {
      const x = side*(start+end)/2, width = end-start;
      box(carbon, innerRow, x, mid, .18, width, height);
      box(tint, innerRow-.1, x, 2.43, .02, width-.08, .36);
    }
  }
  for (const x of [-innerRow, 0, innerRow]) {
    box(oxide, innerRow, x, .18, .53, 2, .04);
    box(steel, innerRow, x, (ceiling+2.56)/2, .18, 2, ceiling-2.56);
    light(0xbde9ef, innerRow-.1, x, 2.78, .02, 1.85, .11);
    for (const side of [-1,1]) light(0x92e6df, innerRow-.1, x+side*1.17, 1.53, .02, .11, .37);
    light(0xfff4d6, innerRow-1.2, x, ceiling-.16, .13, 1.2, .1);
  }
}

// Simplify the shipyard's room modules at stack scale, retaining their
// footprints. Each one faces local -Y, just like the walkable fittings.
const footprints: Record<string, [number, number]> = {
  ops: [2.18, 1.91], cabins: [2.28, 1.08], medical: [2.28, 1.07],
  mess: [2.19, 1.56], plant: [2.17, 1.04], stores: [2.21, 1.17],
};

function furnish(station: Station, kind: string, tint: number, x: number, y: number) {
  const {box, light, pipe} = station;
  if (kind === 'cabins') rack(station, x, y);
  else if (kind === 'ops') {
    box(basalt, x, y-.62, .51, .68, .6, .7);
    box(carbon, x, y-.87, 1.1, .7, .17, .98);
    box(tint, x, y+.48, .74, 2.18, .95, 1.16);
    box(black, x, y+.48, 1.38, 2, .89, .14);
    box(carbon, x, y+.85, 1.72, 1.95, .15, .58);
    light(0x78cbdc, x, y+.76, 1.72, 1.78, .04, .43);
  } else if (kind === 'medical') {
    box(tint, x, y, .54, 1.64, .84, .76);
    box(bone, x, y, .96, 2.25, 1.07, .21);
    box(steel, x-1, y, 1.32, .2, 1.07, .65);
    light(0x83ede0, x-.87, y, 1.43, .06, .9, .18);
  } else if (kind === 'mess') {
    box(steel, x, y, .49, .48, .91, .66);
    box(tint, x, y, .88, .98, 1.56, .12);
    for (const dx of [-.82, .82]) box(basalt, x+dx, y, .42, .54, 1.36, .52);
  } else if (kind === 'plant') {
    for (const dx of [-.48, .48]) {
      pipe(steel, x+dx, y, 1.48, .82, .82, 2.64);
      for (const z of [.46, 2.49]) pipe(carbon, x+dx, y, z, .86, .86, .3);
      pipe(tint, x+dx, y, 2.1, .84, .84, .24);
      pipe(copper, x+dx, y, 3.15, .32, .32, .7);
    }
  } else if (kind === 'stores') {
    box(carbon, x, y, 1.455, 2.21, 1.09, 2.59);
    for (const dx of [-.54,.54]) for (const z of [.83, 2.06]) {
      box(tint, x+dx, y-.565, z, 1.01, .04, 1.09);
    }
  }
}

function room(frame: Frame, level: number, angle: number, side: number, kind: string, tint: number, corner: boolean) {
  const p = fixturePositions, [width, depth] = footprints[kind];
  const yaw = angle + (side < 0 ? Math.PI : 0);
  const wall = frame(level, yaw+side*cut), aisle = frame(level, yaw);
  const inset = p.wallInset+depth/2;
  if (kind !== 'ops' && kind !== 'mess') furnish(wall, kind, tint, side*p.near, -inset);
  for (const x of [p.far, p.end]) furnish(wall, kind, tint, side*x, -inset);
  furnish(frame(level, angle-Math.PI/2), kind, tint, -side*(p.facingInset+width/2), p.facingBack-depth/2);
  // Only A, C, E and G have a ninth rack, on the port side of the aisle.
  if (kind !== 'cabins' || (!corner && side > 0)) {
    furnish(aisle, kind, tint, side*p.islandX, p.islandInset+depth/2);
  }
  wall.box(carbon, side*p.utility, -p.wallInset-.41, 1.47, 2.24, .82, 2.62);
  wall.light(tint, side*p.utility, -p.wallInset-.83, 2.58, 1.91, .02, .06);
  if (corner) {
    aisle.box(basalt, side*p.cornerX, p.cornerY, .66, 1.72, .81, 1);
    aisle.box(tint, side*p.cornerX, p.cornerY, 1.24, 1.88, .92, .16);
  }
}

// The section exposes three complete sectors and half of each lift sector.
function sector(frame: Frame, level: number, i: number, deck: Deck, tint: number) {
  const angle = i*Math.PI/4, {kind} = deck;
  const {box, light} = frame(level, angle);
  const ceiling = deck.number === 17 ? lowerRoom.ceiling+.16 : pitch;
  const atLift = i === 0 || i === 4;
  const reach = atLift ? liftDoorX : faceRadius(i, deckHalf-1.6);
  const jamb = outerHatch*Math.tan(cut);
  for (const side of [-1, 1]) {
    if (atLift && (i === 0 ? side < 0 : side > 0)) continue;
    box(basalt, outerHatch, side*(1+jamb)/2, ceiling/2+.08, .15, jamb-1, ceiling-.16);
    box(tint, outerHatch, side*(1+jamb)/2, 2.43, .19, jamb-1, .36);
    for (const r of [4.9, 8.3, 12.2, 17.6, 21.5, 25.4, 29.3]) {
      const length = r > 7 && r < 23 ? 3.15 : 1.2;
      if (r+length/2 > reach || (!atLift && r === 4.9)) continue;
      if (deck.number === 17 && atLift && r-length/2 < (i === 4 ? -lowerRoom.wellStart : lowerRoom.rear)) continue;
      light(0xfff4d6, r, side*.78, ceiling-.16, length, .13, .1);
    }
    if (footprints[kind]) room(frame, level, angle, side, kind, tint, i%2 === 1);
  }
  const mid = atLift ? (i === 0 ? .5 : -.5) : 0, width = atLift ? 1 : 2;
  box(oxide, outerHatch, mid, .18, .55, width, .04);
  box(carbon, outerHatch, mid, (ceiling+2.56)/2, .22, width, ceiling-2.56);
  light(0xbde9ef, outerHatch, mid, 2.78, .24, width-.15, .11);
}

const ice = 0xbde9ef;

// Cut through Gunnery and the CIC, leaving GNC enclosed beyond the central bridge.
const cic = {front: roomFront, back: roomRear, y: 0};
const [gunnery, guidance] = pods;

function commandPods(frame: Frame) {
  for (const pod of [cic, gunnery, guidance]) {
    const {front, back: rear, y: aisle} = pod, mid = (front+rear)/2;
    const {shell, box, light} = frame(pod === cic ? 0 : pitch, 0, commandOffset);
    const full = pod === guidance, sides = full ? [-1,1] : [1];
    const width = full ? 2*roomHalfWidth : roomHalfWidth, centre = full ? aisle : aisle+width/2;
    const height = 3.25-roomSkin, opening = 2.34, inside = roomLength-2*roomSkin;
    box(steel, mid, centre, .08, roomLength, width, .16);
    shell(titanium, mid, centre, .16+height+roomSkin/2, roomLength, width, roomSkin);
    box(carbon, mid, full ? centre : centre-roomSkin/2, .16+(height+3.04)/2, inside, width-sides.length*roomSkin, height-3.04);
    for (const side of sides) {
      shell(titanium, mid, aisle+side*(roomHalfWidth-roomSkin/2), .16+height/2, inside, roomSkin, height);
      box(steel, mid, aisle+side*(roomHalfWidth-.19), 3.435, roomLength, .38, .05);
      if (pod === cic) {
        // Approximate the exposed pair of flush disks in the lamp batch.
        for (const x of [mid-2.15,mid+2.15]) for (let i = -2; i <= 2; i++) {
          light(ice, x+.172*i, 1.8, 3.19, .172, .86*Math.sqrt(1-(i/2.5)**2), .02);
        }
        light(ice, mid, roomHalfWidth-.09, 2.84, inside-.6, .11, .13);
        continue;
      }
      box(black, mid, aisle+side*2.11, 3.13, inside, .41, .14);
      for (let i = -2; i <= 2; i++) {
        light(ice, mid+i*inside/5, aisle+side*2.11, 3.035, inside/5-.18, .19, .05);
      }
    }
    const screen = pod === cic ? 0xf27848 : pod === gunnery ? 0xffb063 : 0x78d6f1;
    for (const end of [-1,1]) {
      const x = end < 0 ? front+roomSkin/2 : rear-roomSkin/2;
      if (end > 0) {
        shell(titanium, x, centre, .16+height/2, roomSkin, width, height);
        if (pod === cic) {
          // The other recess is on the removed side of the cut.
          box(black, rear-.07, .69, 1.56, .07, 1.31, 1.72);
          box(bone, rear-.13, .69, 1.56, .05, 1.13, 1.5);
          light(0xff392b, rear-.16, .69, 2.59, .03, 1.27, .036);
          continue;
        }
        const size = full ? 2.4 : 1.2, y = full ? aisle : aisle+size/2;
        box(black, rear-roomSkin-.08, y, 1.68, .16, size, 1.88);
        light(screen, rear-roomSkin-.17, y, 1.76, .02, size-.1, 1.35);
        continue;
      }
      for (const side of sides) {
        shell(titanium, x, aisle+side*(roomHalfWidth+1)/2, .16+height/2, roomSkin, roomHalfWidth-1, height);
        box(oxide, x, aisle+side*1.055, 1.33, .08, .11, opening);
        light(ice, x, aisle+side*1.03, 1.29, .084, .06, 1.9);
      }
      const y = full ? aisle : aisle+.5, gap = full ? 2 : 1;
      shell(titanium, x, y, .16+(opening+height)/2, roomSkin, gap, height-opening);
      box(basalt, x, y, 2.84, .08, gap, .67);
      light(ice, x, y, 2.56, .084, gap-.1, .09);
    }
    // Only the uncut outer wall and its brackets remain on the far side.
    if (full) {
      const edge = aisle+roomHalfWidth, reach = hallHalfWidth-.15-edge;
      for (const x of [mid-roomLength/3, mid+roomLength/3]) {
        for (const z of [.14,2.44]) box(steel, x, edge+reach/2, z, .33, reach, .26);
      }
    }
    const seats = pod === cic ? [15.78, 18.22] : [mid-2.55, mid, mid+2.55];
    for (const side of sides) {
      const seat = aisle+side*(pod === cic ? 3.445 : 1.35);
      const desk = aisle+side*(pod === cic ? 4.17 : 2.08);
      for (const x of seats) {
        if (pod !== cic) {
          box(basalt, x, aisle+side*4.275, 1.29, 1.92, .55, 2.26);
          box(carbon, x, aisle+side*3.99, 1.44, 1.72, .03, 1.53);
        }
        box(steel, x, seat, .52, .74, .63, .72);
        box(titanium, x, seat-side*.33, 1.12, .79, .16, 1.28);
        box(carbon, x, seat-side*.44, 1.17, .62, .08, .82);
        box(basalt, x, desk, .59, 1.89, .49, .86);
        box(black, x, desk, 1.08, 1.94, .75, .12);
        box(black, x, desk+side*.25, 1.72, 1.94, .19, 1.16);
        light(screen, x, desk+side*.15, 1.76, 1.76, .04, .86);
        for (const dx of [-.4,.4]) box(carbon, x+dx, desk+side*.12, 1.76, .06, .04, .89);
        light(ice, x-.21, desk-side*.31, 1.16, .42, .09, .04);
      }
    }
    if (pod === cic) {
      for (const x of [mid-3.3,mid+3.3]) {
        box(steel, x, 2.19, -.21, .41, 4.38, .13);
        box(basalt, x, 3.77, -.3, .69, .78, .08);
      }
      for (const y of [1.43,4.21]) box(carbon, mid, y, -.086, roomLength, .13, .174);
      box(basalt, 17, 1.44, .6, 2.3, .75, .88);
      box(black, 17, 1.44, 1.09, 2.47, .89, .12);
      light(ice, 17, 1.44, 1.16, 2.25, .75, .04);
    }
  }
}

function vestibule({box, light}: Station) {
  const span = roomFront-vestibuleFront, x = (roomFront+vestibuleFront)/2;
  // Half of the three-bay tunnel and luminous square grating remain.
  box(carbon, x, 1.08, 1.61, span, .04, 2.9);
  box(steel, x+.05, .53, 2.88, span-.1, 1.06, .36);
  box(basalt, vestibuleFront+.05, .55, 2.945, .1, 1.1, .89);
  light(ice, vestibuleFront+.05, .37, 2.52, .11, .74, .04);
  for (let i = 0; i < 3; i++) {
    const mid = vestibuleFront+(i+.5)*span/3;
    box(basalt, mid, 1.035, 1.35, span/3-.12, .05, 1.78);
    light(ice, mid, 1.03, .38, span/3-.1, .04, .07);
    light(ice, mid, .72, 2.675, span/3-.15, .1, .05);
  }
  for (let i = 0; i < 12; i++) box(titanium, vestibuleFront+(i+.5)*span/12, .55, .13, .05, 1.1, .06);
  for (let i = 0; i < 6; i++) light(ice, x, (i+.5)*1.1/6, .09, span, .04, .04);
}

function bridges({box, light}: Station, number: number) {
  const entry = approachY(number);
  function clip(rect: { x: number; y: number; dx: number; dy: number }) {
    const cutY = number === 15 ? gunnery.y : entry;
    const start = Math.max(cutY, rect.y-rect.dy/2), end = rect.y+rect.dy/2;
    return {x: rect.x, dx: rect.dx, y: (start+end)/2, dy: end-start};
  }
  if (number === 16) {
    const {x, y, dx, dy} = clip(bridgeLanding);
    // The exposed half of lift B's slab rests on the hall rim and a
    // transverse web. A narrower saddle carries the first grating tie.
    box(steel, x, y, .08, dx, dy, .16);
    box(basalt, hallStart+.05, y, -.17, .1, dy, .34);
    box(basalt, bridgeStart-.1, y-.05, -.17, .2, dy-.1, .34);
    box(steel, bridgeStart+.05, .45, -.17, .1, .9, .34);
  }
  // Use the walkable model's footprints, clipping at the cut face. Simplify
  // the grating to crossbars and edge beams at this scale.
  for (const walk of walkFootprints(number)) {
    const {x, dx, y, dy} = clip(walk);
    if (dy <= 0) continue;
    const {alongX} = walk, overWell = number === 16 && x < vestibuleFront;
    for (let k = -3; k <= 3; k++) {
      if (alongX) box(carbon, x, y+k*(dy-.11)/6, .05, dx, .11, .1);
      else box(carbon, x+k*(dx-.11)/6, y, .05, .11, dy, .1);
    }
    const bays = Math.ceil((alongX ? dx : dy)/.27);
    for (let i = 0; i < bays; i++) {
      const t = (i+.5)/bays-.5;
      if (alongX) box(steel, x+t*dx, y, .13, .11, dy, .06);
      else box(steel, x, y+t*dy, .13, dx, .11, .06);
      if (overWell) light(ice, alongX ? x+t*dx : x, alongX ? y : y+t*dy, .16, alongX ? .025 : dx, alongX ? dy : .025, .005);
    }
    for (const sign of [-1,1]) {
      if (alongX) light(ice, x, y+sign*(dy/2-.06), .16, dx-.08, .06, .04);
      else light(ice, x+sign*(dx/2-.06), y, .16, .06, dy-.08, .04);
    }
  }
  // Deep stringers stop short of the CIC and Gunnery crowns.
  for (const truss of trussFootprints(number)) {
    const {x, dx, y, dy} = clip(truss);
    if (dy <= 0) continue;
    for (const side of [-1, 1]) {
      if (truss.alongX) box(basalt, x, y+side*(dy/2-.07), -.17, dx, .12, .34);
      else box(basalt, x+side*(dx/2-.07), y, -.17, .12, dy, .34);
    }
  }
  for (const guard of guardFootprints(number)) {
    const {x, dx, y, dy} = clip(guard);
    if (dy <= 0) continue;
    // The B landing's rails extend beyond their toe board to meet the wall.
    const reach = number === 16 && guard.alongX && x < bridgeStart ? dy/2 : 0;
    box(titanium, x-reach/2, y, 1.2, dx+reach, dy, .08);
    box(steel, x-reach/2, y, .7, dx+reach, dy, .05);
    const {alongX} = guard, length = alongX ? dx : dy;
    const bays = Math.max(1,Math.round(length/.7));
    for (let i = 0; i < bays; i++) {
      // Start the paired shields outboard of both lower hatch sightlines.
      const t = ((i+.5)/bays-.5) * (number === 16 && !alongX && guard.y > 0 ? -1 : 1);
      const solid = bays >= 4 && i%5 < 2 && i-i%5+2 <= bays;
      const width = solid ? length/bays-.04 : .04;
      box(solid ? titanium : steel, alongX ? x+t*dx : x, alongX ? y : y+t*dy, solid ? .63 : .68,
        alongX ? width : .05, alongX ? .05 : width, solid ? .62 : 1.04);
    }
  }

  // D14 projects forward of the cut. Keep both of its cross landings,
  // including the full span from each exposed lift to the gallery hatch.
  const low = Math.min(entry, 0), high = hallHalfWidth;
  for (const end of [hallStart, hallEnd]) {
    const side = end === hallStart ? -1 : 1, width = liftDoorX - hallRadius;
    const mid = end + side*width/2, outer = end + side*width;
    box(steel, mid, (high+low)/2, .08, width, high-low, .16);
    if (low < 0) box(carbon, mid, low/2, 3.42, width, -low, .16);
    for (const [a,b] of [[low, entry-1], [entry+1, high]]) {
      if (b > a) box(basalt, end, (a+b)/2, 1.83, .2, b-a, 3.34);
    }
    for (const sign of [-1,1]) {
      const span = (sign < 0 ? -low : high) - halfShaft;
      if (span > 0) box(basalt, outer-side*.08, sign*(halfShaft+span/2), 1.83, .16, span, 3.34);
      if (entry+sign < low) continue;
      box(titanium, end, entry+sign*1.09, 1.33, .46, .18, 2.34);
      box(carbon, end, entry+sign*.5, 3, .33, 1, 1);
      light(ice, end, entry+sign*.5, 2.53, .35, .88, .12);
    }
    box(oxide, mid, entry+.05, .17, width, .1, .02);
    light(ice, mid, entry+.39, 3.21, 1.64, .22, .1);
  }
}

function commandDeck(station: Station, number: number) {
  const {box, light} = station;
  const centre = -commandOffset, span = 2*hallRadius, depth = hallHalfWidth;
  box(carbon, centre, depth-.075, 1.75, 2*liftDoorX, .15, pitch);
  bridges(station, number);
  if (number === 16) {
    vestibule(station);
    // The sump doubles as D17's liner. Keep the opening continuous from
    // below the approach and landing to the receiving room's door plane.
    for (const [x0,x1,y0,y1] of sumpFootprints) {
      const start = Math.max(y0,0);
      if (y1 > start) box(black, (x0+x1)/2-commandOffset, (start+y1)/2, -.42, x1-x0, y1-start, .16);
    }
    const {front, halfWidth} = lowerRoom, service = halfWidth+1.15;
    for (let i = 0; i < 6; i++) {
      const x = hallStart+(i+.5)*(front-commandOffset-hallStart)/6;
      box(basalt, x, service, -.25, .35, .72, .18);
      light(ice, x, service, -.145, .15, .62, .03);
    }
  } else if (number === 14) {
    box(carbon, centre, depth/2, 3.42, 2*liftDoorX, depth, .16);
    const bays = 12, bay = (span-.36)/bays;
    for (let i = 0; i <= bays; i++) {
      const x = hallStart+.18+i*bay;
      // Recess the uprights behind the end guards of the D15 crossings.
      const foot = -2*pitch-.34, head = 3.13-.43/2;
      box(steel, x, depth-.18, (foot+head)/2, .34, .06, head-foot);
      box(steel, x, depth/2, 3.13, .34, depth, .43);
      if (i < bays) for (const y of [1.92, 5.41, 8.753, 12.1]) light(ice, x+bay/2, y, 3.14, 2.73, .38, .16);
    }
  }
}

// Step the cut to the near wall of receiving so both hatches remain in
// section. The exposed aisle and room share one floor with no partition.
function receiving({box, light}: Station) {
  const {wellStart, front, rear, halfWidth, skin, doorWidth, doorHeight, doorY, ceiling} = lowerRoom;
  const inner = doorY-doorWidth/2, outer = doorY+doorWidth/2;
  const mid = (front+rear)/2, z = .16+ceiling/2, x = front+skin/2;
  box(steel, (wellStart+rear)/2, -halfWidth/2, .08, rear-wellStart, halfWidth, .16);
  box(black, (wellStart+rear)/2, 0, .161, rear-wellStart, 2*halfWidth, .002);
  box(black, mid, -halfWidth/2, .16+ceiling+.08, rear-front, halfWidth, .16);
  box(carbon, rear-skin/2, 0, z, skin, 2*halfWidth, ceiling);
  box(black, rear-skin, 0, 1.64, .02, 2.21, 1.31);
  const pulse = [0,0,.05,-.11,.36,-.22,0,0,.074,0,0];
  for (let i = 1; i < pulse.length; i++) {
    const a = pulse[i-1], b = pulse[i];
    light(0x83eadc, rear-skin-.02, (5.5-i)*.19, 1.64+(a+b)/2, .02, Math.hypot(.19,a-b), .04, Math.atan2(a-b,.19));
  }
  box(steel, mid, halfWidth-skin/2, z, rear-front-2*skin, skin, ceiling);
  for (let i = 0; i < 8; i++) {
    const width = (rear-front-2*skin)/8, u = front+skin+(i+.5)*width;
    box(titanium, u, halfWidth-skin, 1.54, width-.04, .02, 2.35);
    box(0x307e80, u, halfWidth-skin-.02, .91, width-.04, .02, .14);
    light(ice, u, halfWidth-skin-.02, 2.51, width-.2, .02, .07);
  }
  box(carbon, x, 0, z, skin, 2*inner, ceiling);
  for (const side of [-1,1]) {
    const y = side*doorY, post = side*(outer+halfWidth)/2;
    box(basalt, x, post, z, skin, halfWidth-outer, ceiling);
    box(basalt, x, y, z+doorHeight/2, skin, doorWidth, ceiling-doorHeight);
    light(0xff5326, front, post, 1.73, .02, .1, .37);
    light(0xff5326, front, y, .23+doorHeight, .02, 1.2, .06);
    light(0xff5326, front-.275, y, .177, .04, doorWidth-.16, .006);
    box(0x307e80, mid, y, .17, rear-front-2*skin, .068, .015);
    // The doors are open, with the folded leaves on the central pier.
    const leaf = side*.275, h = .16+doorHeight/2;
    box(black, front, leaf, h, .04, .5, doorHeight-.14);
    for (const sign of [-1,1]) {
      box(titanium, front-.03, leaf, h, .02, Math.hypot(.38,1.84), .06, sign*Math.atan2(1.84,.38));
      light(ice, front, y+sign*(doorWidth/2+.03), h, .02, .025, doorHeight-.36);
    }
  }
}

// Illuminated numerals built with the other lamp instances, independent of fonts or a canvas.
function panel(frame: Frame, level: number, number: number, tint: number, zoneEnd: boolean) {
  const {box, light} = frame(level);
  // Break the stripe at every change of use, even between zones of the same colour.
  const stripe = frame(level, 0, riserX);
  stripe.box(black, -1.6, -.52, 1.75, .95, .25, pitch);
  stripe.light(tint, -1.6, -.68, zoneEnd ? 2 : 1.75, .66, .1, zoneEnd ? 3 : pitch);
  if (zoneEnd) {
    stripe.box(carbon, 0, -.47, .34, 2.23, .21, .68);
    for (const x of [-.83, -.3, .86]) stripe.box(steel, x, -.62, .34, .3, .18, .68);
    stripe.light(tint, .29, -.61, .34, .59, .18, .27);
  }
  const directory = frame(level, 0, directoryX);
  directory.box(steel, 0, .37, 1.75, 2.5, 1.05, 3.44);
  directory.box(black, 0, -.21, 1.75, 2.36, .14, 3.24);
  directory.light(tint, -1.03, -.3, 1.75, .14, .05, 2.97);
  const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  for (const [i, digit] of String(number).padStart(2, '0').split('').entries()) {
    const x = -.41 + i*1.05, segments = digits[Number(digit)];
    for (const [key, z] of [['a', 2.72], ['g', 1.75], ['d', .78]] as const) {
      if (segments.includes(key)) directory.light(0xe6f5f5, x, -.32, z, .86, .06, .25);
    }
    for (const [key, dx, z] of [['f', -.32, 2.23], ['b', .32, 2.23], ['e', -.32, 1.27], ['c', .32, 1.27]] as const) {
      if (segments.includes(key)) directory.light(0xe6f5f5, x+dx, -.32, z, .22, .06, .8);
    }
  }
  for (const sign of [-1, 1]) {
    // The cut reveals the inner half of both landing doors on every deck.
    box(steel, sign*(liftDoorX+.06), .5, 1.353, .12, 1, 2.386);
    box(tint, sign*(liftDoorX+.06), .5, 3.023, .12, 1, .954);
    box(basalt, sign*(liftDoorX+.06), (halfShaft+1)/2, 1.83, .12, halfShaft-1, 3.34);
    light(ice, sign*(liftDoorX-.02), 1.08, 1.4, .04, .06, 2.2);
    light(tint, sign*(liftDoorX+.06), -.03, 1.75, .11, .06, .69);
  }
  if (isCommandDeck(number)) return;
  // Break the overhead raceway at the sight well and receiving room.
  const ceiling = number === 17 ? lowerRoom.ceiling+.16 : pitch;
  const runs = number === 17 ? [[-liftDoorX, lowerRoom.wellStart], [lowerRoom.rear, liftDoorX]] : [[-liftDoorX,liftDoorX]];
  for (const [a,b] of runs) {
    box(carbon, (a+b)/2, .21, ceiling-.22, b-a, .48, .44);
    box(tint, (a+b)/2, -.04, ceiling-.22, b-a, .05, .21);
    for (const x of [-22, -17.6, -12.4, -8.5, -4.5, 0, 4.5, 8.5, 12.4, 17.6, 22]) {
      const length = Math.abs(x) > 6 ? 2.9 : 1.3;
      if (x-length/2 >= a && x+length/2 <= b) light(0xffedd6, x, .04, ceiling-.5, length, .25, .12);
    }
  }
}

// Cut the same pressure profile as the plan through both X lift axes.
function pressureRim(flat: number, full = false, cutY = 0) {
  const rim = pressureOutline(flat).map(([x,y]) => new Vector2(x,y));
  return full ? rim : [new Vector2(flat,cutY), ...rim.slice(0,4), new Vector2(-flat,cutY)];
}

// At plan scale each 4 m repeat covers four service plates. The latches
// and ventilation slots are flush, independent of camera and depth precision.
function apronPanels() {
  const pixels = new Uint8Array(256*256*4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.abs(x%128-63.5), v = Math.abs(y%128-63.5);
    const edge = Math.max(u, v, (u+v+11)/2);
    let value = edge > 61 ? 55 : edge > 59 ? 254 : edge > 56 ? 126 : 213;
    if (v < 11 && u > 44 && u < 51) value = 72;
    if (x > 128 && y > 128 && u < 35 && v < 33) value = y%9 < 5 ? 43 : 164;
    // Solid steel samples this neutral texel from the same batch.
    if (x < 128 && y < 128 && u < 1 && v < 1) value = 255;
    const p = 4*(y*256+x);
    pixels[p] = pixels[p+1] = pixels[p+2] = value;
    pixels[p+3] = 255;
  }
  const map = new DataTexture(pixels, 256, 256);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Plans keep all eight flats and just the selected armour course.
function pressureVessel(deck?: number) {
  const parts: BufferGeometry[] = [];
  const fullRing = deck !== undefined;
  const first = fullRing ? 16-deck : 0, last = fullRing ? first : 2;
  const bottom = first*pitch, top = (last+1)*pitch;
  type Cap = 'apron' | 'web';
  const edging = new Color(steel);
  function paint(geometry: BufferGeometry, color: number, cap?: Cap) {
    const {position, normal, uv} = geometry.attributes;
    const colors = new Float32Array(position.count * 3);
    const tint = new Color(color);
    for (let i = 0; i < position.count; i++) {
      const top = normal.getZ(i) > .99;
      if (fullRing) {
        if (top && cap === 'apron') uv.setXY(i, position.getX(i)/4, position.getY(i)/4);
        else uv.setXY(i, .25, .25);
      }
      (top && cap === 'web' ? edging : tint).toArray(colors, i*3);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function plate(shape: Shape, z: number, height: number, color: number, cap?: Cap) {
    paint(new ExtrudeGeometry(shape, {depth: height, bevelEnabled: false, curveSegments: 16}).translate(0,0,z), color, cap);
  }
  function band(inner: number, outer: number, z: number, height: number, color: number) {
    const rim = pressureRim(outer, fullRing), bore = pressureRim(inner, fullRing).reverse();
    const shape = new Shape(fullRing ? rim : [...rim, ...bore]);
    if (fullRing) shape.holes.push(new Shape(bore));
    plate(shape, z, height, color);
  }
  if (fullRing) band(deckHalf, skin, bottom, pitch, steel);
  else {
    band(deckHalf, skin, -halfHeight, 2*halfHeight, steel);
    for (const z of [-halfHeight-.04, halfHeight]) plate(new Shape(pressureRim(skin)), z, .04, steel);
  }

  // Each service deck surrounds the landings and stops at the open shafts.
  const x = liftDoorX, y = hallHalfWidth, w = halfShaft, b = liftBack;
  const recess = [[-b,w], [-x,w], [-x,y], [x,y], [x,w], [b,w]].map(([u,v]) => new Vector2(u,v));
  const rim = pressureRim(deckHalf, fullRing);
  const apron = new Shape(fullRing ? rim : [...rim, new Vector2(-b,0), ...recess, new Vector2(b,0)]);
  if (fullRing) apron.holes.push(new Shape([...recess, ...recess.map(p => p.clone().negate())]));
  for (let row = first; row <= last; row++) plate(apron, row*pitch, .16, carbon, 'apron');
  // Outer armour around the chamber and transverse webs transfer loads
  // from the long hall walls and both lift landings to the skin.
  const wall = .2;
  for (let face = 0; face < (fullRing ? 4 : 3); face++) {
    const edge = face%2 ? hallHalfWidth : liftDoorX;
    function web(start: number, end: number, low: number, high: number) {
      const shape = new Shape([[start,low], [end,low], [end,high], [start,high]]
        .map(([u,v]) => new Vector2(u,v).rotateAround(new Vector2(), face*Math.PI/2)));
      for (let row = first; row <= last; row++) plate(shape, row*pitch+.16, pitch-.16, basalt, 'web');
    }
    for (const side of [-1,1]) {
      if (!fullRing && (face === 0 && side < 0 || face === 2 && side > 0)) continue;
      web(edge, edge+wall, side*(face%2 ? 0 : halfShaft), side*(face%2 ? liftDoorX+wall : hallHalfWidth));
      for (const offset of [2, 8, 14]) web(edge+wall, deckHalf, side*offset-.11, side*offset+.11);
    }
  }

  // Continuous laminate behind three rows of replaceable strike plates.
  const liner = deckHalf+.35;
  band(deckHalf+.04, liner, bottom, top-bottom, carbon);
  band(liner, backing, bottom, top-bottom, basalt);
  if (first === 0) band(backing, belt, 0, .36, oxide);
  if (last === 2) band(backing, belt, top-.36, .36, oxide);
  // The long flats carry eight panels per row and each short corner carries
  // two. Leave 70 mm between panels, measured along the backing face.
  for (let row = first; row <= last; row++) {
    const lo = Math.max(row*pitch, .36) + .035;
    const hi = Math.min((row+1)*pitch, 3*pitch-.36) - .035;
    for (const type of [0,1]) {
      const count = type ? 2 : 8, step = 2*faceHalfSpan(type, backing)/count;
      const radius = faceRadius(type, backing), half = step/2-.035;
      const profile = [[-half+.3, lo], [half-.3, lo], [half, lo+.3], [half, hi-.3],
        [half-.3, hi], [-half+.3, hi], [-half, hi-.3], [-half, lo+.3]];
      const shape = new Shape(profile.map(([u,z]) => new Vector2(u,z)));
      const panel = new ExtrudeGeometry(shape, {depth: .22, bevelEnabled: false}).rotateX(Math.PI/2).rotateZ(Math.PI/2);
      for (let face = type; face < (fullRing ? 8 : 5); face += 2) {
        for (let col = 0; col < count; col++) {
          const offset = (col+.5-count/2)*step;
          if (!fullRing && (face === 0 && offset < 0 || face === 4 && offset > 0)) continue;
          paint(panel.clone().translate(radius, offset, 0).rotateZ(face*Math.PI/4), titanium);
        }
      }
    }
  }
  const geometry = mergeGeometries(parts);
  // Plans use ship axes and measure height from the top of the deck slab.
  if (fullRing) geometry.translate(0,0,-bottom-.16);
  const map = fullRing ? apronPanels() : null;
  const hull = new Mesh(geometry, new MeshStandardMaterial({map, vertexColors: true, metalness: .24, roughness: .61}));
  hull.name = 'Pressure vessel';
  return hull;
}

export function commandPressureSlice(number: number) {
  if (!isCommandDeck(number)) throw new RangeError('Command pressure slices cover decks 14 to 16');
  return pressureVessel(number);
}

function outline(radius: number, run = radius-bevel) {
  return [[radius, 0], [radius, run], [run, radius], [-run, radius],
    [-radius, run], [-radius, 0]].map(([x, y]) => new Vector2(x, y));
}

// Loft both halves of the wall thickness together, including the narrow
// returns at Y=0. Separate triangles keep hard normals on every chamfer.
function towerShell() {
  const stations = [-halfHeight, shoulderZ, halfHeight].map(z => {
    const {outer, bore, inner} = towerProfile(z);
    return [...outline(towerFlat, outer), ...outline(bore, inner).reverse()].map(p => new Vector3(p.x,p.y,z));
  });
  const vertices: Vector3[] = [];
  function quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
    vertices.push(a,b,c, a,c,d);
  }
  for (let k = 1; k < stations.length; k++) {
    const base = stations[k-1], top = stations[k];
    for (let i = 0; i < base.length; i++) {
      const j = (i+1)%base.length;
      quad(base[i],base[j],top[j],top[i]);
    }
  }
  const [aft,,fore] = stations;
  for (let i = 0; i < aft.length/2-1; i++) {
    const j = aft.length-1-i;
    quad(aft[i],aft[j],aft[j-1],aft[i+1]);
    quad(fore[i],fore[i+1],fore[j-1],fore[j]);
  }
  const shell = new BufferGeometry().setFromPoints(vertices);
  shell.computeVertexNormals();
  return shell;
}

function tower(root: Group, frame: Frame) {
  const armour = new Mesh(towerShell(), new MeshStandardMaterial({color: basalt, metalness: .3, roughness: .63}));
  armour.name = 'Armoured tower';
  root.add(armour);
  root.add(pressureVessel());

  // Armour, longerons and strap ties on the uncut side.
  for (let i = 0; i <= 4; i++) {
    const {box, light, pipe} = frame(0, i*Math.PI/4);
    const sides = i === 0 ? [1] : i === 4 ? [-1] : [-1, 1];
    const corner = i % 2 === 1;
    const radius = (z: number) => corner ? (towerFlat+towerProfile(z).outer)/Math.SQRT2 : towerFlat;
    // Keep the ties seated on the sloping corner, breaking the plating
    // at the shoulder rather than bridging across the change of angle.
    const seams = [-56,-42,shoulderZ,-14,0,14,28,42,56];
    for (let k = 1; k < seams.length; k++) {
      const lo = seams[k-1], hi = seams[k], z = (lo+hi)/2;
      const run = towerProfile(corner ? hi : lo).outer;
      const width = (corner ? (towerFlat-run)*Math.SQRT2 : 2*run)-.7;
      const rise = radius(hi)-radius(lo), height = Math.hypot(hi-lo,rise);
      const rake = Math.atan2(rise,hi-lo), r = radius(z);
      for (const sign of sides) {
        box(steel, r+.14, sign*width/4, z, .4, width/2-.19, height-.23, 0,rake);
        box(basalt, r+.35, sign*width/4, z, .23, width/2-.54, height-.56, 0,rake);
        box(carbon, r+.48, sign*(width/2-1.24), z, .14, 1.42, height-2.5, 0,rake);
        box(titanium, radius(z+3.6)+.57, sign*(width/2-1.24), z+3.6, .12, .51, 3.5, 0,rake);
      }
      if (sides.length === 1) continue;
      box(carbon, r+.54, 0, z, .26, 11.4, height-.1, 0,rake);
      box(corner ? oxide : steel, r+.84, 0, z, .4, 10.8, height-.17, 0,rake);
      for (const y of [-4, 0, 4]) box(corner ? copper : basalt, r+1.08, y, z, .12, .72, height-.3, 0,rake);
    }
    if (sides.length === 2) {
      for (let z = -53; z <= 53; z += 5) {
        box(carbon, radius(z)+1.17, 0, z, .43, 11.24, .73);
        light(0xffce86, radius(z)+1.4, 0, z, .07, 1.42, .19);
      }
    }

    // A straight riser must clear the widest armour course at D16 and
    // the narrowest bore at D32. Only the corner pipes need a smaller gauge.
    function boreAt(z: number) {
      const {bore,inner} = towerProfile(z);
      return corner ? (bore+inner)/Math.SQRT2 : bore;
    }
    const shell = faceRadius(i, skin), diameter = corner ? .64 : 1.86;
    const riser = (faceRadius(i, belt) + boreAt(-halfHeight))/2;
    for (const sign of sides) {
      const y = sign*4;
      pipe(corner ? copper : steel, riser, y, 0, diameter, diameter, 2*halfHeight);
      // Land the outboard ends on the sloping bore at the aft edge of
      // each strut. The centre pair fits immediately below the belt.
      for (let z = -56; z <= 56; z += 14) {
        const centreZ = z === 0 ? -.5 : Math.max(-55.5, Math.min(55.5, z));
        const reach = boreAt(centreZ-.49)-shell;
        for (const side of [-1, 1]) box(steel, shell+reach/2, y+side*1.28, centreZ, reach, .56, .98);
      }
    }
  }

  // Exposed service risers opposite the illuminated deck directory.
  const {box, pipe} = frame(0, 0, riserX);
  box(black, 0, .83, 0, 2.23, .24, 112);
  for (const x of [-.83, -.3, .29, .86]) {
    const d = x === .29 ? .56 : .34;
    pipe(x === .29 ? oxide : titanium, x, .32, 0, d, d, 112);
    for (let z = -52.5; z < 56; z += 7) pipe(carbon, x, .32, z, d+.1, d+.1, .53);
  }
  for (const side of [-1, 1]) {
    const rail = frame(0, 0, side*towerFlat);
    rail.box(carbon, side*1.13, .33, 0, 2.34, .83, 112);
    rail.box(steel, side*1.01, -.16, 0, 1.8, .27, 112);
    rail.box(oxide, side*1.51, -.36, 0, .59, .23, 112);
    for (let z = -55.5; z < 56; z += 7) {
      rail.box(black, side*1.13, -.48, z, 2.34, .49, .92);
      rail.box(titanium, side*.93, -.74, z, 1.48, .1, .34);
    }
  }
}

function lifts(frame: Frame) {
  const {box, light} = frame();
  for (const side of [-1, 1]) {
    const x = side*liftX, z = side < 0 ? -7*pitch : 4*pitch;
    // Continuous lining and two guides, also through the command belt.
    box(black, x, halfShaft-.06, 0, liftDepth, .12, 2*halfHeight);
    box(basalt, side*(liftBack-.06), halfShaft/2, 0, .12, halfShaft, 2*halfHeight);
    for (const dx of [-.98, .98]) {
      box(oxide, x+dx, halfShaft-.19, 0, .15, .14, 2*halfHeight);
      box(steel, x+dx, halfShaft-.31, 0, .09, .1, 2*halfHeight);
    }
    // Cut through a car stopped at a different landing on each side.
    box(carbon, x, 1.13, z+1.53, 2.72, .12, 3.04);
    box(steel, x+side*1.3, .54, z+1.53, .12, 1.08, 3.04);
    for (const dz of [.08, 2.98]) box(titanium, x, .54, z+dz, 2.72, 1.08, .16);
    light(0xffbd69, x, .14, z+2.82, 1.94, .18, .16);
  }
}

function plates(decks: Deck[], centre: number) {
  // Follow the cut face into both shafts, leaving a solid central hub.
  const slab = pressureRim(deckHalf);
  for (const side of [-1, 1]) {
    const a = side*liftBack, b = side*liftDoorX;
    const notch = [new Vector2(a, 0), new Vector2(a, halfShaft), new Vector2(b, halfShaft), new Vector2(b, 0)];
    slab.push(...(side < 0 ? notch : notch.reverse()));
  }
  const parts: BufferGeometry[] = [];
  function layer(shape: Shape, z: number, depth: number, color: number) {
    const geometry = new ExtrudeGeometry(shape, {depth, bevelEnabled: false, curveSegments: 16}).translate(0,0,z);
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count*3);
    const tint = new Color();
    for (let i = 0; i < positions.count; i++) {
      tint.setHex(color).multiplyScalar(3 / (3 + positions.getY(i))).toArray(colors, i*3);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  layer(new Shape(slab), 0, .16, steel);
  // Keep the raised brass-edged aisles clear of the exposed wells.
  const brass = 0xd5934b;
  const rim = (flat: number) => pressureRim(flat, false, halfShaft);
  const lane = deckHalf-1.6, stripe = lane+.13;
  for (const [a, b, height, tint] of [[lane, stripe, .02, brass], [stripe, deckHalf-.22, .015, carbon]]) {
    layer(new Shape([...rim(a), ...rim(b).reverse()]), .16, height, tint);
  }
  const shape = mergeGeometries(parts);
  const mesh = new InstancedMesh(shape, new MeshStandardMaterial({vertexColors: true, flatShading: true}), decks.length);
  mesh.name = 'Transverse floors';
  decks.forEach((deck, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(0, 0, deck.floor_m-centre)));
  return mesh;
}

// Use the same swept outline for picking and for the moving highlight.
// The extra row in the extrusion follows the shoulder if a band crosses it.
function markerBand(height: number, material: Material, rim = false) {
  const outlineShape = new Shape(outline(markerFlat));
  if (rim) outlineShape.holes.push(new Shape(outline(markerFlat-.48).map(p => p.setY(Math.max(p.y,.44)))));
  const geometry = new ExtrudeGeometry(outlineShape, {depth: height, steps: 2, bevelEnabled: false});
  const mesh = new Mesh(geometry, material);
  mesh.position.y = -.89;
  const positions = geometry.getAttribute('position'), original = positions.clone();
  function fit(bottom: number) {
    const shoulder = shoulderZ-bottom;
    const middle = shoulder > 0 && shoulder < height ? shoulder : height/2;
    const levels = [0, middle, height];
    const shifts = levels.map(z => towerProfile(bottom+z).outer-(towerFlat-bevel));
    for (let i = 0; i < positions.count; i++) {
      const row = Math.round(2*original.getZ(i)/height);
      let x = original.getX(i), y = original.getY(i);
      // Slide only the corners along their flats. Preserve both ends of
      // the cut face and the step in the thin border.
      if (y > .48) {
        if (Math.abs(x) > y) y += shifts[row];
        else x += Math.sign(x)*shifts[row];
      }
      positions.setXYZ(i,x,y,levels[row]);
    }
    positions.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return {mesh, fit};
}

export function createStack(decks: Deck[]) {
  const centre = Math.min(...decks.map(deck => deck.floor_m)) + halfHeight;
  const root = new Group();
  root.name = arsia.name + ' deck stack';
  const section = new Group();
  root.add(section);
  const {frame, build} = fittings();
  tower(section, frame);
  lifts(frame);
  commandPods(frame);
  section.add(plates(decks.filter(d => !isCommandDeck(d.number)), centre));
  for (const deck of decks) {
    const level = deck.floor_m-centre, tint = zones[deck.kind] ?? steel;
    const next = decks.find(d => d.number === deck.number+1);
    panel(frame, level, deck.number, tint, next?.use !== deck.use);
    if (isCommandDeck(deck.number)) {
      commandDeck(frame(level, 0, commandOffset), deck.number);
      continue;
    }
    if (deck.number === 17) receiving(frame(level));
    const height = deck.number === 17 ? lowerRoom.ceiling : 3.34;
    innerHatches(frame(level, Math.PI/2), height+.16, tint);
    for (let i = 0; i <= 4; i++) {
      sector(frame, level, i, deck, tint);
      if (!i) continue;
      frame(level, i*Math.PI/4-cut).box(steel, (partitionStart+dividerEnd)/2, 0, .16+height/2,
        dividerEnd-partitionStart, .16, height);
    }
  }
  build(section);

  // The main target spans every floor, including both shafts and the signs.
  // Its shape also defines the illuminated bands around the active compartment.
  const wash = new MeshBasicMaterial({color: 0xff8028, transparent: true, opacity: .24, depthWrite: false});
  const {mesh: target, fit} = markerBand(2*halfHeight, new MeshBasicMaterial({side: DoubleSide}));
  fit(-halfHeight);
  target.visible = false;
  target.position.z = -halfHeight;
  // Three decks project forward of the normal cut. An oblique
  // click would otherwise pass through them and select the deck behind.
  const gallery = walkFootprints(14);
  const balcony = gallery.find(r => !r.alongX)!;
  const bridge = gallery.find(r => r.y === approachY(14))!;
  const left = balcony.x-balcony.dx/2, right = balcony.x+balcony.dx/2;
  const far = bridge.y+bridge.dy/2, tip = balcony.y+balcony.dy/2;
  const start = -commandOffset-liftDoorX, end = -commandOffset+liftDoorX;
  const upper = walkFootprints(15);
  const [near, spur, aft] = upper.filter(r => !r.alongX).sort((a,b) => a.x-b.x);
  const edgeY = -upper.find(r => r.alongX && r.y === 0)!.dy/2;
  const {wellStart, rear, halfWidth} = lowerRoom;
  // Leave the air between the gallery and the cut unpickable, or a ray
  // from above the Gunnery station would hit the level above it.
  const steps = [
    {number: 14, points: [
      [start,bridge.y], [end,bridge.y], [end,-.89], [hallEnd,-.89], [hallEnd,far],
      [right,far], [right,tip], [left,tip], [left,far], [hallStart,far], [hallStart,-.89], [start,-.89],
    ]},
    {number: 15, points: [
      [near.x-near.dx/2,gunnery.y], [near.x+near.dx/2,gunnery.y],
      [near.x+near.dx/2,edgeY], [spur.x-spur.dx/2,edgeY],
      [spur.x-spur.dx/2,gunnery.y], [aft.x+aft.dx/2,gunnery.y],
      [aft.x+aft.dx/2,-.89], [near.x-near.dx/2,-.89],
    ]},
    {number: 17, points: [
      [wellStart-commandOffset,-halfWidth], [rear-commandOffset,-halfWidth],
      [rear-commandOffset,-.89], [wellStart-commandOffset,-.89],
    ]},
  ].map(({number, points}) => {
    const profile = new Shape(points.map(([x,y]) => new Vector2(x+commandOffset, y)));
    const mesh = new Mesh(new ExtrudeGeometry(profile, {depth: pitch, bevelEnabled: false}), target.material);
    mesh.visible = false;
    mesh.position.z = (16-number)*pitch;
    section.add(mesh);
    return {number, mesh};
  });
  const targets = [target, ...steps.map(s => s.mesh)];
  const marker = new Group();
  marker.name = 'Selected deck';
  marker.visible = false;
  const stepFill = new Mesh(steps[0].mesh.geometry, wash);
  const edge = new MeshBasicMaterial({color: 0xff9c43, toneMapped: false});
  const bands = [markerBand(pitch, wash), markerBand(.28, edge, true), markerBand(.28, edge, true)];
  bands[2].mesh.position.z = pitch-.28;
  marker.add(stepFill, ...bands.map(b => b.mesh));
  section.add(target, marker);

  function select(number: number) {
    const deck = decks.find(d => d.number === number);
    marker.visible = !!deck;
    if (deck) {
      marker.position.z = deck.floor_m-centre;
      for (const band of bands) band.fit(marker.position.z+band.mesh.position.z);
    }
    const step = steps.find(s => s.number === number);
    stepFill.visible = !!step;
    if (step) stepFill.geometry = step.mesh.geometry;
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
