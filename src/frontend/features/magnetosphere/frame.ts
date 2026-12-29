import { Group, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { northInBodyFrame } from './field';

/** Earth-centered solar magnetospheric coordinates. Distances in Earth radii. */
export function createMagneticFrame(earth: Object3D, surface: Object3D, sun: Object3D, radiusAu: number) {
  const group = new Group();
  group.name = 'Earth magnetosphere';
  group.scale.setScalar(radiusAu);
  const pole = northInBodyFrame();
  const north = new Vector3();
  const basis = new Matrix4();
  const inverseParent = new Quaternion();
  const spin = new Quaternion();
  const x = new Vector3(), y = new Vector3(), z = new Vector3();

  function align() {
    // Earth translates in AU. Only its surface inherits axial tilt and daily spin.
    earth.getWorldQuaternion(inverseParent).invert();
    sun.getWorldPosition(x).sub(earth.getWorldPosition(y)).applyQuaternion(inverseParent);
    if (x.lengthSq() < 1e-20) return false;
    x.normalize();
    north.copy(pole).applyQuaternion(surface.getWorldQuaternion(spin)).applyQuaternion(inverseParent);
    y.crossVectors(north, x);
    if (y.lengthSq() < 1e-20) return false;
    y.normalize();
    z.crossVectors(x, y);
    group.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    north.set(north.dot(x), 0, north.dot(z)).normalize();
    return true;
  }
  return { group, north, align };
}
