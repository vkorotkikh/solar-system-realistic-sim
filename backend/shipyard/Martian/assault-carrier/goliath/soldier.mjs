// UNN infantry. The targeting frame faces +X, with +Y to the left and Z up.
import { MathUtils, Vector3 } from 'three';
import { uniform } from './uniform.mjs';
import { anonymous } from './anonymous.mjs';
import { opRifle } from './opRifle.mjs';
import { ragdoll } from './ragdoll.mjs';
import { createInfantryStride, solve } from './infantryStride.mjs';

const {clamp} = MathUtils;
const finite = x => Number.isFinite(x) ? x : 0;
const smooth = t => t*t*(3-2*t);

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
  const stride = createInfantryStride(trunk,limbs,seed);
  let ready, age, last, health, impactId;
  let dead = false, disposed = false;

  function reset() {
    collapse.reset();
    dead = false;
    stride.reset();
    ready = 0;
    age = Infinity;
    impulse.set(0,0,0);
  }

  function pose(time,target,dt,fresh) {
    const {position,velocity,impact} = target;
    const yaw = finite(target.yaw), c = Math.cos(yaw), s = Math.sin(yaw);
    const turn = fresh ? 0 : yaw-root.rotation.z;
    root.rotation.z = yaw;
    root.position.set(position.x,position.y,0);
    const {sway,walk,forward} = stride.update(dt,velocity,yaw,turn);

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

    for (const {side,upper,forearm,glove} of limbs) {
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
