import {
  AdditiveBlending, CircleGeometry, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Vector3
} from 'three';
import type { ReadonlyVec3 } from '../hull/hull';

/** One hit as it is marked on the craft, body frame, m. */
export interface Mark {
  pointM: ReadonlyVec3;
  normal: ReadonlyVec3;
  holed: boolean;
  leaking: boolean;
}

/** Real holes are millimetres across and could not be seen: marks are drawn this big, m. */
const MARK_RADIUS_M = 0.8;
const LIFT_M = 0.08;
const JET_M = 7;
/** Marks kept in the picture; older ones are left out. */
const MOST = 80;

export interface ImpactMarks {
  /** Metres in the craft's body frame: add it to the craft's own model. */
  readonly group: Group;
  show(marks: readonly Mark[]): void;
  dispose(): void;
}

/**
 * Marks the hits on a craft: an amber ring where the shield held, a filled
 * red disc in a ring where it was holed, and a pale cone of air where a hole
 * leaks. The shape differs as well as the colour.
 */
export function createImpactMarks(): ImpactMarks {
  const group = new Group();
  group.name = 'impact marks';
  const ring = new RingGeometry(MARK_RADIUS_M * 0.62, MARK_RADIUS_M, 24);
  const disc = new CircleGeometry(MARK_RADIUS_M * 0.45, 20);
  // Its tip at the hole, opening outward along +Z.
  const jet = new ConeGeometry(JET_M * 0.22, JET_M, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, JET_M / 2);
  const held = new MeshBasicMaterial({ color: 0xffb02e, side: DoubleSide });
  const holed = new MeshBasicMaterial({ color: 0xff3b30, side: DoubleSide });
  const air = new MeshBasicMaterial({
    color: 0xcfe6ff, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, side: DoubleSide
  });
  const outward = new Vector3(0, 0, 1);
  const normal = new Vector3();
  const turn = new Quaternion();
  let drawn = '';

  return {
    group,
    show(marks) {
      const recent = marks.slice(-MOST);
      const signature = recent.map((mark) => `${mark.pointM.join()}${mark.holed}${mark.leaking}`).join('|');
      if (signature === drawn) return;
      drawn = signature;
      group.clear();
      for (const mark of recent) {
        const place = new Group();
        normal.set(mark.normal[0], mark.normal[1], mark.normal[2]);
        place.quaternion.copy(turn.setFromUnitVectors(outward, normal));
        place.position.set(mark.pointM[0], mark.pointM[1], mark.pointM[2]).addScaledVector(normal, LIFT_M);
        place.add(new Mesh(ring, mark.holed ? holed : held));
        if (mark.holed) place.add(new Mesh(disc, holed));
        if (mark.leaking) place.add(new Mesh(jet, air));
        group.add(place);
      }
    },
    dispose() {
      group.parent?.remove(group);
      group.clear();
      for (const owned of [ring, disc, jet, held, holed, air]) owned.dispose();
    }
  };
}
