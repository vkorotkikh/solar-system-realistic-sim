import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Quaternion, TorusGeometry, Vector3,
} from 'three';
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

// Each section draws once for painted parts and once per lamp colour, regardless of fittings.
export class Section {
  constructor(private readonly cabin = false) {}

  private readonly batches = new Map<number, BufferGeometry[]>();

  add(paint: number, geometry: BufferGeometry) {
    const lamp = paint === ice || paint === warm ? paint : 0;
    const parts = this.batches.get(lamp) ?? [];
    if (!lamp) {
      const color = new Color(paint);
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) {
        // Bake the fall-off towards the back wall of the half-rooms into their paint.
        const light = this.cabin ? Math.max(.25, 1.08 - .28 * geometry.attributes.position.getY(i / 3)) : 1;
        color.toArray(colors, i);
        colors[i] *= light;
        colors[i + 1] *= light;
        colors[i + 2] *= light;
      }
      geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    }
    parts.push(geometry);
    this.batches.set(lamp, parts);
  }

  insert(section: Section, azimuth: number) {
    for (const [lamp, parts] of section.batches) {
      const batch = this.batches.get(lamp) ?? [];
      for (const part of parts) batch.push(part.rotateZ(azimuth));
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
      mesh.name = name + (lamp === ice ? ' · instruments' : lamp ? ' · work lights' : ' · structure');
      group.add(mesh);
    }
    return group;
  }

  box(paint: number, x: number, y: number, z: number, w: number, d: number, h: number, tilt = 0) {
    this.add(paint, new BoxGeometry(w, d, h).rotateY(tilt).translate(x, y, z));
  }

  beam(paint: number, a: Point, b: Point, width: number, depth = width) {
    const start = new Vector3(...a);
    const delta = new Vector3(...b).sub(start);
    const length = delta.length();
    const center = start.addScaledVector(delta, .5);
    const rotation = new Quaternion().setFromUnitVectors(axis, delta.normalize());
    this.add(paint, new BoxGeometry(width, depth, length)
      .applyQuaternion(rotation).translate(...center.toArray()));
  }

  // A hexahedron with four separately positioned corners on each face.
  panel(paint: number, corner: (u: number, v: number, t: number) => Point) {
    const geometry = new BoxGeometry();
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

const { stations } = KITE;
export function halfWidth(z: number) {
  const i = stations.findIndex(([h]) => h > z);
  if (i < 0) return stations[stations.length - 1][1];
  if (i === 0) return stations[0][1];
  const [h0, a] = stations[i-1], [h1, b] = stations[i];
  return a + (z - h0) / (h1 - h0) * (b - a);
}
export const pitch = KITE.pitchM;
export const airlockDeck = 7;
export const floorZ = (deck: number) => KITE.deckBaseM + deck * pitch;
export const AIRLOCK = { x: 0, floor: floorZ(airlockDeck), y: 5.85 };
export const PAD_Z = [-10, 10];
