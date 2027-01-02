import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { ankleZ, hipX, hipZ } from './step.mjs';

const {lerp, smoothstep} = MathUtils;
const axis = new Vector3(), swivel = new Quaternion();
const pressGrip = new Quaternion().setFromEuler(new Euler(-1.3,0,-1.5,'ZXY'));
const quarter = Math.PI/2, rail = .13;

// Both the live rigs and their restraint reels run on cabin time. The
// second Marine is one station aft and starts a fraction of a beat later.
export const deployments = [
  {s:-1,y:10.34,x:-.60,release:1.17},
  {s:1,y:11.54,x:.60,release:1.35},
];

export function deploymentAt(s,y) {
  return deployments.find(seat=>seat.s===s && Math.abs(seat.y-y)<.01);
}

// Fold each leg in the plane through the hip and ankle, keeping the
// outboard offset of the two rigid leg shells. Turn at the ankle to keep
// the sole flat while the pelvis swings from the seat towards the hatch.
function stepDown({side,thigh,shin,boot},s,progress,offset,yaw,staging) {
  const turn = smoothstep(progress,.12,.87);
  const reach = smoothstep(progress,0,1);
  const height = rail*(1-smoothstep(progress,.66,1))+.112*Math.sin(Math.PI*progress)**2;
  const x = lerp(s*1.537,staging+side*.227,reach)-offset;
  // Sweep the trailing boot and knee aft around the planted greave.
  const pass = side===s ? 0 : Math.sin(Math.PI*progress)**2;
  const y = -s*side*.2456*(1-reach)+.32*pass;
  const c = Math.cos(yaw), d = Math.sin(yaw);
  const across = c*x+d*y-thigh.position.x, forward = c*y-d*x-thigh.position.y;
  const drop = thigh.position.z-ankleZ-height;
  const a = shin.position, b = boot.position;
  const length = Math.hypot(a.y,a.z), lower = Math.hypot(b.y,b.z);
  const h = Math.sqrt(drop*drop+across*across-(a.x+b.x)**2);
  const bend = Math.acos(Math.min(1,(h*h+forward*forward-length**2-lower**2)/(2*length*lower)));
  const cant = Math.atan2(across,drop)-Math.atan2(a.x+b.x,h);
  const rise = Math.atan2(forward,h)-Math.atan2(lower*Math.sin(bend),length+lower*Math.cos(bend));
  const initial = Math.atan2(a.y,-a.z);
  thigh.rotation.set(rise-initial,-cant,0,'YXZ');
  shin.rotation.x = bend+initial-Math.atan2(b.y,-b.z);
  if (pass) {
    axis.set(-across,-forward,drop).normalize();
    thigh.quaternion.premultiply(swivel.setFromAxisAngle(axis,side*.88*pass));
  }
  boot.quaternion.multiplyQuaternions(thigh.quaternion,shin.quaternion).invert();
  boot.rotateZ((-s*quarter+side*.08)*(1-turn)-yaw);
}

// Measure both grips from the normal aiming pose. Carry them with the
// rifle across the lap. The support glove leaves it to trip the latch.
function armMotion({side,upper,forearm,hand},rifle) {
  const wrist = new Vector3(), pole = new Vector3(), elbow = new Vector3(), bone = new Vector3();
  const fore = new Quaternion(), glove = new Quaternion(), inv = new Quaternion();
  const a = forearm.position.length(), b = hand.position.length();
  return {
    sample() {
      fore.multiplyQuaternions(upper.quaternion,forearm.quaternion);
      inv.copy(rifle.quaternion).invert();
      glove.copy(inv).multiply(fore).multiply(hand.quaternion);
      wrist.copy(hand.position).applyQuaternion(fore)
        .add(bone.copy(forearm.position).applyQuaternion(upper.quaternion)).add(upper.position)
        .sub(rifle.position).applyQuaternion(inv);
      pole.copy(forearm.position).applyQuaternion(upper.quaternion).normalize();
    },
    move(press,ready) {
      wrist.applyQuaternion(rifle.quaternion).add(rifle.position);
      glove.premultiply(rifle.quaternion);
      if (side>0 && press) {
        wrist.lerp(bone.set(.06,-.437,.307),press);
        glove.slerp(pressGrip,press);
      }
      wrist.sub(upper.position);
      const reach = Math.min(wrist.length(),a+b);
      const along = (a*a-b*b+reach*reach)/(2*reach);
      const radius = Math.sqrt(Math.max(0,a*a-along*along));
      wrist.normalize();
      // Roll the elbow towards the forearm line to avoid folding a wrist
      // when the rifle lies crosswise. Keep the firing elbow as a target.
      elbow.set(side,-.12,-1);
      elbow.addScaledVector(bone.copy(hand.position).normalize().applyQuaternion(glove),-1.6);
      elbow.normalize().lerp(pole,ready);
      elbow.addScaledVector(wrist,-elbow.dot(wrist)).setLength(radius).addScaledVector(wrist,along);
      upper.quaternion.setFromUnitVectors(bone.copy(forearm.position).normalize(),elbow.normalize());
      wrist.multiplyScalar(reach).addScaledVector(elbow,-a).normalize().applyQuaternion(inv.copy(glove).invert());
      hand.quaternion.setFromUnitVectors(wrist,bone.copy(hand.position).normalize());
      forearm.quaternion.copy(upper.quaternion).invert().multiply(glove).multiply(inv.copy(hand.quaternion).invert());
    },
  };
}

