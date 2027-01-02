import { MathUtils } from 'three';
import { confined } from './houseView.mjs';
import { changeStance, operatorMove } from './operator.mjs';
import { crouchDrop, stanceDepth } from './step.mjs';

const frameTime = dt => Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;

// Resolve the turn before the stride. The camera, lean and boots all use
// the same horizontal basis, even when looking up during a boost.
export function rangeMotion({travel,forward,right,walkSpeed,mission},dt,input,
  {yaw,pitch,crouch,duck,grounded,suit}) {
  if (Number.isFinite(input.turn)) yaw += input.turn;
  if (Number.isFinite(input.tilt)) pitch = MathUtils.clamp(pitch+input.tilt,-.8,.65);
  operatorMove(travel,yaw,input,forward,right);
  // Start from the last physical knee position, even if the operator
  // cancels the slide mid-drop. The stride request can clear it below.
  if (grounded && Number.isFinite(suit?.slide)) crouch = Math.max(crouch,suit.slide);
  crouch = changeStance(crouch,duck && grounded,dt);
  const run = grounded && !duck && !crouch && !!input.jog && input.forward>0 &&
    !travel.z && !input.jump && !input.aiming && !input.trigger && !input.single;
  suit?.stride(run,duck);
  if (grounded && !travel.z) {
    const pace = input.aiming ? 1.1 : input.jog ? walkSpeed : mission ? 1.85 : 1.22;
    travel.clampLength(0,1).multiplyScalar(MathUtils.lerp(pace,.86,crouch)/walkSpeed);
  }
  return {yaw,pitch,crouch};
}

export function followCamera({camera,cameraMotion,eye,point,direction,projection,forward,right,house,mission},
  dt,input,{crew,field,leanController,pitch,crouch,landing,kick,visor,constrained,focus,floor=0,shake=0,steady}) {
  dt = frameTime(dt);
  const aiming = !!input.aiming;
  // Crew.step has advanced the slide since the movement input was read.
  // Follow the same knee as the rig this frame.
  const slide = crew.suit?.slide;
  const knee = Number.isFinite(slide) ? Math.max(crouch,slide) : crouch;
  const stance = stanceDepth(knee);
  const load = cameraMotion.load(crew,dt,aiming,steady);
  eye.copy(crew.position);
  eye.z += floor - (.032 + .085*landing + MathUtils.lerp(load,crouchDrop,stance));
  leanController.update(eye,right,crew.grounded ? input.lean : 0,dt);

  // Converge both sights on the middle target's starting plane. Keep the
  // boom to the right so the suit doesn't obscure the centre of the frame.
  direction.copy(forward).multiplyScalar(Math.cos(pitch)).setZ(Math.sin(pitch));
  point.copy(eye).addScaledVector(direction,house ? 12 : 18);
  const c = camera.position;
  const offset = MathUtils.clamp(camera.aspect*1.18,.8,1.97);
  c.copy(eye).addScaledVector(direction,-3.23).addScaledVector(right,offset);
  c.z += house ? .25 : -.85;
  if (mission) {
    const {minX,maxX,minY,maxY} = field.plan.bounds;
    c.x = MathUtils.clamp(c.x,minX+.3,maxX-.3);
    c.y = MathUtils.clamp(c.y,minY+.3,maxY-.3);
    c.z = MathUtils.clamp(c.z,.3,crew.ceiling-.05);
  } else {
    c.x = MathUtils.clamp(c.x,-10.8,10.8);
    c.y = MathUtils.clamp(c.y,-37.5,11.25);
    c.z = MathUtils.clamp(c.z,.14,9.8);
  }
  // Stay inside the visor until there is room behind the helmet again.
  projection.subVectors(c,eye);
  constrained = -projection.dot(direction) < (constrained ? 1.2 : .95)
    || projection.dot(right) < (constrained ? .79 : .76);
  // The moving Chariot cabin and ramp are above the plaza. A fixed chase
  // boom would pass through their roof or floor during the descent.
  const inside = visor || aiming || constrained || floor>0 || (house && (field?.confined ?? confined)(eye,c));
  if (inside) c.copy(eye);
  const target = aiming ? 1 : 0;
  focus = MathUtils.damp(focus,target,22,dt);
  if (Math.abs(focus-target)<.012) focus = target;
  const fov = inside ? MathUtils.lerp(mission ? 68 : 62,49,focus)
    : MathUtils.clamp(MathUtils.radToDeg(2*Math.atan(.38/camera.aspect)),55,88);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(point);
  // Recoil, lean and touchdown roll around the shot, keeping the reticle
  // on the centre ray. Reduced motion retains the physical eye displacement.
  cameraMotion.update(camera,crew,dt,{inside:inside && !steady,aiming,kick});
  if (inside && !steady) camera.rotateZ(-.067*leanController.amount + (Number.isFinite(shake) ? shake : 0));
  camera.updateMatrixWorld();
  camera.getWorldDirection(direction);
  return {inside,constrained,focus};
}
