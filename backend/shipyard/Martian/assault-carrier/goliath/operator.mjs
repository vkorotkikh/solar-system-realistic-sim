// Shared by the carrier walk and the standalone range. Forward is the
// horizontal projection of the sight line, even while looking up or down.
export const operatorBindings = Object.freeze({
  interact:'KeyF', crouch:'KeyX', boots:'KeyB', view:'KeyV', jump:'KeyJ',
  aim:'MouseAim', fire:'MouseFire',
});
export const movementKeys = Object.freeze([
  'KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','Space','KeyC',operatorBindings.jump,
  'ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
]);

const finite = value => Number.isFinite(value) ? value : 0;
const clampAxis = value => Math.max(-1,Math.min(1,finite(value)));
const boostDelay = .22;

// Lower the knee and lift it at a bounded rate. Reversing midway keeps
// the current pose, including a partially planted rear toe.
export function changeStance(crouch,down,dt) {
  const step = 2.4*Math.min(.1,Math.max(0,finite(dt)));
  return down ? Math.min(1,crouch+step) : Math.max(0,crouch-step);
}

export function createOperator(mouse) {
  // Each action may be held by a keyboard key, multiple fingers, or both.
  // One mouse pointer can also hold the sight and trigger simultaneously.
  const held = new Map();
  let dx=0, dy=0, moveX=0, moveY=0;
  let jump=false, liftTime=0;

  function press(code,active,pointerId) {
    if (!active) {
      held.get(code)?.delete(pointerId);
      return;
    }
    // Preserve taps between frames, even if a finger or key has released
    // by the next read. A second held source must not restart the jump.
    if ((code==='Space' || code===operatorBindings.jump) && !down(code)) {
      jump = true;
      if (code==='Space') liftTime = 0;
    }
    if (!held.has(code)) held.set(code,new Set());
    held.get(code).add(pointerId);
  }
  function down(code,pointerId) {
    const sources = held.get(code);
    return pointerId === undefined ? !!sources?.size : !!sources?.has(pointerId);
  }
  const axis = (plus,minus) => Number(down(plus))-Number(down(minus));

  return {
    press, down,
    release(pointerId) {
      for (const sources of held.values()) sources.delete(pointerId);
    },
    stick(right,forward) {
      moveX = clampAxis(right);
      moveY = clampAxis(forward);
    },
    turn(x,y,touch=false) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const aiming = down(operatorBindings.aim);
      const gain = touch ? (aiming ? .002 : .005) : (mouse?.gain ?? .003)*(aiming ? 2/3 : 1);
      dx += x*gain;
      dy += y*gain*(!touch && mouse?.invertY ? -1 : 1);
    },
    read(dt,wearingSuit=false) {
      dt = Math.max(0,finite(dt));
      const up = down('Space');
      liftTime = wearingSuit && up ? liftTime+dt : 0;
      const input = {
        turn:finite(axis('ArrowLeft','ArrowRight')*dt*1.55 - dx),
        tilt:finite(axis('ArrowUp','ArrowDown')*dt*1.15 - dy),
        forward:clampAxis(axis('KeyW','KeyS') + moveY),
        right:clampAxis(axis('KeyD','KeyA') + moveX),
        jump:wearingSuit && jump,
        lift:Number(up && (!wearingSuit || liftTime>=boostDelay))-Number(down('KeyC')),
        lean:axis('KeyE','KeyQ'),
        jog:down('ShiftLeft') || down('ShiftRight'),
        aiming:down(operatorBindings.aim),
      };
      jump = false;
      dx = dy = 0;
      return input;
    },
    clear() {
      dx = dy = moveX = moveY = liftTime = 0;
      jump = false;
      held.clear();
    },
  };
}

// In a Z-up world, positive yaw is a turn to the left. Retain the caller's
// thrust magnitude so grounded and free-flight physics can set their own cap.
export function operatorMove(out,yaw,input,forward,right) {
  const x = Math.cos(finite(yaw)), y = Math.sin(finite(yaw));
  forward?.set(x,y,0);
  right?.set(y,-x,0);
  const ahead = finite(input.forward), strafe = finite(input.right);
  return out.set(x*ahead + y*strafe,y*ahead - x*strafe,finite(input.lift));
}
