import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, PlaneGeometry, Quaternion, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cabinFinish } from './kiteFinish';
import { cabinGraphics, type Graphic } from './kiteGraphics';
import type { Instrument } from './kiteScreens';
import { cladding } from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/cladding.mjs';
import { KITE } from '../bayDynamics';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Kite is built at its berth origin, in metres. Thrust is +Z, and -Y faces the bay doors.
export const carbon = 0x151d27, iron = 0x333f4a, slate = 0x4c5967, steel = 0x8193a2;
export const silver = 0xb6c4cc, ivory = 0xe5e4d6, rust = 0x902b20, red = 0xe44822, ochre = 0xf39a32;
export const blue = 0x236782, teal = 0x409caa, glass = 0x10293d;
export const ice = 0x78dffd, warm = 0xffbc70;
export const sides = [-1, 1];
const axis = new Vector3(0, 0, 1);
export type Point = [number, number, number];

// Thousands of fittings use the same box topology. Transforms and panel cuts
// need their own positions and normals, but never change the index or UVs.
const cube = new BoxGeometry();
function block(w: number, d: number, h: number) {
  if (w <= 0 || d <= 0 || h <= 0) return new BoxGeometry(w, d, h);
  const { position, normal, uv } = cube.attributes;
  const p = new Float32BufferAttribute(position.count * 3, 3);
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, position.getX(i) * w, position.getY(i) * d, position.getZ(i) * h);
  }
  return new BufferGeometry().setIndex(cube.index).setAttribute('position', p)
    .setAttribute('normal', new Float32BufferAttribute(normal.array, 3)).setAttribute('uv', uv);
}

// Each section batches paint and each lamp colour. Detailed cabins add one sheet of graphics.
export class Section {
  constructor(private readonly cabin = false, readonly near = false) {}

  private readonly graphics: Graphic[] = [];

  label(text: string, x: number, y: number, z: number, w: number, h: number, yaw = 0, tilt = 0) {
    if (!this.near) return;
    const geometry = new PlaneGeometry(w, h).rotateX(Math.PI / 2 + tilt).rotateZ(yaw).translate(x, y, z);
    this.graphics.push({ text, geometry });
  }

  display(instrument: Instrument, x: number, y: number, z: number, w: number, h: number, yaw = 0, tilt = 0) {
    if (!this.near) return;
    const geometry = new PlaneGeometry(w, h).rotateX(Math.PI / 2 + tilt).rotateZ(yaw).translate(x, y, z);
    this.graphics.push({ instrument, text: '', geometry });
  }

  soft(paint: number, x: number, y: number, z: number, w: number, d: number, h: number, radius: number, tilt = 0) {
    if (!this.near) return this.box(paint, x, y, z, w, d, h, tilt);
    const geometry = new RoundedBoxGeometry(w, d, h, 1, Math.min(radius, .49 * Math.min(w,d,h)));
    // The addon emits a triangle list. Our shared material batches use indexed geometry.
    geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
    this.add(paint, geometry.rotateY(tilt).translate(x, y, z));
  }

  private readonly batches = new Map<number, BufferGeometry[]>();

  get paintedVertices() {
    return this.batches.get(0)?.reduce((n, part) => n + part.attributes.position.count, 0) ?? 0;
  }

  add(paint: number, geometry: BufferGeometry) {
    const lamp = paint === ice || paint === warm ? paint : 0;
    const parts = this.batches.get(lamp) ?? [];
    if (!lamp) {
      const color = new Color(paint);
      const attribute = new Float32BufferAttribute(geometry.attributes.position.count * 3, 3);
      const colors = attribute.array;
      for (let i = 0; i < colors.length; i += 3) {
        // Bake the fall-off towards the back wall of the half-rooms into their paint.
        const light = this.near ? 1 : this.cabin ? Math.max(.25, 1.08 - .28 * geometry.attributes.position.getY(i / 3)) : 1;
        color.toArray(colors, i);
        colors[i] *= light;
        colors[i + 1] *= light;
        colors[i + 2] *= light;
      }
      geometry.setAttribute('color', attribute);
    }
    parts.push(geometry);
    this.batches.set(lamp, parts);
  }

  insert(section: Section, azimuth: number, offset?: Point) {
    const place = (part: BufferGeometry) => {
      part.rotateZ(azimuth);
      if (offset) part.translate(...offset);
      return part;
    };
    for (const part of section.graphics) {
      place(part.geometry);
      this.graphics.push(part);
    }
    for (const [lamp, parts] of section.batches) {
      const batch = this.batches.get(lamp) ?? [];
      for (const part of parts) batch.push(place(part));
      this.batches.set(lamp, batch);
    }
  }

