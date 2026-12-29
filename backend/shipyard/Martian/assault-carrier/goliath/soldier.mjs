// UNN infantry. The targeting frame faces +X, with +Y to the left and Z up.
import { MathUtils, Vector3 } from 'three';
import { uniform } from './uniform.mjs';
import { anonymous } from './anonymous.mjs';
import { opRifle } from './opRifle.mjs';
import { ragdoll } from './ragdoll.mjs';

const {clamp, damp, lerp} = MathUtils;
const finite = x => Number.isFinite(x) ? x : 0;
const smooth = t => t*t*(3-2*t);
const down = new Vector3(0,0,-1);
const axis = new Vector3(), bend = new Vector3();

// The equal-length segments meet on a circle halfway to the wrist or
// ankle. Project the preferred bend direction onto that circle.
function solve(upper,lower,end,length,pole) {
  const start = upper.position;
  const radiusSq = length*length-.25*axis.subVectors(end,start).lengthSq();
  axis.normalize();
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize();
  lower.position.lerpVectors(start,end,.5).addScaledVector(bend,Math.sqrt(Math.max(0,radiusSq)));
  upper.quaternion.setFromUnitVectors(down,axis.subVectors(lower.position,start).normalize());
  lower.quaternion.setFromUnitVectors(down,axis.subVectors(end,lower.position).normalize());
}

function disposeTree(root) {
  root.removeFromParent();
  const resources = new Set();
  root.traverse(part => {
    if (part.geometry) resources.add(part.geometry);
    if (!part.material) return;
    for (const material of [part.material].flat()) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

export function soldier(id,field) {
  const rig = uniform(id);
  const {root,trunk,head,marker,limbs} = rig;
  anonymous(head,id);
  const rifle = opRifle(marker,id);
  const collapse = ragdoll(rig,field);
  const seed = id*.618034%1;
  const pole = new Vector3(), wrist = new Vector3(), impulse = new Vector3();
  let phase, walk, steer, direction, ready, age, last, health, impactId;
  let dead = false, disposed = false;

  function reset() {
    collapse.reset();
    dead = false;
    phase = 2*seed;
    walk = steer = ready = 0;
    direction = 1;
    age = Infinity;
    impulse.set(0,0,0);
    for (const {side,foot} of limbs) {
      foot.position.set(.048*side,.164*side,.1);
      foot.rotation.set(0,0,.085*side,'ZXY');
    }
  }

  function stride(dt,forward,lateral,turn) {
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
    const motion = Math.max(pace,.22*Math.abs(pivot));
    walk = damp(walk,Math.min(1,motion),14,dt);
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
    return sway;
  }

  function pose(time,target,dt,fresh) {
    const {position,velocity,impact} = target;
    const yaw = finite(target.yaw), c = Math.cos(yaw), s = Math.sin(yaw);
    const turn = fresh ? 0 : yaw-root.rotation.z;
    root.rotation.z = yaw;
    root.position.set(position.x,position.y,0);
    const vx = finite(velocity?.x), vy = finite(velocity?.y);
    const forward = clamp(vx*c+vy*s,-2.6,2.6);
    const lateral = clamp(vy*c-vx*s,-2.6,2.6);
    const sway = stride(dt,forward,lateral,Math.atan2(Math.sin(turn),Math.cos(turn)));

    // Armor can catch a round without taking health. Transfer the strike
    // direction and off-centre twisting moment into a damped torso reaction.
    if (!fresh && target.health>0 && (target.health<health || (impact && impact.id!==impactId))) {
      const dir = impact?.direction;
      const dx = clamp(finite(dir?.x),-1,1), dy = clamp(finite(dir?.y),-1,1);
      const tx = finite(impact?.point?.x-position.x), ty = finite(impact?.point?.y-position.y);
      impulse.set(dir ? c*dx+s*dy : -1,c*dy-s*dx,clamp(4*(tx*dy-ty*dx),-1,1));
      age = .022;
    } else age += dt;
    const hit = age<.55 ? 2*Math.sin(20*age)*Math.exp(-11*age) : 0;
    const breath = Math.sin(time*2.2+seed*6);
    const kick = clamp(finite(target.flash)/.09,0,1)**2;
    ready = Math.max(clamp(finite(target.aim),0,1),ready-2.6*dt);
    const aim = smooth(ready), rest = 1-aim;
    const pitch = clamp(finite(target.pitch),-.62,.62)*aim;
    const roll = .052*aim+.022*sway-.145*impulse.y*hit;
    const lean = .021+.025*walk+.012*forward+.147*impulse.x*hit-.025*kick;
    const twist = -.11-.052*aim+.064*sway+.195*impulse.z*hit;
    trunk.rotation.set(roll,lean,twist);
    head.position.set(.009*aim,-.015*aim,.856-.019*aim);
    head.rotation.set(.215*aim-roll,-lean-.75*pitch+.017*breath+.073*hit,
      -twist+.23*rest*Math.sin(1.43*time+id)+.08*hit);
    marker.position.set(.06+.025*rest-.028*kick-.029*hit,-.12+rest*(.035+.01*sway),
      1.715-rest*(.164+.011*breath+.016*walk)-.034*hit);
    marker.rotation.set(.06*rest,.49*rest-pitch-.075*kick+.17*hit,.08*rest+.1*impulse.z*hit);

    const x = Math.cos(steer), y = Math.sin(steer);
    for (const {side,thigh,shin,foot,upper,forearm,glove} of limbs) {
      thigh.position.set(-y*.112*side,x*.112*side,0).add(trunk.position);
      solve(thigh,shin,foot.position,.438,pole.set(x-.16*side*y,y+.16*side*x,0));
      thigh.rotateZ(steer);
      shin.rotateZ(steer);
      upper.position.set(.015,.245*side,.592).applyQuaternion(trunk.quaternion).add(trunk.position);
      wrist.set(side>0 ? .325 : .182,side*.055,-.115).applyQuaternion(marker.quaternion).add(marker.position);
      pole.set(side>0 ? .47 : -.1,side*(.31+.23*aim),-1);
      solve(upper,forearm,wrist,.325,pole);
      glove.quaternion.copy(forearm.quaternion).invert().multiply(marker.quaternion);
    }
  }

  function update(time,target,dt) {
    if (disposed || !target || !Number.isFinite(time) || !Number.isFinite(target.health)
        || !Number.isFinite(target.position?.x) || !Number.isFinite(target.position?.y)) return;
    dt = clamp(finite(dt),0,.1);
    const fresh = last===undefined || time<last || target.health>health;
    if (fresh) reset();
    if (!dead) {
      pose(time,target,dt,fresh);
      if (target.health<=0) {
        collapse.start(target);
        dead = true;
      }
    }
    if (dead) collapse.update(dt);
    rifle.update(target,dt);
    last = time;
    health = target.health;
    impactId = target.impact?.id;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeTree(root);
  }
  return {root,update,dispose};
}
