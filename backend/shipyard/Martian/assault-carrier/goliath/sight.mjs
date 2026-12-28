import { Group, Matrix4, Vector3 } from 'three';

// Borrow the field suit's finished meshes. Cloning the joints gives the
// helmet its own framing while the suit retains all GPU resource ownership.
export function createSight(camera, suit) {
  const view = new Group();
  view.name = 'Visor arms';
  view.visible = false;

  function copy(source) {
    const part = source.clone();
    part.matrixAutoUpdate = false;
    part.traverse(child => { child.castShadow = false; });
    view.add(part);
    return part;
  }
  const elbow = suit.getObjectByName('Right elbow');
  const shoulder = suit.getObjectByName('Left shoulder');
  const rifle = suit.getObjectByName('Rifle muzzle').parent;
  const right = copy(elbow), left = copy(shoulder), gun = copy(rifle);
  const tips = {
    rifle: gun.getObjectByName('Rifle muzzle'),
    wrist: right.getObjectByName('Wrist muzzle'),
    missile: suit.getObjectByName('Missile muzzle'),
  };
  const joints = ['Right wrist','Left elbow','Left wrist'].map(name =>
    [view.getObjectByName(name),suit.getObjectByName(name)]);

  // The rifle faces -Y with Z up. Roll the bracer around the line from
  // elbow to wrist to bring the heel-mounted rotor up into the operator's view.
  function align(forward,up) {
    return new Matrix4().lookAt(new Vector3(),forward,up).transpose();
  }
  gun.matrix.copy(align(new Vector3(0,-1,0),new Vector3(0,0,1)));
  const braced = align(elbow.getObjectByName('Right wrist').position,tips.wrist.position);
  const toGrip = new Matrix4();
  camera.add(view);

  function update(weapon,kick=0,time=0,pitch=0) {
    const rifleMode = weapon === 'rifle';
    view.visible = rifleMode || weapon === 'wrist';
    if (!view.visible) return;
    gun.visible = left.visible = rifleMode;
    for (const [part,source] of joints) {
      part.position.copy(source.position);
      part.quaternion.copy(source.quaternion);
    }

    // Tuck the elbows inward on a narrow visor. Recoil acts about the
    // trigger hand or the elbow, so the flash tracks the moving barrel.
    const reach = Math.min(1,camera.aspect);
    const breath = .004*Math.sin(1.58*time) - .006*Math.sin(pitch);
    const drift = .003*Math.sin(1.1*time);
    if (rifleMode) {
      // Express both arms in the posed rifle's frame. Include the upper
      // support arm since the elbow comes into view when looking down.
      rifle.updateWorldMatrix(true,false);
      toGrip.copy(rifle.matrixWorld).invert().premultiply(gun.matrix);
      elbow.updateWorldMatrix(true,false);
      right.matrix.multiplyMatrices(toGrip,elbow.matrixWorld);
      shoulder.updateWorldMatrix(true,false);
      left.matrix.multiplyMatrices(toGrip,shoulder.matrixWorld);
      // Cant the stock inwards as the support shoulder comes up.
      const down = Math.max(0,-pitch);
      view.position.set(.172*reach+drift,-.318+breath-.027*down,-.37+.039*kick);
      view.rotation.set(.009+.042*kick,.01*reach,.075+.13*down-.018*kick,'YXZ');
    } else {
      right.matrix.copy(braced);
      // Draw the elbow back and down so the swept housing clears the sight.
      view.position.set(.145*reach+drift,-.265+breath,-.05+.018*kick);
      view.rotation.set(.008+.026*kick,.009*reach,-.44*reach-.014*kick,'YXZ');
    }
  }

  function muzzle(weapon) {
    return tips[weapon].getWorldPosition(new Vector3());
  }

  return {update,muzzle,rotor:right.getObjectByName('Wrist rotor'),dispose() { view.removeFromParent(); }};
}
