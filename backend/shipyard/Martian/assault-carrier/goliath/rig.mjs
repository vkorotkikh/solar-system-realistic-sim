import { CylinderGeometry, Group, MathUtils, Mesh, Object3D, Vector3 } from 'three';
import { createPlumeMaterial } from '../../../../../src/frontend/features/flight/driveGlare.ts';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { aimWeapon } from './aim.mjs';
import { arm } from './arms.mjs';
import { balance, swingArm } from './balance.mjs';
import { addCannon, cannonTip } from './cannon.mjs';
import { helmet } from './helmet.mjs';
import { leg } from './legs.mjs';
import { sternJet } from './manifold.mjs';
import { addPod, podTip } from './missilePod.mjs';
import { makeRifle } from './rifle.mjs';
import { ankleX, ankleZ, gait, hipX, hipZ, kneeOffset, kneeZ, step, strideLength } from './step.mjs';
import { torso } from './torso.mjs';

export { strideLength };

export function createGoliath({detail='hero',field=false}={}) {
  const root = new Group();
  root.name = 'Goliath Mk II';
  const joints = new Map();
  function joint(parent,name,x,y,z) {
    const g = new Group();
    g.name = name;
    joints.set(g,{parent,origin:new Vector3(x,y,z)});
    return g;
  }

  const chest = joint(root,'Torso',0,0,hipZ);
  const head = joint(chest,'Helmet',0,0,1.94);
  const live = field && detail === 'hero';
  torso(chest,detail);
  addPod(chest,detail,live ? joint(chest,'Pod round',...podTip) : chest);
  helmet(head,detail);
  const limbs = [-1,1].map(side => {
    const label = side > 0 ? 'Left ' : 'Right ';
    const upper = joint(chest,label+'shoulder',side*.241,0,1.77);
    const forearm = joint(upper,label+'elbow',side*.318,-.006,1.454);
    const hand = joint(forearm,label+'wrist',side*.355,-.14,1.148);
    const thigh = joint(root,label+'hip',side*hipX,0,hipZ);
    const shin = joint(thigh,label+'knee',side*.156,-kneeOffset,kneeZ);
    const boot = joint(shin,label+'ankle',side*ankleX,0,ankleZ);
    arm(upper,forearm,hand,side,detail);
    if (side < 0) addCannon(forearm,detail,live ? joint(forearm,'Wrist rotor',...cannonTip) : forearm);
    leg(thigh,shin,boot,side,detail);
    return {side,upper,forearm,hand,thigh,shin,boot};
  });

  // The part builders sculpt in absolute rest coordinates. Bake each rigid
  // shell before attaching its children so the joints remain independent.
  const materials = new Map();
  const resources = new Set();
  for (const [group,{parent,origin}] of joints) {
    batch(group);
    for (const part of group.children) {
      part.position.sub(origin);
      const source = part.material;
      if (!materials.has(source)) materials.set(source,source.clone());
      part.material = materials.get(source);
      resources.add(part.geometry).add(part.material);
    }
    group.position.copy(origin);
    if (parent !== root) group.position.sub(joints.get(parent).origin);
    parent.add(group);
  }

  // Keep the rifle's private meshes on the rig while stowed so the next
  // selection reuses the same buffers and disposal covers every weapon.
  const rifle = live ? makeRifle() : null;
  if (rifle) {
    rifle.visible = false;
    rifle.traverse(part => {
      if (part.isMesh) resources.add(part.geometry).add(part.material);
    });
    chest.add(rifle);
  }

  const jets = [];
  if (detail === 'hero') {
    // Muzzle origins share the sculpt's rest coordinates. Attach them
    // after batching, with local -Y pointing along each barrel.
    function muzzle(group,name,tip,axis) {
      const mount = new Object3D();
      mount.name = name;
      mount.position.fromArray(tip).sub(joints.get(group).origin);
      mount.quaternion.setFromUnitVectors(new Vector3(0,-1,0),axis.normalize());
      group.add(mount);
    }
    const right = limbs[0];
    muzzle(right.forearm,'Wrist muzzle',cannonTip,right.hand.position.clone());
    muzzle(chest,'Missile muzzle',podTip,new Vector3(0,0,1));

    // Aim each plume's local -Z axis out of its angled throat.
    const stream = new CylinderGeometry(1,1.85,1,20,1,true).translate(0,-.5,0).rotateX(Math.PI/2);
    const plume = createPlumeMaterial();
    plume.uniforms.power.value = 1;
    resources.add(stream).add(plume);
    function jet(group,x,y,z,r,axis) {
      const mesh = new Mesh(stream,plume);
      mesh.name = 'Boost jet';
      mesh.position.set(x,y,z).sub(joints.get(group).origin);
      mesh.quaternion.setFromUnitVectors(new Vector3(0,0,-1),axis.normalize());
      mesh.scale.set(r,r,0);
      mesh.visible = false;
      jets.push(mesh);
      group.add(mesh);
    }
    jet(chest,...sternJet.position,sternJet.radius,new Vector3(...sternJet.axis));
    for (const {side,shin} of limbs) {
      jet(chest,side*.176,.152,1.235,.018,new Vector3(side*.24,.4,-.884534));
      jet(shin,side*.286,.031,.36,.011,new Vector3(side*.29,.03,-.9566));
    }
  }

  function pose({time=0,gaitPhase=0,stride=0,travelAngle=0,stepOffset=0,clearance=Infinity,
    ready=0,display=false,airborne=false,airBlend=airborne ? 1 : 0,boost=false,
    headYaw=0,headPitch=0,weapon,kick=0}={}) {
    airBlend = MathUtils.clamp(airBlend,0,1);
    const walk = (1-airBlend)*MathUtils.clamp(stride,0,1);
    const phase = MathUtils.euclideanModulo(gaitPhase/Math.PI,2);
    const swing = walk*Math.cos(gaitPhase);
    const room = MathUtils.smoothstep(clearance,.475,.8);
    const relaxed = (1-airBlend)*MathUtils.clamp(ready,0,1);
    const breath = Math.sin(1.58*time) + .14*Math.sin(3.16*time);
    const motion = {walk,swing,phase,gaitPhase,breath,room,relaxed,airborne,airBlend,boost,display,travelAngle};
    const {contact,height,track} = gait(motion);
    const {lean,roll,twist,sway} = balance(motion);
    chest.position.set(sway,0,ankleZ+height);
    // Bring the support shoulder forward while keeping the visor on target.
    const torsoYaw = rifle && weapon === 'rifle' ? .5*twist-.6 : twist;
    chest.rotation.set(lean,roll,torsoYaw,'ZXY');
    // The crown is 47 mm ahead of the neck axis. Retract into the collar
    // while looking up to keep the top inside the operator's headroom.
    const yaw = MathUtils.clamp(headYaw-torsoYaw,-.7,.7);
    const tilt = lean*Math.cos(yaw)+roll*Math.sin(yaw);
    const nod = MathUtils.clamp(-tilt-headPitch,-.28,.16-.22*Math.abs(yaw));
    head.position.z = 1.94-hipZ+.047*Math.min(0,Math.sin(nod+tilt));
    head.rotation.set(nod,0,yaw,'ZXY');
    for (const limb of limbs) {
      const {side,thigh} = limb;
      thigh.position.set(side*hipX+sway,0,chest.position.z);
      const legPhase = (phase + (side > 0 ? 0 : 1)) % 2;
      step(limb,legPhase,walk,contact,track,stepOffset,travelAngle,sway,motion);
      swingArm(limb,motion);
    }
    if (rifle) aimWeapon({chest,limbs,rifle,weapon,kick:MathUtils.clamp(kick,0,1),pitch:headPitch,time});
    for (const mesh of jets) {
      mesh.visible = boost;
      mesh.scale.z = boost ? mesh.scale.x*(12 + Math.sin(time*43)) : 0;
    }
  }

  function dispose() {
    for (const resource of resources) resource.dispose();
    resources.clear();
  }

  return {root,pose,dispose};
}
