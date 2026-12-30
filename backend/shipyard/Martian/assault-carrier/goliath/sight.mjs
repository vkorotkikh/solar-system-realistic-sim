import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { lowCarry } from './aim.mjs';
import { createDrawPreview } from './rifle.mjs';
import { handlingAt, rifleReload } from './reload.mjs';

// Borrow the field suit's finished meshes. Cloning the joints gives the
// helmet its own framing while the suit retains the shared GPU resources.
export function createSight(camera, suit) {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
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
  const trigger = copy(elbow.parent), shoulder = copy(support.parent), gun = copy(rifle);
  const right = trigger.getObjectByName('Right elbow');
  const left = shoulder.getObjectByName('Left elbow');
  right.matrixAutoUpdate = left.matrixAutoUpdate = false;
  view.add(right,left);
  const tips = {
    rifle: gun.getObjectByName('Rifle muzzle'),
    wrist: right.getObjectByName('Wrist muzzle'),
    missile: suit.getObjectByName('Missile muzzle'),
  };
  const joints = ['Right wrist','Left wrist'].map(name =>
    [view.getObjectByName(name),suit.getObjectByName(name)]);

  // Both views show the very same finger curl. Three clones the morph
  // weights by value, so share those arrays just like the glove geometry.
  for (const [hand,source] of joints) {
    hand.children.forEach((mesh,i) => {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences = source.children[i].morphTargetInfluences;
    });
  }
  for (const name of ['Rifle magazine','Spent magazine','Rifle slide']) {
    joints.push([gun.getObjectByName(name),rifle.getObjectByName(name)]);
  }

  // The rifle faces -Y with Z up. Roll the bracer around the line from
  // elbow to wrist to bring the heel-mounted rotor up into the operator's view.
  function align(forward,up) {
    return new Matrix4().lookAt(new Vector3(),forward,up).transpose();
  }
  gun.matrix.copy(align(new Vector3(0,-1,0),new Vector3(0,0,1)));
  const preview = createDrawPreview(gun,rifle);
  const rest = new Quaternion().setFromRotationMatrix(gun.matrix);
  const arms = [
    [shoulder,left,support,new Vector3(-.32,-.49,-.065)],
    [trigger,right,elbow,new Vector3(.95,-.46,-.04)],
  ];
  const axis = new Vector3(), upper = new Vector3();
  const reticle = gun.getObjectByName('Rifle reticle');
  const magazine = gun.getObjectByName('Rifle magazine');
  const center = reticle.position.clone().applyMatrix4(gun.matrix);
  const raised = new Vector3();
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

  // One transition for the live rig and visor. Let the stock settle after
  // releasing Shift, but put it on target before a shot in this frame.
  let lowered = 0;
  function carry(sprint,dt,firing) {
    const target = !firing && Number.isFinite(sprint) ? MathUtils.clamp(sprint,0,1) : 0;
    if (dt>0 && Number.isFinite(dt)) lowered = MathUtils.damp(lowered,target,22,dt);
    if (firing || Math.abs(lowered-target)<.012) lowered = target;
    return lowered;
  }

  function update(weapon,kick=0,time=0,pitch=0,reload=0,focus=1,pace=0,sprint=0,slide=0) {
    const rifleMode = weapon === 'rifle';
    view.visible = rifleMode || weapon === 'wrist';
    if (!view.visible) return;
    gun.visible = left.visible = shoulder.visible = trigger.visible = rifleMode;
    for (const [part,source] of joints) {
      part.position.copy(source.position);
      part.quaternion.copy(source.quaternion);
      part.visible = source.visible;
    }

    // Tuck the elbows inward on a narrow visor. Recoil acts about the
    // trigger hand or the elbow, so the flash tracks the moving barrel.
    const steady = reduce?.matches;
    if (steady) kick = time = pace = 0;
    kick = Number.isFinite(kick) ? MathUtils.clamp(kick,0,1) : 0;
    pace = Number.isFinite(pace) ? MathUtils.clamp(pace,0,1) : 0;
    focus = Number.isFinite(focus) ? MathUtils.clamp(focus,0,1) : 0;
    if (!Number.isFinite(time)) time = 0;
    pitch = Number.isFinite(pitch) ? MathUtils.clamp(pitch,-.92,.85) : 0;
    if (!Number.isFinite(reload)) reload = 0;
    const reach = Math.min(1,camera.aspect);
    const breath = .00025*Math.sin(1.58*time) - .006*Math.sin(pitch);
    const drift = .00015*Math.sin(1.1*time);
    const cant = rifleMode ? handlingAt(reload) : 0;
    if (rifleMode) {
      // Express both forearms in the posed rifle's frame.
      rifle.updateWorldMatrix(true,false);
      toGrip.copy(rifle.matrixWorld).invert().premultiply(gun.matrix);
      for (const [,arm,source] of arms) {
        source.updateWorldMatrix(true,false);
        arm.matrix.multiplyMatrices(toGrip,source.matrixWorld);
      }
      // Pivot about the glass. The bore rises as the stock kicks back,
      // then settles more slowly. The dot stays on the shot ray.
      const hip = (1-focus)*(1-cant);
      const run = lowCarry(sprint,slide,kick,cant);
      const rise = kick*(2-kick);
      // Turn the magazine well toward the support hand. Let the impact
      // of the box seating lift the stock before the action runs forward.
      const {release,swap,insert,seat,chamber} = rifleReload;
      // Push the stock forward to make space for the draw. Even the
      // far vest clip needs to stay in frame when the visor is zoomed.
      const draw = MathUtils.smoothstep(reload,release,swap)
        - MathUtils.smoothstep(reload,insert,seat);
      const seatLift = steady ? 0 : MathUtils.smoothstep(reload,seat-.034,seat)
        - MathUtils.smoothstep(reload,seat,chamber);
      const wide = MathUtils.smoothstep(camera.fov,49,68);
      const roll = .265*cant-.15*draw;
      view.rotation.set(.018*rise+.19*cant+.002*draw-.045*hip-.31*run,
        .46*cant-.025*draw+reach*(.13*hip+.16*run),
        .045+.04*Math.max(0,-pitch)-.018*kick-roll+.19*hip+.08*run,'YXZ');
      raised.set(.034+drift+.115*draw*MathUtils.clamp(camera.aspect-1,0,1.5),-.017+breath+.021*draw+.012*seatLift,
        -.68-.38*(1-reach)-.355*draw+.21*draw*wide);
      if (draw>0) {
        // Bring the well toward the hand on the way to the outer
        // pockets. Bias the whole chain so both palms stay planted.
        local.copy(magazine.position).applyMatrix4(gun.matrix).applyQuaternion(view.quaternion).add(raised);
        raised.x -= (.14+.87*(1-reach))*draw*local.x;
        raised.y -= .39*draw*local.y;
      }
      view.position.copy(center).applyQuaternion(view.quaternion).negate()
        .addScaledVector(forward,.445+breath-.03*kick)
        .lerp(raised,cant);
      // Keep the jog steady. At a sprint, drop the stock below the
      // sightline and swing the muzzle down and across the operator.
      view.position.x += reach*((.11+drift)*hip+.045*run);
      view.position.y -= (.086+.0006*pace)*hip+.098*run;
    } else {
      right.matrix.copy(braced);
      // Roll the drum clear of the cuff and tuck the elbow in on narrow visors.
      view.position.set(.131*reach-.05*(1-reach)+drift,-.27+breath,-.024+.018*kick);
      view.rotation.set(.008+.026*kick,.009*reach,-.38*reach-.014*kick,'YXZ');
    }
    // Ease the weapon back under the visor to keep the magazine and glove
    // in view through the swap, then return to the current pointer.
    view.quaternion.premultiply(pivot.slerpQuaternions(turn,identity,cant));
    if (rifleMode) {
      view.position.applyQuaternion(pivot);
      preview(reload);
      pivot.copy(view.quaternion).invert();
      // Pivot at each elbow so the visor shows complete sleeves without
      // moving either glove away from its contact on the posed rifle.
      for (const [mount,arm,source,socket] of arms) {
        upper.copy(source.position).normalize().applyQuaternion(rest);
        mount.position.setFromMatrixPosition(arm.matrix);
        axis.copy(mount.position).applyQuaternion(view.quaternion).add(view.position).sub(socket).normalize();
        mount.quaternion.setFromUnitVectors(upper,axis).multiply(rest).premultiply(pivot);
        mount.position.addScaledVector(axis.applyQuaternion(pivot),-source.position.length());
        mount.updateMatrix();
      }
    }
  }

  function muzzle(weapon) {
    return tips[weapon].getWorldPosition(new Vector3());
  }

  return {aim,carry,update,muzzle,rotor:right.getObjectByName('Wrist rotor'),dispose() {
    view.removeFromParent();
  }};
}
