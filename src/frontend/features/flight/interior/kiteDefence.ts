import { Box3, Float32BufferAttribute, MathUtils, Mesh, Sphere, Vector3, type Object3D } from 'three';
import { Section, carbon, iron, slate, steel, sides } from './kiteSection';

// Keep the five fixed-side turrets together and the ventral one in the removable skin.
// The same named morph targets survive GLB export and never affect the pressure decks.
const targets = ['pdcStroke', 'pdcRoll', 'pdcTurn', 'pdcShutters'];

export function rigKiteDefence(root: Object3D) {
  const weights: number[][] = [];
  root.traverse(part => {
    if (part instanceof Mesh && part.morphTargetInfluences &&
        targets.every((name, i) => part.morphTargetDictionary?.[name] === i)) {
      weights.push(part.morphTargetInfluences);
      // Three normally adds the independent extremes of every morph. These
      // parts only move within the deployed footprint, towards the ship axis.
      const bounds = new Box3().setFromBufferAttribute(part.geometry.attributes.position);
      bounds.expandByPoint(new Vector3(0, 0, bounds.min.z));
      part.geometry.boundingBox = bounds;
      part.geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
    }
  });
  return (progress: number) => {
    // Roll the ribbed shields flat, lower the carriage and only then seal the well.
    const stow = 1 - progress;
    const angle = MathUtils.smoothstep(stow, 0, .54) * Math.PI / 2;
    for (const w of weights) {
      w[0] = MathUtils.smoothstep(stow, .22, .76);
      w[1] = 1 - Math.cos(angle);
      w[2] = Math.sin(angle);
      w[3] = MathUtils.smoothstep(stow, .76, 1);
    }
  };
}

interface Mount {
  angle: number;
  root: number;
  radius: number;
  gun: number;
  ram: number;
  walls: number;
  shutters: { first: number; end: number; shift: number }[];
}

export class DefenceBatch {
  private readonly section = new Section();
  private readonly mounts: Mount[] = [];

  add(angle: number, z: number, root: number, radius: number, head: Section, piston: Section) {
    const body = this.section;
    const gun = body.paintedVertices;
    body.insert(head, angle);
    const ram = body.paintedVertices;
    body.insert(piston, angle);
    const walls = body.paintedVertices;
    // The coaming telescopes up to the resting gun. Seven overlapping leaves
    // on each side slide across it, stacked at different heights in their guides.
    const well = new Section();
    for (const s of sides) {
      well.box(iron, s*1.43, -root-.53, z, .11, .13, 5.21);
      well.box(carbon, 0, -root-.53, z+s*2.57, 2.76, .13, .076);
    }
    body.insert(well, angle);
    const shutters: Mount['shutters'] = [];
    for (const s of sides) {
      for (let i = 0; i < 7; i++) {
        const first = body.paintedVertices;
        const leaf = new Section();
        const width = i === 6 ? .21 : .222; // Centre leaves meet edge to edge.
        leaf.box(i === 6 ? steel : i % 2 ? slate : iron, s*1.43, -root-.61-i*.028, z, width, .026, 5.21);
        body.insert(leaf, angle);
        shutters.push({ first, end: body.paintedVertices, shift: -s*(.065+.21*i) });
      }
    }
    this.mounts.push({ angle, root, radius, gun, ram, walls, shutters });
  }

  build(name: string) {
    const batch = this.section.build(name);
    const mesh = batch.children[0] as Mesh;
    const { geometry } = mesh;
    const { position, normal } = geometry.attributes;
    function target(name: string) {
      const delta = new Float32BufferAttribute(position.count * 3, 3);
      delta.name = name;
      return delta;
    }
    geometry.morphTargetsRelative = true;
    const [stroke, roll, turn, close] = geometry.morphAttributes.position = targets.map(target);
    const [, rollN, turnN] = geometry.morphAttributes.normal = targets.map(target);
    for (const { angle, root, radius, gun, ram, walls, shutters } of this.mounts) {
      const c = Math.cos(angle), s = Math.sin(angle), hand = angle < 0 ? -1 : 1;
      // Local -Y points outwards. The axis rests 91 cm above the floor,
      // clearing both the folded shields and the forward barrel catch.
      const travel = radius - root - .91;
      for (let i = gun; i < ram; i++) {
        stroke.setXY(i, -s*travel, c*travel);
        // Two orthogonal displacements give an exact rigid rotation for any
        // intermediate angle. Apply the same rotation to the vertex normals.
        const x = position.getX(i) - s*radius, y = position.getY(i) + c*radius;
        roll.setXY(i, -x, -y);
        turn.setXY(i, -hand*y, hand*x);
        rollN.setXY(i, -normal.getX(i), -normal.getY(i));
        turnN.setXY(i, -hand*normal.getY(i), hand*normal.getX(i));
      }
      const height = (i: number) => s*position.getX(i) - c*position.getY(i) - root;
      for (let i = ram; i < walls; i++) {
        if (height(i) > .5) stroke.setXY(i, -s*travel, c*travel);
      }
      for (let i = walls; i < shutters[0].first; i++) {
        if (height(i) > .5) stroke.setXY(i, s, -c);
      }
      for (const { first, end, shift } of shutters) {
        for (let i = first; i < end; i++) {
          stroke.setXY(i, s, -c);
          close.setXY(i, c*shift, s*shift);
        }
      }
    }
    mesh.updateMorphTargets();
    return batch;
  }
}
