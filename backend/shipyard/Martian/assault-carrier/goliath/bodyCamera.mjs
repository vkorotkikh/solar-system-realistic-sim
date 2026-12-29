import { MathUtils, Vector3 } from 'three';
import { strideLength } from './step.mjs';

const fullPace = 2.6; // Goliath top speed on deck, m/s
const unit = value => Number.isFinite(value) ? MathUtils.clamp(value,0,1) : 0;

export function bodyCamera() {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const right = new Vector3(), previous = new Vector3();
  let time=0, phase=0, pace=0, bank=0, brace=0, recovery=0;
  let mounted, zoom;

  function reset() {
    time = phase = pace = bank = brace = recovery = 0;
    previous.set(0,0,0);
    if (mounted) {
      mounted.zoom = zoom;
      mounted.updateProjectionMatrix();
      mounted = undefined;
    }
  }

  // Apply after lookAt. Keep the operator's eye fixed and rotate about
  // the optical axis so the reticle and shot share one ray at every depth.
  function update(camera,crew,dt,{inside,aiming,crouch,kick,velocity=crew.velocity}={}) {
    if (!inside || reduce?.matches) return reset();
    if (camera !== mounted) {
      reset();
      mounted = camera;
      zoom = camera.zoom;
    }
    dt = Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    time += dt;
    right.set(1,0,0).applyQuaternion(camera.quaternion);
    const vx = Number.isFinite(velocity?.x) ? velocity.x : 0;
    const vy = Number.isFinite(velocity?.y) ? velocity.y : 0;
    const speed = crew.grounded ? unit(Math.hypot(vx,vy)/fullPace) : 0;
    const lateral = MathUtils.clamp((vx*right.x+vy*right.y)/fullPace,-1,1);
    const turn = dt ? (previous.x*right.y-previous.y*right.x)/dt : 0;
    previous.copy(right);

    // A short heel-to-toe roll at a walk opens into a full stride at a jog.
    // The suit floats clear of the deck on boost, even with forward input.
    const low = unit(crouch);
    const stride = (1-(1-speed)**2.5)*(1-.34*low);
    if (stride) phase += 2*Math.PI*dt*speed*fullPace/(strideLength*stride);
    pace = MathUtils.damp(pace,speed,14,dt);
    bank = MathUtils.damp(bank,.009*MathUtils.clamp(turn,-2,2)-.012*lateral,10,dt);
    brace = MathUtils.damp(brace,aiming ? 1 : 0,16,dt);

    // The stock unloads fast. The shoulder then rocks back past neutral.
    const impulse = unit(kick);
    recovery = MathUtils.damp(recovery,impulse,12,dt);
    const recoil = impulse-.62*recovery;
    const gain = (1-.58*brace)*(1-.38*low);
    const roll = bank + .014*pace*Math.sin(phase) + .0012*Math.sin(1.58*time);
    camera.rotateZ(gain*roll-.014*recoil*(1-.28*brace));
    // A slight change of magnification at each footfall and shot leaves
    // the main FOV control free to frame the optic as the operator aims.
    const step = pace*(.009+.004*Math.cos(2*phase));
    camera.zoom = zoom*(1-gain*step-.009*recoil);
    camera.updateProjectionMatrix();
  }

  return {update,reset};
}