// Apply after the ordinary rig pose. Ease back into its precise transforms
// before the hatch opens so the first live frame retains the same actor,
// stance, weapon, markings and health. The gate is still solid throughout.
export function createDeployment(root,{s,x,y,release}) {
  const chest = root.getObjectByName('Torso'), head = root.getObjectByName('Helmet');
  const rifle = root.getObjectByName('MCRN rifle');
  const limbs = chest ? [-1,1].map(side=>{
    const joint = name => root.getObjectByName((side<0 ? 'Right ' : 'Left ')+name);
    const arm = armMotion({side,upper:joint('shoulder'),forearm:joint('elbow'),hand:joint('wrist')},rifle);
    return {side,arm,thigh:joint('hip'),shin:joint('knee'),boot:joint('ankle')};
  }) : [];
  const rotation = new Quaternion(), angle = new Euler(), target = new Vector3();
  function blend(part,pitch,yaw,weight) {
    rotation.setFromEuler(angle.set(pitch,0,yaw,'ZXY'));
    part.quaternion.slerp(rotation,1-weight);
  }
  return function pose(time,position) {
    const t = time-release;
    const stand = smoothstep(t,.36,1.18), lead = smoothstep(t,1.02,1.69);
    const follow = smoothstep(t,1.74,2.42), ready = smoothstep(t,1.78,2.56);
    const turn = smoothstep(t,1.23,2.36);
    // Transfer weight onto the boot rail, step into the aisle with
    // the hatch-side leg, then bring the other boot around to match.
    const offset = lerp(s*(2.035-.58*stand-.425*lead),x,follow);
    root.position.set(offset,y,0);
    root.rotation.z = -s*quarter*(1-turn);
    position.set(offset,y,2.048-.275*(1-stand));
    if (ready===1 || !chest) return;

    const impact = smoothstep(time,.82,.92)-smoothstep(time,.92,1.25);
    const recoil = smoothstep(time,2.3,2.38)-smoothstep(time,2.38,2.72);
    const press = smoothstep(t,-.27,-.04)-smoothstep(t,.02,.34);
    const load = smoothstep(t,.3,.81)-smoothstep(t,.81,1.52);
    const reach = smoothstep(t,.51,1.58);
    const hip = .86+.232*stand-.12*lead+.055*follow-.04*recoil;
    chest.position.lerp(target.set(0,0,hip),1-ready);
    blend(chest,.04+.34*load-.05*recoil,-.28*reach,ready);
    blend(head,-.046+.12*press+.07*impact+.08*recoil-.24*load,s*.35*(1-turn)+.29*reach,ready);
    head.position.z = lerp(1.94-hipZ,head.position.z,ready);
    if (rifle) {
      for (const {arm} of limbs) arm.sample();
      rifle.position.lerp(target.set(-.115,-.46,.455+.046*reach+.058*press),1-ready);
      blend(rifle,.26+.02*reach,1.06-.21*reach,ready);
    }
    for (const limb of limbs) {
      if (rifle) limb.arm.move(press,ready);
      limb.thigh.position.set(limb.side*hipX,chest.position.y,chest.position.z);
      stepDown(limb,s,limb.side===s ? lead : follow,offset,root.rotation.z,x);
    }
    position.z = lerp(chest.position.z+.913,2.048,ready);
  };
}
