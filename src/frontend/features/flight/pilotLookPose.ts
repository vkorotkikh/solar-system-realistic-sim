import { Euler, Quaternion } from 'three';

const angles = new Euler();
const cameraInHull = new Quaternion();

export function pilotLookPose(out: Quaternion, attitude: Quaternion, yaw: number, pitch: number): Quaternion {
  // The half turn maps camera -Z to the bow and camera right to hull -X.
  // Turn about dorsal +Y first, then pitch about the new camera right.
  cameraInHull.setFromEuler(angles.set(pitch, Math.PI - yaw, 0, 'YXZ'));
  return out.multiplyQuaternions(attitude, cameraInHull);
}
