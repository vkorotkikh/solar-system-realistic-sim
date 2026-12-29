import { MathUtils } from 'three';

// Both the GLB in flight and the inspection model keep these four joints.
// Opening the covers first also interlocks them when reversing mid-stroke.
/** @param {import('three').Object3D} craft */
export function bindSkiffPDC(craft) {
  const joints = new Map();
  craft.traverse(node => {
    if (node.userData.skiffPDC) joints.set(node.userData.skiffPDC, node);
  });
  const port = joints.get('port'), starboard = joints.get('starboard');
  const gun = joints.get('gun'), ram = joints.get('ram');
  // An older cached GLB can still be flown with its fixed roof mount.
  if (!port || !starboard || !gun || !ram) return () => {};
  const { stowed, travel, retractedHeight } = gun.userData;
  return (progress) => {
    const angle = MathUtils.smoothstep(progress,0,.4)*MathUtils.degToRad(168);
    port.rotation.z = angle;
    starboard.rotation.z = -angle;
    const extension = travel*MathUtils.smoothstep(progress,.4,1);
    gun.position.y = stowed+extension;
    ram.scale.y = retractedHeight+extension;
  };
}