  build(name: string) {
    const group = new Group();
    group.name = name;
    for (const [lamp, parts] of this.batches) {
      const material = new MeshStandardMaterial({
        color: lamp || 0xffffff, vertexColors: !lamp, metalness: lamp ? 0 : .28, roughness: .55,
        emissive: lamp, emissiveIntensity: 1.25,
      });
      if (!lamp && !this.cabin) cladding(material);
      const mesh = new Mesh(mergeGeometries(parts), material);
      if (this.near && !lamp) cabinFinish(mesh.geometry, material);
      mesh.name = name + (lamp === ice ? ' · instruments' : lamp ? ' · work lights' : ' · structure');
      group.add(mesh);
    }
    if (this.graphics.length) group.add(cabinGraphics(this.graphics));
    return group;
  }

  box(paint: number, x: number, y: number, z: number, w: number, d: number, h: number, tilt = 0) {
    const geometry = block(w, d, h);
    if (tilt) geometry.rotateY(tilt);
    this.add(paint, geometry.translate(x, y, z));
  }

  beam(paint: number, a: Point, b: Point, width: number, depth = width) {
    const start = new Vector3(...a);
    const delta = new Vector3(...b).sub(start);
    const length = delta.length();
    const center = start.addScaledVector(delta, .5);
    const rotation = new Quaternion().setFromUnitVectors(axis, delta.normalize());
    this.add(paint, block(width, depth, length)
      .applyQuaternion(rotation).translate(center.x, center.y, center.z));
  }

  // A hexahedron with four separately positioned corners on each face.
  panel(paint: number, corner: (u: number, v: number, t: number) => Point) {
    const geometry = block(1, 1, 1);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, ...corner(p.getX(i) + .5, p.getY(i) + .5, p.getZ(i) + .5));
    }
    geometry.computeVertexNormals();
    this.add(paint, geometry);
  }

  drum(paint: number, x: number, y: number, z: number, radius: number, height: number, front = false) {
    this.add(paint, new CylinderGeometry(radius, radius, height, 16)
      .rotateX(front ? 0 : Math.PI / 2).translate(x, y, z));
  }

  ring(paint: number, x: number, y: number, z: number, radius: number, tube: number, front = false) {
    this.add(paint, new TorusGeometry(radius, tube, 8, 24)
      .rotateX(front ? Math.PI / 2 : 0).translate(x, y, z));
  }
}

const { stations, depthOffsetsM } = KITE;
const halfWidths = stations.map(([, w]) => w);

function interpolate(z: number, values: readonly number[]) {
  const i = stations.findIndex(([h]) => h > z);
  if (i < 0) return values[stations.length - 1];
  if (i === 0) return values[0];
  const h = stations[i - 1][0];
  return values[i - 1] + (z - h) / (stations[i][0] - h) * (values[i] - values[i - 1]);
}

export const halfWidth = (z: number) => interpolate(z, halfWidths);
export const depthOffset = (z: number) => interpolate(z, depthOffsetsM);
export const pitch = KITE.pitchM;
export const airlockDeck = 7;
export const floorZ = (deck: number) => KITE.deckBaseM + deck * pitch;
// The boarding sill and outer pressure leaf stay aligned with gallery 08.
// The chamber grows toward the armory, clear of the shared stair landing.
export const AIRLOCK = {
  x: 0, floor: floorZ(airlockDeck), y: 5.85,
  innerY: 1.14, outerY: 4.81, halfWidth: 1.965, taperY: 4.53, terminalHalfWidth: 1.60,
};
export const CARGO_LOCK = { x: halfWidth(floorZ(0) + 1.27), z: floorZ(0) + 1.27, halfOpening: .94 };
// Seat the aft clamp just forward of the D10 cargo coaming.
export const PAD_Z = [-9.55, 10];

// Flush strips only need their visible face. Put all the segments of a
// display or an entire grating into one indexed part of the section.
export function inlays(decks: Section, paint: number, strips: number[][], plane: 'xy' | 'xz', offset: number) {
  const geometry = new BufferGeometry(), points: number[] = [], indices: number[] = [], uv: number[] = [];
  for (const [x, y, w, h] of strips) {
    const start = points.length / 3;
    for (const v of sides) for (const u of sides) {
      const a = x + u * w / 2, b = y + v * h / 2;
      if (plane === 'xy') points.push(a, b, offset);
      else points.push(a, offset, b);
      uv.push((u + 1) / 2, (v + 1) / 2);
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  decks.add(paint, geometry);
}

export function numerals(decks: Section, paint: number, label: string, x: number, y: number, z: number, scale: number) {
  const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const segments = [
    [0, 1, 1, .18], [.51, .5, .18, .86], [.51, -.5, .18, .86], [0, -1, 1, .18],
    [-.51, -.5, .18, .86], [-.51, .5, .18, .86], [0, 0, 1, .18],
  ];
  const strips: number[][] = [];
  [...label].forEach((digit, col) => {
    const cx = (col - (label.length - 1) / 2) * .31;
    segments.forEach(([dx, h, w, d], i) => {
      if (digits[Number(digit)].includes('abcdefg'[i])) {
        strips.push([x + (cx + dx * .21) * scale, z + h * .18 * scale, w * .21 * scale, d * .18 * scale]);
      }
    });
  });
  inlays(decks, paint, strips, 'xz', y);
}
