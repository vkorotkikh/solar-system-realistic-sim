import { Euler, Quaternion, Vector3 } from 'three';
import { hipZ } from './step.mjs';

// In the torso frame, indexed from the support arm across the abdomen.
// The outward cant follows the belt and leaves a clear forward pull.
export const rifleSlots = [1,0,-1].map(side => ({
  position:new Vector3(side*.076,side ? -.245 : -.26,1.416-hipZ),
  quaternion:new Quaternion().setFromEuler(new Euler(.14,0,side*.24,'ZXY')),
}));
export const rifleSpareCount = rifleSlots.length;
