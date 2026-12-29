import { CylinderGeometry, Group, MathUtils, Mesh, Vector3 } from 'three';
import { createPlumeMaterial } from '../../../../../src/frontend/features/flight/driveGlare.ts';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { arm } from './arms.mjs';
import { helmet } from './helmet.mjs';
import { leg } from './legs.mjs';
import { torso } from './torso.mjs';

// One cycle has two steps. During an open-deck walk each planted boot
// travels 76 cm backwards at full stride, matching the operator's speed.
export const strideLength = 1.52;
const hipZ = 1.135, kneeZ = .725, ankleZ = .157, kneeOffset = .024;
const hipX = .128, ankleX = .178;
const thighLength = Math.hypot(hipZ-kneeZ,kneeOffset);
const shinLength = Math.hypot(kneeZ-ankleZ,kneeOffset);
const restThigh = Math.atan2(-kneeOffset,hipZ-kneeZ);
const restShin = Math.atan2(kneeOffset,kneeZ-ankleZ);

function step({side,thigh,shin,boot}, phase, stride, contact, drop, stepOffset) {
  // Center stance at phase .5. With less room for a full swing, jog:
  // shorten the planted interval and keep the same speed over the deck.
  const u = (phase + 1.5 + .5*contact) % 2;
  const swing = u > contact;
  const t = swing ? (u-contact)/(2-contact) : u/contact;
  let travel = 2*t-1;
  if (swing) {
    // Match the velocity of the deck at toe-off and heel strike. Dampen
    // the tangent between them to keep the foot inside the available arc.
    const slope = 2*(2-contact)/contact;
    const blend = t*(1-t);
    travel = 1-2*t*t*(3-2*t) + slope*blend*(1-2*t)/(1+4*(slope-2)*blend);
  }
  const lift = swing ? stride * Math.sin(Math.PI*t)**2 : 0;
  // Solve in the sagittal plane. The knee sits forward of the hip-to-ankle
  // line, even at rest. Undo both rotations at the ankle to plant a flat sole.
  const z = hipZ - ankleZ - drop - .13*lift;
  const limit = Math.sqrt((thighLength+shinLength)**2-z*z);
  const target = strideLength/4 * stride * contact * travel + side*stepOffset;
  const y = MathUtils.clamp(target,-limit,limit);
  const bend = Math.acos(Math.min(1,(y*y+z*z-thighLength**2-shinLength**2)/(2*thighLength*shinLength)));
  const hip = Math.atan2(y,z) - Math.atan2(shinLength*Math.sin(bend),thighLength+shinLength*Math.cos(bend));
  thigh.rotation.x = hip-restThigh;
  shin.rotation.x = bend+restThigh-restShin;
  boot.rotation.x = restShin-hip-bend + .27*lift*Math.cos(Math.PI*t);
}

export function createGoliath({detail='hero'}={}) {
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
  torso(chest,detail);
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

  // The plume starts at the throat, along the local -Z axis. Aim each
  // at its angled outlet so it follows the armor as the limb rotates.
  const jets = [];
  if (detail === 'hero') {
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
    for (const {side,shin} of limbs) {
      jet(chest,side*.176,.152,1.235,.018,new Vector3(side*.24,.4,-.884534));
      jet(shin,side*.286,.031,.36,.011,new Vector3(side*.29,.03,-.9566));
    }
  }

  function pose({time=0,gaitPhase=0,stride=0,stepOffset=0,clearance=Infinity,ready=0,display=false,
    airborne=false,boost=false,headYaw=0,headPitch=0}={}) {
    const walk = airborne ? 0 : MathUtils.clamp(stride,0,1);
    const phase = MathUtils.euclideanModulo(gaitPhase/Math.PI,2);
    const swing = walk*Math.cos(gaitPhase);
    // Leave space for the flared toe boxes when close to a wall.
    const room = MathUtils.smoothstep(clearance,.475,.8);
    const reach = .14 + .24*room;
    const contact = reach / Math.max(reach,walk*strideLength/4);
    const relaxed = airborne ? 0 : MathUtils.clamp(ready,0,1);
    const drop = .009*relaxed + .006*walk + .029*walk*walk + .066*swing*swing*contact*contact;
    // Keep the planted ankle at the same X as the hips rise and fall.
    // The cinematic walk starts and finishes on the same pair of tracks.
    const offset = ankleX-hipX;
    const track = offset + (display ? .024 : .049*relaxed-.049*Math.min(1,walk*2.5));
    const legHeight = hipZ-ankleZ-drop;
    const height = Math.sqrt(legHeight*legHeight + offset*offset - track*track);
    const cant = Math.atan2(track,height) - Math.atan2(offset,legHeight);
    const breath = Math.sin(1.58*time) + .14*Math.sin(3.16*time);
    const lean = .006*breath + .061*walk + .012*relaxed + (airborne && boost ? .09 : 0);
    const roll = .025*walk*Math.sin(gaitPhase);
    chest.position.z = ankleZ+height;
    chest.rotation.set(lean,roll,.07*swing,'ZXY');
    // The crown is 47 mm ahead of the neck axis. Retract into the collar
    // while looking up to keep the top inside the operator's headroom.
    const yaw = MathUtils.clamp(headYaw-chest.rotation.z,-.7,.7);
    const tilt = lean*Math.cos(yaw)+roll*Math.sin(yaw);
    const nod = MathUtils.clamp(-tilt-headPitch,-.28,.16-.22*Math.abs(yaw));
    head.position.z = 1.94-hipZ+.047*Math.min(0,Math.sin(nod+tilt));
    head.rotation.set(nod,0,yaw,'ZXY');
    for (const limb of limbs) {
      const {side,upper,forearm,hand,thigh,shin,boot} = limb;
      thigh.position.z = chest.position.z;
      thigh.rotation.order = 'YXZ';
      thigh.rotation.y = -side*cant;
      boot.rotation.y = side*cant;
      if (airborne) {
        // Bring the legs up while drifting. Extend into a narrower stance
        // under thrust, with the arms aft to clear the jets.
        thigh.rotation.x = (boost ? -.22 : -.42) + side*.09;
        shin.rotation.x = boost ? .39 : .72;
        boot.rotation.x = boost ? -.18 : -.26;
        upper.rotation.set(boost ? .26 : .045,-side*.017,0);
        forearm.rotation.set(boost ? -.17 : -.15,side*(boost ? 0 : .04),0);
        hand.rotation.x = -.05;
      } else {
        step(limb,(phase+(side > 0 ? 0 : 1))%2,walk,contact,drop,stepOffset);
        // Fold the lead arm inward a little while the opposite hand
        // passes just outside the raised thigh guard.
        const armSwing = side*swing, across = Math.max(0,-armSwing);
        upper.rotation.set(.14*armSwing+.121*walk+.061*relaxed-.007*breath,
          -side*(.022*walk+(display ? .155 : .035)*relaxed),0);
        forearm.rotation.set(-.08*relaxed-.084*walk+.024*armSwing,side*.07*across,0);
        hand.rotation.x = -.06*armSwing;
      }
    }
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
