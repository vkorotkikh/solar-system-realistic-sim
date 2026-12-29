import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { animateReload } from './rifle.mjs';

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
  const support = suit.getObjectByName('Left elbow');
  const rifle = suit.getObjectByName('Rifle muzzle').parent;
  const right = copy(elbow), shoulder = copy(support.parent), gun = copy(rifle);
  const left = shoulder.getObjectByName('Left elbow');
  left.matrixAutoUpdate = false;
  view.add(left);
  const tips = {
    rifle: gun.getObjectByName('Rifle muzzle'),
    wrist: right.getObjectByName('Wrist muzzle'),
    missile: suit.getObjectByName('Missile muzzle'),
  };
  const joints = ['Right wrist','Left wrist'].map(name =>
    [view.getObjectByName(name),suit.getObjectByName(name)]);

  // The rifle faces -Y with Z up. Roll the bracer around the line from
  // elbow to wrist to bring the heel-mounted rotor up into the operator's view.
  function align(forward,up) {
    return new Matrix4().lookAt(new Vector3(),forward,up).transpose();
  }
  gun.matrix.copy(align(new Vector3(0,-1,0),new Vector3(0,0,1)));
  const rest = new Quaternion().setFromRotationMatrix(gun.matrix);
  const upper = support.position.clone().normalize().applyQuaternion(rest);
  const socket = new Vector3(-.28,-.29,.03), axis = new Vector3();
  const braced = align(elbow.getObjectByName('Right wrist').position,tips.wrist.position);
  const toGrip = new Matrix4();
  camera.add(view);

  const forward = new Vector3(0,0,-1), local = new Vector3(), pose = new Vector3();
  const turn = new Quaternion(), pivot = new Quaternion(), identity = new Quaternion();
  const line = {direction:new Vector3(),yaw:0,pitch:0};
  function aim(eye,point,x,y) {
    // Undo the perspective projection at unit depth. Keep the shot on the
    // exact pointer ray, even beyond the suit's comfortable pitch range.
    const p = camera.projectionMatrix.elements;
    local.set(x/p[0],y/p[5],-1);
    // Converge the offset chase view on the plane at the initial target range.
    // A continuous plane prevents the arms snapping between range contacts.
    pose.copy(local).multiplyScalar(camera.position.distanceTo(point))
      .applyQuaternion(camera.quaternion).add(camera.position).sub(eye);
    line.yaw = Math.atan2(pose.y,pose.x);
    line.pitch = MathUtils.clamp(Math.atan2(pose.z,Math.hypot(pose.x,pose.y)),-.92,.85);
    turn.setFromUnitVectors(forward,local.normalize());
    line.direction.copy(local).applyQuaternion(camera.quaternion);
    return line;
  }

  function update(weapon,kick=0,time=0,pitch=0,reload=0) {
    const rifleMode = weapon === 'rifle';
    view.visible = rifleMode || weapon === 'wrist';
    if (!view.visible) return;
    gun.visible = left.visible = shoulder.visible = rifleMode;
    for (const [part,source] of joints) {
      part.position.copy(source.position);
      part.quaternion.copy(source.quaternion);
    }

    // Tuck the elbows inward on a narrow visor. Recoil acts about the
    // trigger hand or the elbow, so the flash tracks the moving barrel.
    const reach = Math.min(1,camera.aspect);
    const breath = .004*Math.sin(1.58*time) - .006*Math.sin(pitch);
    const drift = .003*Math.sin(1.1*time);
    const cant = rifleMode ? animateReload(gun,reload) : 0;
    if (rifleMode) {
      // Express both forearms in the posed rifle's frame.
      rifle.updateWorldMatrix(true,false);
      toGrip.copy(rifle.matrixWorld).invert().premultiply(gun.matrix);
      elbow.updateWorldMatrix(true,false);
      right.matrix.multiplyMatrices(toGrip,elbow.matrixWorld);
      support.updateWorldMatrix(true,false);
      left.matrix.multiplyMatrices(toGrip,support.matrixWorld);
      // Cant the stock inwards as the support shoulder comes up.
      const down = Math.max(0,-pitch);
      view.position.set((.172-.097*cant)*reach+drift,
        -.318+breath-.027*down+.218*cant,-.37+.039*kick-.10*cant);
      view.rotation.set(.009+.042*kick-.1*cant,.01*reach+.3*cant,
        .075+.13*down-.018*kick-1.125*cant,'YXZ');
    } else {
      right.matrix.copy(braced);
      // Draw the elbow back and down so the swept housing clears the sight.
      view.position.set(.145*reach+drift,-.265+breath,-.05+.018*kick);
      view.rotation.set(.008+.026*kick,.009*reach,-.44*reach-.014*kick,'YXZ');
    }
    // Ease the weapon back under the visor to keep the magazine and glove
    // in view through the swap, then return to the current pointer.
    view.quaternion.premultiply(pivot.slerpQuaternions(turn,identity,cant));
    if (rifleMode) {
      // Aim the upper arm back towards the shoulder under the faceplate.
      // Pivot at the elbow so the supporting glove never slips on the gun.
      shoulder.position.setFromMatrixPosition(left.matrix);
      axis.copy(shoulder.position).applyQuaternion(view.quaternion).add(view.position).sub(socket).normalize();
      pivot.copy(view.quaternion).invert();
      shoulder.quaternion.setFromUnitVectors(upper,axis).multiply(rest).premultiply(pivot);
      shoulder.position.addScaledVector(axis.applyQuaternion(pivot),-support.position.length());
      shoulder.updateMatrix();
    }
  }

  function muzzle(weapon) {
    return tips[weapon].getWorldPosition(new Vector3());
  }

  return {aim,update,muzzle,rotor:right.getObjectByName('Wrist rotor'),dispose() { view.removeFromParent(); }};
}
