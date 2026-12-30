import { CylinderGeometry, Group, MathUtils, Mesh, Object3D, Vector3 } from 'three';
import { createPlumeMaterial } from '../../../../../src/frontend/features/flight/driveGlare.ts';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { aimWeapon } from './aim.mjs';
import { maxTilt } from './lean.mjs';
import { arm } from './arms.mjs';
import { balance, swingArm } from './balance.mjs';
import { addCannon, cannonTip } from './cannon.mjs';
import { helmet } from './helmet.mjs';
import { leg } from './legs.mjs';
import { outboardJets, sternJet } from './manifold.mjs';
import { addPod, podTip } from './missilePod.mjs';
import { attachRifle, makeRifle } from './rifle.mjs';
import { ankleX, ankleZ, gait, hipX, hipZ, kneeOffset, kneeZ, step, strideLength } from './step.mjs';
import { torso } from './torso.mjs';
import { addVest } from './vest.mjs';

export { strideLength };
export { crouchDrop } from './step.mjs';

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

  const lateral = new Vector3(0,1,0);
  const chest = joint(root,'Torso',0,0,hipZ);
  const head = joint(chest,'Helmet',0,0,1.94);
  const live = field && detail === 'hero';
  const flex = torso(chest,detail,joint,hipZ);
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

  const vest = addVest(chest,detail,live,resources);
  // Both positions share rifle buffers. The cradle also has private parts.
  const rifle = live ? makeRifle() : null;
  if (rifle) {
    rifle.visible = false;
    const cradle = attachRifle(chest,rifle);
    for (const group of [rifle,cradle]) group.traverse(part => {
      if (part.isMesh) resources.add(part.geometry).add(part.material);
    });
  }

  const jets = [];
  const plume = detail === 'hero' ? createPlumeMaterial() : null;
  if (plume) {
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
    for (const {position,radius,axis} of [sternJet,...outboardJets]) {
      jet(chest,...position,radius,new Vector3(...axis));
    }
    for (const {side,shin} of limbs) {
      jet(shin,side*.286,.031,.36,.011,new Vector3(side*.29,.03,-.9566));
    }
  }

  function pose({time=0,gaitPhase=0,stride=0,travelAngle=0,stepOffset=0,clearance=Infinity,
    ready=0,display=false,airborne=false,airBlend=airborne ? 1 : 0,boost=false,thrust=Number(boost),
    verticalSpeed=0,brace=0,landing=0,rebound=0,headYaw=0,headPitch=0,weapon,kick=0,reload=0,
    rifleSpares,rifleSlot,crouch=0,peek=0,sprint=0,slide=0}={}) {
    crouch = MathUtils.clamp(crouch,0,1);
    peek = Number.isFinite(peek) ? MathUtils.clamp(peek,-1,1) : 0;
    airBlend = MathUtils.clamp(airBlend,0,1);
    slide = Number.isFinite(slide) ? MathUtils.clamp(slide,0,1)*(1-airBlend) : 0;
    crouch = Math.max(crouch,slide);
    thrust = MathUtils.clamp(thrust,0,1);
    brace = MathUtils.clamp(brace,0,1);
    landing = MathUtils.clamp(landing,0,1)*(1-airBlend);
    rebound = MathUtils.clamp(rebound,0,1)*(1-airBlend);
    kick = MathUtils.clamp(kick,0,1);
    // Beyond a jog the boots spend less of the cycle on deck. Scale
    // ground travel separately so the arms and knees keep their limits.
    const walk = (1-airBlend)*(1-slide)*MathUtils.clamp(stride,0,1);
    const extension = MathUtils.clamp(stride,1,1.65);
    const phase = MathUtils.euclideanModulo(gaitPhase/Math.PI,2);
    const swing = walk*Math.cos(gaitPhase);
    const room = MathUtils.smoothstep(clearance,.475,.8);
    // The outstretched gloves sweep a wider arc than the boots.
    const armRoom = MathUtils.smoothstep(clearance,.475,1.03);
    const relaxed = (1-airBlend)*MathUtils.lerp(MathUtils.clamp(ready,0,1),1,slide);
    const breath = Math.sin(1.58*time) + .14*Math.sin(3.16*time);
    const aiming = live && weapon === 'rifle';
    const motion = {walk,extension,slide,swing,gaitPhase,breath,room,armRoom,relaxed,airBlend,thrust,display,travelAngle,brace,rebound,aiming,crouch,
      peek,stowed:live && !aiming,wristGun:live && weapon === 'wrist',
      rise:MathUtils.smoothstep(verticalSpeed,0,3),fall:MathUtils.smoothstep(-verticalSpeed,0,3),landing,kick};
    const {lean:incline,roll,twist,sway,setback} = balance(motion);
    // Brace back on the trailing knee, letting the front boot lead.
    const lean = incline-.19*room*slide;
    const {contact,height,track} = gait(motion,lean,roll);
    chest.position.set(sway,setback,ankleZ+height);
    // Bring the support shoulder forward while keeping the visor on target.
    const torsoYaw = aiming ? .5*twist-.6 : twist;
    chest.rotation.set(lean,roll,torsoYaw,'ZXY');
    // A lateral bend starts at the pelvis and carries both shoulders.
    // The helmet counter-rolls so the horizon stays nearly level.
    const bend = -maxTilt*peek;
    if (bend) chest.rotateOnWorldAxis(lateral,bend);
    flex?.();
    // The crown is 47 mm ahead of the neck axis. Use the headroom gained
    // by bending the knees before retracting the helmet into the collar.
    // Otherwise recoil drives the chin into the ring when looking down.
    const yaw = MathUtils.clamp(headYaw-torsoYaw,-.7,.7);
    const tilt = lean*Math.cos(yaw)+roll*Math.sin(yaw);
    const nod = MathUtils.clamp(-tilt-headPitch,-.28,.16-.22*Math.abs(yaw));
    const headroom = Math.max(0,hipZ-chest.position.z);
    head.position.z = 1.94-hipZ+Math.min(0,headroom+.047*Math.sin(nod+tilt));
    head.rotation.set(nod,0,yaw,'ZXY');
    if (bend) head.rotateY(-bend*.85);
    for (const limb of limbs) {
      const {side,thigh} = limb;
      thigh.position.set(side*hipX+sway,setback,chest.position.z);
      const legPhase = (phase + (side > 0 ? 0 : 1)) % 2;
      step(limb,legPhase,contact,track,stepOffset,motion);
      swingArm(limb,motion);
    }
    vest?.(rifleSpares,reload,rifleSlot);
    if (rifle) aimWeapon({chest,limbs,rifle,weapon,kick,pitch:headPitch,time,sprint,slide,
      reload:MathUtils.clamp(reload,0,1),rifleSlot});
    // Keep even a small braking burn visible. The jets respond immediately,
    // while the limbs follow the slower thrust blend.
    const power = Math.sqrt(MathUtils.clamp(Number(boost),0,1));
    if (plume) plume.uniforms.power.value = power;
    for (const mesh of jets) {
      mesh.visible = power > 0;
      mesh.scale.z = power*mesh.scale.x*(12 + Math.sin(time*43));
    }
  }

  function dispose() {
    for (const resource of resources) resource.dispose();
    resources.clear();
  }

  return {root,pose,dispose};
}
