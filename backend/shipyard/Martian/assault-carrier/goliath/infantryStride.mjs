import { MathUtils, Vector3 } from 'three';

const {clamp, damp, lerp} = MathUtils;
const finite = x => Number.isFinite(x) ? x : 0;
const smooth = t => t*t*(3-2*t);
const down = new Vector3(0,0,-1);
const axis = new Vector3(), bend = new Vector3();

// The equal-length segments meet on a circle halfway to the wrist or
// ankle. Project the preferred bend direction onto that circle.
export function solve(upper,lower,end,length,pole) {
  const start = upper.position;
  const radiusSq = length*length-.25*axis.subVectors(end,start).lengthSq();
  axis.normalize();
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize();
  lower.position.lerpVectors(start,end,.5).addScaledVector(bend,Math.sqrt(Math.max(0,radiusSq)));
  upper.quaternion.setFromUnitVectors(down,axis.subVectors(lower.position,start).normalize());
  lower.quaternion.setFromUnitVectors(down,axis.subVectors(end,lower.position).normalize());
}

// Shared targeting frame for CQB chassis and infantry. The feet can turn
// into a strafe while the shoulders stay trained on a firing lane.
export function createInfantryStride(trunk,limbs,seed) {
  const pole = new Vector3();
  let phase, walk, steer, direction;
  const motion = {forward:0,walk:0,sway:0};

  function reset() {
    phase = 2*seed;
    walk = steer = 0;
    direction = 1;
    for (const {side,foot} of limbs) {
      foot.position.set(.048*side,.164*side,.1);
      foot.rotation.set(0,0,.085*side,'ZXY');
    }
  }

  function update(dt,velocity,yaw,turn) {
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const vx = finite(velocity?.x), vy = finite(velocity?.y);
    const forward = clamp(vx*cYaw+vy*sYaw,-2.6,2.6);
    const lateral = clamp(vy*cYaw-vx*sYaw,-2.6,2.6);
    turn = Math.atan2(Math.sin(turn),Math.cos(turn));
    const pace = Math.hypot(forward,lateral);
    // Run across the sightline by turning the hips. Allow a little
    // hysteresis around sideways travel before switching to backpedal.
    if (Math.abs(forward)>.23*pace) direction = Math.sign(forward);
    const course = Math.atan2(direction*lateral,Math.max(0,direction*forward));
    const turnTo = clamp(course,-1.29,1.29)*Math.min(1,pace);
    const lastSteer = steer;
    // A rapid change of aim can turn the shoulders before the runner
    // redirects their weight. Let the hips catch up over several frames.
    steer -= turn*Math.min(1,pace,2*Math.abs(turnTo-steer));
    steer += clamp(damp(steer,turnTo,12,dt)-steer,-6*dt,6*dt);
    steer = clamp(steer,-1.29,1.29);
    const c = Math.cos(steer), s = Math.sin(steer);
    const pivot = dt ? clamp((turn+steer-lastSteer)/dt,-6,6) : 0;
    const rate = 1.9+pace+.24*Math.abs(pivot);
    const step = dt*rate;
    phase = (phase+step)%2;
    const effort = Math.max(pace,.22*Math.abs(pivot));
    walk = damp(walk,Math.min(1,effort),14,dt);
    const sway = walk*Math.sin(phase*Math.PI);
    const width = .164+.021*Math.abs(s);
    const theta = Math.cos(turn), sin = Math.sin(turn);
    const lift = .962-walk*(.025+.019*Math.cos(phase*Math.PI)**2);
    trunk.position.set(-s*.025*sway,c*.025*sway,lift);

    for (const {side,foot} of limbs) {
      // Undo the body's translation and turn to plant the supporting boot
      // in world space. The opposite boot swings to a half-step lead.
      const {x,y} = foot.position;
      let fx = theta*x+sin*y-forward*dt;
      let fy = theta*y-sin*x-lateral*dt;
      let toe = foot.rotation.z-turn;
      const t = (phase+(side>0 ? 0 : 1))%2;
      const u = Math.max(0,t-1);
      const arc = Math.sin(Math.PI*u)**2;
      if (u>0 || t<step) {
        // Finish the swing even if this frame straddled heel strike.
        const swing = t<step ? 1+t : u;
        const prev = smooth(Math.max(0,swing-step));
        const weight = swing>=1 || prev>=1 ? 1 : (smooth(swing)-prev)/(1-prev);
        const lead = (1.5-swing)/rate;
        const landing = steer+pivot*lead;
        const stagger = .048*(1-walk);
        fx = lerp(fx,side*(Math.cos(landing)*stagger-Math.sin(landing)*width)+forward*lead,weight);
        fy = lerp(fy,side*(Math.sin(landing)*stagger+Math.cos(landing)*width)+lateral*lead,weight);
        toe = lerp(toe,landing+.085*side,weight);
      }
      // Limit reach during abrupt reversals and keep the soles apart.
      const across = side*clamp(side*(fy*c-fx*s),.096,.36);
      const dy = across-.025*sway-.112*side;
      const reach = Math.sqrt(.32**2-dy**2);
      const dx = clamp(fx*c+fy*s,-reach,reach);
      foot.position.set(dx*c-across*s,dx*s+across*c,.1+(.084+.024*pace)*walk*arc);
      const pitch = .125*(forward*c+lateral*s)*arc*Math.cos(Math.PI*u);
      foot.rotation.set(0,pitch,clamp(toe,steer-.75,steer+.75),'ZXY');
      trunk.position.z = Math.min(trunk.position.z,foot.position.z+Math.sqrt(.87**2-dx*dx-dy*dy));
    }

    for (const {side,thigh,shin,foot} of limbs) {
      thigh.position.set(-s*.112*side,c*.112*side,0).add(trunk.position);
      solve(thigh,shin,foot.position,.438,pole.set(c-.16*side*s,s+.16*side*c,0));
      thigh.rotateZ(steer);
      shin.rotateZ(steer);
    }
    motion.forward = forward;
    motion.sway = sway;
    motion.walk = walk;
    return motion;
  }

  return {reset,update};
}
